const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');
const { idParam, courseFor, assignmentFor, myGroup, shape } = require('../lib');

router.use(requireAuth);

const schema = z.object({
  courseId: z.number().int().positive(),
  title: z.string().trim().min(3, 'Title needs at least 3 characters').max(200),
  description: z.string().trim().max(5000).default(''),
  dueDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Enter a valid due date'),
  onedriveLink: z.string().trim().url('Enter a valid OneDrive link').refine((v) => /^https?:\/\//i.test(v), 'Link must start with http(s)://'),
  submissionType: z.enum(['individual', 'group']),
});

router.get('/:id', wrap(async (req, res) => {
  res.json({ assignment: shape(await assignmentFor(req.user, req.params.id)) });
}));

router.post('/', requireRole('professor'), wrap(async (req, res) => {
  const d = schema.parse(req.body);
  await courseFor(req.user, d.courseId);
  const { rows } = await db.query(
    `INSERT INTO assignments (course_id, title, description, due_date, onedrive_link, submission_type)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [d.courseId, d.title, d.description, d.dueDate, d.onedriveLink, d.submissionType]);
  res.status(201).json({ id: rows[0].id });
}));

router.put('/:id', requireRole('professor'), wrap(async (req, res) => {
  const d = schema.parse(req.body);
  const a = await assignmentFor(req.user, req.params.id);
  if (d.courseId !== a.course_id) throw new HttpError(400, 'An assignment cannot be moved to another course.');
  if (d.submissionType !== a.submission_type) {
    const used = await db.query('SELECT 1 FROM submissions WHERE assignment_id = $1 LIMIT 1', [a.id]);
    if (used.rows.length) throw new HttpError(409, 'The submission type cannot change after students have started submitting.');
  }
  await db.query(
    `UPDATE assignments SET title=$1, description=$2, due_date=$3, onedrive_link=$4, submission_type=$5, updated_at=now() WHERE id=$6`,
    [d.title, d.description, d.dueDate, d.onedriveLink, d.submissionType, a.id]);
  res.json({ id: a.id });
}));

router.delete('/:id', requireRole('professor'), wrap(async (req, res) => {
  const a = await assignmentFor(req.user, req.params.id);
  await db.query('DELETE FROM assignments WHERE id = $1', [a.id]);
  res.json({ ok: true });
}));

router.get('/:id/tracking', requireRole('professor'), wrap(async (req, res) => {
  const a = await assignmentFor(req.user, req.params.id);
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.student_id, s.group_id, g.name AS group_name, s.status, s.confirmed_at, c.name AS confirmed_by
       FROM student_status s
       JOIN users u ON u.id = s.student_id
       LEFT JOIN groups g ON g.id = s.group_id
       LEFT JOIN users c ON c.id = s.confirmed_by
      WHERE s.assignment_id = $1 ORDER BY u.name`, [a.id]);
  res.json({
    assignment: shape(a),
    students: rows.map((r) => ({
      id: r.id, name: r.name, email: r.email, studentId: r.student_id, groupId: r.group_id, groupName: r.group_name,
      status: r.status, confirmedAt: r.confirmed_at, confirmedBy: r.confirmed_by,
    })),
  });
}));

/* ---------- Student: submit (step 1), then acknowledge (step 2) ---------- */
async function studentContext(req) {
  if (req.user.role !== 'student') throw new HttpError(403, 'Only students can submit assignments.');
  const a = await assignmentFor(req.user, req.params.id);
  if (a.submission_type === 'individual') return { a, column: 'student_id', owner: req.user.id, isLeader: true };
  const g = await myGroup(req.user.id);
  if (!g) throw new HttpError(409, 'Create or join a group before submitting this assignment.');
  return { a, column: 'group_id', owner: g.id, isLeader: g.isLeader };
}
const leaderOnly = (ctx) => {
  if (!ctx.isLeader) throw new HttpError(403, 'Only the group leader can acknowledge the submission.');
};

router.post('/:id/submission/initiate', wrap(async (req, res) => {
  const { a, column, owner } = await studentContext(req); // column comes from the two literals above
  const { rowCount } = await db.query(
    `INSERT INTO submissions (assignment_id, ${column}, initiated_by) VALUES ($1,$2,$3)
     ON CONFLICT (assignment_id, ${column}) DO UPDATE SET initiated_by = $3, initiated_at = now()
       WHERE submissions.status = 'pending'`, [a.id, owner, req.user.id]);
  if (!rowCount) throw new HttpError(409, 'This submission is already acknowledged.');
  res.json({ status: 'pending' });
}));

router.post('/:id/submission/confirm', wrap(async (req, res) => {
  const ctx = await studentContext(req);
  leaderOnly(ctx);
  const { rows } = await db.query(
    `UPDATE submissions SET status='confirmed', confirmed_by=$3, confirmed_at=now()
      WHERE assignment_id=$1 AND ${ctx.column}=$2 AND status='pending' RETURNING confirmed_at`, [ctx.a.id, ctx.owner, req.user.id]);
  if (!rows[0]) throw new HttpError(409, 'Mark the work as submitted first.');
  res.json({ status: 'confirmed', confirmedAt: rows[0].confirmed_at });
}));

router.delete('/:id/submission/initiate', wrap(async (req, res) => {
  const ctx = await studentContext(req);
  leaderOnly(ctx);
  await db.query(`DELETE FROM submissions WHERE assignment_id=$1 AND ${ctx.column}=$2 AND status='pending'`, [ctx.a.id, ctx.owner]);
  res.json({ status: 'none' });
}));

module.exports = router;

const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const tx = require('../tx');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

router.use(requireAuth);

const assignmentSchema = z.object({
  title: z.string().trim().min(3, 'Title needs at least 3 characters').max(200),
  description: z.string().trim().max(5000).default(''),
  dueDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Enter a valid due date'),
  onedriveLink: z.string().trim().url('Enter a valid OneDrive link').refine((v) => /^https?:\/\//i.test(v), 'Link must start with http(s)://'),
  assignToAll: z.boolean().default(true),
  groupIds: z.array(z.number().int()).default([]),
}).refine((d) => d.assignToAll || d.groupIds.length > 0, { message: 'Pick at least one group', path: ['groupIds'] });

const shape = (r) => ({
  id: r.id,
  title: r.title,
  description: r.description,
  dueDate: r.due_date,
  onedriveLink: r.onedrive_link,
  assignToAll: r.assign_to_all,
  groupIds: r.group_ids ?? undefined,
  createdAt: r.created_at,
});

async function myGroupId(userId) {
  const { rows } = await db.query('SELECT group_id FROM group_members WHERE user_id = $1', [userId]);
  return rows[0]?.group_id ?? null;
}

async function assignmentAppliesToGroup(assignmentId, groupId) {
  const { rows } = await db.query(
    `SELECT 1 FROM assignments a WHERE a.id = $1 AND (a.assign_to_all OR EXISTS
       (SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = $2))`,
    [assignmentId, groupId]);
  return rows.length > 0;
}

/* ---------- Shared list: students see their own view, admins see stats ---------- */
router.get('/', wrap(async (req, res) => {
  if (req.user.role === 'student') {
    const gid = await myGroupId(req.user.id);
    const { rows } = await db.query(
      `SELECT a.*, s.status AS submission_status, s.confirmed_at, cu.name AS confirmed_by_name
         FROM assignments a
         LEFT JOIN submissions s ON s.assignment_id = a.id AND s.group_id = $1
         LEFT JOIN users cu ON cu.id = s.confirmed_by
        WHERE a.assign_to_all OR EXISTS (
          SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = $1)
        ORDER BY a.due_date ASC`, [gid]);
    return res.json({
      hasGroup: !!gid,
      assignments: rows.map((r) => ({
        ...shape(r),
        submission: { status: r.submission_status || 'none', confirmedAt: r.confirmed_at, confirmedBy: r.confirmed_by_name },
      })),
    });
  }
  const { rows } = await db.query(
    `SELECT a.*,
       COALESCE((SELECT array_agg(group_id) FROM assignment_groups WHERE assignment_id = a.id), '{}') AS group_ids,
       (SELECT count(*) FROM groups g WHERE a.assign_to_all OR EXISTS (
          SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = g.id))::int AS targets,
       (SELECT count(*) FROM submissions s WHERE s.assignment_id = a.id AND s.status = 'confirmed')::int AS confirmed
     FROM assignments a ORDER BY a.due_date ASC`);
  res.json({ assignments: rows.map((r) => ({ ...shape(r), targets: r.targets, confirmed: r.confirmed })) });
}));

router.get('/:id', wrap(async (req, res) => {
  const { rows } = await db.query(
    `SELECT a.*, COALESCE((SELECT array_agg(group_id) FROM assignment_groups WHERE assignment_id = a.id), '{}') AS group_ids
       FROM assignments a WHERE a.id = $1`, [Number(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Assignment not found.');
  if (req.user.role === 'student') {
    const gid = await myGroupId(req.user.id);
    if (!rows[0].assign_to_all && !(gid && rows[0].group_ids.includes(gid))) throw new HttpError(404, 'Assignment not found.');
  }
  res.json({ assignment: shape(rows[0]) });
}));

/* ---------- Admin: create / edit / delete ---------- */
async function saveGroups(c, assignmentId, d) {
  await c.query('DELETE FROM assignment_groups WHERE assignment_id = $1', [assignmentId]);
  if (!d.assignToAll) {
    const ok = await c.query('SELECT id FROM groups WHERE id = ANY($1::int[])', [d.groupIds]);
    if (ok.rows.length !== new Set(d.groupIds).size) throw new HttpError(400, 'One of the selected groups no longer exists.');
    for (const gid of ok.rows) {
      await c.query('INSERT INTO assignment_groups (assignment_id, group_id) VALUES ($1,$2)', [assignmentId, gid.id]);
    }
  }
}

router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const d = assignmentSchema.parse(req.body);
  const id = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO assignments (title, description, due_date, onedrive_link, assign_to_all, created_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [d.title, d.description, d.dueDate, d.onedriveLink, d.assignToAll, req.user.id]);
    await saveGroups(c, rows[0].id, d);
    return rows[0].id;
  });
  res.status(201).json({ id });
}));

router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const d = assignmentSchema.parse(req.body);
  const id = Number(req.params.id);
  await tx(async (c) => {
    const { rowCount } = await c.query(
      `UPDATE assignments SET title=$1, description=$2, due_date=$3, onedrive_link=$4, assign_to_all=$5, updated_at=now()
        WHERE id=$6`, [d.title, d.description, d.dueDate, d.onedriveLink, d.assignToAll, id]);
    if (!rowCount) throw new HttpError(404, 'Assignment not found.');
    await saveGroups(c, id, d);
  });
  res.json({ id });
}));

router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM assignments WHERE id = $1', [Number(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Assignment not found.');
  res.json({ ok: true });
}));

/* ---------- Admin: group-wise and student-wise tracking ---------- */
router.get('/:id/tracking', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const a = await db.query('SELECT * FROM assignments WHERE id = $1', [id]);
  if (!a.rows[0]) throw new HttpError(404, 'Assignment not found.');

  const groups = await db.query(
    `SELECT g.id, g.name, COALESCE(s.status, 'none') AS status, s.confirmed_at, cu.name AS confirmed_by
       FROM groups g
       LEFT JOIN submissions s ON s.group_id = g.id AND s.assignment_id = $1
       LEFT JOIN users cu ON cu.id = s.confirmed_by
      WHERE $2::boolean OR EXISTS (SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = $1 AND ag.group_id = g.id)
      ORDER BY g.name`, [id, a.rows[0].assign_to_all]);

  const members = await db.query(
    `SELECT u.id, u.name, u.email, u.student_id, gm.group_id
       FROM group_members gm JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id = ANY($1::int[]) ORDER BY u.name`, [groups.rows.map((g) => g.id)]);

  const byGroup = new Map(groups.rows.map((g) => [g.id, g]));
  const students = members.rows.map((m) => {
    const g = byGroup.get(m.group_id);
    return {
      id: m.id, name: m.name, email: m.email, studentId: m.student_id,
      groupId: g.id, groupName: g.name, status: g.status, confirmedAt: g.confirmed_at,
      confirmedBy: g.confirmed_by,
    };
  });

  // Students who haven't formed a group yet can't submit; show them when the assignment is for everyone
  let ungrouped = [];
  if (a.rows[0].assign_to_all) {
    const u = await db.query(
      `SELECT id, name, email, student_id FROM users u
        WHERE role = 'student' AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.user_id = u.id) ORDER BY name`);
    ungrouped = u.rows.map((r) => ({ id: r.id, name: r.name, email: r.email, studentId: r.student_id }));
  }

  res.json({
    assignment: shape(a.rows[0]),
    groups: groups.rows.map((g) => ({
      id: g.id, name: g.name, status: g.status, confirmedAt: g.confirmed_at, confirmedBy: g.confirmed_by,
      memberCount: members.rows.filter((m) => m.group_id === g.id).length,
    })),
    students,
    ungrouped,
  });
}));

/* ---------- Student: two-step confirmation ---------- */
async function studentContext(req) {
  if (req.user.role !== 'student') throw new HttpError(403, 'Only students can confirm submissions.');
  const gid = await myGroupId(req.user.id);
  if (!gid) throw new HttpError(409, 'Create or join a group before confirming a submission.');
  const id = Number(req.params.id);
  if (!(await assignmentAppliesToGroup(id, gid))) throw new HttpError(404, 'Assignment not found.');
  return { gid, id };
}

// Step 1: "Yes, I have submitted"
router.post('/:id/submission/initiate', wrap(async (req, res) => {
  const { gid, id } = await studentContext(req);
  const existing = await db.query('SELECT status FROM submissions WHERE assignment_id=$1 AND group_id=$2', [id, gid]);
  if (existing.rows[0]?.status === 'confirmed') throw new HttpError(409, 'Your group has already confirmed this submission.');
  await db.query(
    `INSERT INTO submissions (assignment_id, group_id, status, initiated_by) VALUES ($1,$2,'pending',$3)
     ON CONFLICT (assignment_id, group_id) DO UPDATE SET initiated_by = $3, initiated_at = now()`, [id, gid, req.user.id]);
  res.json({ status: 'pending' });
}));

// Step 2: final confirmation (only valid after step 1)
router.post('/:id/submission/confirm', wrap(async (req, res) => {
  const { gid, id } = await studentContext(req);
  const { rows } = await db.query(
    `UPDATE submissions SET status='confirmed', confirmed_by=$3, confirmed_at=now()
      WHERE assignment_id=$1 AND group_id=$2 AND status='pending' RETURNING confirmed_at`, [id, gid, req.user.id]);
  if (!rows[0]) throw new HttpError(409, 'Start the confirmation first by choosing "Yes, I have submitted".');
  res.json({ status: 'confirmed', confirmedAt: rows[0].confirmed_at });
}));

// Cancel step 1 before confirming
router.delete('/:id/submission/initiate', wrap(async (req, res) => {
  const { gid, id } = await studentContext(req);
  await db.query(`DELETE FROM submissions WHERE assignment_id=$1 AND group_id=$2 AND status='pending'`, [id, gid]);
  res.json({ status: 'none' });
}));

module.exports = router;

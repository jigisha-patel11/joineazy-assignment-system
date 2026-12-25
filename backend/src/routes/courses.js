const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');
const { idParam, courseFor, myGroup, shape } = require('../lib');

router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  if (req.user.role === 'student') {
    const { rows } = await db.query(
      `SELECT c.id, c.code, c.name, u.name AS professor,
              count(s.assignment_id)::int AS total,
              count(*) FILTER (WHERE s.status = 'confirmed')::int AS confirmed
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         JOIN users u ON u.id = c.professor_id
         LEFT JOIN student_status s ON s.course_id = c.id AND s.student_id = e.student_id
        WHERE e.student_id = $1 GROUP BY c.id, u.name ORDER BY c.name`, [req.user.id]);
    return res.json({ courses: rows });
  }
  const { rows } = await db.query(
    `SELECT c.id, c.code, c.name,
       (SELECT count(*) FROM enrollments e WHERE e.course_id = c.id)::int AS students,
       (SELECT count(*) FROM assignments a WHERE a.course_id = c.id)::int AS assignments,
       count(s.assignment_id)::int AS expected,
       count(*) FILTER (WHERE s.status = 'confirmed')::int AS confirmed,
       count(*) FILTER (WHERE s.status = 'pending')::int AS pending
     FROM courses c LEFT JOIN student_status s ON s.course_id = c.id
     WHERE c.professor_id = $1 GROUP BY c.id ORDER BY c.name`, [req.user.id]);
  res.json({ courses: rows });
}));

router.post('/', requireRole('professor'), wrap(async (req, res) => {
  const d = z.object({
    code: z.string().trim().toUpperCase().min(3, 'Code needs at least 3 characters').max(20),
    name: z.string().trim().min(3, 'Name needs at least 3 characters').max(120),
  }).parse(req.body);
  const { rows } = await db.query('INSERT INTO courses (code, name, professor_id) VALUES ($1,$2,$3) RETURNING id', [d.code, d.name, req.user.id]);
  res.status(201).json({ id: rows[0].id });
}));

router.post('/join', requireRole('student'), wrap(async (req, res) => {
  const { code } = z.object({ code: z.string().trim().toUpperCase().min(3, 'Enter the course code').max(20) }).parse(req.body);
  const { rows } = await db.query('SELECT id FROM courses WHERE code = $1', [code]);
  if (!rows[0]) throw new HttpError(404, 'No course found with that code.');
  await db.query('INSERT INTO enrollments (course_id, student_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [rows[0].id, req.user.id]);
  res.json({ id: rows[0].id });
}));

router.get('/:id', wrap(async (req, res) => {
  const course = await courseFor(req.user, idParam(req.params.id));
  if (req.user.role === 'student') {
    const { rows } = await db.query(
      `SELECT a.*, s.status, s.confirmed_at, u.name AS confirmed_by_name
         FROM assignments a
         JOIN student_status s ON s.assignment_id = a.id AND s.student_id = $2
         LEFT JOIN users u ON u.id = s.confirmed_by
        WHERE a.course_id = $1 ORDER BY a.due_date`, [course.id, req.user.id]);
    return res.json({
      course,
      group: await myGroup(req.user.id),
      assignments: rows.map((r) => ({ ...shape(r), submission: { status: r.status, confirmedAt: r.confirmed_at, confirmedBy: r.confirmed_by_name } })),
    });
  }
  const { rows } = await db.query(
    `SELECT a.*, count(s.student_id)::int AS expected,
            count(*) FILTER (WHERE s.status = 'confirmed')::int AS confirmed,
            count(*) FILTER (WHERE s.status = 'pending')::int AS pending
       FROM assignments a LEFT JOIN student_status s ON s.assignment_id = a.id
      WHERE a.course_id = $1 GROUP BY a.id ORDER BY a.due_date`, [course.id]);
  res.json({ course, assignments: rows.map((r) => ({ ...shape(r), expected: r.expected, confirmed: r.confirmed, pending: r.pending })) });
}));

module.exports = router;

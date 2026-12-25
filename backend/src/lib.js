const db = require('./db');
const { HttpError } = require('./middleware/errors');

const idParam = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new HttpError(404, 'Not found.');
  return n;
};

// A course is visible to the professor who teaches it and to enrolled students
async function courseFor(user, courseId) {
  const access = user.role === 'professor'
    ? 'c.professor_id = $2'
    : 'EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $2)';
  const { rows } = await db.query(
    `SELECT c.id, c.code, c.name, u.name AS professor FROM courses c JOIN users u ON u.id = c.professor_id
      WHERE c.id = $1 AND ${access}`, [courseId, user.id]);
  if (!rows[0]) throw new HttpError(404, 'Course not found.');
  return rows[0];
}

async function assignmentFor(user, id) {
  const { rows } = await db.query('SELECT * FROM assignments WHERE id = $1', [idParam(id)]);
  if (!rows[0]) throw new HttpError(404, 'Assignment not found.');
  await courseFor(user, rows[0].course_id);
  return rows[0];
}

async function myGroup(userId) {
  const { rows } = await db.query(
    `SELECT g.id, g.name, g.owner_id, u.name AS leader_name FROM group_members gm
       JOIN groups g ON g.id = gm.group_id JOIN users u ON u.id = g.owner_id WHERE gm.user_id = $1`, [userId]);
  const g = rows[0];
  return g ? { id: g.id, name: g.name, isLeader: g.owner_id === userId, leaderName: g.leader_name } : null;
}

const shape = (r) => ({
  id: r.id, courseId: r.course_id, title: r.title, description: r.description, dueDate: r.due_date,
  onedriveLink: r.onedrive_link, submissionType: r.submission_type,
});

module.exports = { idParam, courseFor, assignmentFor, myGroup, shape };

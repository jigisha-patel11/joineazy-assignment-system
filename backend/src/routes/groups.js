const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const tx = require('../tx');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

router.use(requireAuth, requireRole('student'));

// Loads a group with members and its assignment progress
async function loadGroup(groupId) {
  const g = await db.query('SELECT id, name, owner_id, created_at FROM groups WHERE id = $1', [groupId]);
  if (!g.rows[0]) return null;
  const members = await db.query(
    `SELECT u.id, u.name, u.email, u.student_id
       FROM group_members gm JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id = $1 ORDER BY gm.joined_at`, [groupId]);
  const p = await db.query(
    `SELECT
       count(*)::int AS total,
       count(s.id) FILTER (WHERE s.status = 'confirmed')::int AS confirmed,
       count(s.id) FILTER (WHERE s.status = 'pending')::int AS pending
     FROM assignments a
     LEFT JOIN submissions s ON s.assignment_id = a.id AND s.group_id = $1
     WHERE a.assign_to_all OR EXISTS (
       SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = $1)`, [groupId]);
  const { total, confirmed, pending } = p.rows[0];
  return {
    id: g.rows[0].id,
    name: g.rows[0].name,
    ownerId: g.rows[0].owner_id,
    members: members.rows.map((m) => ({ id: m.id, name: m.name, email: m.email, studentId: m.student_id })),
    progress: { total, confirmed, pending, percent: total ? Math.round((confirmed / total) * 100) : 0 },
  };
}

async function myGroupId(userId) {
  const { rows } = await db.query('SELECT group_id FROM group_members WHERE user_id = $1', [userId]);
  return rows[0]?.group_id ?? null;
}

router.get('/mine', wrap(async (req, res) => {
  const gid = await myGroupId(req.user.id);
  res.json({ group: gid ? await loadGroup(gid) : null });
}));

router.post('/', wrap(async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(2, 'Group name needs at least 2 characters').max(80) }).parse(req.body);
  if (await myGroupId(req.user.id)) throw new HttpError(409, 'You are already in a group. Leave it before creating a new one.');
  const id = await tx(async (c) => {
    const g = await c.query('INSERT INTO groups (name, owner_id) VALUES ($1,$2) RETURNING id', [name, req.user.id]);
    await c.query('INSERT INTO group_members (group_id, user_id) VALUES ($1,$2)', [g.rows[0].id, req.user.id]);
    return g.rows[0].id;
  });
  res.status(201).json({ group: await loadGroup(id) });
}));

// Find students who are not yet in a group (for the add-member autocomplete)
router.get('/search-students', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ students: [] });
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.student_id FROM users u
      WHERE u.role = 'student'
        AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.user_id = u.id)
        AND (u.name ILIKE $1 OR u.email ILIKE $1 OR u.student_id ILIKE $1)
      ORDER BY u.name LIMIT 8`, [`%${q}%`]);
  res.json({ students: rows.map((r) => ({ id: r.id, name: r.name, email: r.email, studentId: r.student_id })) });
}));

router.post('/:id/members', wrap(async (req, res) => {
  const gid = Number(req.params.id);
  const { identifier } = z.object({ identifier: z.string().trim().min(2, 'Enter a student email or ID') }).parse(req.body);
  const g = await db.query('SELECT owner_id FROM groups WHERE id = $1', [gid]);
  if (!g.rows[0]) throw new HttpError(404, 'Group not found.');
  if (g.rows[0].owner_id !== req.user.id) throw new HttpError(403, 'Only the group owner can add members.');

  const u = await db.query(
    `SELECT id, role FROM users WHERE lower(email) = lower($1) OR upper(student_id) = upper($1)`, [identifier]);
  if (!u.rows[0] || u.rows[0].role !== 'student') throw new HttpError(404, 'No student found with that email or ID.');
  const uid = u.rows[0].id;
  if (await myGroupId(uid)) throw new HttpError(409, 'That student is already in a group.');
  await db.query('INSERT INTO group_members (group_id, user_id) VALUES ($1,$2)', [gid, uid]);
  res.status(201).json({ group: await loadGroup(gid) });
}));

// Remove a member (owner), or leave the group (self)
router.delete('/:id/members/:userId', wrap(async (req, res) => {
  const gid = Number(req.params.id);
  const uid = Number(req.params.userId);
  const g = await db.query('SELECT owner_id FROM groups WHERE id = $1', [gid]);
  if (!g.rows[0]) throw new HttpError(404, 'Group not found.');
  const isOwner = g.rows[0].owner_id === req.user.id;
  if (uid !== req.user.id && !isOwner) throw new HttpError(403, 'Only the group owner can remove other members.');

  const del = await db.query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [gid, uid]);
  if (!del.rowCount) throw new HttpError(404, 'That student is not in this group.');

  const left = await db.query('SELECT user_id FROM group_members WHERE group_id = $1 ORDER BY joined_at', [gid]);
  if (!left.rows.length) {
    await db.query('DELETE FROM groups WHERE id = $1', [gid]);
    return res.json({ group: null });
  }
  if (uid === g.rows[0].owner_id) {
    await db.query('UPDATE groups SET owner_id = $1 WHERE id = $2', [left.rows[0].user_id, gid]);
  }
  res.json({ group: uid === req.user.id ? null : await loadGroup(gid) });
}));

router.delete('/:id', wrap(async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM groups WHERE id = $1 AND owner_id = $2', [Number(req.params.id), req.user.id]);
  if (!rowCount) throw new HttpError(403, 'Only the group owner can delete the group.');
  res.json({ ok: true });
}));

module.exports = router;
module.exports.loadGroup = loadGroup;

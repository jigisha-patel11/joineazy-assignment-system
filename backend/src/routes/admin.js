const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap } = require('../middleware/errors');

router.use(requireAuth, requireRole('admin'));

// Every group with members and its completion rate
router.get('/groups', wrap(async (_req, res) => {
  const groups = await db.query(
    `SELECT g.id, g.name, o.name AS owner_name,
       (SELECT count(*) FROM assignments a WHERE a.assign_to_all OR EXISTS (
          SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = g.id))::int AS assigned,
       (SELECT count(*) FROM submissions s WHERE s.group_id = g.id AND s.status = 'confirmed')::int AS confirmed
     FROM groups g JOIN users o ON o.id = g.owner_id ORDER BY g.name`);
  const members = await db.query(
    `SELECT gm.group_id, u.id, u.name, u.email, u.student_id FROM group_members gm JOIN users u ON u.id = gm.user_id ORDER BY u.name`);
  res.json({
    groups: groups.rows.map((g) => ({
      id: g.id, name: g.name, owner: g.owner_name, assigned: g.assigned, confirmed: g.confirmed,
      percent: g.assigned ? Math.round((g.confirmed / g.assigned) * 100) : 0,
      members: members.rows.filter((m) => m.group_id === g.id).map((m) => ({ id: m.id, name: m.name, email: m.email, studentId: m.student_id })),
    })),
  });
}));

router.get('/analytics', wrap(async (_req, res) => {
  const totals = await db.query(
    `SELECT (SELECT count(*) FROM users WHERE role='student')::int AS students,
            (SELECT count(*) FROM groups)::int AS groups,
            (SELECT count(*) FROM assignments)::int AS assignments,
            (SELECT count(*) FROM users u WHERE role='student' AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.user_id = u.id))::int AS ungrouped`);

  const perAssignment = await db.query(
    `SELECT a.id, a.title, a.due_date,
       (SELECT count(*) FROM groups g WHERE a.assign_to_all OR EXISTS (
          SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = g.id))::int AS targets,
       (SELECT count(*) FROM submissions s WHERE s.assignment_id = a.id AND s.status='confirmed')::int AS confirmed,
       (SELECT count(*) FROM submissions s WHERE s.assignment_id = a.id AND s.status='pending')::int AS pending
     FROM assignments a ORDER BY a.due_date`);

  const perGroup = await db.query(
    `SELECT g.id, g.name,
       (SELECT count(*) FROM assignments a WHERE a.assign_to_all OR EXISTS (
          SELECT 1 FROM assignment_groups ag WHERE ag.assignment_id = a.id AND ag.group_id = g.id))::int AS assigned,
       (SELECT count(*) FROM submissions s WHERE s.group_id = g.id AND s.status='confirmed')::int AS confirmed
     FROM groups g ORDER BY g.name`);

  const a = perAssignment.rows.map((r) => ({
    id: r.id, title: r.title, dueDate: r.due_date, targets: r.targets, confirmed: r.confirmed, pending: r.pending,
    notStarted: Math.max(r.targets - r.confirmed - r.pending, 0),
    percent: r.targets ? Math.round((r.confirmed / r.targets) * 100) : 0,
  }));
  const g = perGroup.rows.map((r) => ({
    id: r.id, name: r.name, assigned: r.assigned, confirmed: r.confirmed,
    percent: r.assigned ? Math.round((r.confirmed / r.assigned) * 100) : 0,
  }));
  const totalPairs = a.reduce((s, x) => s + x.targets, 0);
  const totalConfirmed = a.reduce((s, x) => s + x.confirmed, 0);
  const now = Date.now();
  const overdue = a.filter((x) => new Date(x.dueDate).getTime() < now).reduce((s, x) => s + (x.targets - x.confirmed), 0);

  res.json({
    totals: totals.rows[0],
    overall: { targets: totalPairs, confirmed: totalConfirmed, overdue, percent: totalPairs ? Math.round((totalConfirmed / totalPairs) * 100) : 0 },
    perAssignment: a,
    perGroup: g,
  });
}));

module.exports = router;

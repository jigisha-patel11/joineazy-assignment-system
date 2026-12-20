// End-to-end API smoke test. Needs a migrated Postgres (it resets data via the seed).
const assert = require('assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.ADMIN_SIGNUP_CODE = process.env.ADMIN_SIGNUP_CODE || 'CODE';
const app = require('./index');
const db = require('./db');

(async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, body, token) => {
    const r = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, data: await r.json() };
  };
  const ok = (name) => console.log('  ✓', name);

  await db.query('TRUNCATE submissions, assignment_groups, assignments, group_members, groups, users RESTART IDENTITY CASCADE');

  // Auth
  let r = await call('POST', '/auth/register', { name: 'Prof X', email: 'p@x.com', password: 'password1', role: 'admin', adminCode: 'bad' });
  assert.equal(r.status, 403); ok('admin signup rejects wrong code');
  r = await call('POST', '/auth/register', { name: 'Prof X', email: 'p@x.com', password: 'password1', role: 'admin', adminCode: 'CODE' });
  assert.equal(r.status, 201); const admin = r.data.token; ok('admin registers');
  const mk = async (n, id) => (await call('POST', '/auth/register', { name: n, email: `${id}@x.com`, password: 'password1', studentId: id })).data;
  const a = await mk('Alice', 'S1'), b = await mk('Bob', 'S2'), c = await mk('Cara', 'S3');
  r = await call('POST', '/auth/login', { email: 's1@x.com', password: 'wrong' });
  assert.equal(r.status, 401); ok('bad password rejected');
  r = await call('GET', '/auth/me', null, a.token); assert.equal(r.data.user.role, 'student'); ok('JWT /me works');

  // Role protection
  r = await call('POST', '/assignments', { title: 'Nope', onedriveLink: 'https://x.com', dueDate: '2030-01-01' }, a.token);
  assert.equal(r.status, 403); ok('student cannot create assignments');
  r = await call('GET', '/admin/analytics', null, a.token); assert.equal(r.status, 403); ok('student cannot read analytics');

  // Groups
  r = await call('POST', '/groups', { name: 'Team A' }, a.token); assert.equal(r.status, 201);
  const gid = r.data.group.id; ok('student creates group');
  r = await call('POST', `/groups/${gid}/members`, { identifier: 's2@x.com' }, a.token);
  assert.equal(r.data.group.members.length, 2); ok('add member by email');
  r = await call('POST', `/groups/${gid}/members`, { identifier: 'S2' }, a.token);
  assert.equal(r.status, 409); ok('cannot add someone already grouped');
  r = await call('POST', `/groups/${gid}/members`, { identifier: 's3@x.com' }, b.token);
  assert.equal(r.status, 403); ok('only owner can add members');
  r = await call('GET', '/groups/search-students?q=car', null, a.token);
  assert.equal(r.data.students[0].name, 'Cara'); ok('student search');

  // Assignments
  r = await call('POST', '/assignments', { title: 'Report', description: 'd', dueDate: '2030-01-01T10:00:00Z', onedriveLink: 'https://onedrive.com/x', assignToAll: true }, admin);
  assert.equal(r.status, 201); const aid = r.data.id; ok('admin creates assignment');
  r = await call('POST', '/assignments', { title: 'Only G', dueDate: '2030-01-01T10:00:00Z', onedriveLink: 'https://onedrive.com/y', assignToAll: false, groupIds: [] }, admin);
  assert.equal(r.status, 400); ok('validation: specific groups need groupIds');
  r = await call('POST', '/assignments', { title: 'Targeted', dueDate: '2030-01-01T10:00:00Z', onedriveLink: 'https://onedrive.com/y', assignToAll: false, groupIds: [gid] }, admin);
  const tid = r.data.id;
  r = await call('GET', '/assignments', null, c.token); assert.equal(r.data.assignments.length, 1); ok('ungrouped student sees only all-student assignments');
  r = await call('GET', '/assignments', null, a.token); assert.equal(r.data.assignments.length, 2); ok('group sees targeted + global');
  r = await call('PUT', `/assignments/${aid}`, { title: 'Report v2', description: 'd', dueDate: '2030-01-01T10:00:00Z', onedriveLink: 'https://onedrive.com/x', assignToAll: true }, admin);
  assert.equal(r.status, 200); ok('admin edits assignment');

  // Two-step confirmation
  r = await call('POST', `/assignments/${aid}/submission/confirm`, null, a.token);
  assert.equal(r.status, 409); ok('cannot confirm before step 1');
  r = await call('POST', `/assignments/${aid}/submission/initiate`, null, a.token); assert.equal(r.data.status, 'pending'); ok('step 1: initiate');
  r = await call('POST', `/assignments/${aid}/submission/confirm`, null, b.token); assert.equal(r.data.status, 'confirmed'); ok('step 2: teammate confirms');
  r = await call('POST', `/assignments/${aid}/submission/initiate`, null, a.token); assert.equal(r.status, 409); ok('cannot re-confirm');
  r = await call('POST', `/assignments/${aid}/submission/initiate`, null, c.token); assert.equal(r.status, 409); ok('ungrouped student blocked');
  r = await call('GET', '/groups/mine', null, a.token);
  assert.deepEqual([r.data.group.progress.confirmed, r.data.group.progress.total, r.data.group.progress.percent], [1, 2, 50]); ok('group progress = 1/2 (50%)');

  // Admin tracking + analytics
  r = await call('GET', `/assignments/${aid}/tracking`, null, admin);
  assert.equal(r.data.students.filter((s) => s.status === 'confirmed').length, 2);
  assert.equal(r.data.ungrouped.length, 1); ok('admin tracking: group-wise + student-wise');
  r = await call('GET', '/admin/analytics', null, admin);
  assert.equal(r.data.overall.confirmed, 1); assert.equal(r.data.overall.targets, 2); ok('analytics counts');
  r = await call('GET', '/admin/groups', null, admin); assert.equal(r.data.groups[0].members.length, 2); ok('admin groups list');

  // Leave group transfers ownership
  r = await call('DELETE', `/groups/${gid}/members/${a.user.id}`, null, a.token); assert.equal(r.data.group, null);
  r = await call('GET', '/groups/mine', null, b.token); assert.equal(r.data.group.ownerId, b.user.id); ok('owner leaves -> ownership transfers');
  r = await call('DELETE', `/assignments/${tid}`, null, admin); assert.equal(r.status, 200); ok('admin deletes assignment');

  console.log('\nAll checks passed.');
  server.close(); await db.pool.end();
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });

// End-to-end API smoke test. WARNING: deletes all data in DATABASE_URL.
const assert = require('assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.ADMIN_SIGNUP_CODE = 'CODE';
const app = require('./index');
const db = require('./db');
const migrate = require('./migrate');

(async () => {
  await migrate({ reset: true });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, body, token) => {
    const r = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, data: await r.json() };
  };
  let n = 0;
  const expect = async (name, status, ...args) => {
    const r = await call(...args);
    assert.equal(r.status, status, `${name}: got ${r.status} ${JSON.stringify(r.data)}`);
    n += 1; console.log('  ✓', name);
    return r.data;
  };

  const prof = { name: 'Prof X', email: 'p@x.com', password: 'password1', role: 'professor' };
  await expect('wrong professor code rejected', 403, 'POST', '/auth/register', { ...prof, adminCode: 'bad' });
  const P = (await expect('professor registers', 201, 'POST', '/auth/register', { ...prof, adminCode: 'CODE' })).token;
  const Q = (await expect('second professor registers', 201, 'POST', '/auth/register', { ...prof, email: 'q@x.com', adminCode: 'CODE' })).token;
  const mk = async (name, id) => expect(`${name} registers`, 201, 'POST', '/auth/register', { name, email: `${id}@x.com`, password: 'password1', studentId: id });
  const a = await mk('Alice', 'S1'); const b = await mk('Bob', 'S2'); const c = await mk('Cara', 'S3');
  await expect('bad password rejected', 401, 'POST', '/auth/login', { email: 's1@x.com', password: 'wrong' });

  const course = (await expect('professor creates course', 201, 'POST', '/courses', { code: 'cs1', name: 'Databases' }, P)).id;
  await expect('student cannot create course', 403, 'POST', '/courses', { code: 'cs2', name: 'Nope' }, a.token);
  for (const s of [a, b, c]) await expect('join by code', 200, 'POST', '/courses/join', { code: 'CS1' }, s.token);

  const gid = (await expect('create group', 201, 'POST', '/groups', { name: 'Team A' }, a.token)).group.id;
  await expect('leader adds member', 201, 'POST', `/groups/${gid}/members`, { identifier: 'S2' }, a.token);

  const body = { courseId: course, title: 'Report', dueDate: '2030-01-01T10:00:00Z', onedriveLink: 'https://onedrive.com/x' };
  await expect('other professor blocked', 404, 'POST', '/assignments', { ...body, submissionType: 'group' }, Q);
  const G = (await expect('create group assignment', 201, 'POST', '/assignments', { ...body, submissionType: 'group' }, P)).id;
  const I = (await expect('create individual assignment', 201, 'POST', '/assignments', { ...body, title: 'Quiz', submissionType: 'individual' }, P)).id;

  await expect('cannot acknowledge before submit', 409, 'POST', `/assignments/${G}/submission/confirm`, null, a.token);
  await expect('member submits', 200, 'POST', `/assignments/${G}/submission/initiate`, null, b.token);
  await expect('member cannot acknowledge', 403, 'POST', `/assignments/${G}/submission/confirm`, null, b.token);
  await expect('leader acknowledges', 200, 'POST', `/assignments/${G}/submission/confirm`, null, a.token);
  const bv = await expect('member opens course', 200, 'GET', `/courses/${course}`, null, b.token);
  assert.equal(bv.assignments.find((x) => x.id === G).submission.status, 'confirmed');
  await expect('no group blocks group work', 409, 'POST', `/assignments/${G}/submission/initiate`, null, c.token);
  await expect('individual submit', 200, 'POST', `/assignments/${I}/submission/initiate`, null, c.token);
  await expect('individual acknowledge', 200, 'POST', `/assignments/${I}/submission/confirm`, null, c.token);
  await expect('cannot resubmit', 409, 'POST', `/assignments/${I}/submission/initiate`, null, c.token);
  await expect('type locked after submissions', 409, 'PUT', `/assignments/${I}`, { ...body, submissionType: 'group' }, P);

  const t = await expect('tracking', 200, 'GET', `/assignments/${G}/tracking`, null, P);
  assert.equal(t.students.filter((s) => s.status === 'confirmed').length, 2);
  const stats = (await expect('professor stats', 200, 'GET', '/courses', null, P)).courses[0];
  assert.deepEqual([stats.students, stats.expected, stats.confirmed], [3, 6, 3]);
  const mine = await expect('group progress', 200, 'GET', '/groups/mine', null, a.token);
  assert.equal(mine.group.progress.percent, 100);
  await expect('other professor cannot track', 404, 'GET', `/assignments/${G}/tracking`, null, Q);
  await expect('bad id is 404', 404, 'GET', '/courses/abc', null, P);
  await expect('delete assignment', 200, 'DELETE', `/assignments/${I}`, null, P);

  console.log(`\nAll ${n} checks passed.`);
  server.close(); await db.pool.end();
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });

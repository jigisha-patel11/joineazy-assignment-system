// Demo data: node src/seed.js  (safe to re-run; it resets all tables first)
const bcrypt = require('bcryptjs');
const db = require('./db');
const migrate = require('./migrate');

const day = 86400000;
const PASSWORD = 'Password@123';

async function seed() {
  await migrate();
  await db.query('TRUNCATE submissions, assignments, enrollments, courses, group_members, groups, users RESTART IDENTITY CASCADE');
  const hash = await bcrypt.hash(PASSWORD, 10);

  const add = async (name, email, sid, role) =>
    (await db.query('INSERT INTO users (name,email,student_id,password_hash,role) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [name, email, sid, hash, role])).rows[0].id;

  const prof = await add('Prof. Meera Iyer', 'professor@joineazy.com', null, 'professor');
  const names = ['Aarav Shah', 'Diya Menon', 'Kabir Singh', 'Ishita Rao', 'Rohan Das', 'Sneha Patil', 'Vikram Nair', 'Ananya Gupta', 'Neel Joshi', 'Tara Kapoor'];
  const s = [];
  for (let i = 0; i < names.length; i++) {
    s.push(await add(names[i], `student${i + 1}@joineazy.com`, `STU${String(i + 1).padStart(3, '0')}`, 'student'));
  }

  const mkGroup = async (name, owner, members) => {
    const g = (await db.query('INSERT INTO groups (name, owner_id) VALUES ($1,$2) RETURNING id', [name, owner])).rows[0].id;
    for (const m of [owner, ...members]) await db.query('INSERT INTO group_members (group_id,user_id) VALUES ($1,$2)', [g, m]);
    return g;
  };
  const g1 = await mkGroup('Byte Builders', s[0], [s[1], s[2]]);
  const g2 = await mkGroup('Null Pointers', s[3], [s[4], s[5]]);
  const g3 = await mkGroup('Stack Overflowers', s[6], [s[7]]);
  // s[8], s[9] are left ungrouped so you can try creating a group / adding members

  const mkCourse = async (code, name, students) => {
    const c = (await db.query('INSERT INTO courses (code,name,professor_id) VALUES ($1,$2,$3) RETURNING id', [code, name, prof])).rows[0].id;
    for (const u of students) await db.query('INSERT INTO enrollments VALUES ($1,$2)', [c, u]);
    return c;
  };
  const dbms = await mkCourse('CS301', 'Database Systems', s);
  const web = await mkCourse('CS302', 'Web Engineering', s);
  await mkCourse('CS303', 'Software Design', s.slice(0, 5));

  const mkAssign = async (course, type, title, desc, offsetDays) =>
    (await db.query(
      `INSERT INTO assignments (course_id, title, description, due_date, onedrive_link, submission_type)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [course, title, desc, new Date(Date.now() + offsetDays * day), 'https://onedrive.live.com/?id=demo-' + title.toLowerCase().replace(/\W+/g, '-'), type])).rows[0].id;
  const a1 = await mkAssign(dbms, 'group', 'Database Design Report', 'Submit an ER diagram and normalised schema for the library system.', -5);
  const a2 = await mkAssign(dbms, 'individual', 'SQL Query Practice', 'Solve the ten queries in the worksheet.', 4);
  const a3 = await mkAssign(web, 'group', 'REST API Prototype', 'Build a small REST API with auth and document every endpoint.', 9);
  await mkAssign(web, 'individual', 'UI Wireframes', 'Wireframes for the student dashboard (PDF).', 16);

  const sub = (a, column, owner, by, status) => db.query(
    `INSERT INTO submissions (assignment_id, ${column}, status, initiated_by, confirmed_by, confirmed_at)
     VALUES ($1,$2,$3,$4,$5,$6)`, [a, owner, status, by, status === 'confirmed' ? by : null, status === 'confirmed' ? new Date() : null]);
  await sub(a1, 'group_id', g1, s[0], 'confirmed');
  await sub(a1, 'group_id', g2, s[3], 'confirmed');
  await sub(a2, 'student_id', s[0], s[0], 'confirmed');
  await sub(a2, 'student_id', s[1], s[1], 'pending');
  await sub(a3, 'group_id', g1, s[1], 'pending');

  console.log('Seeded. Professor: professor@joineazy.com | Students: student1..student10@joineazy.com | Password: ' + PASSWORD);
}

seed().then(() => db.pool.end()).catch((e) => { console.error(e); process.exit(1); });

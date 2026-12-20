// Demo data: node src/seed.js  (safe to re-run; it resets all tables first)
const bcrypt = require('bcryptjs');
const db = require('./db');
const migrate = require('./migrate');

const day = 86400000;
const PASSWORD = 'Password@123';

async function seed() {
  await migrate();
  await db.query('TRUNCATE submissions, assignment_groups, assignments, group_members, groups, users RESTART IDENTITY CASCADE');
  const hash = await bcrypt.hash(PASSWORD, 10);

  const add = async (name, email, sid, role) =>
    (await db.query('INSERT INTO users (name,email,student_id,password_hash,role) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [name, email, sid, hash, role])).rows[0].id;

  const prof = await add('Prof. Meera Iyer', 'professor@joineazy.com', null, 'admin');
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

  const mkAssign = async (title, desc, offsetDays, all, groups = []) => {
    const a = (await db.query(
      `INSERT INTO assignments (title, description, due_date, onedrive_link, assign_to_all, created_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [title, desc, new Date(Date.now() + offsetDays * day), 'https://onedrive.live.com/?id=demo-' + title.toLowerCase().replace(/\W+/g, '-'), all, prof])).rows[0].id;
    for (const g of groups) await db.query('INSERT INTO assignment_groups VALUES ($1,$2)', [a, g]);
    return a;
  };
  const a1 = await mkAssign('Database Design Report', 'Submit an ER diagram and normalised schema for the library system.', -5, true);
  const a2 = await mkAssign('REST API Prototype', 'Build a small REST API with auth and document every endpoint.', 4, true);
  const a3 = await mkAssign('UI Wireframes', 'Low-fidelity wireframes for the student dashboard (PDF).', 9, false, [g1, g2]);
  await mkAssign('Capstone Proposal', 'One-page proposal with problem, stack and timeline.', 16, true);

  const sub = (a, g, by, status) => db.query(
    `INSERT INTO submissions (assignment_id, group_id, status, initiated_by, confirmed_by, confirmed_at)
     VALUES ($1,$2,$3,$4,$5,$6)`, [a, g, status, by, status === 'confirmed' ? by : null, status === 'confirmed' ? new Date() : null]);
  await sub(a1, g1, s[0], 'confirmed');
  await sub(a1, g2, s[3], 'confirmed');
  await sub(a2, g1, s[1], 'confirmed');
  await sub(a2, g3, s[6], 'pending');
  await sub(a3, g2, s[4], 'confirmed');

  console.log('Seeded. Professor: professor@joineazy.com | Students: student1..student10@joineazy.com | Password: ' + PASSWORD);
}

seed().then(() => db.pool.end()).catch((e) => { console.error(e); process.exit(1); });

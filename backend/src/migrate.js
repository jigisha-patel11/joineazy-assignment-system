const fs = require('fs');
const path = require('path');
const db = require('./db');

async function migrate({ reset = false } = {}) {
  if (reset) {
    await db.query(`DROP VIEW IF EXISTS student_status;
      DROP TABLE IF EXISTS submissions, assignment_groups, assignments, enrollments, courses, group_members, groups, users CASCADE`);
  } else {
    const old = await db.query(`SELECT 1 FROM information_schema.tables t WHERE t.table_schema = 'public' AND t.table_name = 'assignments'
      AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = 'assignments' AND c.column_name = 'course_id')`);
    if (old.rows.length) throw new Error('This database has the Round 1 schema. Run "npm run db:reset" (deletes all data) or use a new database.');
  }
  await db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  console.log('Database schema is up to date.');
}

if (require.main === module) {
  migrate({ reset: process.argv.includes('--reset') })
    .then(() => db.pool.end())
    .catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = migrate;

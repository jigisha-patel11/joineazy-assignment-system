const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters').max(100),
  role: z.enum(['student', 'professor']).default('student'),
  studentId: z.string().trim().max(40).optional(),
  adminCode: z.string().optional(),
});

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, studentId: u.student_id, role: u.role });

router.post('/register', wrap(async (req, res) => {
  const data = registerSchema.parse(req.body);
  if (data.role === 'professor') {
    if (!process.env.ADMIN_SIGNUP_CODE || data.adminCode !== process.env.ADMIN_SIGNUP_CODE) {
      throw new HttpError(403, 'That professor access code is not valid.');
    }
  } else if (!data.studentId) {
    throw new HttpError(400, 'Student ID is required for student accounts.');
  }
  const hash = await bcrypt.hash(data.password, 10);
  const { rows } = await db.query(
    `INSERT INTO users (name, email, student_id, password_hash, role)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [data.name, data.email, data.role === 'student' ? data.studentId.toUpperCase() : null, hash, data.role]
  ).catch((e) => {
    if (e.code === '23505') throw new HttpError(409, 'An account with this email or student ID already exists.');
    throw e;
  });
  res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1),
  }).parse(req.body);
  const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }
  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw new HttpError(401, 'Account no longer exists.');
  res.json({ user: publicUser(rows[0]) });
}));

module.exports = router;

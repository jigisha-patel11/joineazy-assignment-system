CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  student_id    VARCHAR(40) UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL CHECK (role IN ('student', 'professor')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courses (
  id           SERIAL PRIMARY KEY,
  code         VARCHAR(20) NOT NULL UNIQUE,
  name         VARCHAR(120) NOT NULL,
  professor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS enrollments (
  course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (course_id, student_id)
);

-- owner_id is the group leader
CREATE TABLE IF NOT EXISTS groups (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(80) NOT NULL,
  owner_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- UNIQUE(user_id): a student belongs to at most one group at a time
CREATE TABLE IF NOT EXISTS group_members (
  group_id  INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id              SERIAL PRIMARY KEY,
  course_id       INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title           VARCHAR(200) NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  due_date        TIMESTAMPTZ NOT NULL,
  onedrive_link   TEXT NOT NULL,
  submission_type VARCHAR(10) NOT NULL CHECK (submission_type IN ('individual', 'group')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per student (individual work) or per group (group work)
CREATE TABLE IF NOT EXISTS submissions (
  id            SERIAL PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  group_id      INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  status        VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
  initiated_by  INTEGER NOT NULL REFERENCES users(id),
  confirmed_by  INTEGER REFERENCES users(id),
  initiated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at  TIMESTAMPTZ,
  CHECK ((student_id IS NULL) <> (group_id IS NULL)),
  UNIQUE (assignment_id, student_id),
  UNIQUE (assignment_id, group_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_assignments_course ON assignments(course_id);

-- The status each enrolled student sees for each assignment of their course
CREATE OR REPLACE VIEW student_status AS
SELECT a.id AS assignment_id, a.course_id, a.submission_type, e.student_id, gm.group_id,
       COALESCE(s.status, 'none') AS status, s.confirmed_at, s.confirmed_by
  FROM assignments a
  JOIN enrollments e ON e.course_id = a.course_id
  LEFT JOIN group_members gm ON gm.user_id = e.student_id
  LEFT JOIN submissions s ON s.assignment_id = a.id AND (
       (a.submission_type = 'individual' AND s.student_id = e.student_id)
    OR (a.submission_type = 'group' AND s.group_id = gm.group_id));

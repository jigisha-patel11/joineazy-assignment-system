# Joineazy: Student, Group & Assignment Management System

A role-based full-stack web app where **students** form their own groups and confirm assignment submissions through a two-step check, and **professors** post assignments, share OneDrive links and track every group's progress from one dashboard.

**Stack:** React 18 + Vite + Tailwind CSS · Node.js + Express · PostgreSQL · JWT auth · Docker

---

## 1. What it does

| Student | Professor (Admin) |
|---|---|
| Register / log in (JWT) | Register with a professor access code / log in |
| Create a group, add members by **email or student ID** (with live search), remove members, leave | Create, **edit**, delete and view assignments (title, description, due date, OneDrive link) |
| See every assignment that applies to their group, with due-date status | Assign to **all students** or to **specific groups** |
| Open the OneDrive link for each assignment | **Group-wise** and **student-wise** submission tracking per assignment (search + filter) |
| **Two-step confirmation**: "Yes, I have submitted" then "Confirm submission" | Analytics: overall completion, per-assignment stacked bars, per-group performance, overdue count |
| Visual progress: segmented strip + progress bar per group | Directory of all groups and members |

## 2. Quick start

### Option A: Docker (one command)
```bash
docker compose up --build
```
Open **http://localhost:8080**. The database schema is created automatically when the backend starts.

Load demo data (optional):
```bash
docker compose exec backend node src/seed.js
```

### Option B: Local development
Requirements: Node 18+, PostgreSQL 14+.

```bash
# 1) Database
createdb joineazy            # or: psql -c "CREATE DATABASE joineazy"

# 2) Backend  (http://localhost:4000)
cd backend
cp .env.example .env         # edit DATABASE_URL / JWT_SECRET if needed
npm install
npm run migrate              # creates tables
npm run seed                 # optional demo data
npm run dev

# 3) Frontend  (http://localhost:5173, /api is proxied to :4000)
cd ../frontend
npm install
npm run dev
```

### Demo accounts (after `seed`)
| Role | Email | Password |
|---|---|---|
| Professor | `professor@joineazy.com` | `Password@123` |
| Student (owner of *Byte Builders*) | `student1@joineazy.com` | `Password@123` |
| Students with no group (try creating one) | `student9@joineazy.com`, `student10@joineazy.com` | `Password@123` |

New professor accounts need the access code from `ADMIN_SIGNUP_CODE` (default `JOINEAZY-PROF-2026`) so students cannot make themselves admins.

### Tests
```bash
cd backend && npm test      # 27 end-to-end API checks against a real Postgres
```
The test truncates all tables, so point `DATABASE_URL` at a development database.

## 3. Environment variables

**backend/.env**

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `JWT_SECRET` | Secret used to sign tokens (required) |
| `JWT_EXPIRES_IN` | Token lifetime, default `7d` |
| `CORS_ORIGIN` | Comma-separated allowed frontend origins |
| `ADMIN_SIGNUP_CODE` | Code required to register as a professor |
| `DATABASE_SSL` | `true` for hosts that require SSL (Neon, Supabase) |

**frontend/.env**: `VITE_API_URL` is the deployed API origin. Leave it empty locally and in Docker.

## 4. Architecture

```
┌──────────────────────┐    HTTPS + JWT (Bearer)    ┌────────────────────────┐        ┌──────────────┐
│ React SPA (Vite)     │ ─────────────────────────▶ │ Express API            │ ─────▶ │ PostgreSQL   │
│ Tailwind, React      │ ◀───────────────────────── │ helmet · cors · zod    │ ◀───── │ 6 tables     │
│ Router, AuthContext  │         JSON               │ routes → SQL (pg)      │  SQL   │ FK + UNIQUE  │
└──────────────────────┘                            └────────────────────────┘        └──────────────┘
   Vercel / Netlify / nginx                            Render / Docker                  Render / Docker
```

**Request flow:** the SPA stores the JWT in `localStorage` and sends it as `Authorization: Bearer`. `requireAuth` verifies it, `requireRole('admin' | 'student')` guards routes, zod validates bodies, and handlers run parameterised SQL through `pg`. A central error handler turns validation errors, constraint violations and `HttpError`s into clean JSON.

```
backend/src
  index.js            app wiring (helmet, cors, routes, error handler)
  db.js  tx.js        pg pool, transaction helper
  schema.sql          DDL (idempotent)    migrate.js  seed.js  smoke.test.js
  middleware/         auth.js (JWT + role guards), errors.js
  routes/             auth.js groups.js assignments.js admin.js
frontend/src
  lib/                api.js (fetch wrapper), auth.jsx (context), format.js
  components/         ui.jsx (Button, Modal, Progress, Toast...), Layout.jsx
  pages/              Login, Register, student/*, admin/*
```

## 5. Database schema

```mermaid
erDiagram
  USERS ||--o{ GROUPS : owns
  USERS ||--o| GROUP_MEMBERS : "belongs to (max 1 group)"
  GROUPS ||--o{ GROUP_MEMBERS : has
  USERS ||--o{ ASSIGNMENTS : creates
  ASSIGNMENTS ||--o{ ASSIGNMENT_GROUPS : "targets (when not all)"
  GROUPS ||--o{ ASSIGNMENT_GROUPS : receives
  ASSIGNMENTS ||--o{ SUBMISSIONS : has
  GROUPS ||--o{ SUBMISSIONS : makes

  USERS { int id PK  string name  string email UK  string student_id UK  string password_hash  string role "student|admin" }
  GROUPS { int id PK  string name  int owner_id FK }
  GROUP_MEMBERS { int group_id PK_FK  int user_id PK_FK_UK  timestamp joined_at }
  ASSIGNMENTS { int id PK  string title  text description  timestamptz due_date  text onedrive_link  bool assign_to_all  int created_by FK }
  ASSIGNMENT_GROUPS { int assignment_id PK_FK  int group_id PK_FK }
  SUBMISSIONS { int id PK  int assignment_id FK  int group_id FK  string status "pending|confirmed"  int initiated_by FK  int confirmed_by FK  timestamptz confirmed_at }
```

Key constraints: `group_members.user_id UNIQUE` (one group per student), `submissions UNIQUE(assignment_id, group_id)`, `CHECK` on role and status, and `ON DELETE CASCADE` so deleting an assignment or group cleans up its rows.

## 6. API reference

All routes are under `/api`. Protected routes need `Authorization: Bearer <token>`. Errors return `{ "error": "message" }`.

### Auth
| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/auth/register` | public | `{name,email,password,role,studentId?,adminCode?}` → `{token,user}` |
| POST | `/auth/login` | public | `{email,password}` → `{token,user}` |
| GET | `/auth/me` | any | Current user |

### Groups (student)
| Method | Path | Description |
|---|---|---|
| GET | `/groups/mine` | My group with members and progress (`null` if none) |
| POST | `/groups` | `{name}`: create a group (creator becomes owner and first member) |
| GET | `/groups/search-students?q=` | Find students who are not yet in a group |
| POST | `/groups/:id/members` | `{identifier}` (email or student ID): owner adds a member |
| DELETE | `/groups/:id/members/:userId` | Owner removes a member, or any member removes themselves (ownership transfers; an empty group is deleted) |
| DELETE | `/groups/:id` | Owner deletes the group |

### Assignments
| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/assignments` | any | Student: assignments for their group with submission status. Admin: all with counts |
| GET | `/assignments/:id` | any | Single assignment |
| POST | `/assignments` | admin | `{title,description,dueDate,onedriveLink,assignToAll,groupIds}` |
| PUT | `/assignments/:id` | admin | Edit (same body) |
| DELETE | `/assignments/:id` | admin | Delete |
| GET | `/assignments/:id/tracking` | admin | Group-wise and student-wise status, plus students without a group |
| POST | `/assignments/:id/submission/initiate` | student | **Step 1**: "Yes, I have submitted" → status `pending` |
| POST | `/assignments/:id/submission/confirm` | student | **Step 2**: final confirmation → `confirmed` (rejected if step 1 was skipped) |
| DELETE | `/assignments/:id/submission/initiate` | student | Cancel a pending confirmation |

### Admin
| Method | Path | Description |
|---|---|---|
| GET | `/admin/groups` | All groups, members, completion % |
| GET | `/admin/analytics` | Totals, overall completion, overdue count, per-assignment and per-group stats |
| GET | `/health` | Liveness check (public) |

## 7. Key design decisions

- **Two-step confirmation is enforced on the server.** The UI shows two screens, but the API also refuses `confirm` unless `initiate` was called first, so a script cannot skip the check. A pending confirmation survives a page reload and reopens at step 2.
- **Submission is per group, not per student.** The brief says groups confirm once they have uploaded externally. One row per `(assignment, group)` records who initiated and who confirmed, which gives group-wise tracking directly and student-wise tracking by joining members.
- **One group per student** (`UNIQUE(user_id)`) keeps "which group is this student confirming for" unambiguous.
- **Adding members is a direct add, not an invitation inbox.** Members are added by email or ID, with search over students who are not yet grouped. It keeps the flow short; an accept/decline step would be a natural extension.
- **Admin sign-up needs an access code**, so the role cannot be chosen freely by anyone.
- **Raw SQL with `pg` + zod** instead of an ORM: the reporting queries (targets vs confirmed per group and assignment) are clearer as SQL, and the schema is one readable `schema.sql`.
- **The JWT is the only thing kept in localStorage**; a 401 response clears the session and returns the user to login.
- **Accessible UI**: visible focus, keyboard-closable modals, status never conveyed by colour alone (labels plus a striped pattern for pending), reduced motion respected, responsive down to phones.

## 8. Deployment

The frontend is static (Vercel/Netlify); the API and database run on Render (or any Docker host).

**1. Backend + database (Render)**
1. Push the repo to GitHub, then Render → *New* → *Blueprint* → pick the repo (uses `render.yaml`).
2. Set `ADMIN_SIGNUP_CODE` and `CORS_ORIGIN` (your Vercel URL, known after step 2).
3. Note the API URL, e.g. `https://joineazy-api.onrender.com`, and check `/api/health`.
4. Optional demo data: Render shell → `node src/seed.js`.

**2. Frontend (Vercel)**
1. *Add New Project* → import the repo → **Root Directory: `frontend`**, framework preset **Vite**.
2. Environment variable `VITE_API_URL` = your Render API URL (no trailing slash).
3. Deploy. `vercel.json` rewrites all routes to `index.html` so deep links work. (For Netlify, `netlify.toml` and `public/_redirects` are included.)
4. Go back to Render, set `CORS_ORIGIN` to the Vercel URL, and redeploy the API.

*Render's free tier sleeps after inactivity; open the API health URL once before a demo.*

## 9. Submission checklist (Joineazy)
- [ ] GitHub repo link, with frontend and backend in separate folders
- [ ] Demo video link (2 to 3 minutes; script below)
- [ ] Platform link (the Vercel URL)
- [ ] PDF with those three links, named **`JigishaPatel-Task1.pdf`**, uploaded to the form before **22 Dec 2026, 10:00 PM**

**Demo video script:** log in as a student → create a group and add a member by ID → open an assignment's OneDrive link → confirm a submission through both steps → show the progress bar → log in as the professor → create an assignment for specific groups → open its tracking page (by group, by student) → show the overview analytics.

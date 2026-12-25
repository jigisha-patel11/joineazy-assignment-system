import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Button, ErrorNote, Field, cx } from '../components/ui';
import { AuthShell } from './Login';

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [role, setRole] = useState('student');
  const [form, setForm] = useState({ name: '', email: '', password: '', studentId: '', adminCode: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (form.name.trim().length < 2) found.name = 'Enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) found.email = 'Enter a valid email address';
    if (form.password.length < 8) found.password = 'Use at least 8 characters';
    if (role === 'student' && !form.studentId.trim()) found.studentId = 'Enter your student ID';
    if (role === 'professor' && !form.adminCode) found.adminCode = 'Enter the access code';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true); setError('');
    try {
      const body = { name: form.name, email: form.email, password: form.password, role };
      if (role === 'student') body.studentId = form.studentId; else body.adminCode = form.adminCode;
      const u = await register(body);
      nav(u.role === 'professor' ? '/professor' : '/app', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <AuthShell title="Create your account" subtitle="Pick your role, then fill in your details.">
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-md bg-line/60 p-1" role="radiogroup" aria-label="Role">
        {[['student', 'Student'], ['professor', 'Professor']].map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={role === v} onClick={() => setRole(v)}
            className={cx('rounded py-2 text-sm font-semibold', role === v ? 'bg-white shadow-sm' : 'text-ink-soft')}>{l}</button>
        ))}
      </div>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" error={errors.name}><input className="input" required value={form.name} onChange={set('name')} autoComplete="name" /></Field>
        <Field label="Email" error={errors.email}><input className="input" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></Field>
        {role === 'student'
          ? <Field label="Student ID" error={errors.studentId} hint="Teammates use this or your email to add you to a group."><input className="input" required value={form.studentId} onChange={set('studentId')} /></Field>
          : <Field label="Professor access code" error={errors.adminCode} hint="Ask your institution admin."><input className="input" required value={form.adminCode} onChange={set('adminCode')} /></Field>}
        <Field label="Password" error={errors.password} hint="At least 8 characters."><input className="input" type="password" required minLength={8} value={form.password} onChange={set('password')} autoComplete="new-password" /></Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" loading={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-5 text-sm text-ink-soft">Already registered? <Link to="/login" className="font-semibold text-signal hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}

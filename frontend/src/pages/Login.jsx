import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Button, ErrorNote, Field } from '../components/ui';

export function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-signal">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span className="font-display text-xl font-bold">Joineazy</span>
        </div>
        <div>
          <h2 className="max-w-md text-4xl font-bold leading-tight">Every course, every assignment, one clear picture.</h2>
          <p className="mt-4 max-w-sm text-white/70">Students confirm what they have handed in. Professors see who is done and who is still working.</p>
          <div className="mt-10 flex max-w-sm gap-1" aria-hidden="true">
            {['ok', 'ok', 'ok', 'pending', 'pending', 'open', 'open'].map((s, i) => (
              <span key={i} className={`h-3 flex-1 rounded-sm ${s === 'ok' ? 'bg-ok' : s === 'pending' ? 'pending-stripes' : 'bg-white/20'}`} />
            ))}
          </div>
        </div>
        <p className="text-sm text-white/50">Course, group and assignment management</p>
      </section>
      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-ink-soft">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) found.email = 'Enter a valid email address';
    if (!form.password) found.password = 'Enter your password';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true); setError('');
    try {
      const u = await login(form);
      nav(u.role === 'professor' ? '/professor' : '/app', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const fill = (email) => setForm({ email, password: 'Password@123' });

  return (
    <AuthShell title="Sign in" subtitle="Use your Joineazy account to continue.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" error={errors.email}><input className="input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password" error={errors.password}><input className="input" type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" loading={busy} className="w-full">Sign in</Button>
      </form>
      <p className="mt-5 text-sm text-ink-soft">New here? <Link to="/register" className="font-semibold text-signal hover:underline">Create an account</Link></p>
      <div className="mt-8 rounded-md border border-dashed border-line p-3 text-xs text-ink-soft">
        <p className="mb-2 font-semibold text-ink">Demo accounts (password Password@123)</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fill('professor@joineazy.com')} className="rounded border border-line bg-white px-2 py-1 hover:bg-paper">Fill professor</button>
          <button type="button" onClick={() => fill('student1@joineazy.com')} className="rounded border border-line bg-white px-2 py-1 hover:bg-paper">Fill student</button>
        </div>
      </div>
    </AuthShell>
  );
}

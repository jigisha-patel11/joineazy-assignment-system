import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { Button, Empty, ErrorNote, Field, PageHeader, PageLoader, ProgressBar, useToast } from '../../components/ui';

export default function Dashboard() {
  const toast = useToast();
  const [courses, setCourses] = useState(null);
  const [form, setForm] = useState({ code: '', name: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/courses').then((d) => setCourses(d.courses)).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await api('/courses', { method: 'POST', body: form }); setForm({ code: '', name: '' }); toast('Course created'); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!courses) return error ? <ErrorNote>{error}</ErrorNote> : <PageLoader />;

  return (
    <>
      <PageHeader title="Courses you teach" subtitle="Students join with the course code" />
      <form onSubmit={create} className="card mb-6 grid gap-3 p-4 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <Field label="Code"><input className="input" required minLength={3} maxLength={20} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
        <Field label="Course name"><input className="input" required minLength={3} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Button type="submit" loading={busy}>Add course</Button>
      </form>
      <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>
      {courses.length === 0 ? <Empty title="No courses yet">Add your first course above.</Empty> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id}>
              <Link to={`/professor/courses/${c.id}`} className="card block h-full p-5 transition hover:-translate-y-0.5 hover:border-signal hover:shadow-md">
                <p className="text-xs font-semibold text-signal">{c.code}</p>
                <h2 className="mt-1 text-lg font-semibold">{c.name}</h2>
                <p className="text-sm text-ink-soft">{c.students} students · {c.assignments} assignments</p>
                <p className="mb-2 mt-5 text-sm text-ink-soft">{c.confirmed} acknowledged · {c.pending} awaiting · {c.expected - c.confirmed - c.pending} not submitted</p>
                <ProgressBar value={c.confirmed} total={c.expected} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

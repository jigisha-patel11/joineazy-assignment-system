import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { Button, Empty, ErrorNote, Field, PageHeader, PageLoader, ProgressBar, useToast } from '../../components/ui';

export default function Dashboard() {
  const toast = useToast();
  const [courses, setCourses] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/courses').then((d) => setCourses(d.courses)).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const join = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await api('/courses/join', { method: 'POST', body: { code } }); setCode(''); toast('Course added'); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!courses) return error ? <ErrorNote>{error}</ErrorNote> : <PageLoader />;

  return (
    <>
      <PageHeader title="My courses" subtitle="Open a course to see its assignments" />
      <form onSubmit={join} className="mb-6 flex max-w-md items-end gap-2">
        <div className="flex-1"><Field label="Join a course"><input className="input" placeholder="Course code" value={code} onChange={(e) => setCode(e.target.value)} required minLength={3} /></Field></div>
        <Button type="submit" loading={busy}>Join</Button>
      </form>
      <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>
      {courses.length === 0 ? <Empty title="No courses yet">Enter the code your professor gave you.</Empty> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id}>
              <Link to={`/app/courses/${c.id}`} className="card block h-full p-5 transition hover:-translate-y-0.5 hover:border-signal hover:shadow-md">
                <p className="text-xs font-semibold text-signal">{c.code}</p>
                <h2 className="mt-1 text-lg font-semibold">{c.name}</h2>
                <p className="text-sm text-ink-soft">{c.professor}</p>
                <p className="mb-2 mt-5 text-sm text-ink-soft">{c.confirmed} of {c.total} acknowledged</p>
                <ProgressBar value={c.confirmed} total={c.total} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

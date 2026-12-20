import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { dueLabel, fmtDate } from '../../lib/format';
import { Empty, ErrorNote, PageLoader, ProgressBar, StatusBadge, cx } from '../../components/ui';

export default function Tracking() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('groups');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => { api(`/assignments/${id}/tracking`).then(setD).catch((e) => setError(e.message)); }, [id]);

  const students = useMemo(() => (d?.students || []).filter((s) =>
    (filter === 'all' || (filter === 'confirmed' ? s.status === 'confirmed' : s.status !== 'confirmed')) &&
    `${s.name} ${s.email} ${s.studentId} ${s.groupName}`.toLowerCase().includes(q.toLowerCase())), [d, q, filter]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!d) return <PageLoader />;

  const a = d.assignment;
  const due = dueLabel(a.dueDate);
  const done = d.groups.filter((g) => g.status === 'confirmed').length;
  const pending = d.groups.filter((g) => g.status === 'pending').length;

  return (
    <>
      <Link to="/admin/assignments" className="text-sm font-medium text-ink-soft hover:text-signal">Back to assignments</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{a.title}</h1>
          <p className={cx('mt-1 text-sm', due.overdue ? 'text-bad' : 'text-ink-soft')}>{due.text} · {fmtDate(a.dueDate)}</p>
        </div>
        <div className="flex gap-2">
          <a href={a.onedriveLink} target="_blank" rel="noopener noreferrer" className="rounded-md border border-line px-3 py-2 text-sm font-semibold hover:bg-paper">Open OneDrive link</a>
          <Link to={`/admin/assignments/${a.id}/edit`} className="rounded-md border border-line px-3 py-2 text-sm font-semibold hover:bg-paper">Edit</Link>
        </div>
      </div>

      <section className="card mb-6 p-5">
        <div className="mb-3 flex flex-wrap gap-x-8 gap-y-1 text-sm">
          <span><b className="text-lg text-ok">{done}</b> submitted</span>
          <span><b className="text-lg text-warn">{pending}</b> awaiting confirmation</span>
          <span><b className="text-lg">{d.groups.length - done - pending}</b> not submitted</span>
        </div>
        <ProgressBar value={done} total={d.groups.length} />
      </section>

      <div className="mb-4 inline-flex gap-1 rounded-md bg-line/60 p-1" role="tablist">
        {[['groups', 'By group'], ['students', 'By student']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('rounded px-4 py-1.5 text-sm font-semibold', tab === k ? 'bg-white shadow-sm' : 'text-ink-soft')}>{l}</button>
        ))}
      </div>

      {tab === 'groups' ? (
        d.groups.length === 0 ? <Empty title="No groups assigned">Nobody has been assigned this work yet.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft"><tr><th className="px-4 py-3 font-medium">Group</th><th className="px-4 py-3 font-medium">Members</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Confirmed by</th></tr></thead>
              <tbody className="divide-y divide-line">
                {d.groups.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-medium">{g.name}</td>
                    <td className="px-4 py-3 tabular-nums">{g.memberCount}</td>
                    <td className="px-4 py-3"><StatusBadge status={g.status} overdue={due.overdue} /></td>
                    <td className="px-4 py-3 text-ink-soft">{g.confirmedBy ? `${g.confirmedBy} · ${fmtDate(g.confirmedAt)}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder="Search name, ID or group" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
            <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status">
              <option value="all">All students</option><option value="confirmed">Submitted</option><option value="open">Not submitted</option>
            </select>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft"><tr><th className="px-4 py-3 font-medium">Student</th><th className="px-4 py-3 font-medium">Group</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Confirmed by</th></tr></thead>
              <tbody className="divide-y divide-line">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3"><p className="font-medium">{s.name}</p><p className="text-xs text-ink-soft">{s.studentId} · {s.email}</p></td>
                    <td className="px-4 py-3">{s.groupName}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} overdue={due.overdue} /></td>
                    <td className="px-4 py-3 text-ink-soft">{s.confirmedBy || '—'}</td>
                  </tr>
                ))}
                {d.ungrouped.filter((s) => filter !== 'confirmed' && `${s.name} ${s.email} ${s.studentId}`.toLowerCase().includes(q.toLowerCase())).map((s) => (
                  <tr key={`u${s.id}`}>
                    <td className="px-4 py-3"><p className="font-medium">{s.name}</p><p className="text-xs text-ink-soft">{s.studentId} · {s.email}</p></td>
                    <td className="px-4 py-3 text-ink-faint">No group yet</td>
                    <td className="px-4 py-3"><StatusBadge status="none" overdue={due.overdue} /></td>
                    <td className="px-4 py-3 text-ink-soft">—</td>
                  </tr>
                ))}
                {!students.length && !d.ungrouped.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-ink-soft">No students match.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

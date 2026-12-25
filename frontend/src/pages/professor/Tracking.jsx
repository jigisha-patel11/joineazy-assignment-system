import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { dueLabel, fmtDate } from '../../lib/format';
import { Empty, ErrorNote, PageLoader, ProgressBar, StatusBadge, cx } from '../../components/ui';

export default function Tracking() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('students');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => { api(`/assignments/${id}/tracking`).then(setD).catch((e) => setError(e.message)); }, [id]);

  const students = useMemo(() => (d?.students || []).filter((s) =>
    (filter === 'all' || s.status === filter) &&
    `${s.name} ${s.email} ${s.studentId} ${s.groupName || ''}`.toLowerCase().includes(q.toLowerCase())), [d, q, filter]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!d) return <PageLoader />;

  const a = d.assignment;
  const due = dueLabel(a.dueDate);
  const count = (st) => d.students.filter((s) => s.status === st).length;
  const done = count('confirmed');
  const pending = count('pending');
  const isGroup = a.submissionType === 'group';
  const groups = [...new Map(d.students.filter((s) => s.groupId).map((s) => [s.groupId, {
    id: s.groupId, name: s.groupName, status: s.status, confirmedBy: s.confirmedBy, confirmedAt: s.confirmedAt,
    memberCount: d.students.filter((x) => x.groupId === s.groupId).length,
  }])).values()].filter((g) => filter === 'all' || g.status === filter);
  const showGroups = isGroup && tab === 'groups';

  return (
    <>
      <Link to={`/professor/courses/${a.courseId}`} className="text-sm font-medium text-ink-soft hover:text-signal">Back to course</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{a.title}</h1>
          <p className={cx('mt-1 text-sm', due.overdue ? 'text-bad' : 'text-ink-soft')}>{due.text} · {fmtDate(a.dueDate)}</p>
        </div>
        <div className="flex gap-2">
          <a href={a.onedriveLink} target="_blank" rel="noopener noreferrer" className="rounded-md border border-line px-3 py-2 text-sm font-semibold hover:bg-paper">Open OneDrive link</a>
          <Link to={`/professor/assignments/${a.id}/edit`} className="rounded-md border border-line px-3 py-2 text-sm font-semibold hover:bg-paper">Edit</Link>
        </div>
      </div>

      <section className="card mb-6 p-5">
        <div className="mb-3 flex flex-wrap gap-x-8 gap-y-1 text-sm">
          <span><b className="text-lg text-ok">{done}</b> acknowledged</span>
          <span><b className="text-lg text-warn">{pending}</b> awaiting acknowledgment</span>
          <span><b className="text-lg">{d.students.length - done - pending}</b> not submitted</span>
        </div>
        <ProgressBar value={done} total={d.students.length} />
      </section>

      <div className="mb-4 flex flex-wrap gap-2">
        {isGroup && (
          <div className="inline-flex gap-1 rounded-md bg-line/60 p-1" role="tablist">
            {[['students', 'By student'], ['groups', 'By group']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('rounded px-4 py-1.5 text-sm font-semibold', tab === k ? 'bg-white shadow-sm' : 'text-ink-soft')}>{l}</button>
            ))}
          </div>
        )}
        {!showGroups && <input className="input max-w-xs" placeholder="Search name, ID or group" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />}
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option><option value="confirmed">Acknowledged</option><option value="pending">Awaiting acknowledgment</option><option value="none">Not submitted</option>
        </select>
      </div>

      {showGroups ? (
        groups.length === 0 ? <Empty title="No groups match">No group has this status.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft"><tr><th className="px-4 py-3 font-medium">Group</th><th className="px-4 py-3 font-medium">Members</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Acknowledged by</th></tr></thead>
              <tbody className="divide-y divide-line">
                {groups.map((g) => (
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
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft"><tr><th className="px-4 py-3 font-medium">Student</th><th className="px-4 py-3 font-medium">Group</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Acknowledged by</th></tr></thead>
              <tbody className="divide-y divide-line">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3"><p className="font-medium">{s.name}</p><p className="text-xs text-ink-soft">{s.studentId} · {s.email}</p></td>
                    <td className="px-4 py-3">{isGroup ? s.groupName || 'No group yet' : '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} overdue={due.overdue} /></td>
                    <td className="px-4 py-3 text-ink-soft">{s.confirmedBy || '—'}</td>
                  </tr>
                ))}
                {!students.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-ink-soft">No students match.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

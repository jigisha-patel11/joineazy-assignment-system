import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { fmtDay } from '../../lib/format';
import { Empty, ErrorNote, PageHeader, PageLoader, ProgressBar, cx } from '../../components/ui';

function Stat({ label, value, tone }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className={cx('mt-1 font-display text-3xl font-bold tabular-nums', tone)}>{value}</p>
    </div>
  );
}

/* Stacked bar: submitted / awaiting confirmation / not started */
function StackBar({ confirmed, pending, notStarted }) {
  const total = confirmed + pending + notStarted || 1;
  return (
    <div className="flex h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${confirmed} submitted, ${pending} awaiting confirmation, ${notStarted} not started`}>
      <span className="bg-ok" style={{ width: `${(confirmed / total) * 100}%` }} />
      <span className="pending-stripes" style={{ width: `${(pending / total) * 100}%` }} />
    </div>
  );
}

export default function Overview() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/admin/analytics').then(setD).catch((e) => setError(e.message)); }, []);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!d) return <PageLoader />;

  const groups = [...d.perGroup].sort((a, b) => b.percent - a.percent);

  return (
    <>
      <PageHeader title="Overview" subtitle="Submission completion across all groups" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Overall completion" value={`${d.overall.percent}%`} tone="text-ok" />
        <Stat label="Groups" value={d.totals.groups} />
        <Stat label="Students" value={d.totals.students} />
        <Stat label="Overdue submissions" value={d.overall.overdue} tone={d.overall.overdue ? 'text-bad' : ''} />
      </div>
      {d.totals.ungrouped > 0 && <p className="mt-3 text-sm text-ink-soft">{d.totals.ungrouped} student{d.totals.ungrouped > 1 ? 's have' : ' has'} not joined a group yet.</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-1 text-lg font-semibold">By assignment</h2>
          <p className="mb-4 flex flex-wrap gap-x-4 text-xs text-ink-soft">
            <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-ok align-middle" />Submitted</span>
            <span><i className="pending-stripes mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle" />Awaiting confirmation</span>
          </p>
          {d.perAssignment.length === 0 ? <p className="text-sm text-ink-soft">No assignments created yet.</p> : (
            <ul className="space-y-5">
              {d.perAssignment.map((a) => (
                <li key={a.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <Link to={`/admin/assignments/${a.id}`} className="truncate font-medium hover:text-signal hover:underline">{a.title}</Link>
                    <span className="shrink-0 text-sm tabular-nums text-ink-soft">{a.confirmed}/{a.targets} groups</span>
                  </div>
                  <StackBar {...a} />
                  <p className="mt-1 text-xs text-ink-faint">Due {fmtDay(a.dueDate)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-4 text-lg font-semibold">Group performance</h2>
          {groups.length === 0 ? <p className="text-sm text-ink-soft">No groups yet.</p> : (
            <ul className="space-y-4">
              {groups.map((g) => (
                <li key={g.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium">{g.name}</span>
                    <span className="shrink-0 text-sm tabular-nums text-ink-soft">{g.confirmed}/{g.assigned} submitted</span>
                  </div>
                  <ProgressBar value={g.confirmed} total={g.assigned} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

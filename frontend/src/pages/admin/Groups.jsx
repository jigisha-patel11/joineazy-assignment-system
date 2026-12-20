import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { Empty, ErrorNote, PageHeader, PageLoader, ProgressBar } from '../../components/ui';

export default function Groups() {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/admin/groups').then((d) => setGroups(d.groups)).catch((e) => setError(e.message)); }, []);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!groups) return <PageLoader />;
  return (
    <>
      <PageHeader title="Groups" subtitle="Every group, its members and how much it has submitted" />
      {groups.length === 0 ? <Empty title="No groups yet">Students create their own groups from their dashboard.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((g) => (
            <section key={g.id} className="card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">{g.name}</h2>
                <span className="text-sm text-ink-soft tabular-nums">{g.confirmed}/{g.assigned} submitted</span>
              </div>
              <div className="mt-3"><ProgressBar value={g.confirmed} total={g.assigned} /></div>
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {g.members.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate font-medium">{m.name}{m.name === g.owner && <span className="ml-2 text-xs font-normal text-ink-faint">Owner</span>}</span>
                    <span className="shrink-0 text-xs text-ink-soft">{m.studentId}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { dueLabel, fmtDate } from '../../lib/format';
import { Button, Empty, ErrorNote, Modal, PageHeader, PageLoader, ProgressBar, useToast, cx } from '../../components/ui';

export default function Assignments() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = () => api('/assignments').then((d) => setList(d.assignments)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const del = async () => {
    try { await api(`/assignments/${toDelete.id}`, { method: 'DELETE' }); toast('Assignment deleted'); setToDelete(null); load(); }
    catch (e) { toast(e.message, 'bad'); }
  };

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!list) return <PageLoader />;

  return (
    <>
      <PageHeader title="Assignments" subtitle="Create assignments and open one to see who has submitted"
        action={<Link to="/admin/assignments/new" className="rounded-md bg-signal px-4 py-2.5 text-sm font-semibold text-white hover:bg-signal-dark">New assignment</Link>} />
      {list.length === 0 ? <Empty title="No assignments yet">Create your first assignment and share a OneDrive link with students.</Empty> : (
        <ul className="space-y-3">
          {list.map((a) => {
            const due = dueLabel(a.dueDate);
            return (
              <li key={a.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/admin/assignments/${a.id}`} className="text-lg font-semibold hover:text-signal hover:underline">{a.title}</Link>
                    <p className={cx('mt-0.5 text-sm', due.overdue ? 'text-bad' : 'text-ink-soft')}>{due.text} · {fmtDate(a.dueDate)}</p>
                    <p className="mt-0.5 text-xs text-ink-faint">{a.assignToAll ? 'Assigned to all groups' : `Assigned to ${a.groupIds.length} group${a.groupIds.length === 1 ? '' : 's'}`}</p>
                  </div>
                  <div className="flex gap-2">
                    <Link to={`/admin/assignments/${a.id}/edit`} className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:bg-paper">Edit</Link>
                    <button onClick={() => setToDelete(a)} className="rounded-md px-3 py-1.5 text-sm font-semibold text-bad hover:bg-bad-tint">Delete</button>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-4">
                  <span className="shrink-0 text-sm text-ink-soft tabular-nums">{a.confirmed}/{a.targets} groups submitted</span>
                  <div className="min-w-0 flex-1"><ProgressBar value={a.confirmed} total={a.targets} /></div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Delete assignment">
        <h2 className="text-xl font-bold">Delete "{toDelete?.title}"?</h2>
        <p className="mt-2 text-sm text-ink-soft">All submission confirmations for this assignment are deleted too.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setToDelete(null)}>Keep</Button><Button variant="danger" onClick={del}>Delete assignment</Button></div>
      </Modal>
    </>
  );
}

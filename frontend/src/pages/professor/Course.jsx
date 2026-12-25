import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { dueLabel, fmtDate } from '../../lib/format';
import { Button, Empty, ErrorNote, Modal, PageHeader, PageLoader, ProgressBar, TypeBadge, useToast, cx } from '../../components/ui';

export default function Course() {
  const { id } = useParams();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const load = useCallback(() => api(`/courses/${id}`).then(setD).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const del = async () => {
    try { await api(`/assignments/${toDelete.id}`, { method: 'DELETE' }); toast('Assignment deleted'); setToDelete(null); load(); }
    catch (e) { toast(e.message, 'bad'); }
  };

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!d) return <PageLoader />;

  return (
    <>
      <Link to="/professor" className="text-sm font-medium text-ink-soft hover:text-signal">Back to courses</Link>
      <PageHeader title={d.course.name} subtitle={`Course code ${d.course.code}`}
        action={<Link to={`/professor/assignments/new?course=${id}`} className="rounded-md bg-signal px-4 py-2.5 text-sm font-semibold text-white hover:bg-signal-dark">New assignment</Link>} />
      {d.assignments.length === 0 ? <Empty title="No assignments yet">Create the first assignment for this course.</Empty> : (
        <ul className="space-y-3">
          {d.assignments.map((a) => {
            const due = dueLabel(a.dueDate);
            return (
              <li key={a.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/professor/assignments/${a.id}`} className="mr-2 text-lg font-semibold hover:text-signal hover:underline">{a.title}</Link>
                    <TypeBadge type={a.submissionType} />
                    <p className={cx('mt-0.5 text-sm', due.overdue ? 'text-bad' : 'text-ink-soft')}>{due.text} · {fmtDate(a.dueDate)}</p>
                  </div>
                  <div className="flex gap-2">
                    <Link to={`/professor/assignments/${a.id}/edit`} className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:bg-paper">Edit</Link>
                    <button onClick={() => setToDelete(a)} className="rounded-md px-3 py-1.5 text-sm font-semibold text-bad hover:bg-bad-tint">Delete</button>
                  </div>
                </div>
                <p className="mb-2 mt-4 text-sm text-ink-soft">{a.confirmed} of {a.expected} students acknowledged</p>
                <ProgressBar value={a.confirmed} total={a.expected} />
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Delete assignment">
        <h2 className="text-xl font-bold">Delete "{toDelete?.title}"?</h2>
        <p className="mt-2 text-sm text-ink-soft">All submission records for this assignment are deleted too.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setToDelete(null)}>Keep</Button><Button variant="danger" onClick={del}>Delete assignment</Button></div>
      </Modal>
    </>
  );
}

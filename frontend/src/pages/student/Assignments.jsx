import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { dueLabel, fmtDate } from '../../lib/format';
import { Button, Empty, ErrorNote, Modal, PageHeader, PageLoader, ProgressBar, SegmentStrip, StatusBadge, useToast, cx } from '../../components/ui';

export default function StudentAssignments() {
  const [data, setData] = useState(null);
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');
  const [active, setActive] = useState(null); // assignment being confirmed

  const load = useCallback(async () => {
    try {
      const [a, g] = await Promise.all([api('/assignments'), api('/groups/mine')]);
      setData(a); setGroup(g.group);
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <PageLoader />;

  const list = data.assignments;
  const done = list.filter((a) => a.submission.status === 'confirmed').length;

  return (
    <>
      <PageHeader title="Assignments" subtitle={group ? `Working as ${group.name}` : 'Join or create a group to submit work'} />

      {!group && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 border-signal/30 bg-signal-tint p-4">
          <p className="text-sm"><b>You are not in a group yet.</b> You can read assignments, but your group must exist before you can confirm a submission.</p>
          <Link to="/app/group" className="rounded-md bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-dark">Create a group</Link>
        </div>
      )}

      {group && list.length > 0 && (
        <section className="card mb-6 p-5" aria-label="Group progress">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">{group.name} progress</h2>
            <p className="text-sm text-ink-soft"><b className="text-ink">{done}</b> of {list.length} submitted</p>
          </div>
          <SegmentStrip statuses={list.map((a) => a.submission.status)} />
          <div className="mt-4"><ProgressBar value={done} total={list.length} /></div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
            <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-ok align-middle" />Submitted</span>
            <span><i className="pending-stripes mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle" />Awaiting confirmation</span>
            <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-line align-middle" />Not submitted</span>
          </p>
        </section>
      )}

      {list.length === 0 ? (
        <Empty title="No assignments yet">Your professor has not posted anything for you. New assignments will show up here.</Empty>
      ) : (
        <ul className="space-y-4">
          {list.map((a) => <AssignmentCard key={a.id} a={a} canConfirm={!!group} onConfirm={() => setActive(a)} />)}
        </ul>
      )}

      <ConfirmModal assignment={active} group={group} onClose={() => setActive(null)} onDone={load} />
    </>
  );
}

function AssignmentCard({ a, canConfirm, onConfirm }) {
  const due = dueLabel(a.dueDate);
  const status = a.submission.status;
  return (
    <li className={cx('card p-5', status === 'confirmed' && 'border-ok/40')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold">{a.title}</h3>
          <p className={cx('mt-0.5 text-sm', due.overdue && status !== 'confirmed' ? 'font-semibold text-bad' : 'text-ink-soft')}>
            {status === 'confirmed' ? `Due ${fmtDate(a.dueDate)}` : `${due.text} · ${fmtDate(a.dueDate)}`}
          </p>
        </div>
        <StatusBadge status={status} overdue={due.overdue} />
      </div>
      {a.description && <p className="mt-3 max-w-prose whitespace-pre-line text-sm text-ink-soft">{a.description}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a href={a.onedriveLink} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2.5 text-sm font-semibold hover:bg-paper">
          Open OneDrive folder
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
        {status === 'confirmed' ? (
          <p className="text-sm text-ok">Confirmed by {a.submission.confirmedBy} on {fmtDate(a.submission.confirmedAt)}</p>
        ) : (
          <Button variant="success" disabled={!canConfirm} onClick={onConfirm} title={canConfirm ? '' : 'Create a group first'}>
            {status === 'pending' ? 'Finish confirming' : 'Confirm submission'}
          </Button>
        )}
      </div>
    </li>
  );
}

/* Two-step verification: "Yes, I have submitted" -> "Confirm". Both steps are enforced by the API. */
function ConfirmModal({ assignment, group, onClose, onDone }) {
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (assignment) { setStep(assignment.submission.status === 'pending' ? 2 : 1); setError(''); }
  }, [assignment]);

  if (!assignment) return null;
  const base = `/assignments/${assignment.id}/submission`;

  const run = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const stepOne = () => run(async () => { await api(`${base}/initiate`, { method: 'POST' }); setStep(2); });
  const stepTwo = () => run(async () => {
    await api(`${base}/confirm`, { method: 'POST' });
    toast('Submission confirmed for ' + group.name);
    onClose(); onDone();
  });
  const back = () => run(async () => { await api(`${base}/initiate`, { method: 'DELETE' }); setStep(1); onDone(); });

  return (
    <Modal open onClose={onClose} title="Confirm submission">
      <p className="text-xs font-medium text-ink-faint">Step {step} of 2</p>
      <h2 className="mt-1 text-xl font-bold">{assignment.title}</h2>
      {step === 1 ? (
        <>
          <p className="mt-3 text-sm text-ink-soft">Have you uploaded your group's work to the OneDrive folder for this assignment?</p>
          <ErrorNote>{error}</ErrorNote>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Not yet</Button>
            <Button variant="primary" loading={busy} onClick={stepOne}>Yes, I have submitted</Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 text-sm text-ink-soft">
            This tells your professor that <b className="text-ink">{group.name}</b> has submitted. The whole group's status changes and it cannot be undone.
          </p>
          <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={back}>Go back</Button>
            <Button variant="success" loading={busy} onClick={stepTwo}>Confirm submission</Button>
          </div>
        </>
      )}
    </Modal>
  );
}

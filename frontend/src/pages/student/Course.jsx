import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { dueLabel, fmtDate } from '../../lib/format';
import { Button, Empty, ErrorNote, Modal, PageHeader, PageLoader, ProgressBar, SegmentStrip, StatusBadge, TypeBadge, Checkmark, useToast, cx } from '../../components/ui';

export default function StudentCourse() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [active, setActive] = useState(null); // assignment being submitted

  const load = useCallback(() => api(`/courses/${id}`).then(setData).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <PageLoader />;

  const list = data.assignments;
  const group = data.group;
  const done = list.filter((a) => a.submission.status === 'confirmed').length;

  return (
    <>
      <Link to="/app" className="text-sm font-medium text-ink-soft hover:text-signal">Back to courses</Link>
      <PageHeader title={data.course.name} subtitle={`${data.course.code} · ${data.course.professor}`} />

      {!group && list.some((a) => a.submissionType === 'group') && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 border-signal/30 bg-signal-tint p-4">
          <p className="text-sm"><b>You are not in a group yet.</b> Join or create one to submit group assignments.</p>
          <Link to="/app/group" className="rounded-md bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-dark">Create a group</Link>
        </div>
      )}

      {list.length > 0 && (
        <section className="card mb-6 p-5" aria-label="Course progress">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Your progress</h2>
            <p className="text-sm text-ink-soft"><b className="text-ink">{done}</b> of {list.length} acknowledged</p>
          </div>
          <SegmentStrip statuses={list.map((a) => a.submission.status)} />
          <div className="mt-4"><ProgressBar value={done} total={list.length} /></div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
            <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-ok align-middle" />Acknowledged</span>
            <span><i className="pending-stripes mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle" />Awaiting acknowledgment</span>
            <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-line align-middle" />Not submitted</span>
          </p>
        </section>
      )}

      {list.length === 0 ? (
        <Empty title="No assignments yet">Your professor has not posted anything for you. New assignments will show up here.</Empty>
      ) : (
        <ul className="space-y-4">
          {list.map((a) => <AssignmentCard key={a.id} a={a} group={group} onConfirm={() => setActive(a)} />)}
        </ul>
      )}

      <ConfirmModal assignment={active} group={group} onClose={() => setActive(null)} onDone={load} />
    </>
  );
}

function AssignmentCard({ a, group, onConfirm }) {
  const isGroup = a.submissionType === 'group';
  const noGroup = isGroup && !group;
  const waiting = isGroup && group && !group.isLeader && a.submission.status === 'pending';
  const due = dueLabel(a.dueDate);
  const status = a.submission.status;
  return (
    <li className={cx('card p-5', status === 'confirmed' && 'border-ok/40')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="mr-2 inline text-lg font-semibold">{a.title}</h3>
          <TypeBadge type={a.submissionType} />
          <p className={cx('mt-0.5 text-sm', due.overdue && status !== 'confirmed' ? 'font-semibold text-bad' : 'text-ink-soft')}>
            {status === 'confirmed' ? `Due ${fmtDate(a.dueDate)}` : `${due.text} · ${fmtDate(a.dueDate)}`}
          </p>
        </div>
        <StatusBadge status={status} overdue={due.overdue} />
      </div>
      {a.description && <p className="mt-3 max-w-prose whitespace-pre-line text-sm text-ink-soft">{a.description}</p>}
      <div className="mt-4 flex items-center gap-3">
        <div className="flex-1"><ProgressBar value={status === 'confirmed' ? 2 : status === 'pending' ? 1 : 0} total={2} label={false} /></div>
        <span className="shrink-0 text-xs text-ink-soft">{status === 'confirmed' ? 2 : status === 'pending' ? 1 : 0} of 2 steps</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a href={a.onedriveLink} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2.5 text-sm font-semibold hover:bg-paper">
          Open OneDrive folder
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
        {status === 'confirmed' ? (
          <p className="flex items-center gap-2 text-sm text-ok"><Checkmark />Acknowledged by {a.submission.confirmedBy} on {fmtDate(a.submission.confirmedAt)}</p>
        ) : (
          waiting ? (
            <p className="text-sm font-medium text-warn">Submitted. Waiting for group leader {group.leaderName} to acknowledge.</p>
          ) : (
            <Button variant="success" disabled={noGroup} onClick={onConfirm}>
              {a.submission.status === 'pending' ? 'Acknowledge submission' : 'Submit assignment'}
            </Button>
          )
        )}
      </div>
    </li>
  );
}

/* Step 1: mark as submitted. Step 2: acknowledge (leader only for group work). The API enforces both. */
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
  const isGroup = assignment.submissionType === 'group';
  const canAcknowledge = !isGroup || group?.isLeader;

  const run = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const stepOne = () => run(async () => {
    await api(`${base}/initiate`, { method: 'POST' });
    await onDone();
    if (canAcknowledge) setStep(2);
    else { toast('Submitted. Your group leader can now acknowledge.'); onClose(); }
  });
  const stepTwo = () => run(async () => {
    await api(`${base}/confirm`, { method: 'POST' });
    toast(isGroup ? `Acknowledged for ${group.name}` : 'Submission acknowledged');
    onClose(); await onDone();
  });
  const back = () => run(async () => { await api(`${base}/initiate`, { method: 'DELETE' }); setStep(1); await onDone(); });

  return (
    <Modal open onClose={onClose} title="Submit assignment">
      <p className="text-xs font-medium text-ink-faint">Step {step} of 2</p>
      <h2 className="mt-1 text-xl font-bold">{assignment.title}</h2>
      <p className="mt-3 text-sm text-ink-soft">
        {step === 1
          ? `Have you uploaded ${isGroup ? "your group's" : 'your'} work to the OneDrive folder?`
          : `Acknowledging tells your professor this is submitted${isGroup ? ' for every group member' : ''}. It cannot be undone.`}
      </p>
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {step === 1 ? (
          <>
            <Button variant="ghost" onClick={onClose}>Not yet</Button>
            <Button loading={busy} onClick={stepOne}>Yes, I have submitted</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" disabled={busy} onClick={back}>Undo submission</Button>
            <Button variant="success" loading={busy} onClick={stepTwo}>Acknowledge</Button>
          </>
        )}
      </div>
    </Modal>
  );
}

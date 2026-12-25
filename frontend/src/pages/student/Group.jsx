import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Button, Empty, ErrorNote, Field, Modal, PageHeader, PageLoader, ProgressBar, useToast } from '../../components/ui';

export default function StudentGroup() {
  const { user } = useAuth();
  const toast = useToast();
  const [group, setGroup] = useState(undefined);
  const [error, setError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => { api('/groups/mine').then((d) => setGroup(d.group)).catch((e) => setError(e.message)); }, []);

  if (error && group === undefined) return <ErrorNote>{error}</ErrorNote>;
  if (group === undefined) return <PageLoader />;
  if (!group) return <CreateGroup onCreated={(g) => { setGroup(g); toast('Group created'); }} />;

  const isOwner = group.ownerId === user.id;
  const act = async (fn, okMsg) => {
    setError('');
    try { const d = await fn(); if (okMsg) toast(okMsg); return d; } catch (e) { setError(e.message); toast(e.message, 'bad'); }
  };

  const remove = (m) => act(async () => {
    const d = await api(`/groups/${group.id}/members/${m.id}`, { method: 'DELETE' });
    setGroup(d.group);
    return d;
  }, m.id === user.id ? 'You left the group' : `${m.name} removed`);

  return (
    <>
      <PageHeader title={group.name} subtitle={`${group.members.length} member${group.members.length === 1 ? '' : 's'}${isOwner ? ' · You are the group leader' : ''}`}
        action={<Button variant="secondary" onClick={() => setConfirmLeave(true)}>Leave group</Button>} />

      <section className="card mb-6 p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Submission progress</h2>
          <p className="text-sm text-ink-soft"><b className="text-ink">{group.progress.confirmed}</b> of {group.progress.total} group assignments</p>
        </div>
        <ProgressBar value={group.progress.confirmed} total={group.progress.total} />
        {group.progress.pending > 0 && <p className="mt-2 text-xs text-warn">{group.progress.pending} awaiting the leader's acknowledgment</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card">
          <h2 className="border-b border-line px-5 py-4 text-lg font-semibold">Members</h2>
          <ul className="divide-y divide-line">
            {group.members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate font-medium">{m.name}{m.id === user.id && <span className="ml-2 text-xs text-ink-faint">You</span>}{m.id === group.ownerId && <span className="ml-2 rounded-full bg-signal-tint px-2 py-0.5 text-xs font-semibold text-signal">Leader</span>}</p>
                  <p className="truncate text-sm text-ink-soft">{m.studentId} · {m.email}</p>
                </div>
                {isOwner && m.id !== user.id && (
                  <button onClick={() => remove(m)} className="shrink-0 rounded px-2 py-1 text-sm font-medium text-bad hover:bg-bad-tint" aria-label={`Remove ${m.name}`}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {isOwner ? (
          <AddMember groupId={group.id} onAdded={(g) => { setGroup(g); toast('Member added'); }} />
        ) : (
          <Empty title="Only the leader adds members">Ask your group leader to add new teammates.</Empty>
        )}
      </div>

      <Modal open={confirmLeave} onClose={() => setConfirmLeave(false)} title="Leave group">
        <h2 className="text-xl font-bold">Leave {group.name}?</h2>
        <p className="mt-2 text-sm text-ink-soft">{group.members.length === 1 ? 'You are the only member, so the group will be deleted.' : isOwner ? 'Leadership passes to the member who joined next.' : 'You can be added back by the group leader.'}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmLeave(false)}>Stay</Button>
          <Button variant="danger" onClick={async () => { setConfirmLeave(false); await remove({ id: user.id, name: user.name }); setGroup(null); }}>Leave group</Button>
        </div>
      </Modal>
    </>
  );
}

function CreateGroup({ onCreated }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { onCreated((await api('/groups', { method: 'POST', body: { name } })).group); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="My group" subtitle="Create a group, then add teammates by email or student ID." />
      <form onSubmit={submit} className="card max-w-md space-y-4 p-5">
        <Field label="Group name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Byte Builders" required maxLength={80} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" loading={busy}>Create group</Button>
      </form>
    </>
  );
}

function AddMember({ groupId, onAdded }) {
  const [value, setValue] = useState('');
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef();

  useEffect(() => {
    clearTimeout(timer.current);
    if (value.trim().length < 2) { setResults([]); return; }
    timer.current = setTimeout(() => api(`/groups/search-students?q=${encodeURIComponent(value.trim())}`).then((d) => setResults(d.students)).catch(() => {}), 250);
    return () => clearTimeout(timer.current);
  }, [value]);

  const add = async (identifier) => {
    setBusy(true); setError('');
    try { onAdded((await api(`/groups/${groupId}/members`, { method: 'POST', body: { identifier } })).group); setValue(''); setResults([]); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <section className="card h-fit p-5">
      <h2 className="text-lg font-semibold">Add a member</h2>
      <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); add(value.trim()); }}>
        <Field label="Student email or ID" hint="Only students who are not in a group can be added.">
          <input className="input" value={value} onChange={(e) => setValue(e.target.value)} placeholder="student9@joineazy.com or STU009" autoComplete="off" />
        </Field>
        {results.length > 0 && (
          <ul className="divide-y divide-line rounded-md border border-line">
            {results.map((s) => (
              <li key={s.id}>
                <button type="button" disabled={busy} onClick={() => add(s.email)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-paper">
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.name}</span><span className="block truncate text-xs text-ink-soft">{s.studentId} · {s.email}</span></span>
                  <span className="text-sm font-semibold text-signal">Add</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" loading={busy} disabled={value.trim().length < 2}>Add member</Button>
      </form>
    </section>
  );
}

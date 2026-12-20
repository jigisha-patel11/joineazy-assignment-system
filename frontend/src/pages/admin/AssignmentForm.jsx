import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { toLocalInput } from '../../lib/format';
import { Button, ErrorNote, Field, PageHeader, PageLoader, useToast, cx } from '../../components/ui';

export default function AssignmentForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const toast = useToast();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({ title: '', description: '', dueDate: '', onedriveLink: '', assignToAll: true, groupIds: [] });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    api('/admin/groups').then((d) => setGroups(d.groups)).catch(() => {});
    if (editing) {
      api(`/assignments/${id}`).then(({ assignment: a }) => {
        setF({ title: a.title, description: a.description, dueDate: toLocalInput(a.dueDate), onedriveLink: a.onedriveLink, assignToAll: a.assignToAll, groupIds: a.groupIds || [] });
      }).catch((e) => setError(e.message)).finally(() => setLoading(false));
    }
  }, [id, editing]);

  const toggle = (gid) => setF((s) => ({ ...s, groupIds: s.groupIds.includes(gid) ? s.groupIds.filter((x) => x !== gid) : [...s.groupIds, gid] }));

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const body = { ...f, dueDate: new Date(f.dueDate).toISOString(), groupIds: f.assignToAll ? [] : f.groupIds };
      await api(editing ? `/assignments/${id}` : '/assignments', { method: editing ? 'PUT' : 'POST', body });
      toast(editing ? 'Assignment updated' : 'Assignment created');
      nav('/admin/assignments');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (loading) return <PageLoader />;

  return (
    <>
      <PageHeader title={editing ? 'Edit assignment' : 'New assignment'} />
      <form onSubmit={submit} className="card max-w-2xl space-y-5 p-5 sm:p-6">
        <Field label="Title"><input className="input" required value={f.title} onChange={set('title')} maxLength={200} /></Field>
        <Field label="Description"><textarea className="input min-h-28" value={f.description} onChange={set('description')} /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Due date and time"><input className="input" type="datetime-local" required value={f.dueDate} onChange={set('dueDate')} /></Field>
          <Field label="OneDrive submission link" hint="Students open this to upload their work."><input className="input" type="url" required placeholder="https://onedrive.live.com/..." value={f.onedriveLink} onChange={set('onedriveLink')} /></Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">Assign to</legend>
          <div className="grid grid-cols-2 gap-2">
            {[[true, 'All students'], [false, 'Specific groups']].map(([v, l]) => (
              <button key={l} type="button" aria-pressed={f.assignToAll === v} onClick={() => setF({ ...f, assignToAll: v })}
                className={cx('rounded-md border px-3 py-2.5 text-sm font-semibold', f.assignToAll === v ? 'border-signal bg-signal-tint text-signal' : 'border-line text-ink-soft hover:bg-paper')}>{l}</button>
            ))}
          </div>
          {!f.assignToAll && (
            <div className="mt-3 max-h-56 overflow-y-auto rounded-md border border-line">
              {groups.length === 0 ? <p className="p-3 text-sm text-ink-soft">No groups exist yet. Students need to create groups first.</p> : groups.map((g) => (
                <label key={g.id} className="flex cursor-pointer items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0 hover:bg-paper">
                  <input type="checkbox" className="h-4 w-4 accent-signal" checked={f.groupIds.includes(g.id)} onChange={() => toggle(g.id)} />
                  <span className="text-sm font-medium">{g.name}</span>
                  <span className="ml-auto text-xs text-ink-faint">{g.members.length} members</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <ErrorNote>{error}</ErrorNote>
        <div className="flex gap-2">
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Create assignment'}</Button>
          <Button type="button" variant="ghost" onClick={() => nav('/admin/assignments')}>Cancel</Button>
        </div>
      </form>
    </>
  );
}

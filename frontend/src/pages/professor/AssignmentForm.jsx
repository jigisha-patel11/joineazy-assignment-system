import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { toLocalInput } from '../../lib/format';
import { Button, ErrorNote, Field, PageHeader, PageLoader, useToast, cx } from '../../components/ui';

export default function AssignmentForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const toast = useToast();
  const [query] = useSearchParams();
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({ title: '', description: '', dueDate: '', onedriveLink: '', submissionType: 'individual', courseId: Number(query.get('course')) });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (editing) {
      api(`/assignments/${id}`).then(({ assignment: a }) => {
        setF({ title: a.title, description: a.description, dueDate: toLocalInput(a.dueDate), onedriveLink: a.onedriveLink, submissionType: a.submissionType, courseId: a.courseId });
      }).catch((e) => setError(e.message)).finally(() => setLoading(false));
    }
  }, [id, editing]);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const body = { ...f, dueDate: new Date(f.dueDate).toISOString() };
      await api(editing ? `/assignments/${id}` : '/assignments', { method: editing ? 'PUT' : 'POST', body });
      toast(editing ? 'Assignment updated' : 'Assignment created');
      nav(`/professor/courses/${f.courseId}`);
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
          <legend className="mb-2 text-sm font-medium">Submission type</legend>
          <div className="grid grid-cols-2 gap-2">
            {[['individual', 'Individual'], ['group', 'Group']].map(([v, l]) => (
              <button key={v} type="button" aria-pressed={f.submissionType === v} onClick={() => setF({ ...f, submissionType: v })}
                className={cx('rounded-md border px-3 py-2.5 text-sm font-semibold', f.submissionType === v ? 'border-signal bg-signal-tint text-signal' : 'border-line text-ink-soft hover:bg-paper')}>{l}</button>
            ))}
          </div>
        </fieldset>

        <ErrorNote>{error}</ErrorNote>
        <div className="flex gap-2">
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Create assignment'}</Button>
          <Button type="button" variant="ghost" onClick={() => nav(`/professor/courses/${f.courseId}`)}>Cancel</Button>
        </div>
      </form>
    </>
  );
}

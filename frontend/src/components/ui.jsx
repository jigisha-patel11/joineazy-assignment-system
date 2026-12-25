import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export const cx = (...c) => c.filter(Boolean).join(' ');

/* ---------- Toasts ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex w-[min(92vw,22rem)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('rounded-md px-4 py-3 text-sm font-medium text-white shadow-lg', t.tone === 'ok' ? 'bg-ok' : 'bg-bad')}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Buttons & fields ---------- */
const variants = {
  primary: 'bg-signal text-white hover:bg-signal-dark disabled:bg-signal/50',
  secondary: 'border border-line bg-white text-ink hover:bg-paper',
  danger: 'bg-bad text-white hover:bg-bad/90 disabled:bg-bad/50',
  ghost: 'text-ink-soft hover:bg-paper',
  success: 'bg-ok text-white hover:bg-ok/90 disabled:bg-ok/50',
};

export function Button({ variant = 'primary', loading, className, children, ...rest }) {
  return (
    <button
      {...rest}
      disabled={loading || rest.disabled}
      className={cx('inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed', variants[variant], className)}
    >
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-bad">{error}</span>}
    </label>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return <p role="alert" className="rounded-md bg-bad-tint px-3 py-2 text-sm text-bad">{children}</p>;
}

export function Spinner({ small }) {
  return (
    <svg className={cx('animate-spin', small ? 'h-4 w-4' : 'h-6 w-6 text-signal')} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export const PageLoader = () => <div className="flex justify-center py-24"><Spinner /></div>;

export function Empty({ title, children }) {
  return (
    <div className="card px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-sm text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ---------- Status ---------- */
const badge = {
  confirmed: ['Acknowledged', 'bg-ok-tint text-ok'],
  pending: ['Awaiting acknowledgment', 'bg-warn-tint text-warn'],
  none: ['Not submitted', 'bg-paper text-ink-soft'],
  overdue: ['Overdue', 'bg-bad-tint text-bad'],
};
export function StatusBadge({ status, overdue }) {
  const key = status === 'none' && overdue ? 'overdue' : status;
  const [label, tone] = badge[key] || badge.none;
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', tone)}>{label}</span>;
}

export function TypeBadge({ type }) {
  return <span className="inline-block rounded-full bg-signal-tint px-2.5 py-1 align-middle text-xs font-semibold text-signal">{type === 'group' ? 'Group' : 'Individual'}</span>;
}

export function Checkmark() {
  return (
    <svg className="check-pop h-6 w-6 shrink-0 text-ok" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
      <path className="check-draw" pathLength="1" d="M7 12.5l3.5 3.5L17 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* Plain progress bar with percentage */
export function ProgressBar({ value, total, label = true }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-ok transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      {label && <span className="w-10 text-right text-sm font-semibold tabular-nums">{pct}%</span>}
    </div>
  );
}

/* One segment per assignment: filled = submitted, striped = awaiting confirmation, empty = open */
export function SegmentStrip({ statuses }) {
  if (!statuses.length) return null;
  return (
    <div className="flex gap-1" aria-hidden="true">
      {statuses.map((s, i) => (
        <span key={i} className={cx('h-3 flex-1 rounded-sm', s === 'confirmed' ? 'bg-ok' : s === 'pending' ? 'pending-stripes' : 'bg-line')} />
      ))}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/50 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
        {children}
      </div>
    </div>
  );
}

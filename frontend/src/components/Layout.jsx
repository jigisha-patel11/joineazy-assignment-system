import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { cx } from './ui';

const studentNav = [
  { to: '/app', label: 'Assignments', end: true },
  { to: '/app/group', label: 'My group' },
];
const adminNav = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/assignments', label: 'Assignments' },
  { to: '/admin/groups', label: 'Groups' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = user.role === 'admin' ? adminNav : studentNav;
  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-line bg-white lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-3 lg:flex-col lg:items-stretch lg:gap-8 lg:px-5 lg:py-6 lg:h-full">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-signal text-white" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <span className="font-display text-lg font-bold">Joineazy</span>
          </div>
          <nav className="hidden flex-col gap-1 lg:flex lg:flex-1" aria-label="Main">
            {nav.map((n) => <SideLink key={n.to} {...n} />)}
          </nav>
          <div className="flex items-center gap-3 lg:flex-col lg:items-stretch lg:gap-2 lg:border-t lg:border-line lg:pt-4">
            <div className="text-right lg:text-left">
              <p className="max-w-[10rem] truncate text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-ink-soft">{user.role === 'admin' ? 'Professor' : `Student · ${user.studentId}`}</p>
            </div>
            <button onClick={logout} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-paper">Sign out</button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-line px-3 py-2 lg:hidden" aria-label="Main">
          {nav.map((n) => <SideLink key={n.to} {...n} />)}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
        <div className="mx-auto max-w-5xl"><Outlet /></div>
      </main>
    </div>
  );
}

function SideLink({ to, label, end }) {
  return (
    <NavLink to={to} end={end}
      className={({ isActive }) => cx('whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition-colors', isActive ? 'bg-signal-tint text-signal' : 'text-ink-soft hover:bg-paper')}>
      {label}
    </NavLink>
  );
}

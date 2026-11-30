import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { Sheet } from './Sheet';
import { useOnline } from '../lib/useOnline';
import { roleLabel } from '../lib/roles';
import { useStaff } from '../features/auth/StaffContext';

type Tab = { to: string; label: string; icon: IconName; end?: boolean };
const TABS: [Tab, Tab, Tab, Tab] = [
  { to: '/', label: 'Today', icon: 'home', end: true },
  { to: '/patients', label: 'Patients', icon: 'users' },
  { to: '/billing', label: 'Billing', icon: 'invoice' },
  { to: '/more', label: 'More', icon: 'more' },
];

// Quick actions without a screen yet show as "coming soon".
const QUICK_ACTIONS: { label: string; hint: string; icon: IconName; to?: string }[] = [
  { label: 'New patient', hint: 'Register someone at reception', icon: 'person', to: '/patients/new' },
  { label: 'Book appointment', hint: 'Phone, WhatsApp or walk-in', icon: 'clock' },
  { label: 'New invoice', hint: 'Bill a visit, cash or medical aid', icon: 'invoice', to: '/billing/new' },
  { label: 'Record payment', hint: 'Money received for an invoice', icon: 'cash', to: '/billing?filter=unpaid' },
  { label: 'Log expense', hint: 'Snap the slip', icon: 'camera', to: '/expenses/new' },
];

function TabLink({ to, label, icon, end }: Tab) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `nav-item${isActive ? ' is-active' : ''}`}>
      <Icon name={icon} />
      <span>{label}</span>
    </NavLink>
  );
}

export function AppShell() {
  const online = useOnline();
  const navigate = useNavigate();
  const staff = useStaff();
  const [quickOpen, setQuickOpen] = useState(false);
  const [first, second, third, fourth] = TABS;

  const newButton = (className: string) => (
    <button type="button" className={className} onClick={() => setQuickOpen(true)} aria-haspopup="dialog">
      <Icon name="plus" size={28} />
      <span className={className === 'nav-new' ? 'visually-hidden' : ''}>New</span>
    </button>
  );

  return (
    <div className="shell">
      <header className="topbar">
        <Logo />
        {staff ? (
          <span className="topbar-user">
            {staff.display_name}
            <span className="block small">{roleLabel(staff)}</span>
          </span>
        ) : null}
      </header>

      {!online ? (
        <div className="offline-banner" role="status">
          <Icon name="wifiOff" size={18} />
          You're offline. Changes can't be saved right now.
        </div>
      ) : null}

      <nav className="rail" aria-label="Main">
        {newButton('rail-new btn btn-primary')}
        {TABS.map((t) => (
          <TabLink key={t.to} {...t} />
        ))}
      </nav>

      <main className="content" id="main">
        <Outlet />
      </main>

      <nav className="bottomnav" aria-label="Main">
        <TabLink {...first} />
        <TabLink {...second} />
        {newButton('nav-new')}
        <TabLink {...third} />
        <TabLink {...fourth} />
      </nav>

      <Sheet open={quickOpen} onClose={() => setQuickOpen(false)} title="New">
        <ul className="action-list">
          {QUICK_ACTIONS.map((a) => (
            <li key={a.label}>
              <button type="button" className="action-row" disabled={!a.to}
                onClick={() => {
                  if (!a.to) return;
                  setQuickOpen(false);
                  navigate(a.to);
                }}>
                <span className="action-icon">
                  <Icon name={a.icon} />
                </span>
                <span>
                  <strong>{a.label}</strong>
                  <span className="muted small block">{a.to ? a.hint : 'Coming soon'}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}

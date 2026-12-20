import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  CircleHelp,
  Command,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { initials } from '../utils/format';

const navigation = [
  { label: 'Overview', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Endpoints', to: '/endpoints', icon: Radio },
  { label: 'Events', to: '/events', icon: Activity },
  { label: 'Deliveries', to: '/deliveries', icon: Send }
];

function currentSection(pathname) {
  if (pathname.startsWith('/endpoints')) return 'Endpoints';
  if (pathname.startsWith('/events')) return 'Events';
  if (pathname.startsWith('/deliveries')) return 'Deliveries';
  return 'Overview';
}

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, signOut } = useAuth();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  function handleLogout() {
    signOut();
    notify('You have been signed out.');
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-top">
          <Link to="/" className="brand brand-light" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark"><ShieldCheck size={22} strokeWidth={2.5} /></span>
            <span>hookguard</span>
          </Link>
          <span className="workspace-pill"><span /> WORKSPACE</span>
        </div>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={18} strokeWidth={1.9} />
              <span>{label}</span>
              {label === 'Deliveries' && <span className="nav-indicator" />}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="help-icon"><CircleHelp size={17} /></span>
            <div><strong>Need a hand?</strong><small>Explore your webhook flows</small></div>
          </div>
          <div className="sidebar-user">
            <div className="avatar">{initials(user?.name)}</div>
            <div className="sidebar-user-info">
              <strong>{user?.name}</strong>
              <small>{user?.email}</small>
            </div>
            <button type="button" className="sidebar-logout" aria-label="Sign out" onClick={handleLogout}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <main className="app-main">
        <header className="topbar">
          <div className="topbar-leading">
            <button
              type="button"
              className="mobile-menu-button"
              aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <span className="breadcrumb-divider">/</span>
              <strong>{currentSection(location.pathname)}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="environment-tag"><span /> LIVE DATA</div>
            <div className="topbar-avatar">{initials(user?.name)}</div>
            <ChevronDown className="topbar-chevron" size={15} />
          </div>
        </header>
        <div className="page-content"><Outlet /></div>
        <footer className="app-footer">
          <span><Command size={13} /> HookGuard</span>
          <span>Webhook operations dashboard</span>
        </footer>
      </main>
    </div>
  );
}

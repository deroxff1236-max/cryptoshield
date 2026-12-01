import { NAV_GROUPS, PROTECTED_VIEWS } from '../nav.js';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';

function initials(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'CS'
  );
}

export default function Sidebar({ view, open, onNavigate, onClose }) {
  const { user, logout } = useAuth();

  const go = (event, id) => {
    event.preventDefault();
    onNavigate(id);
  };

  return (
    <>
      <button
        type="button"
        className={`sidebar-scrim${open ? ' is-open' : ''}`}
        aria-label="Close navigation"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
      />
      <aside className={`sidebar${open ? ' is-open' : ''}`} aria-label="Section navigation">
        <div className="sidebar-head">
          <span className="sidebar-eyebrow">Navigation</span>
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close navigation">
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div className="sidebar-group" key={group.title}>
              <p className="sidebar-title">{group.title}</p>
              <ul className="sidebar-list">
                {group.items.map((item) => {
                  const active = view === item.id;
                  const locked = !user && PROTECTED_VIEWS.includes(item.id);
                  return (
                    <li key={item.id}>
                      <a
                        href={`#/${item.id}`}
                        className={`sidebar-link${active ? ' is-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={(event) => go(event, item.id)}
                      >
                        <Icon name={item.icon} size={18} />
                        <span>{item.label}</span>
                        {locked && <span className="sidebar-lock" aria-label="Sign in required">•</span>}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          {user ? (
            <>
              <div className="sidebar-user">
                <span className="avatar">{initials(user.name)}</span>
                <span className="sidebar-user-text">
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                </span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm sidebar-logout"
                onClick={async () => {
                  await logout();
                  onNavigate('login');
                }}
              >
                <Icon name="logout" size={16} />
                Sign out
              </button>
            </>
          ) : (
            <a href="#/login" className="btn btn--primary btn--sm sidebar-login" onClick={(event) => go(event, 'login')}>
              <Icon name="user" size={16} />
              Sign in / Register
            </a>
          )}
        </div>
      </aside>
    </>
  );
}

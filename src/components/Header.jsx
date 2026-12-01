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

export default function Header({ theme, menuOpen, onToggleTheme, onToggleMenu, onNavigate }) {
  const { user, logout } = useAuth();

  const go = (event, id) => {
    event.preventDefault();
    onNavigate(id);
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href="#/dashboard" onClick={(event) => go(event, 'dashboard')}>
          <span className="brand-mark">
            <Icon name="shield" size={22} />
          </span>
          <span className="brand-text">
            <span className="brand-name">CryptoShield</span>
            <span className="brand-tag">Protect Your Message. Understand Cryptography.</span>
          </span>
        </a>

        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>

          {user ? (
            <div className="header-account">
              <a
                href="#/account"
                className="account-chip"
                onClick={(event) => go(event, 'account')}
                title={`Signed in as ${user.email} — open your dashboard`}
              >
                <span className="avatar avatar--sm">{initials(user.name)}</span>
                <span className="account-name">{user.name}</span>
              </a>
              <button
                type="button"
                className="icon-btn"
                onClick={async () => {
                  await logout();
                  onNavigate('login');
                }}
                aria-label="Sign out"
                title="Sign out"
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          ) : (
            <a
              href="#/login"
              className="btn btn--primary btn--sm header-cta"
              onClick={(event) => go(event, 'login')}
            >
              <Icon name="user" size={16} />
              Sign in
            </a>
          )}

          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={onToggleMenu}
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            aria-controls="sidebar"
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}

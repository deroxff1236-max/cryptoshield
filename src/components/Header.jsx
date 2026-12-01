import { NAV_ITEMS } from '../nav.js';
import Icon from './Icon.jsx';

export default function Header({ view, theme, menuOpen, onToggleTheme, onToggleMenu, onNavigate }) {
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
            <span className="brand-tag">Cryptography Lab</span>
          </span>
        </a>

        <nav className="nav" aria-label="Main navigation">
          <ul className="nav-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#/${item.id}`}
                  className={`nav-link${view === item.id ? ' is-active' : ''}`}
                  aria-current={view === item.id ? 'page' : undefined}
                  onClick={(event) => go(event, item.id)}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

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
          <a
            href="#/encrypt"
            className="btn btn--primary btn--sm header-cta"
            onClick={(event) => go(event, 'encrypt')}
          >
            <Icon name="lock" size={16} />
            Encrypt
          </a>
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={onToggleMenu}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile navigation">
          <ul className="mobile-nav-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#/${item.id}`}
                  className={`mobile-nav-link${view === item.id ? ' is-active' : ''}`}
                  onClick={(event) => go(event, item.id)}
                >
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

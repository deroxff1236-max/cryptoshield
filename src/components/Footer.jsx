import Icon from './Icon.jsx';
import { NAV_ITEMS } from '../nav.js';

export default function Footer({ onNavigate }) {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <span className="brand-mark brand-mark--sm">
            <Icon name="shield" size={18} />
          </span>
          <div>
            <p className="footer-title">CryptoShield</p>
            <p className="footer-note">Protect Your Message. Understand Cryptography.</p>
          </div>
        </div>

        <nav className="footer-links" aria-label="Footer navigation">
          {NAV_ITEMS.filter((item) => ['learn', 'compare', 'faq', 'about', 'contact'].includes(item.id)).map(
            (item) => (
              <a
                key={item.id}
                href={`#/${item.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate(item.id);
                }}
              >
                {item.label}
              </a>
            ),
          )}
        </nav>

        <p className="footer-disclaimer">
          Educational project. Classical ciphers shown here are not secure, and CryptoShield has not been
          professionally security audited. All processing happens in your browser — nothing is uploaded.
        </p>
      </div>
    </footer>
  );
}

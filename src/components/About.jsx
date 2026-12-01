import Icon from './Icon.jsx';

const STACK = [
  { label: 'React + Vite', note: 'Component-based interface, fast production build' },
  { label: 'Web Crypto API', note: 'Native AES-256-GCM with authenticated encryption' },
  { label: 'Vanilla CSS', note: 'Glassmorphism, neon accents, responsive grid' },
  { label: 'localStorage', note: 'History, counters and theme — on this device only' },
];

const OUTCOMES = [
  'Explain the difference between plaintext, ciphertext and a cryptographic key.',
  'Implement and reverse a Caesar shift and a Vigenère keyword cipher.',
  'Use AES-256-GCM correctly with a random IV and a 256-bit key.',
  'Describe why key length and authenticated encryption matter.',
  'Demonstrate a full encrypt → decrypt round trip in front of an audience.',
];

export default function About({ onNavigate }) {
  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="code" size={14} /> About the project
        </span>
        <h1 className="page-title">About CryptoShield</h1>
        <p className="page-sub">
          A first-year Computer Science and Cybersecurity project: a working cryptography lab that runs
          entirely in the browser.
        </p>
      </div>

      <div className="work-grid">
        <section className="card glass">
          <h2 className="card-title">Why this project exists</h2>
          <p className="card-text">
            Cryptography is easier to understand when you can turn the dials yourself. Instead of reading about
            Caesar shifts or AES keys, CryptoShield lets you type a message, choose an algorithm, watch the
            transformation and then reverse it. Every output is computed by real code — nothing is
            pre-recorded.
          </p>
          <p className="card-text">
            The site is deliberately self-contained: no login, no database, no paid API. That keeps the focus on
            the algorithms and makes the privacy story simple — the browser is the whole system.
          </p>

          <h2 className="card-title card-title--spaced">How it works</h2>
          <ul className="learn-list">
            <li>
              <strong>Caesar:</strong> each A–Z letter is shifted by 1–25 positions, with case and punctuation
              preserved.
            </li>
            <li>
              <strong>Vigenère:</strong> a keyword repeats over the message and supplies a different shift per
              letter.
            </li>
            <li>
              <strong>AES-256-GCM:</strong> Web Crypto imports a 32-byte key, generates a random 12-byte IV and
              returns Base64 ciphertext with an authentication tag.
            </li>
            <li>
              <strong>History:</strong> localStorage keeps a short ciphertext preview, the algorithm, the
              direction and a timestamp — never a key.
            </li>
          </ul>
        </section>

        <div className="stack">
          <section className="card glass">
            <h2 className="card-title">
              <Icon name="layers" size={18} /> Tech stack
            </h2>
            <ul className="stack-list">
              {STACK.map((item) => (
                <li key={item.label}>
                  <span className="stack-label">{item.label}</span>
                  <span className="stack-note">{item.note}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card glass">
            <h2 className="card-title">
              <Icon name="book" size={18} /> Learning outcomes
            </h2>
            <ul className="learn-list">
              {OUTCOMES.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="notice notice--warn">
            <span className="notice-icon">
              <Icon name="warn" size={18} />
            </span>
            <div>
              <h3 className="notice-title">Honest limitations</h3>
              <p className="notice-text">
                CryptoShield has not been professionally security audited. It has no key storage, no password
                protection and no server-side safeguards. It is a demonstration, not a product for protecting
                real secrets.
              </p>
            </div>
          </section>
        </div>
      </div>

      <section className="card glass about-cta">
        <div>
          <h2 className="card-title">Ready to try it?</h2>
          <p className="card-text">Encrypt a message with AES-256-GCM, then break it with a wrong key.</p>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('encrypt')}>
            <Icon name="lock" size={16} /> Open the encryptor
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate('contact')}>
            <Icon name="mail" size={16} /> Send feedback
          </button>
        </div>
      </section>
    </div>
  );
}

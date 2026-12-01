import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';

const SECTIONS = [
  {
    title: 'What we store',
    items: [
      'Your name, email address and a salted scrypt hash of your password. The password itself is never stored.',
      'A random session token (stored hashed, sent as an httpOnly cookie) so you stay signed in for seven days.',
      'Encrypted files you upload, together with public metadata: file name, MIME type, category, original size, IV, salt, ciphertext checksum and timestamps.',
      'Activity log entries for your own account: action, short detail, IP address and time.',
      'Feedback messages you choose to send through the contact form.',
    ],
  },
  {
    title: 'What we never store',
    items: [
      'Plaintext files, or any decrypted copy of them.',
      'Your PASS KEY — it is typed only into your browser and is never sent to the server.',
      'Message plaintexts or keys from the cipher lab; those stay in your browser and, for history, in this browser’s localStorage.',
      'Advertising identifiers, third-party analytics or tracking pixels.',
    ],
  },
  {
    title: 'How encryption works here',
    items: [
      'Files are encrypted with AES-256-GCM in the browser before upload; the server receives ciphertext only.',
      'A fresh random 96-bit IV is generated for every file, and the 128-bit GCM tag detects tampering.',
      'Your PASS KEY accepts any characters as long as it is longer than 8 characters; it is stretched with PBKDF2-SHA256 (210 000 iterations) and a random 16-byte salt to derive the AES-256 key.',
      'On download the browser verifies the SHA-256 checksum of the stored ciphertext before decrypting.',
      'Because the PASS KEY never reaches the server, losing it means the file cannot be recovered — there is no reset or recovery process.',
    ],
  },
  {
    title: 'Who can see your data',
    items: [
      'Only you: file listings and downloads are scoped to your account and require a valid session.',
      'Other accounts cannot list, download or delete your files, and cross-origin requests are rejected.',
      'There is no sharing, no public link and no administrator view of your plaintext.',
    ],
  },
  {
    title: 'Retention and deletion',
    items: [
      'You can delete any file from the vault at any time; the ciphertext blob is removed immediately.',
      'Deleting a file also removes its metadata and keeps a single deletion entry in your activity log.',
      'Signing out destroys the server-side session record, so the cookie cannot be reused.',
      'To delete your account and all associated records, use the contact form and it will be removed.',
    ],
  },
  {
    title: 'Cookies',
    items: [
      'One cookie only: the session cookie, marked HttpOnly and SameSite=Lax (and Secure over HTTPS).',
      'No advertising, analytics or third-party cookies are set.',
      'Clearing cookies in your browser signs you out everywhere on that device.',
    ],
  },
  {
    title: 'Your choices',
    items: [
      'You can use the entire cipher lab, visualizer, demo and learning sections without an account.',
      'Theme preference, cipher history and message counters are stored locally in your browser and can be cleared from the dashboard.',
      'You may ask for a copy or deletion of your account data at any time through the contact form.',
    ],
  },
  {
    title: 'Security honesty',
    items: [
      'This is a student education project. It has not been professionally security audited.',
      'Do not upload documents you cannot afford to lose: losing the key means losing the file.',
      'Caesar and Vigenère are teaching ciphers only and are not secure for real-world protection.',
    ],
  },
];

export default function Privacy({ onNavigate }) {
  const { user } = useAuth();

  return (
    <div className="privacy-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Privacy &amp; data handling</p>
          <h1 className="section-title">Privacy Policy</h1>
          <p className="section-sub">
            A short, plain-language policy: what CryptoShield stores, what it never stores, and how your keys stay
            on your device.
          </p>
        </div>
      </header>

      <div className="privacy-grid">
        {SECTIONS.map((section) => (
          <section className="card glass" key={section.title}>
            <h2 className="card-title">{section.title}</h2>
            <ul className="privacy-list">
              {section.items.map((item) => (
                <li key={item}>
                  <Icon name="check" size={14} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="card glass privacy-cta">
        <div>
          <h2 className="card-title">Questions about your data?</h2>
          <p className="card-text">
            {user
              ? `You are signed in as ${user.email}. Ask about your data or request account deletion.`
              : 'Send a message through the contact page and describe what you need.'}
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onNavigate('contact')}>
            <Icon name="mail" size={16} />
            Contact
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('logs')}>
            <Icon name="list" size={16} />
            View my activity
          </button>
        </div>
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { formatBytes } from '../lib/filecrypto.js';

export default function VaultSummary({ onNavigate }) {
  const { user, ready } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setStats(null);
      return undefined;
    }
    let live = true;
    api
      .stats()
      .then((data) => {
        if (live) setStats(data.stats);
      })
      .catch((err) => {
        if (live) setError(err.message || 'Could not load vault statistics.');
      });
    return () => {
      live = false;
    };
  }, [user]);

  if (!ready) return null;

  if (!user) {
    return (
      <section className="card glass vault-cta">
        <div className="vault-cta-text">
          <h2 className="card-title">Unlock the encrypted file vault</h2>
          <p className="card-text">
            Create a free account to encrypt images, documents, audio and video in your browser, then store the
            ciphertext in your own cloud vault.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('login')}>
            <Icon name="user" size={16} />
            Sign in / Register
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate('encrypt')}>
            <Icon name="lock" size={16} />
            Try the cipher lab
          </button>
        </div>
      </section>
    );
  }

  const cards = [
    { label: 'Encrypted files', value: stats ? stats.files : '—', icon: 'folder' },
    { label: 'Ciphertext stored', value: stats ? formatBytes(stats.cipherBytes) : '—', icon: 'layers' },
    { label: 'Files encrypted', value: stats ? (stats.encryptedFiles ?? stats.uploads) : '—', icon: 'upload' },
    { label: 'Files decrypted', value: stats ? (stats.decryptedFiles ?? stats.decryptions) : '—', icon: 'unlock' },
  ];

  return (
    <section className="vault-summary" aria-label="Your vault">
      <div className="vault-summary-head">
        <div>
          <h2 className="card-title">Your encrypted vault</h2>
          <p className="card-sub">
            Signed in as {user.email}. Keys and plaintext never leave this device.
          </p>
        </div>
        <div className="vault-summary-actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onNavigate('encrypt-file')}>
            <Icon name="folder" size={16} />
            Encrypt a file
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('history')}>
            <Icon name="list" size={16} />
            History
          </button>
        </div>
      </div>

      <div className="vault-summary-grid">
        {cards.map((card) => (
          <div className="vault-mini" key={card.label}>
            <span className="vault-mini-icon">
              <Icon name={card.icon} size={18} />
            </span>
            <span className="vault-mini-value">{card.value}</span>
            <span className="vault-mini-label">{card.label}</span>
          </div>
        ))}
      </div>

      {error && <p className="field-error">{error}</p>}
    </section>
  );
}

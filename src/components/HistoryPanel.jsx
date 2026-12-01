import Icon from './Icon.jsx';
import { formatTimestamp } from '../lib/storage.js';
import { ALGORITHMS } from '../lib/ciphers.js';

export default function HistoryPanel({ history, onClearHistory, compact = false }) {
  const entries = compact ? history.slice(0, 5) : history;

  return (
    <section className="card glass history-card" aria-labelledby="history-title">
      <div className="card-head">
        <div>
          <h2 id="history-title" className="card-title">
            <Icon name="history" size={18} /> Encryption history
          </h2>
          <p className="card-sub">
            Stored only in this browser. Short ciphertext previews — never your key or plaintext.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={onClearHistory}
          disabled={history.length === 0}
        >
          <Icon name="trash" size={15} />
          Clear history
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="empty-state">
          <Icon name="history" size={26} />
          <p>No activity yet. Encrypt or decrypt a message and it will appear here.</p>
        </div>
      ) : (
        <ul className="history-list">
          {entries.map((entry) => {
            const algorithm = ALGORITHMS[entry.algorithm] ?? {
              name: entry.algorithm,
              kind: 'Cipher',
            };
            return (
              <li key={entry.id} className="history-item">
                <span
                  className={`history-dot history-dot--${entry.mode === 'decrypted' ? 'in' : 'out'}`}
                  aria-hidden="true"
                >
                  <Icon name={entry.mode === 'decrypted' ? 'unlock' : 'lock'} size={14} />
                </span>
                <div className="history-body">
                  <div className="history-meta">
                    <span className="history-algo">{algorithm.name}</span>
                    <span className={`badge badge--${entry.mode === 'decrypted' ? 'info' : 'ok'}`}>
                      {entry.mode === 'decrypted' ? 'Decrypted' : 'Encrypted'}
                    </span>
                    <span className="history-time">{formatTimestamp(entry.at)}</span>
                  </div>
                  <p className="history-preview mono">{entry.preview || '—'}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

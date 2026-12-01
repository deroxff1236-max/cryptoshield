import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

const ACTION_META = {
  register: { label: 'Account created', icon: 'user', tone: 'green' },
  login: { label: 'Signed in', icon: 'unlock', tone: 'cyan' },
  logout: { label: 'Signed out', icon: 'logout', tone: 'muted' },
  encrypt: { label: 'Encrypted', icon: 'lock', tone: 'blue' },
  upload: { label: 'File uploaded', icon: 'upload', tone: 'green' },
  download: { label: 'Encrypted file downloaded', icon: 'download', tone: 'cyan' },
  decrypt: { label: 'File decrypted', icon: 'unlock', tone: 'violet' },
  delete: { label: 'File deleted', icon: 'trash', tone: 'danger' },
  feedback: { label: 'Feedback sent', icon: 'mail', tone: 'muted' },
};

export default function Logs({ onNavigate }) {
  const { user, ready } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await api.logs();
      setLogs(data.logs ?? []);
    } catch (err) {
      setError(err.message || 'Could not load activity logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    load();
  }, [ready, user, load]);

  const actions = useMemo(() => ['all', ...new Set(logs.map((entry) => entry.action))], [logs]);
  const visible = useMemo(
    () => (filter === 'all' ? logs : logs.filter((entry) => entry.action === filter)),
    [logs, filter],
  );

  if (!ready) {
    return (
      <section className="card glass">
        <p className="muted">Checking your session…</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="card glass vault-cta">
        <div className="vault-cta-text">
          <h1 className="section-title">Sign in to see your activity</h1>
          <p className="section-sub">
            Activity logs record sign-ins, uploads, decryptions and deletions for your own account only.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('login')}>
            <Icon name="user" size={16} />
            Sign in / Register
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="logs-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Account activity</p>
          <h1 className="section-title">Activity logs</h1>
          <p className="section-sub">
            Every security-relevant event on your account, newest first. Details never include file keys,
            passphrases or plaintext.
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={load} disabled={loading}>
          <Icon name="refresh" size={16} />
          Refresh
        </button>
      </header>

      <div className="logs-toolbar">
        {actions.map((action) => (
          <button
            key={action}
            type="button"
            className={`chip${filter === action ? ' is-active' : ''}`}
            onClick={() => setFilter(action)}
          >
            {action === 'all' ? 'All events' : ACTION_META[action]?.label ?? action}
          </button>
        ))}
      </div>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="muted">Loading activity…</p>
      ) : visible.length === 0 ? (
        <div className="card glass empty-state">
          <Icon name="list" size={26} />
          <p>No events recorded yet. Upload an encrypted file and it will appear here.</p>
        </div>
      ) : (
        <section className="card glass log-card">
          <ul className="log-list">
            {visible.map((entry) => {
              const meta = ACTION_META[entry.action] ?? {
                label: entry.action,
                icon: 'info',
                tone: 'muted',
              };
              return (
                <li className="log-row" key={entry.id}>
                  <span className={`log-icon log-icon--${meta.tone}`}>
                    <Icon name={meta.icon} size={16} />
                  </span>
                  <div className="log-main">
                    <p className="log-title">{meta.label}</p>
                    <p className="log-detail">{entry.detail || '—'}</p>
                  </div>
                  <div className="log-meta">
                    <time dateTime={entry.createdAt}>
                      {DATE_FORMAT.format(new Date(entry.createdAt))}
                    </time>
                    <span className="mono small">{entry.ip}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="vault-footnote">
        <Icon name="info" size={16} />
        Logs are stored with your account so you can audit your own vault. The most recent 150 events are shown.
      </p>
    </div>
  );
}

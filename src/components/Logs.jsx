import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { clearLogs, fetchLogs } from '../lib/cloud.js';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

const ACTION_META = {
  register: { label: 'Account created', icon: 'user', tone: 'green' },
  login: { label: 'Signed in', icon: 'unlock', tone: 'cyan' },
  logout: { label: 'Signed out', icon: 'logout', tone: 'muted' },
  encrypt: { label: 'Message encrypted', icon: 'lock', tone: 'blue' },
  decrypt: { label: 'Message decrypted', icon: 'unlock', tone: 'violet' },
  upload: { label: 'File encrypted', icon: 'upload', tone: 'green' },
  download: { label: 'File downloaded', icon: 'download', tone: 'cyan' },
  delete: { label: 'File deleted', icon: 'trash', tone: 'danger' },
  feedback: { label: 'Feedback sent', icon: 'mail', tone: 'muted' },
  password_reset: { label: 'Password reset requested', icon: 'key', tone: 'warn' },
  password_change: { label: 'Password changed', icon: 'key', tone: 'green' },
  profile: { label: 'Profile updated', icon: 'user', tone: 'muted' },
  settings: { label: 'Settings updated', icon: 'info', tone: 'muted' },
};

/** Normalises a Supabase row or a local API row into one shape. */
function normalize(entry, index) {
  return {
    id: entry.id ?? `entry-${index}`,
    action: entry.action || 'settings',
    detail: entry.detail || '',
    severity: entry.severity || 'info',
    createdAt: entry.created_at || entry.createdAt || new Date().toISOString(),
    meta: entry.ip || entry.context?.mode || '',
  };
}

export default function Logs({ onNavigate }) {
  const { user, ready, isSupabase } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      if (isSupabase && user?.id) {
        const rows = await fetchLogs(user.id);
        setLogs(rows.map(normalize));
      } else {
        const data = await api.logs();
        setLogs((data.logs ?? []).map(normalize));
      }
    } catch (err) {
      setError(err.message || 'Could not load activity logs.');
    } finally {
      setLoading(false);
    }
  }, [isSupabase, user]);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    load();
  }, [ready, user, load]);

  async function handleClear() {
    if (!user?.id) return;
    setClearing(true);
    setError('');
    try {
      await clearLogs(user.id);
      setLogs([]);
    } catch (err) {
      setError(err.message || 'Could not clear your activity logs.');
    } finally {
      setClearing(false);
    }
  }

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
            Activity logs record sign-ins, encryptions, uploads, decryptions and deletions for your own account
            only.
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
            Every security-relevant event on your account with its exact date and time, newest first. Details
            never include your PASS KEY, password or plaintext.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={load} disabled={loading}>
            <Icon name="refresh" size={16} />
            Refresh
          </button>
          {isSupabase && (
            <button
              type="button"
              className="btn btn--ghost btn--sm danger"
              onClick={handleClear}
              disabled={clearing || logs.length === 0}
            >
              <Icon name="trash" size={16} />
              {clearing ? 'Clearing…' : 'Clear logs'}
            </button>
          )}
        </div>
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
          <p>No events recorded yet. Encrypt a message or upload an encrypted file and it will appear here.</p>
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
                    <p className="log-title">
                      {meta.label}
                      {entry.severity === 'warning' && <span className="log-flag"> · warning</span>}
                    </p>
                    <p className="log-detail">{entry.detail || '—'}</p>
                  </div>
                  <div className="log-meta">
                    <time dateTime={entry.createdAt}>{DATE_FORMAT.format(new Date(entry.createdAt))}</time>
                    <span className="mono small">{entry.meta}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="vault-footnote">
        <Icon name="info" size={16} />
        {isSupabase
          ? 'Logs are stored in your Supabase account with row-level security, so only you can read them. The most recent 150 events are shown.'
          : 'Logs are stored with your local account on this server. Connect Supabase to keep them in your own database account.'}
      </p>
    </div>
  );
}

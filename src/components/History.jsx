import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { KIND_LABELS, formatBytes } from '../lib/filecrypto.js';
import CloudHistory from './CloudHistory.jsx';
import SavedMessages from './SavedMessages.jsx';
import { clearHistory, deleteHistoryEntry, fetchHistory } from '../lib/cloud.js';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

const ACTION_META = {
  encrypted: { label: 'Encrypted', icon: 'lock', tone: 'blue' },
  decrypted: { label: 'Decrypted', icon: 'unlock', tone: 'violet' },
};

function when(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMAT.format(date);
}

export default function History({ onNavigate }) {
  const { user, ready, isSupabase } = useAuth();
  const [entries, setEntries] = useState([]);
  const [counts, setCounts] = useState({ encrypted: 0, decrypted: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [clearing, setClearing] = useState(false);
  const [cloud, setCloud] = useState([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudBusy, setCloudBusy] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await api.history();
      setEntries(data.history ?? []);
      setCounts({ encrypted: data.counts?.encrypted ?? 0, decrypted: data.counts?.decrypted ?? 0 });
    } catch (err) {
      setError(err.message || 'Could not load your file history.');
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

  async function handleClear() {
    setClearing(true);
    setError('');
    try {
      await api.clearHistory();
      setEntries([]);
      setCounts({ encrypted: 0, decrypted: 0 });
    } catch (err) {
      setError(err.message || 'Could not clear your history.');
    } finally {
      setClearing(false);
    }
  }

  // Cloud history: metadata rows stored in Supabase under row-level security.
  const loadCloud = useCallback(async () => {
    if (!isSupabase || !user?.id) return;
    setCloudLoading(true);
    setCloudError('');
    try {
      setCloud(await fetchHistory(user.id));
    } catch (err) {
      setCloudError(err.message || 'Could not load your cloud history.');
    } finally {
      setCloudLoading(false);
    }
  }, [isSupabase, user]);

  useEffect(() => {
    if (ready && user && isSupabase) loadCloud();
  }, [ready, user, isSupabase, loadCloud]);

  async function handleCloudDelete(id) {
    setCloudBusy(id);
    setCloudError('');
    try {
      await deleteHistoryEntry(id);
      setCloud((prev) => prev.filter((entry) => entry.id !== id));
    } catch (err) {
      setCloudError(err.message || 'Could not delete that record.');
    } finally {
      setCloudBusy(null);
    }
  }

  async function handleCloudClear() {
    if (!user?.id) return;
    setCloudBusy('all');
    setCloudError('');
    try {
      await clearHistory(user.id);
      setCloud([]);
    } catch (err) {
      setCloudError(err.message || 'Could not clear your cloud history.');
    } finally {
      setCloudBusy(null);
    }
  }

  const visible = useMemo(
    () => (filter === 'all' ? entries : entries.filter((entry) => entry.action === filter)),
    [entries, filter],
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
          <h1 className="section-title">Sign in to see your file history</h1>
          <p className="section-sub">
            History lists every file you encrypted or decrypted, for your account only. Keys and plaintext are
            never recorded.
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
          <p className="eyebrow">Section 3 · History</p>
          <h1 className="section-title">Encrypted &amp; decrypted files</h1>
          <p className="section-sub">
            Every file you encrypted into cloud storage and every file you decrypted back out, newest first.
            {counts.encrypted + counts.decrypted > 0 && (
              <>
                {' '}
                {counts.encrypted} encrypted · {counts.decrypted} decrypted.
              </>
            )}
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={load} disabled={loading}>
            <Icon name="refresh" size={16} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm danger"
            onClick={handleClear}
            disabled={clearing || entries.length === 0}
          >
            <Icon name="trash" size={16} />
            {clearing ? 'Clearing…' : 'Clear history'}
          </button>
        </div>
      </header>

      <div className="logs-toolbar">
        {['all', 'encrypted', 'decrypted'].map((value) => (
          <button
            key={value}
            type="button"
            className={`chip${filter === value ? ' is-active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {value === 'all' ? 'All files' : ACTION_META[value].label}
          </button>
        ))}
      </div>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="muted">Loading history…</p>
      ) : visible.length === 0 ? (
        <div className="card glass empty-state">
          <Icon name="list" size={26} />
          <p>No files in history yet. Encrypt a file and it will appear here.</p>
        </div>
      ) : (
        <section className="card glass log-card">
          <ul className="log-list">
            {visible.map((entry) => {
              const meta = ACTION_META[entry.action] ?? { label: entry.action, icon: 'info', tone: 'muted' };
              return (
                <li className="log-row" key={entry.id}>
                  <span className={`log-icon log-icon--${meta.tone}`}>
                    <Icon name={meta.icon} size={16} />
                  </span>
                  <div className="log-main">
                    <p className="log-title">
                      {meta.label} · {entry.fileName}
                    </p>
                    <p className="log-detail">
                      {KIND_LABELS[entry.kind] ?? 'File'} · {formatBytes(entry.size)} plaintext ·{' '}
                      {formatBytes(entry.cipherSize)} ciphertext · PASS KEY
                    </p>
                  </div>
                  <div className="log-meta">
                    <time dateTime={entry.createdAt}>{when(entry.createdAt)}</time>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="cloud-panel">
        <div className="cloud-head">
          <div>
            <h2 className="card-title">Cloud encryption history</h2>
            <p className="cloud-sub">
              Operations saved to your account: algorithm, operation type and optional ciphertext only. Your
              messages, PASS KEY and password are never stored.
            </p>
          </div>
          {isSupabase && (
            <div className="cloud-actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={loadCloud} disabled={cloudLoading}>
                <Icon name="refresh" size={16} />
                Refresh
              </button>
            </div>
          )}
        </div>
        <CloudHistory
          entries={cloud}
          loading={cloudLoading}
          error={cloudError}
          busyId={cloudBusy}
          onDelete={isSupabase ? handleCloudDelete : undefined}
          onClear={isSupabase ? handleCloudClear : undefined}
          emptyText={
            isSupabase
              ? 'No cloud operations yet. Encrypt or decrypt a message while signed in to record one.'
              : 'Cloud history needs a Supabase connection. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings → Environment variables, then run supabase/schema.sql.'
          }
        />
      </section>

      <SavedMessages />

      <p className="vault-footnote">
        <Icon name="info" size={16} />
        History stores file names, sizes and timestamps only — never your PASS KEY or any plaintext.
      </p>
    </div>
  );
}

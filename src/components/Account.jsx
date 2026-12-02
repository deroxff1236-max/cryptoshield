/**
 * Signed-in user dashboard: operation totals, recent history, algorithm usage
 * and account information. All data is read from Supabase under row-level
 * security, so only the signed-in account's rows are ever returned.
 */
import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import CloudHistory, { formatWhen } from './CloudHistory.jsx';
import { useAuth } from '../lib/auth.jsx';
import { clearHistory, deleteHistoryEntry, fetchDashboard } from '../lib/cloud.js';

function Stat({ icon, label, value }) {
  return (
    <div className="cloud-stat">
      <span className="cloud-stat-icon">
        <Icon name={icon} size={16} />
      </span>
      <span className="cloud-stat-value">{value}</span>
      <span className="cloud-stat-label">{label}</span>
    </div>
  );
}

export default function Account({ onNavigate }) {
  const { user, ready, isSupabase, logout } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabase || !user?.id) return;
    setLoading(true);
    setError('');
    try {
      setData(await fetchDashboard(user.id));
    } catch (err) {
      setError(err.message || 'Could not load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [isSupabase, user]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function removeEntry(id) {
    setBusyId(id);
    setError('');
    try {
      await deleteHistoryEntry(id);
      await load();
    } catch (err) {
      setError(err.message || 'Could not delete that record.');
    } finally {
      setBusyId(null);
    }
  }

  async function clearAll() {
    if (!user?.id) return;
    setClearing(true);
    setError('');
    try {
      await clearHistory(user.id);
      await load();
    } catch (err) {
      setError(err.message || 'Could not clear your history.');
    } finally {
      setClearing(false);
    }
  }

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
          <h1 className="section-title">Sign in to open your dashboard</h1>
          <p className="section-sub">
            Your dashboard shows your encryption and decryption totals, recent history and algorithm usage. The
            encryption tools themselves stay free to use without an account.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate?.('login')}>
            <Icon name="user" size={16} />
            Sign in / Register
          </button>
        </div>
      </section>
    );
  }

  const activity = data?.activity ?? null;
  const encryptionCount = activity?.encryption_count ?? 0;
  const decryptionCount = activity?.decryption_count ?? 0;
  const total = encryptionCount + decryptionCount;
  const algorithms = data?.algorithms ?? [];
  const maxCount = algorithms.reduce((max, entry) => Math.max(max, entry.count), 0) || 1;
  const firstName = (user.name || user.email || 'there').split(/[\s@]/)[0];

  return (
    <div className="cloud-page">
      <section className="cloud-panel">
        <div className="cloud-head">
          <div>
            <p className="cloud-eyebrow">Account · Dashboard</p>
            <h1 className="cloud-title">Welcome back, {firstName}</h1>
            <p className="cloud-sub">
              {user.email} ·{' '}
              <span className={`cloud-badge ${isSupabase ? 'cloud-badge--ok' : 'cloud-badge--warn'}`}>
                <Icon name={isSupabase ? 'cloud' : 'info'} size={12} />
                {isSupabase ? 'Supabase account' : 'Local account'}
              </span>
            </p>
          </div>
          <div className="cloud-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate?.('encrypt')}>
              <Icon name="lock" size={16} />
              Encrypt a message
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate?.('history')}>
              <Icon name="history" size={16} />
              Full history
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={load} disabled={loading}>
              <Icon name="refresh" size={16} />
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && (
          <p className="cloud-error" role="alert">
            <Icon name="warn" size={16} />
            {error}
          </p>
        )}

        {!isSupabase && (
          <p className="cloud-note">
            <Icon name="info" size={16} />
            This account is stored by the app&apos;s own server, so cloud history, email confirmation and password
            reset emails are not active yet. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings →
            Environment variables and run supabase/schema.sql to enable them. Everything else keeps working.
          </p>
        )}

        <div className="cloud-stats">
          <Stat icon="lock" label="Encryptions" value={encryptionCount} />
          <Stat icon="unlock" label="Decryptions" value={decryptionCount} />
          <Stat icon="layers" label="Total operations" value={total} />
          <Stat icon="chart" label="Algorithms used" value={algorithms.length} />
        </div>

        <div className="cloud-panel cloud-panel--inner">
          <h2 className="card-title">Account information</h2>
          <dl className="cloud-kv">
            <div>
              <dt>Email</dt>
              <dd>{user.email || '—'}</dd>
            </div>
            <div>
              <dt>Display name</dt>
              <dd>{user.name || '—'}</dd>
            </div>
            <div>
              <dt>Sign-in method</dt>
              <dd>{isSupabase ? user.provider || 'email' : 'email (local session)'}</dd>
            </div>
            <div>
              <dt>Email status</dt>
              <dd>{isSupabase ? (user.emailConfirmed ? 'Confirmed' : 'Awaiting confirmation') : 'Not verified'}</dd>
            </div>
            <div>
              <dt>Member since</dt>
              <dd>{formatWhen(data?.profile?.created_at || user.createdAt)}</dd>
            </div>
            <div>
              <dt>Last sign-in</dt>
              <dd>{formatWhen(user.lastSignInAt)}</dd>
            </div>
            <div>
              <dt>User ID</dt>
              <dd className="cloud-mono">{user.id}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="cloud-panel">
        <div className="cloud-head">
          <div>
            <h2 className="card-title">Recent encryption history</h2>
            <p className="cloud-sub">
              Your latest operations, newest first. Only the algorithm, operation type and optional ciphertext are
              stored — never your message, PASS KEY or password.
            </p>
          </div>
          <div className="cloud-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate?.('history')}>
              <Icon name="history" size={16} />
              Full history
            </button>
          </div>
        </div>

        <CloudHistory
          entries={(data?.history ?? []).slice(0, 8)}
          loading={loading && !data}
          error={isSupabase ? '' : 'Cloud history needs a Supabase connection.'}
          busyId={busyId}
          onDelete={isSupabase ? removeEntry : undefined}
          onClear={isSupabase ? clearAll : undefined}
          emptyText={
            isSupabase
              ? 'No operations recorded yet. Encrypt a message while signed in and it will appear here.'
              : 'Cloud history is unavailable until Supabase is connected.'
          }
        />
        {clearing && <p className="cloud-muted">Deleting history…</p>}
      </section>

      <section className="cloud-panel">
        <h2 className="card-title">Selected encryption algorithms</h2>
        {algorithms.length === 0 ? (
          <p className="cloud-muted">
            Algorithm usage appears here once you encrypt or decrypt something while signed in.
          </p>
        ) : (
          <div className="cloud-algos">
            {algorithms.map((entry) => (
              <div className="cloud-algo" key={entry.algorithm}>
                <span className="cloud-algo-name">{entry.algorithm}</span>
                <span className="cloud-algo-count">
                  {entry.count} {entry.count === 1 ? 'operation' : 'operations'}
                </span>
                <span className="cloud-bar">
                  <span className="cloud-bar-fill" style={{ width: `${(entry.count / maxCount) * 100}%` }} />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="cloud-panel">
        <h2 className="card-title">Session</h2>
        <p className="cloud-sub">
          Signing out ends this session on this device. Your encrypted files stay in your vault and can be opened
          again with your PASS KEY.
        </p>
        <div className="cloud-actions" style={{ marginTop: '14px' }}>
          <button type="button" className="btn btn--ghost" onClick={() => logout()}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}

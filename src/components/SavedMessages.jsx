import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import {
  clearEncryptedMessages,
  deleteEncryptedMessage,
  fetchEncryptedMessages,
} from '../lib/cloud.js';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function when(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMAT.format(date);
}

function preview(text) {
  const value = String(text || '');
  return value.length > 96 ? `${value.slice(0, 96)}…` : value;
}

/**
 * Saved ciphertexts from the encrypted_messages table.
 *
 * Each row is the signed-in user's own ciphertext plus the algorithm and the
 * public AES-GCM IV. The plaintext message and the PASS KEY are never stored,
 * so a saved row can only be decrypted by the user who still holds the key.
 */
export default function SavedMessages() {
  const { user, ready, isSupabase } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [copied, setCopied] = useState(null);

  const load = useCallback(async () => {
    if (!isSupabase || !user?.id) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setRows(await fetchEncryptedMessages(user.id));
    } catch (err) {
      setError(err.message || 'Could not load your saved messages.');
    } finally {
      setLoading(false);
    }
  }, [isSupabase, user]);

  useEffect(() => {
    if (ready && user && isSupabase) load();
  }, [ready, user, isSupabase, load]);

  async function handleCopy(row) {
    const text = row.ciphertext || '';
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(row.id);
      setTimeout(() => setCopied((current) => (current === row.id ? null : current)), 1800);
    } catch {
      setError('Copy failed. Select the ciphertext and copy it manually.');
    }
  }

  async function handleDelete(id) {
    setBusy(id);
    setError('');
    try {
      await deleteEncryptedMessage(id);
      setRows((prev) => prev.filter((row) => row.id !== id));
    } catch (err) {
      setError(err.message || 'Could not delete that saved message.');
    } finally {
      setBusy(null);
    }
  }

  async function handleClear() {
    if (!user?.id) return;
    setBusy('all');
    setError('');
    try {
      await clearEncryptedMessages(user.id);
      setRows([]);
    } catch (err) {
      setError(err.message || 'Could not clear your saved messages.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="cloud-panel saved-panel">
      <div className="cloud-head">
        <div>
          <h2 className="card-title">Saved encrypted messages</h2>
          <p className="cloud-sub">
            Ciphertext you chose to keep in your account: algorithm, ciphertext and the public IV only. Your
            plaintext message and PASS KEY are never uploaded, so only you can decrypt these again.
          </p>
        </div>
        {isSupabase && (
          <div className="cloud-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={load} disabled={loading}>
              <Icon name="refresh" size={16} />
              Refresh
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm danger"
              onClick={handleClear}
              disabled={busy === 'all' || rows.length === 0}
            >
              <Icon name="trash" size={16} />
              {busy === 'all' ? 'Clearing…' : 'Clear all'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <p className="field-error" role="alert">
          <Icon name="warn" size={16} />
          {error}
        </p>
      )}

      {!isSupabase ? (
        <div className="card glass empty-state">
          <Icon name="info" size={26} />
          <p>
            Saving ciphertext needs your Supabase project. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in
            Settings → Environment variables, then run supabase/schema.sql.
          </p>
        </div>
      ) : loading ? (
        <p className="muted">Loading saved messages…</p>
      ) : rows.length === 0 ? (
        <div className="card glass empty-state">
          <Icon name="lock" size={26} />
          <p>No saved ciphertext yet. Encrypt a message and choose “Save ciphertext”.</p>
        </div>
      ) : (
        <section className="card glass log-card">
          <ul className="log-list">
            {rows.map((row) => (
              <li className="log-row" key={row.id}>
                <span className="log-icon log-icon--blue">
                  <Icon name="lock" size={16} />
                </span>
                <div className="log-main">
                  <p className="log-title">
                    {row.label || 'Saved ciphertext'} · {row.algorithm}
                  </p>
                  <p className="log-detail mono">{preview(row.ciphertext)}</p>
                  {row.iv && <p className="log-detail mono">IV: {row.iv}</p>}
                </div>
                <div className="log-meta">
                  <time dateTime={row.created_at}>{when(row.created_at)}</time>
                  <div className="saved-actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => handleCopy(row)}
                    >
                      <Icon name="copy" size={14} />
                      {copied === row.id ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm danger"
                      onClick={() => handleDelete(row.id)}
                      disabled={busy === row.id}
                    >
                      <Icon name="trash" size={14} />
                      {busy === row.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

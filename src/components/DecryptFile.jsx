import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import {
  KIND_LABELS,
  decryptFileBytes,
  downloadBytes,
  formatBytes,
  sha256Hex,
} from '../lib/filecrypto.js';

const KIND_ICON = {
  image: 'image',
  document: 'file',
  audio: 'music',
  video: 'video',
  archive: 'archive',
  other: 'file',
};

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function when(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMAT.format(date);
}

export default function DecryptFile({ onNavigate }) {
  const { user, ready } = useAuth();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [rowKeys, setRowKeys] = useState({});
  const [rowBusy, setRowBusy] = useState('');
  const [rowErrors, setRowErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [preview, setPreview] = useState(null);

  const refresh = useCallback(async () => {
    setListError('');
    try {
      const data = await api.listFiles();
      setFiles(data.files ?? []);
    } catch (error) {
      setListError(error.message || 'Could not load your cloud vault.');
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
    refresh();
  }, [ready, user, refresh]);

  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  async function handleDecrypt(file) {
    const secret = (rowKeys[file.id] ?? '').trim();
    setRowErrors((prev) => ({ ...prev, [file.id]: '' }));
    if (!secret) {
      setRowErrors((prev) => ({
        ...prev,
        [file.id]:
          file.keyMode === 'passphrase'
            ? 'Enter the passphrase used when this file was encrypted.'
            : 'Enter the 32-byte Base64 key for this file.',
      }));
      return;
    }

    setRowBusy(file.id);
    try {
      const { bytes, meta } = await api.downloadFile(file.id);
      const digest = await sha256Hex(bytes);
      if (digest !== file.sha256) {
        throw new Error('Stored ciphertext failed its integrity check.');
      }
      const plain = await decryptFileBytes(bytes, {
        mode: file.keyMode,
        secret,
        iv: meta.iv || file.iv,
        salt: meta.salt || file.salt,
      });
      downloadBytes(plain, file.name, file.type || 'application/octet-stream');
      if (file.kind === 'image') {
        setPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            name: file.name,
            url: URL.createObjectURL(new Blob([plain], { type: file.type || 'image/png' })),
          };
        });
      }
      api.addHistory({ fileId: file.id, action: 'decrypted' }).catch(() => {});
      setNotice({
        tone: 'ok',
        text: `${file.name} decrypted locally (${formatBytes(plain.byteLength)}) and saved to this device.`,
      });
      setRowKeys((prev) => ({ ...prev, [file.id]: '' }));
    } catch (error) {
      setRowErrors((prev) => ({
        ...prev,
        [file.id]: error.message || 'Decryption failed. Check the key and try again.',
      }));
    } finally {
      setRowBusy('');
    }
  }

  async function handleDownloadEncrypted(file) {
    setRowErrors((prev) => ({ ...prev, [file.id]: '' }));
    setRowBusy(file.id);
    try {
      const { bytes } = await api.downloadFile(file.id);
      downloadBytes(bytes, `${file.name}.enc`, 'application/octet-stream');
      setNotice({ tone: 'ok', text: `Encrypted copy of ${file.name} downloaded.` });
    } catch (error) {
      setRowErrors((prev) => ({ ...prev, [file.id]: error.message || 'Download failed.' }));
    } finally {
      setRowBusy('');
    }
  }

  async function handleDelete(file) {
    setRowBusy(file.id);
    try {
      await api.deleteFile(file.id);
      setFiles((prev) => prev.filter((item) => item.id !== file.id));
      setNotice({ tone: 'ok', text: `${file.name} and its ciphertext were deleted.` });
    } catch (error) {
      setRowErrors((prev) => ({ ...prev, [file.id]: error.message || 'Delete failed.' }));
    } finally {
      setRowBusy('');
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
          <h1 className="section-title">Sign in to decrypt files</h1>
          <p className="section-sub">
            Your cloud vault is private to your account. Sign in to fetch a stored ciphertext and decrypt it in
            this browser.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('login')}>
            <Icon name="user" size={16} />
            Sign in / Register
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate('encrypt-file')}>
            <Icon name="lock" size={16} />
            Encrypt a file
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="vault-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Section 2 · Decryption</p>
          <h1 className="section-title">Decrypt a file from cloud storage</h1>
          <p className="section-sub">
            Pick any ciphertext stored in your cloud vault, enter its key or passphrase, and the original file is
            rebuilt in this browser. Nothing is decrypted on the server.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={refresh} disabled={loading}>
            <Icon name="refresh" size={16} />
            Refresh
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('history')}>
            <Icon name="list" size={16} />
            History
          </button>
        </div>
      </header>

      {notice && (
        <p className={`notice notice--${notice.tone}`} role="status">
          <Icon name={notice.tone === 'ok' ? 'check' : 'warn'} size={16} />
          {notice.text}
        </p>
      )}

      <section className="card glass vault-list">
        <div className="vault-list-head">
          <h2 className="card-title">Cloud storage ({files.length})</h2>
          <span className="muted small">Ciphertext only — plaintext never reaches the server.</span>
        </div>

        {listError && (
          <p className="field-error" role="alert">
            {listError}
          </p>
        )}

        {loading ? (
          <p className="muted">Loading your cloud vault…</p>
        ) : files.length === 0 ? (
          <div className="empty-state">
            <Icon name="folder" size={26} />
            <p>No encrypted files stored yet. Use the Encrypt File section to add one.</p>
          </div>
        ) : (
          <ul className="file-list">
            {files.map((file) => (
              <li className="file-row" key={file.id}>
                <span className={`file-icon file-icon--${file.kind}`}>
                  <Icon name={KIND_ICON[file.kind] ?? 'file'} size={18} />
                </span>

                <div className="file-main">
                  <p className="file-name" title={file.name}>
                    {file.name}
                  </p>
                  <p className="file-meta">
                    <span className={`badge badge--${file.kind}`}>{KIND_LABELS[file.kind] ?? 'File'}</span>
                    <span>{formatBytes(file.size)}</span>
                    <span>{formatBytes(file.cipherSize)} stored</span>
                    <span>{when(file.createdAt)}</span>
                    <span>{file.keyMode === 'passphrase' ? 'passphrase' : 'key'}</span>
                  </p>
                </div>

                <div className="file-actions">
                  <input
                    id={`key-${file.id}`}
                    className="input input--sm mono"
                    type={file.keyMode === 'passphrase' ? 'password' : 'text'}
                    placeholder={file.keyMode === 'passphrase' ? 'Passphrase' : 'File key (Base64)'}
                    autoComplete="off"
                    spellCheck="false"
                    aria-label={`Key for ${file.name}`}
                    value={rowKeys[file.id] ?? ''}
                    onChange={(event) =>
                      setRowKeys((prev) => ({ ...prev, [file.id]: event.target.value }))
                    }
                  />
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => handleDecrypt(file)}
                    disabled={rowBusy === file.id}
                  >
                    <Icon name="unlock" size={14} />
                    {rowBusy === file.id ? 'Working…' : 'Decrypt'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => handleDownloadEncrypted(file)}
                    disabled={rowBusy === file.id}
                    title="Download the encrypted .enc file"
                  >
                    <Icon name="download" size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm danger"
                    onClick={() => handleDelete(file)}
                    disabled={rowBusy === file.id}
                    title="Delete file and ciphertext"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>

                {rowErrors[file.id] && (
                  <p className="field-error file-row-error" role="alert">
                    {rowErrors[file.id]}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {preview && (
        <section className="card glass">
          <h2 className="card-title">Decrypted preview · {preview.name}</h2>
          <img className="image-preview" src={preview.url} alt={`Decrypted preview of ${preview.name}`} />
          <p className="field-foot">Rendered from the bytes decrypted in this browser tab.</p>
        </section>
      )}

      <p className="vault-footnote">
        <Icon name="info" size={16} />
        Decrypted files are rebuilt in your browser and saved to your device. Each successful decryption is added
        to your History section.
      </p>
    </div>
  );
}

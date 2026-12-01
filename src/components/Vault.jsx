import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import {
  KIND_LABELS,
  MAX_FILE_BYTES,
  decryptFileBytes,
  detectKind,
  downloadBytes,
  encryptFileBytes,
  formatBytes,
  generateFileKey,
  isValidKey,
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

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function when(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMAT.format(date);
}

export default function Vault({ onNavigate }) {
  const { user, ready } = useAuth();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [selected, setSelected] = useState(null);
  const [keyMode, setKeyMode] = useState('key');
  const [fileKey, setFileKey] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [lastUpload, setLastUpload] = useState(null);
  const [rowKeys, setRowKeys] = useState({});
  const [rowBusy, setRowBusy] = useState('');
  const [rowErrors, setRowErrors] = useState({});
  const [preview, setPreview] = useState(null);
  const inputRef = useRef(null);

  const refresh = useCallback(async () => {
    setListError('');
    try {
      const data = await api.listFiles();
      setFiles(data.files ?? []);
    } catch (error) {
      setListError(error.message || 'Could not load your vault.');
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

  function pickFile(event) {
    const file = event.target.files?.[0] ?? null;
    setNotice(null);
    setSelected(file);
    if (file && file.size > MAX_FILE_BYTES) {
      setNotice({ tone: 'error', text: 'That file is larger than the 40 MB vault limit.' });
    }
  }

  function resetSelection() {
    setSelected(null);
    setFileKey('');
    setPassphrase('');
    if (inputRef.current) inputRef.current.value = '';
    setNotice(null);
  }

  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice({ tone: 'ok', text: `${label} copied to your clipboard.` });
    } catch {
      setNotice({ tone: 'error', text: 'Copy failed — select the text and copy it manually.' });
    }
  }

  async function handleEncryptUpload() {
    setNotice(null);
    if (!selected) {
      setNotice({ tone: 'error', text: 'Choose a file to encrypt first.' });
      return;
    }
    if (selected.size === 0) {
      setNotice({ tone: 'error', text: 'That file is empty, so there is nothing to encrypt.' });
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setNotice({ tone: 'error', text: 'That file is larger than the 40 MB vault limit.' });
      return;
    }
    const secret = keyMode === 'key' ? fileKey.trim() : passphrase;
    if (keyMode === 'key' && !isValidKey(secret)) {
      setNotice({ tone: 'error', text: 'Generate a file key (or paste your saved 32-byte key) first.' });
      return;
    }
    if (keyMode === 'passphrase' && secret.length < 8) {
      setNotice({ tone: 'error', text: 'Use a passphrase with at least 8 characters.' });
      return;
    }

    setBusy('upload');
    try {
      const plain = new Uint8Array(await selected.arrayBuffer());
      const { cipher, iv, salt } = await encryptFileBytes(plain, { mode: keyMode, secret });
      const cipherBytes = new Uint8Array(cipher);
      const sha256 = await sha256Hex(cipherBytes);
      const { file } = await api.uploadFile({
        bytes: cipher,
        name: selected.name,
        type: selected.type || 'application/octet-stream',
        kind: detectKind(selected),
        iv,
        salt,
        keyMode,
        sha256,
        originalSize: plain.byteLength,
      });
      setFiles((prev) => [file, ...prev]);
      setLastUpload({
        name: file.name,
        key: keyMode === 'key' ? secret : null,
        mode: keyMode,
        id: file.id,
        size: plain.byteLength,
        cipherSize: file.cipherSize,
      });
      setNotice({
        tone: 'ok',
        text: `${file.name} encrypted in this browser and uploaded as ciphertext.`,
      });
      resetSelection();
      setKeyMode('key');
    } catch (error) {
      setNotice({ tone: 'error', text: error.message || 'Encryption or upload failed.' });
    } finally {
      setBusy('');
    }
  }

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
      api.logEvent('decrypt', file.name).catch(() => {});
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
          <h1 className="section-title">Sign in to open your vault</h1>
          <p className="section-sub">
            The file vault needs an account so your encrypted files are private to you. Encryption still happens
            in your browser — the server only stores ciphertext.
          </p>
        </div>
        <div className="vault-cta-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('login')}>
            <Icon name="user" size={16} />
            Sign in / Register
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate('encrypt')}>
            <Icon name="lock" size={16} />
            Message ciphers
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="vault-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Encrypted file vault</p>
          <h1 className="section-title">Encrypt &amp; store any file</h1>
          <p className="section-sub">
            Images, documents, audio, video or archives — everything is encrypted with AES-256-GCM in this
            browser tab before it is uploaded. Your key never leaves the device.
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={refresh} disabled={loading}>
          <Icon name="refresh" size={16} />
          Refresh
        </button>
      </header>

      <div className="vault-grid">
        <section className="card glass">
          <h2 className="card-title">
            <span className="step-dot">1</span> Choose a file
          </h2>
          <label className="dropzone" htmlFor="vault-file-input">
            <Icon name="upload" size={26} />
            <strong>{selected ? selected.name : 'Tap to select a file'}</strong>
            <span className="muted">
              {selected
                ? `${KIND_LABELS[detectKind(selected)]} · ${formatBytes(selected.size)}`
                : 'Any type · up to 40 MB · never uploaded unencrypted'}
            </span>
            <input
              id="vault-file-input"
              ref={inputRef}
              type="file"
              className="sr-only"
              onChange={pickFile}
            />
          </label>
          {selected && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={resetSelection}>
              <Icon name="close" size={14} />
              Clear selection
            </button>
          )}
        </section>

        <section className="card glass">
          <h2 className="card-title">
            <span className="step-dot">2</span> Choose your key
          </h2>
          <div className="key-modes" role="group" aria-label="Key type">
            <button
              type="button"
              className={`key-mode${keyMode === 'key' ? ' is-active' : ''}`}
              onClick={() => setKeyMode('key')}
              aria-pressed={keyMode === 'key'}
            >
              Random key
            </button>
            <button
              type="button"
              className={`key-mode${keyMode === 'passphrase' ? ' is-active' : ''}`}
              onClick={() => setKeyMode('passphrase')}
              aria-pressed={keyMode === 'passphrase'}
            >
              Passphrase
            </button>
          </div>

          {keyMode === 'key' ? (
            <div className="field">
              <label className="label" htmlFor="vault-key">
                32-byte Base64 file key
              </label>
              <div className="key-row">
                <input
                  id="vault-key"
                  className="input mono"
                  type="text"
                  spellCheck="false"
                  autoComplete="off"
                  placeholder="Generate or paste your key"
                  value={fileKey}
                  onChange={(event) => setFileKey(event.target.value)}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setFileKey(generateFileKey())}
                >
                  <Icon name="key" size={14} />
                  Generate
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => copy(fileKey, 'File key')}
                  disabled={!fileKey}
                  aria-label="Copy file key"
                >
                  <Icon name="copy" size={14} />
                </button>
              </div>
              <p className="field-foot">
                Save this key somewhere safe. Without it the file can never be decrypted — there is no reset.
              </p>
            </div>
          ) : (
            <div className="field">
              <label className="label" htmlFor="vault-passphrase">
                Passphrase (at least 8 characters)
              </label>
              <input
                id="vault-passphrase"
                className="input"
                type="password"
                autoComplete="new-password"
                placeholder="A phrase only you remember"
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
              />
              <p className="field-foot">
                Stretched with PBKDF2-SHA256 (210 000 iterations) plus a random 16-byte salt.
              </p>
            </div>
          )}
        </section>
      </div>

      <div className="vault-actions">
        <button
          type="button"
          id="vault-encrypt"
          className="btn btn--primary"
          onClick={handleEncryptUpload}
          disabled={busy === 'upload' || !selected}
        >
          <Icon name="lock" size={16} />
          {busy === 'upload' ? 'Encrypting & uploading…' : 'Encrypt & upload to vault'}
        </button>
        <span className="muted small">
          AES-256-GCM · fresh random IV per file · SHA-256 integrity check on download
        </span>
      </div>

      {notice && (
        <p className={`notice notice--${notice.tone}`} role="status">
          <Icon name={notice.tone === 'ok' ? 'check' : 'warn'} size={16} />
          {notice.text}
        </p>
      )}

      {lastUpload && (
        <section className="card glass key-reveal">
          <h2 className="card-title">Save this key now</h2>
          <p className="card-text">
            {lastUpload.name} is stored encrypted. This key is the only way to decrypt it and is never sent to
            the server.
          </p>
          {lastUpload.key ? (
            <div className="key-row">
              <code className="key-value" id="vault-last-key">
                {lastUpload.key}
              </code>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => copy(lastUpload.key, 'File key')}
              >
                <Icon name="copy" size={14} />
                Copy key
              </button>
            </div>
          ) : (
            <p className="card-text">
              <strong>Passphrase mode:</strong> keep the passphrase you chose — it is not stored anywhere.
            </p>
          )}
          <p className="field-foot">
            {formatBytes(lastUpload.size)} plaintext → {formatBytes(lastUpload.cipherSize)} ciphertext stored.
          </p>
        </section>
      )}

      <section className="card glass vault-list">
        <div className="vault-list-head">
          <h2 className="card-title">Your encrypted files ({files.length})</h2>
          <span className="muted small">Plaintext never reaches the server.</span>
        </div>

        {listError && (
          <p className="field-error" role="alert">
            {listError}
          </p>
        )}

        {loading ? (
          <p className="muted">Loading your vault…</p>
        ) : files.length === 0 ? (
          <div className="empty-state">
            <Icon name="folder" size={26} />
            <p>Your vault is empty. Encrypt a file above and it will appear here.</p>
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
        Decrypted files are rebuilt in your browser and saved to your device — plaintext is deliberately never
        uploaded, so a decrypted copy is never stored in the cloud.
      </p>
    </div>
  );
}

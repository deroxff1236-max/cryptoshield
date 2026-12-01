import { useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import {
  KIND_LABELS,
  MAX_FILE_BYTES,
  PASS_KEY_MIN_LENGTH,
  detectKind,
  encryptFileBytes,
  formatBytes,
  sha256Hex,
  validatePassKey,
} from '../lib/filecrypto.js';

export default function EncryptFile({ onNavigate }) {
  const { user, ready } = useAuth();
  const [selected, setSelected] = useState(null);
  const [passKey, setPassKey] = useState('');
  const [showPassKey, setShowPassKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [lastUpload, setLastUpload] = useState(null);
  const inputRef = useRef(null);

  function pickFile(event) {
    const file = event.target.files?.[0] ?? null;
    setNotice(null);
    setSelected(file);
    if (file && file.size > MAX_FILE_BYTES) {
      setNotice({ tone: 'error', text: 'That file is larger than the 40 MB cloud limit.' });
    }
  }

  function resetSelection() {
    setSelected(null);
    setPassKey('');
    if (inputRef.current) inputRef.current.value = '';
    setNotice(null);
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
      setNotice({ tone: 'error', text: 'That file is larger than the 40 MB cloud limit.' });
      return;
    }
    const problem = validatePassKey(passKey);
    if (problem) {
      setNotice({ tone: 'error', text: problem });
      return;
    }

    setBusy(true);
    try {
      const plain = new Uint8Array(await selected.arrayBuffer());
      const { cipher, iv, salt } = await encryptFileBytes(plain, { passKey });
      const sha256 = await sha256Hex(new Uint8Array(cipher));
      const { file } = await api.uploadFile({
        bytes: cipher,
        name: selected.name,
        type: selected.type || 'application/octet-stream',
        kind: detectKind(selected),
        iv,
        salt,
        keyMode: 'passkey',
        sha256,
        originalSize: plain.byteLength,
      });
      setLastUpload({
        name: file.name,
        id: file.id,
        size: plain.byteLength,
        cipherSize: file.cipherSize,
      });
      setNotice({
        tone: 'ok',
        text: `${file.name} encrypted in this browser and stored as ciphertext in cloud storage.`,
      });
      resetSelection();
    } catch (error) {
      setNotice({ tone: 'error', text: error.message || 'Encryption or upload failed.' });
    } finally {
      setBusy(false);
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
          <h1 className="section-title">Sign in to encrypt files</h1>
          <p className="section-sub">
            The cloud vault needs an account so your encrypted files are private to you. Encryption still happens
            in your browser — the server only ever stores ciphertext.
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
          <p className="eyebrow">Section 1 · Encryption</p>
          <h1 className="section-title">Encrypt a file &amp; store it in the cloud</h1>
          <p className="section-sub">
            Images, documents, audio, video or archives — each file is encrypted with AES-256-GCM in this browser
            tab, then only the ciphertext is uploaded to your cloud vault. Your PASS KEY never leaves the device.
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('history')}>
          <Icon name="list" size={16} />
          View history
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
            <input id="vault-file-input" ref={inputRef} type="file" className="sr-only" onChange={pickFile} />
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
            <span className="step-dot">2</span> Create your PASS KEY
          </h2>
          <div className="field">
            <label className="label" htmlFor="vault-pass-key">
              PASS KEY
            </label>
            <div className="key-row">
              <input
                id="vault-pass-key"
                className="input mono"
                type={showPassKey ? 'text' : 'password'}
                autoComplete="new-password"
                spellCheck="false"
                placeholder="Any letters, numbers or symbols"
                value={passKey}
                onChange={(event) => setPassKey(event.target.value)}
                aria-describedby="vault-pass-key-help"
              />
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setShowPassKey((prev) => !prev)}
                aria-pressed={showPassKey}
              >
                {showPassKey ? 'Hide' : 'Show'}
              </button>
            </div>
            <p className="field-foot" id="vault-pass-key-help">
              Any characters you like — letters, numbers, symbols or spaces — as long as it is at least 8
              characters. It is stretched with PBKDF2-SHA256 (210 000 iterations) and a random 16-byte salt, and it
              never leaves this device.
            </p>
            <p className="field-foot">
              {passKey.length} character{passKey.length === 1 ? '' : 's'} typed · at least 8 characters · remember
              it, because there is no reset.
            </p>
          </div>
        </section>
      </div>

      <div className="vault-actions">
        <button
          type="button"
          id="vault-encrypt"
          className="btn btn--primary"
          onClick={handleEncryptUpload}
          disabled={busy || !selected}
        >
          <Icon name="lock" size={16} />
          {busy ? 'Encrypting & uploading…' : 'Encrypt & upload to cloud'}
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
          <h2 className="card-title">Remember your PASS KEY</h2>
          <p className="card-text">
            {lastUpload.name} is stored encrypted in the cloud. It can only be opened again with the PASS KEY you
            typed — it was never sent to the server and is not stored anywhere.
          </p>
          <p className="field-foot">
            {formatBytes(lastUpload.size)} plaintext → {formatBytes(lastUpload.cipherSize)} ciphertext stored.
          </p>
          <div className="vault-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('decrypt-file')}>
              <Icon name="unlock" size={14} />
              Go to Decrypt File
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('history')}>
              <Icon name="list" size={14} />
              See it in history
            </button>
          </div>
        </section>
      )}

      <p className="vault-footnote">
        <Icon name="info" size={16} />
        Encrypted files are stored in your account&apos;s cloud vault. Decryption lives in its own section, so
        encrypting and decrypting are separate steps you can demonstrate one at a time.
      </p>
    </div>
  );
}

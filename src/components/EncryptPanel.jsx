import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import ResultBox from './ResultBox.jsx';
import {
  ALGORITHM_LIST,
  ALGORITHMS,
  caesarEncrypt,
  normalizeKeyword,
  vigenereEncrypt,
} from '../lib/ciphers.js';
import { aesEncrypt, generateKeyBase64 } from '../lib/aes.js';
import { useAuth } from '../lib/auth.jsx';
import { saveEncryptedMessage } from '../lib/cloud.js';

function buildDownloadText({ algorithm, ciphertext, iv, key, shift, keyword, message }) {
  const lines = [
    'CryptoShield — encrypted message',
    `Algorithm: ${ALGORITHMS[algorithm]?.name ?? algorithm}`,
    `Created: ${new Date().toISOString()}`,
  ];
  if (algorithm === 'caesar') lines.push(`Shift key: ${shift}`);
  if (algorithm === 'vigenere') lines.push(`Keyword: ${normalizeKeyword(keyword)}`);
  if (algorithm === 'aes') {
    lines.push(`IV (Base64): ${iv}`);
    lines.push('Secret key: NOT included in this file — keep it separately.');
  }
  lines.push(`Input length: ${message.length} characters`);
  lines.push('', `Ciphertext (${algorithm === 'aes' ? 'Base64' : 'classical ciphertext'}):`, ciphertext, '');
  lines.push('Without the correct key this message cannot be decrypted.');
  return lines.join('\n');
}

export default function EncryptPanel({ onActivity, onSendToDecrypt }) {
  const { user, isSupabase } = useAuth();
  const [algorithm, setAlgorithm] = useState('caesar');
  const [message, setMessage] = useState('');
  const [shift, setShift] = useState(3);
  const [keyword, setKeyword] = useState('SECRET');
  const [key, setKey] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState('idle');
  const [saveError, setSaveError] = useState('');
  const [saveLabel, setSaveLabel] = useState('');

  useEffect(() => {
    setResult(null);
    setError('');
    if (algorithm === 'aes') {
      setKey((current) => (current && current.length > 0 ? current : generateKeyBase64()));
    }
  }, [algorithm]);

  const livePreview = useMemo(() => {
    if (algorithm === 'aes' || message.trim() === '') return '';
    try {
      if (algorithm === 'caesar') return caesarEncrypt(message, shift);
      if (algorithm === 'vigenere') return vigenereEncrypt(message, keyword);
    } catch {
      return '';
    }
    return '';
  }, [algorithm, message, shift, keyword]);

  const handleGenerateKey = () => {
    setKey(generateKeyBase64());
    setError('');
    setResult(null);
  };

  const handleEncrypt = async (event) => {
    event.preventDefault();
    setError('');
    setSaveState('idle');
    setSaveError('');
    setBusy(true);
    try {
      if (message.trim() === '') {
        throw new Error('Enter a message to encrypt.');
      }

      if (algorithm === 'caesar') {
        const ciphertext = caesarEncrypt(message, shift);
        setResult({
          ciphertext,
          iv: null,
          shownKey: null,
          meta: [
            { label: 'Algorithm', value: 'Caesar Cipher' },
            { label: 'Shift key', value: `+${Number(shift)}` },
            { label: 'Output length', value: `${ciphertext.length} characters` },
          ],
        });
        onActivity({ algorithm, mode: 'encrypted', preview: ciphertext, length: ciphertext.length });
      } else if (algorithm === 'vigenere') {
        const ciphertext = vigenereEncrypt(message, keyword);
        setResult({
          ciphertext,
          iv: null,
          shownKey: null,
          meta: [
            { label: 'Algorithm', value: 'Vigenère Cipher' },
            { label: 'Keyword', value: normalizeKeyword(keyword) },
            { label: 'Output length', value: `${ciphertext.length} characters` },
          ],
        });
        onActivity({ algorithm, mode: 'encrypted', preview: ciphertext, length: ciphertext.length });
      } else {
        const { ciphertext, iv } = await aesEncrypt(message, key);
        setResult({
          ciphertext,
          iv,
          shownKey: key,
          meta: [
            { label: 'Algorithm', value: 'AES-256-GCM' },
            { label: 'IV (Base64, fresh)', value: iv },
            { label: 'Key size', value: '256 bits / 32 bytes' },
          ],
        });
        onActivity({ algorithm, mode: 'encrypted', preview: ciphertext, length: ciphertext.length });
      }
    } catch (err) {
      setResult(null);
      setError(err?.message || 'Encryption failed. Check your input and try again.');
    } finally {
      setBusy(false);
    }
  };

  // Saves the ciphertext (never the plaintext or the key) to the user's account.
  const handleSave = async () => {
    if (!result || !user?.id) return;
    setSaveState('saving');
    setSaveError('');
    try {
      await saveEncryptedMessage({
        userId: user.id,
        algorithm,
        ciphertext: result.ciphertext,
        iv: result.iv,
        label: saveLabel.trim(),
      });
      setSaveState('saved');
    } catch (err) {
      setSaveState('idle');
      setSaveError(err?.message || 'Could not save the ciphertext.');
    }
  };

  const current = ALGORITHMS[algorithm];

  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="lock" size={14} /> Encryption module
        </span>
        <h1 className="page-title">Encrypt a message</h1>
        <p className="page-sub">
          Choose an algorithm, enter your plaintext and key. Every ciphertext below is produced by real
          arithmetic in this browser — nothing is sent anywhere.
        </p>
      </div>

      <div className="tabs" role="tablist" aria-label="Encryption algorithm">
        {ALGORITHM_LIST.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={algorithm === item.id}
            className={`tab${algorithm === item.id ? ' is-active' : ''}`}
            onClick={() => setAlgorithm(item.id)}
          >
            <Icon name={item.id === 'aes' ? 'shield' : 'key'} size={16} />
            <span>
              {item.name}
              <small>{item.kind}</small>
            </span>
          </button>
        ))}
      </div>

      <div className="work-grid">
        <form className="card glass form-card" onSubmit={handleEncrypt}>
          <div className="card-head">
            <div>
              <h2 className="card-title">{current.name}</h2>
              <p className="card-sub">{current.tagline}</p>
            </div>
            <span className={`badge badge--${current.security === 'recommended' ? 'ok' : 'warn'}`}>
              {current.security === 'recommended' ? 'Recommended' : 'Educational'}
            </span>
          </div>

          <div className="field">
            <label className="label" htmlFor="encrypt-message">
              Plaintext message
            </label>
            <textarea
              id="encrypt-message"
              className="input textarea"
              rows={5}
              value={message}
              maxLength={5000}
              placeholder="Type the message you want to protect…"
              onChange={(event) => setMessage(event.target.value)}
            />
            <div className="field-foot">
              <span className="hint">{message.length} / 5000 characters</span>
              {message && (
                <button type="button" className="link-btn" onClick={() => setMessage('')}>
                  Clear text
                </button>
              )}
            </div>
          </div>

          {algorithm === 'caesar' && (
            <div className="field">
              <label className="label" htmlFor="encrypt-shift">
                Shift key (1–25)
              </label>
              <div className="range-row">
                <input
                  id="encrypt-shift"
                  className="range"
                  type="range"
                  min="1"
                  max="25"
                  step="1"
                  value={shift}
                  onChange={(event) => setShift(Number(event.target.value))}
                />
                <input
                  className="input input--num"
                  type="number"
                  min="1"
                  max="25"
                  value={shift}
                  aria-label="Shift value"
                  onChange={(event) => {
                    const raw = event.target.value;
                    setShift(raw === '' ? '' : Number(raw));
                  }}
                />
              </div>
              <p className="hint">
                Each letter moves {Number(shift) || 0} place{(Number(shift) || 0) === 1 ? '' : 's'} forward in
                the alphabet. A shift of 3 turns A into D.
              </p>
            </div>
          )}

          {algorithm === 'vigenere' && (
            <div className="field">
              <label className="label" htmlFor="encrypt-keyword">
                Secret keyword
              </label>
              <input
                id="encrypt-keyword"
                className="input"
                type="text"
                value={keyword}
                maxLength={64}
                placeholder="e.g. LEMON"
                autoComplete="off"
                spellCheck="false"
                onChange={(event) => setKeyword(event.target.value)}
              />
              <p className="hint">
                Only letters A–Z are used; the keyword repeats across the message and gives every letter a
                different shift.
              </p>
            </div>
          )}

          {algorithm === 'aes' && (
            <>
              <div className="field">
                <label className="label" htmlFor="encrypt-aes-key">
                  Secret key (Base64, 32 bytes)
                </label>
                <div className="key-row">
                  <input
                    id="encrypt-aes-key"
                    className="input mono"
                    type="text"
                    value={key}
                    spellCheck="false"
                    autoComplete="off"
                    onChange={(event) => setKey(event.target.value.trim())}
                  />
                  <button type="button" className="btn btn--soft btn--sm" onClick={handleGenerateKey}>
                    <Icon name="refresh" size={15} />
                    Generate
                  </button>
                </div>
                <p className="hint">
                  A fresh 256-bit key. Save it somewhere safe — without it the ciphertext cannot be recovered.
                </p>
              </div>
              <div className="notice notice--info notice--tight">
                <span className="notice-icon">
                  <Icon name="info" size={16} />
                </span>
                <p className="notice-text">
                  A new random IV is generated for every encryption, so the same message and key always
                  produce different ciphertext.
                </p>
              </div>
            </>
          )}

          {error && (
            <p className="field-error" role="alert">
              <Icon name="warn" size={16} />
              {error}
            </p>
          )}

          <div className="form-actions">
            <button type="submit" className="btn btn--primary" disabled={busy}>
              <Icon name="lock" size={17} />
              {busy ? 'Encrypting…' : 'Encrypt message'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setMessage('');
                setResult(null);
                setError('');
              }}
            >
              <Icon name="trash" size={16} />
              Clear
            </button>
          </div>

          {algorithm !== 'aes' && message.trim() !== '' && livePreview && (
            <div className="live-preview">
              <span className="live-label">Live preview</span>
              <p className="mono">{livePreview}</p>
            </div>
          )}
        </form>

        <div className="stack">
          <section className="card glass output-card" aria-live="polite">
            <div className="card-head">
              <div>
                <h2 className="card-title">
                  <Icon name="eye" size={18} /> Ciphertext
                </h2>
                <p className="card-sub">The protected, unreadable output.</p>
              </div>
            </div>

            {!result && !error && (
              <div className="empty-state">
                <Icon name="lock" size={26} />
                <p>Your encrypted message will appear here.</p>
              </div>
            )}

            {result && (
              <>
                <ResultBox
                  label={algorithm === 'aes' ? 'Ciphertext (Base64)' : 'Ciphertext'}
                  value={result.ciphertext}
                  tone="ok"
                  downloadName={`cryptoshield-${algorithm}-ciphertext.txt`}
                  downloadBody={buildDownloadText({
                    algorithm,
                    ciphertext: result.ciphertext,
                    iv: result.iv,
                    shift,
                    keyword,
                    message,
                  })}
                >
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() =>
                      onSendToDecrypt({
                        algorithm,
                        ciphertext: result.ciphertext,
                        iv: result.iv ?? '',
                        shift: Number(shift) || 3,
                        keyword,
                        key,
                      })
                    }
                  >
                    <Icon name="unlock" size={15} />
                    Send to decryptor
                  </button>
                </ResultBox>

                {result.iv && (
                  <ResultBox
                    label="Initialization vector (IV)"
                    value={result.iv}
                    tone="info"
                    hint="Public, not secret. Needed together with the key to decrypt."
                  />
                )}

                {result.shownKey && (
                  <ResultBox
                    label="Secret key — save it now"
                    value={result.shownKey}
                    tone="warn"
                    hint="Never stored in history. Lose it and the message is unrecoverable."
                  />
                )}

                <dl className="meta-grid">
                  {result.meta.map((item) => (
                    <div key={item.label} className="meta-item">
                      <dt>{item.label}</dt>
                      <dd className="mono">{item.value}</dd>
                    </div>
                  ))}
                </dl>

                {isSupabase && user ? (
                  <div className="save-row">
                    <input
                      className="input"
                      type="text"
                      value={saveLabel}
                      maxLength={60}
                      placeholder="Label (optional), e.g. Team update"
                      aria-label="Label for the saved ciphertext"
                      onChange={(event) => setSaveLabel(event.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={handleSave}
                      disabled={saveState === 'saving' || saveState === 'saved'}
                    >
                      <Icon name="shield" size={15} />
                      {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Save ciphertext'}
                    </button>
                  </div>
                ) : (
                  <p className="hint">
                    Sign in to keep this ciphertext in your account. Only the ciphertext, algorithm and public
                    IV are stored — never your message or PASS KEY.
                  </p>
                )}

                {saveError && (
                  <p className="field-error" role="alert">
                    <Icon name="warn" size={16} />
                    {saveError}
                  </p>
                )}
              </>
            )}
          </section>

          <section className="notice notice--warn">
            <span className="notice-icon">
              <Icon name="warn" size={18} />
            </span>
            <div>
              <h3 className="notice-title">Educational use</h3>
              <p className="notice-text">
                Caesar and Vigenère are classical ciphers and are easy to break. Only AES-256-GCM reflects
                modern practice, and even then this site has not been security audited.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import ResultBox from './ResultBox.jsx';
import { ALGORITHM_LIST, ALGORITHMS, caesarDecrypt, vigenereDecrypt } from '../lib/ciphers.js';
import { aesDecrypt } from '../lib/aes.js';

export default function DecryptPanel({ preset, onActivity, onNavigate }) {
  const [algorithm, setAlgorithm] = useState('caesar');
  const [ciphertext, setCiphertext] = useState('');
  const [shift, setShift] = useState(3);
  const [keyword, setKeyword] = useState('');
  const [key, setKey] = useState('');
  const [iv, setIv] = useState('');
  const [plaintext, setPlaintext] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadedPreset, setLoadedPreset] = useState(0);

  useEffect(() => {
    if (!preset) return;
    setAlgorithm(preset.algorithm ?? 'caesar');
    setCiphertext(preset.ciphertext ?? '');
    setShift(Number(preset.shift) || 3);
    setKeyword(preset.keyword ?? '');
    setKey(preset.key ?? '');
    setIv(preset.iv ?? '');
    setPlaintext('');
    setError('');
    setLoadedPreset((count) => count + 1);
  }, [preset]);

  const current = ALGORITHMS[algorithm];

  const resetOutput = () => {
    setPlaintext('');
    setError('');
  };

  const handleClear = () => {
    setCiphertext('');
    setKeyword('');
    setKey('');
    setIv('');
    setShift(3);
    setPlaintext('');
    setError('');
  };

  const handleDecrypt = async (event) => {
    event.preventDefault();
    setError('');
    setPlaintext('');
    setBusy(true);
    try {
      if (ciphertext.trim() === '') {
        throw new Error('Paste the ciphertext you want to decrypt.');
      }

      if (algorithm === 'caesar') {
        const output = caesarDecrypt(ciphertext, shift);
        setPlaintext(output);
        onActivity({ algorithm, mode: 'decrypted', preview: ciphertext, length: ciphertext.length });
      } else if (algorithm === 'vigenere') {
        const output = vigenereDecrypt(ciphertext, keyword);
        setPlaintext(output);
        onActivity({ algorithm, mode: 'decrypted', preview: ciphertext, length: ciphertext.length });
      } else {
        const output = await aesDecrypt(ciphertext, key, iv);
        setPlaintext(output);
        onActivity({ algorithm, mode: 'decrypted', preview: ciphertext, length: ciphertext.length });
      }
    } catch (err) {
      setError(err?.message || 'Decryption failed. Check the key, IV and ciphertext.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="unlock" size={14} /> Decryption module
        </span>
        <h1 className="page-title">Decrypt a message</h1>
        <p className="page-sub">
          Reverse any ciphertext produced here. Use the matching algorithm and the exact same key, shift or
          keyword.
        </p>
      </div>

      <div className="tabs" role="tablist" aria-label="Decryption algorithm">
        {ALGORITHM_LIST.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={algorithm === item.id}
            className={`tab${algorithm === item.id ? ' is-active' : ''}`}
            onClick={() => {
              setAlgorithm(item.id);
              resetOutput();
            }}
          >
            <Icon name={item.id === 'aes' ? 'shield' : 'key'} size={16} />
            <span>
              {item.name}
              <small>{item.kind}</small>
            </span>
          </button>
        ))}
      </div>

      {loadedPreset > 0 && preset && (
        <div className="notice notice--info notice--tight" role="status">
          <span className="notice-icon">
            <Icon name="check" size={16} />
          </span>
          <p className="notice-text">
            Loaded from the encryptor: {ALGORITHMS[preset.algorithm]?.name ?? preset.algorithm}. The key was
            passed in memory only — it was never saved to history.
          </p>
        </div>
      )}

      <div className="work-grid">
        <form className="card glass form-card" onSubmit={handleDecrypt}>
          <div className="card-head">
            <div>
              <h2 className="card-title">{current.name}</h2>
              <p className="card-sub">Enter the ciphertext and the secret needed to reverse it.</p>
            </div>
            <span className={`badge badge--${current.security === 'recommended' ? 'ok' : 'warn'}`}>
              {current.security === 'recommended' ? 'Recommended' : 'Educational'}
            </span>
          </div>

          <div className="field">
            <label className="label" htmlFor="decrypt-ciphertext">
              Ciphertext
            </label>
            <textarea
              id="decrypt-ciphertext"
              className="input textarea mono"
              rows={5}
              value={ciphertext}
              maxLength={20000}
              spellCheck="false"
              placeholder={algorithm === 'aes' ? 'Paste the Base64 ciphertext…' : 'Paste the ciphertext…'}
              onChange={(event) => setCiphertext(event.target.value)}
            />
            <span className="hint">{ciphertext.length} characters</span>
          </div>

          {algorithm === 'caesar' && (
            <div className="field">
              <label className="label" htmlFor="decrypt-shift">
                Shift key (1–25)
              </label>
              <div className="range-row">
                <input
                  id="decrypt-shift"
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
              <p className="hint">The decryptor shifts every letter backwards by this amount.</p>
            </div>
          )}

          {algorithm === 'vigenere' && (
            <div className="field">
              <label className="label" htmlFor="decrypt-keyword">
                Secret keyword
              </label>
              <input
                id="decrypt-keyword"
                className="input"
                type="text"
                value={keyword}
                maxLength={64}
                placeholder="e.g. LEMON"
                autoComplete="off"
                spellCheck="false"
                onChange={(event) => setKeyword(event.target.value)}
              />
              <p className="hint">Use exactly the same keyword that was used to encrypt.</p>
            </div>
          )}

          {algorithm === 'aes' && (
            <>
              <div className="field">
                <label className="label" htmlFor="decrypt-aes-key">
                  Secret key (Base64, 32 bytes)
                </label>
                <input
                  id="decrypt-aes-key"
                  className="input mono"
                  type="text"
                  value={key}
                  spellCheck="false"
                  autoComplete="off"
                  placeholder="Paste the 44-character Base64 key"
                  onChange={(event) => setKey(event.target.value.trim())}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="decrypt-iv">
                  Initialization vector (IV, Base64)
                </label>
                <input
                  id="decrypt-iv"
                  className="input mono"
                  type="text"
                  value={iv}
                  spellCheck="false"
                  autoComplete="off"
                  placeholder="Paste the 16-character Base64 IV"
                  onChange={(event) => setIv(event.target.value.trim())}
                />
                <p className="hint">
                  AES-GCM checks the authentication tag first: a wrong key, wrong IV or edited ciphertext
                  produces an error instead of garbage text.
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
              <Icon name="unlock" size={17} />
              {busy ? 'Decrypting…' : 'Decrypt message'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={handleClear}>
              <Icon name="trash" size={16} />
              Clear input
            </button>
          </div>
        </form>

        <div className="stack">
          <section className="card glass output-card" aria-live="polite">
            <div className="card-head">
              <div>
                <h2 className="card-title">
                  <Icon name="key" size={18} /> Recovered plaintext
                </h2>
                <p className="card-sub">The original readable message.</p>
              </div>
            </div>

            {plaintext === '' && !error && (
              <div className="empty-state">
                <Icon name="unlock" size={26} />
                <p>Your decrypted message will appear here.</p>
              </div>
            )}

            {plaintext !== '' && (
              <>
                <ResultBox
                  label="Plaintext"
                  value={plaintext}
                  tone="ok"
                  downloadName="cryptoshield-decrypted.txt"
                  downloadBody={`CryptoShield — decrypted message\nAlgorithm: ${current.name}\nRecovered: ${new Date().toISOString()}\n\n${plaintext}\n`}
                />
                <div className="form-actions">
                  <button type="button" className="btn btn--soft btn--sm" onClick={() => onNavigate('encrypt')}>
                    <Icon name="lock" size={15} /> Encrypt something else
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={handleClear}>
                    <Icon name="refresh" size={15} /> Start over
                  </button>
                </div>
              </>
            )}

            {error && (
              <div className="notice notice--danger">
                <span className="notice-icon">
                  <Icon name="warn" size={18} />
                </span>
                <div>
                  <h3 className="notice-title">Decryption failed</h3>
                  <p className="notice-text">
                    AES-GCM cannot return partial output. Double-check that the key, IV and ciphertext belong
                    to the same message.
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="notice notice--info">
            <span className="notice-icon">
              <Icon name="info" size={18} />
            </span>
            <div>
              <h3 className="notice-title">Tip for the demo</h3>
              <p className="notice-text">
                Encrypt a message, then press “Send to decryptor” to carry the ciphertext, IV and key across
                automatically — no retyping.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import ResultBox from './ResultBox.jsx';
import { caesarDecrypt, caesarEncrypt, vigenereDecrypt, vigenereEncrypt } from '../lib/ciphers.js';

const EXAMPLE = { message: 'HELLO WORLD', shift: 3, keyword: 'LEMON', algorithm: 'caesar' };

export default function Demo({ onNavigate }) {
  const [algorithm, setAlgorithm] = useState(EXAMPLE.algorithm);
  const [message, setMessage] = useState(EXAMPLE.message);
  const [shift, setShift] = useState(EXAMPLE.shift);
  const [keyword, setKeyword] = useState(EXAMPLE.keyword);

  const run = useMemo(() => {
    try {
      if (message.trim() === '') {
        return { error: 'Enter a message to demonstrate.' };
      }
      const encrypted =
        algorithm === 'caesar' ? caesarEncrypt(message, shift) : vigenereEncrypt(message, keyword);
      const decrypted =
        algorithm === 'caesar' ? caesarDecrypt(encrypted, shift) : vigenereDecrypt(encrypted, keyword);
      return { encrypted, decrypted, verified: decrypted === message };
    } catch (err) {
      return { error: err?.message || 'Something went wrong.' };
    }
  }, [algorithm, message, shift, keyword]);

  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="play" size={14} /> Practical demonstration
        </span>
        <h1 className="page-title">Ready-to-use demonstration</h1>
        <p className="page-sub">
          A complete encrypt-then-decrypt round trip, live. Edit the message, the algorithm or the key and the
          result updates instantly — perfect for a classroom walkthrough.
        </p>
      </div>

      <div className="work-grid">
        <section className="card glass form-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Demonstration inputs</h2>
              <p className="card-sub">Start from the classic HELLO WORLD example or type your own.</p>
            </div>
            <span className="badge badge--info">Live</span>
          </div>

          <div className="field">
            <span className="label">Algorithm</span>
            <div className="segmented" role="group" aria-label="Demo algorithm">
              <button
                type="button"
                className={`segment${algorithm === 'caesar' ? ' is-active' : ''}`}
                onClick={() => setAlgorithm('caesar')}
              >
                Caesar Cipher
              </button>
              <button
                type="button"
                className={`segment${algorithm === 'vigenere' ? ' is-active' : ''}`}
                onClick={() => setAlgorithm('vigenere')}
              >
                Vigenère Cipher
              </button>
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="demo-message">
              Original message
            </label>
            <textarea
              id="demo-message"
              className="input textarea"
              rows={3}
              value={message}
              maxLength={500}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>

          {algorithm === 'caesar' ? (
            <div className="field">
              <label className="label" htmlFor="demo-shift">
                Shift key: {shift}
              </label>
              <div className="range-row">
                <input
                  id="demo-shift"
                  className="range"
                  type="range"
                  min="1"
                  max="25"
                  value={shift}
                  onChange={(event) => setShift(Number(event.target.value))}
                />
                <span className="badge badge--muted">A → {caesarEncrypt('A', shift)}</span>
              </div>
            </div>
          ) : (
            <div className="field">
              <label className="label" htmlFor="demo-keyword">
                Keyword
              </label>
              <input
                id="demo-keyword"
                className="input"
                value={keyword}
                maxLength={32}
                spellCheck="false"
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
          )}

          <div className="form-actions">
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => {
                setAlgorithm(EXAMPLE.algorithm);
                setMessage(EXAMPLE.message);
                setShift(EXAMPLE.shift);
                setKeyword(EXAMPLE.keyword);
              }}
            >
              <Icon name="refresh" size={16} />
              Reset to example
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => onNavigate('encrypt')}>
              <Icon name="lock" size={16} />
              Open full encryptor
            </button>
          </div>
        </section>

        <section className="card glass output-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">
                <Icon name="spark" size={18} /> Live result
              </h2>
              <p className="card-sub">Encrypted and immediately decrypted with the same key.</p>
            </div>
          </div>

          {run.error ? (
            <p className="field-error" role="alert">
              <Icon name="warn" size={16} />
              {run.error}
            </p>
          ) : (
            <>
              <dl className="demo-table">
                <div>
                  <dt>Original message</dt>
                  <dd className="mono">{message}</dd>
                </div>
                <div>
                  <dt>Algorithm</dt>
                  <dd>{algorithm === 'caesar' ? 'Caesar Cipher' : 'Vigenère Cipher'}</dd>
                </div>
                <div>
                  <dt>{algorithm === 'caesar' ? 'Shift key' : 'Keyword'}</dt>
                  <dd className="mono">{algorithm === 'caesar' ? shift : keyword.toUpperCase() || '—'}</dd>
                </div>
                <div>
                  <dt>Encrypted message</dt>
                  <dd className="mono demo-cipher">{run.encrypted}</dd>
                </div>
                <div>
                  <dt>Decrypted message</dt>
                  <dd className="mono">{run.decrypted}</dd>
                </div>
                <div>
                  <dt>Round-trip check</dt>
                  <dd>
                    <span className={`badge badge--${run.verified ? 'ok' : 'danger'}`}>
                      <Icon name={run.verified ? 'check' : 'warn'} size={13} />
                      {run.verified ? 'Verified — matches original' : 'Mismatch'}
                    </span>
                  </dd>
                </div>
              </dl>

              <ResultBox
                label="Encrypted message (copy for your report)"
                value={run.encrypted}
                downloadName="cryptoshield-demo.txt"
                downloadBody={`CryptoShield demonstration\nOriginal message: ${message}\nAlgorithm: ${
                  algorithm === 'caesar' ? 'Caesar Cipher' : 'Vigenere Cipher'
                }\n${algorithm === 'caesar' ? 'Shift key' : 'Keyword'}: ${
                  algorithm === 'caesar' ? shift : keyword.toUpperCase()
                }\nEncrypted message: ${run.encrypted}\nDecrypted message: ${run.decrypted}\n`}
              />
            </>
          )}
        </section>
      </div>

      <section className="notice notice--info">
        <span className="notice-icon">
          <Icon name="info" size={18} />
        </span>
        <div>
          <h3 className="notice-title">How to present this in class</h3>
          <p className="notice-text">
            Show the original message, the key, and the ciphertext. Then change one character of the key and
            watch the decrypted text break — that demonstrates why the key, not the algorithm, is the secret.
          </p>
        </div>
      </section>
    </div>
  );
}

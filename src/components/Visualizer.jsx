import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import {
  ALGORITHM_LIST,
  ALGORITHMS,
  caesarDecrypt,
  caesarEncrypt,
  caesarTrace,
  normalizeKeyword,
  vigenereDecrypt,
  vigenereEncrypt,
  vigenereTrace,
} from '../lib/ciphers.js';
import { aesDecrypt, aesEncrypt, generateKeyBase64 } from '../lib/aes.js';

export default function Visualizer() {
  const [algorithm, setAlgorithm] = useState('caesar');
  const [direction, setDirection] = useState('encrypt');
  const [message, setMessage] = useState('HELLO WORLD');
  const [shift, setShift] = useState(3);
  const [keyword, setKeyword] = useState('LEMON');
  const [key, setKey] = useState(() => generateKeyBase64());
  const [ivInput, setIvInput] = useState('');
  const [output, setOutput] = useState(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const trace = useMemo(() => {
    if (algorithm === 'aes' || message.trim() === '') return null;
    try {
      if (algorithm === 'caesar') {
        const rows = caesarTrace(message, shift, direction === 'encrypt' ? 1 : -1);
        return { rows, keyLabel: `shift ${direction === 'encrypt' ? '+' : '−'}${shift}` };
      }
      const result = vigenereTrace(message, keyword, direction === 'encrypt' ? 1 : -1);
      return { rows: result.rows, keyLabel: `keyword ${result.key}` };
    } catch {
      return null;
    }
  }, [algorithm, message, shift, keyword, direction]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  const run = async () => {
    clearTimers();
    setError('');
    setOutput(null);
    setStep(0);
    setRunning(true);
    try {
      if (message.trim() === '') throw new Error('Enter a message first.');

      let result;
      if (algorithm === 'caesar') {
        const text = direction === 'encrypt' ? caesarEncrypt(message, shift) : caesarDecrypt(message, shift);
        result = {
          text,
          meta: [{ label: 'Shift key', value: `${direction === 'encrypt' ? '+' : '−'}${shift}` }],
        };
      } else if (algorithm === 'vigenere') {
        const text =
          direction === 'encrypt' ? vigenereEncrypt(message, keyword) : vigenereDecrypt(message, keyword);
        result = { text, meta: [{ label: 'Keyword', value: normalizeKeyword(keyword) }] };
      } else if (direction === 'encrypt') {
        const encrypted = await aesEncrypt(message, key);
        result = {
          text: encrypted.ciphertext,
          meta: [
            { label: 'IV (fresh)', value: encrypted.iv },
            { label: 'Key size', value: '256 bits' },
          ],
        };
        setIvInput(encrypted.iv);
      } else {
        const text = await aesDecrypt(message, key, ivInput);
        result = {
          text,
          meta: [
            { label: 'IV used', value: ivInput },
            { label: 'Tag check', value: 'passed' },
          ],
        };
      }

      setOutput(result);
      setStep(1);
      timers.current.push(window.setTimeout(() => setStep(2), 700));
      timers.current.push(window.setTimeout(() => setStep(3), 1500));
      timers.current.push(window.setTimeout(() => setRunning(false), 1650));
    } catch (err) {
      setError(err?.message || 'Could not run this visualization.');
      setRunning(false);
      setStep(0);
    }
  };

  const reset = () => {
    clearTimers();
    setOutput(null);
    setStep(0);
    setError('');
    setRunning(false);
  };

  const inputLabel = direction === 'encrypt' ? 'Plaintext' : 'Ciphertext';
  const outputLabel = direction === 'encrypt' ? 'Ciphertext' : 'Plaintext';
  const outputValue = output?.text ?? '';

  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="spark" size={14} /> Interactive visualizer
        </span>
        <h1 className="page-title">See every stage of the transformation</h1>
        <p className="page-sub">
          Watch a message move through the algorithm: plaintext → algorithm + key → ciphertext, and back
          again. The arrows light up stage by stage.
        </p>
      </div>

      <div className="card glass control-card">
        <div className="control-grid">
          <div className="field">
            <span className="label">Algorithm</span>
            <div className="segmented" role="group" aria-label="Visualizer algorithm">
              {ALGORITHM_LIST.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segment${algorithm === item.id ? ' is-active' : ''}`}
                  onClick={() => {
                    setAlgorithm(item.id);
                    reset();
                  }}
                >
                  {item.name.replace(' Cipher', '')}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="label">Direction</span>
            <div className="segmented" role="group" aria-label="Direction">
              <button
                type="button"
                className={`segment${direction === 'encrypt' ? ' is-active' : ''}`}
                onClick={() => {
                  setDirection('encrypt');
                  reset();
                }}
              >
                Encrypt
              </button>
              <button
                type="button"
                className={`segment${direction === 'decrypt' ? ' is-active' : ''}`}
                onClick={() => {
                  setDirection('decrypt');
                  reset();
                }}
              >
                Decrypt
              </button>
            </div>
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="viz-message">
            {inputLabel} {direction === 'encrypt' ? '(message to protect)' : '(message to recover)'}
          </label>
          <textarea
            id="viz-message"
            className={`input textarea${algorithm === 'aes' ? ' mono' : ''}`}
            rows={3}
            value={message}
            spellCheck="false"
            maxLength={2000}
            onChange={(event) => {
              setMessage(event.target.value);
              reset();
            }}
          />
        </div>

        {algorithm === 'caesar' && (
          <div className="field">
            <label className="label" htmlFor="viz-shift">
              Shift key: {shift}
            </label>
            <div className="range-row">
              <input
                id="viz-shift"
                className="range"
                type="range"
                min="1"
                max="25"
                value={shift}
                onChange={(event) => {
                  setShift(Number(event.target.value));
                  reset();
                }}
              />
              <span className="badge badge--muted">A → {caesarEncrypt('A', shift)}</span>
            </div>
          </div>
        )}

        {algorithm === 'vigenere' && (
          <div className="field">
            <label className="label" htmlFor="viz-keyword">
              Secret keyword
            </label>
            <input
              id="viz-keyword"
              className="input"
              value={keyword}
              maxLength={32}
              spellCheck="false"
              onChange={(event) => {
                setKeyword(event.target.value);
                reset();
              }}
            />
          </div>
        )}

        {algorithm === 'aes' && (
          <>
            <div className="field">
              <label className="label" htmlFor="viz-aes-key">
                Secret key (Base64)
              </label>
              <div className="key-row">
                <input
                  id="viz-aes-key"
                  className="input mono"
                  value={key}
                  spellCheck="false"
                  onChange={(event) => {
                    setKey(event.target.value.trim());
                    reset();
                  }}
                />
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => {
                    setKey(generateKeyBase64());
                    reset();
                  }}
                >
                  <Icon name="refresh" size={15} /> New key
                </button>
              </div>
            </div>
            {direction === 'decrypt' && (
              <div className="field">
                <label className="label" htmlFor="viz-iv">
                  IV (Base64)
                </label>
                <input
                  id="viz-iv"
                  className="input mono"
                  value={ivInput}
                  spellCheck="false"
                  placeholder="Paste the IV used for this ciphertext"
                  onChange={(event) => {
                    setIvInput(event.target.value.trim());
                    reset();
                  }}
                />
              </div>
            )}
          </>
        )}

        {error && (
          <p className="field-error" role="alert">
            <Icon name="warn" size={16} />
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn--primary" onClick={run} disabled={running}>
            <Icon name="play" size={16} />
            {running ? 'Animating…' : `Visualize ${direction === 'encrypt' ? 'encryption' : 'decryption'}`}
          </button>
          <button type="button" className="btn btn--ghost" onClick={reset}>
            <Icon name="refresh" size={16} /> Reset
          </button>
        </div>
      </div>

      <section className="card glass pipeline-card" aria-label="Encryption pipeline">
        <div className="pipeline">
          <div className={`pipeline-node${step >= 1 ? ' is-active' : ''}${step >= 2 ? ' is-done' : ''}`}>
            <span className="stage-badge">1</span>
            <span className="node-label">{inputLabel}</span>
            <p className="node-value mono">{message || '—'}</p>
          </div>

          <div className={`pipeline-arrow${step >= 2 ? ' is-active' : ''}`} aria-hidden="true">
            <span className="arrow-line" />
            <span className="arrow-head">
              <Icon name="arrow" size={18} />
            </span>
            <span className="arrow-caption">
              {direction === 'encrypt' ? 'apply' : 'reverse'} {ALGORITHMS[algorithm].name}
            </span>
          </div>

          <div className={`pipeline-node pipeline-node--key${step >= 2 ? ' is-active' : ''}${step >= 3 ? ' is-done' : ''}`}>
            <span className="stage-badge">2</span>
            <span className="node-label">Algorithm + key</span>
            <p className="node-value">
              <strong>{ALGORITHMS[algorithm].name}</strong>
            </p>
            <p className="node-key mono">
              {algorithm === 'caesar' && `shift ${direction === 'encrypt' ? '+' : '−'}${shift}`}
              {algorithm === 'vigenere' && `keyword ${normalizeKeyword(keyword) || '—'}`}
              {algorithm === 'aes' && `AES-256-GCM · key ${key ? `${key.slice(0, 6)}…` : '—'}`}
            </p>
          </div>

          <div className={`pipeline-arrow${step >= 3 ? ' is-active' : ''}`} aria-hidden="true">
            <span className="arrow-line" />
            <span className="arrow-head">
              <Icon name="arrow" size={18} />
            </span>
            <span className="arrow-caption">{direction === 'encrypt' ? 'produces' : 'recovers'}</span>
          </div>

          <div className={`pipeline-node pipeline-node--out${step >= 3 ? ' is-active is-done' : ''}`}>
            <span className="stage-badge">3</span>
            <span className="node-label">{outputLabel}</span>
            <p className="node-value mono">{outputValue || '—'}</p>
          </div>
        </div>

        {output?.meta?.length > 0 && (
          <dl className="meta-grid meta-grid--wide">
            {output.meta.map((item) => (
              <div key={item.label} className="meta-item">
                <dt>{item.label}</dt>
                <dd className="mono">{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {step === 0 && !outputValue && (
          <p className="pipeline-hint">
            Press <strong>Visualize</strong> to animate the three stages. Stage 2 is where the secret key is
            applied — the one piece an attacker must guess.
          </p>
        )}
      </section>

      {trace && trace.rows.length > 0 && (
        <section className="card glass trace-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">
                <Icon name="layers" size={18} /> Letter-by-letter trace
              </h2>
              <p className="card-sub">
                {trace.keyLabel} — each row shows one character before and after the transformation.
              </p>
            </div>
          </div>
          <div className="trace-wrap">
            <div className="trace-row trace-row--head">
              <span>Input</span>
              <span>Key</span>
              <span>Shift</span>
              <span>Output</span>
            </div>
            {trace.rows.map((row, index) => (
              <div
                key={`${row.char}-${index}`}
                className={`trace-row${row.passthrough ? ' is-pass' : ''}`}
              >
                <span className="mono">{row.char === ' ' ? '␣' : row.char}</span>
                <span className="mono">{row.keyChar || '—'}</span>
                <span className="mono">{row.passthrough ? '0' : row.shift > 0 ? `+${row.shift}` : row.shift}</span>
                <span className="mono trace-out">{row.out === ' ' ? '␣' : row.out}</span>
              </div>
            ))}
          </div>
          <p className="hint">Rows marked “—” are spaces, digits or punctuation, which pass through unchanged.</p>
        </section>
      )}

      {algorithm === 'aes' && (
        <section className="notice notice--info">
          <span className="notice-icon">
            <Icon name="shield" size={18} />
          </span>
          <div>
            <h3 className="notice-title">AES works on bytes, not letters</h3>
            <p className="notice-text">
              The key and IV are 32 and 12 random bytes. Web Crypto returns Base64 text, which is why the
              ciphertext looks like a random block. The GCM tag appended to it is what makes tampering
              detectable.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

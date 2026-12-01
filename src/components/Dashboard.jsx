import Icon from './Icon.jsx';
import HistoryPanel from './HistoryPanel.jsx';
import { ALGORITHM_LIST } from '../lib/ciphers.js';

const LEARN_PREVIEW = [
  {
    icon: 'key',
    title: 'Plaintext & ciphertext',
    text: 'Plaintext is the readable message. Ciphertext is the scrambled output that only the right key can reverse.',
  },
  {
    icon: 'lock',
    title: 'Symmetric encryption',
    text: 'One secret key both locks and unlocks the message — fast, and the idea behind AES.',
  },
  {
    icon: 'globe',
    title: 'Asymmetric encryption',
    text: 'A public key encrypts and a private key decrypts, which is how secure websites exchange keys.',
  },
  {
    icon: 'layers',
    title: 'Encoding, hashing, encryption',
    text: 'Encoding is not secret, hashing is one-way, and encryption is reversible with the correct key.',
  },
];

const SECURITY_NOTES = [
  {
    tone: 'warn',
    icon: 'warn',
    title: 'Caesar and Vigenère are educational only',
    text: 'Both are classical ciphers that can be broken with frequency analysis or brute force. Use them to learn the concepts, never to protect real secrets.',
  },
  {
    tone: 'ok',
    icon: 'shield',
    title: 'AES-256-GCM is the recommended demonstration',
    text: 'It uses a 256-bit key, a fresh random IV for every message and an authentication tag that detects tampering.',
  },
  {
    tone: 'info',
    icon: 'eye',
    title: 'Nothing leaves your device',
    text: 'Every calculation runs locally in your browser. Messages, keys and IVs are never sent to a server, and keys are never written to history.',
  },
  {
    tone: 'danger',
    icon: 'key',
    title: 'Lose the AES key, lose the message',
    text: 'There is no password reset and no recovery service. If the key or the IV is lost, the ciphertext can never be decrypted again.',
  },
];

export default function Dashboard({ stats, history, onNavigate, onClearHistory }) {
  const statCards = [
    {
      icon: 'lock',
      label: 'Messages encrypted',
      value: stats.encrypted,
      tone: 'neon',
      note: 'This browser',
    },
    {
      icon: 'unlock',
      label: 'Messages decrypted',
      value: stats.decrypted,
      tone: 'cyan',
      note: 'This browser',
    },
    {
      icon: 'layers',
      label: 'Available algorithms',
      value: ALGORITHM_LIST.length,
      tone: 'blue',
      note: 'Caesar · Vigenère · AES',
    },
    {
      icon: 'history',
      label: 'History entries',
      value: history.length,
      tone: 'violet',
      note: 'Saved locally',
    },
  ];

  return (
    <div className="view view--dashboard">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <Icon name="spark" size={14} /> Interactive cryptography lab
          </span>
          <h1 className="hero-title">
            Welcome to <span className="grad-text">CryptoShield</span>
          </h1>
          <p className="hero-tagline">Protect Your Message. Understand Cryptography.</p>
          <p className="hero-text">
            Cryptography is the science of keeping information secret. It turns readable{' '}
            <strong>plaintext</strong> into unreadable <strong>ciphertext</strong> using an algorithm and a
            secret key — and only the matching key can turn it back. Explore real ciphers below: every result
            on this site is computed in your browser, not simulated.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn--primary" onClick={() => onNavigate('encrypt')}>
              <Icon name="lock" size={18} />
              Start encrypting
            </button>
            <button type="button" className="btn btn--soft" onClick={() => onNavigate('decrypt')}>
              <Icon name="unlock" size={18} />
              Decrypt a message
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => onNavigate('learn')}>
              <Icon name="book" size={18} />
              Learn the basics
            </button>
          </div>
          <p className="hero-footnote">
            <Icon name="shield" size={14} /> No login. No database. No message ever leaves this browser.
          </p>
        </div>

        <div className="hero-stats">
          {statCards.map((card) => (
            <div key={card.label} className={`stat-card stat-card--${card.tone}`}>
              <span className="stat-icon">
                <Icon name={card.icon} size={20} />
              </span>
              <span className="stat-value">{card.value}</span>
              <span className="stat-label">{card.label}</span>
              <span className="stat-note">{card.note}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="algorithms-title">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <Icon name="layers" size={14} /> Algorithms
            </span>
            <h2 id="algorithms-title" className="section-title">
              Available algorithms
            </h2>
            <p className="section-sub">
              Three working ciphers, from a 2,000-year-old shift to the modern standard.
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('compare')}>
            Compare them
            <Icon name="arrow" size={15} />
          </button>
        </div>

        <div className="grid grid--3">
          {ALGORITHM_LIST.map((algorithm) => (
            <article key={algorithm.id} className="card glass algo-card">
              <div className="algo-head">
                <span className="card-icon">
                  <Icon name={algorithm.id === 'aes' ? 'shield' : 'key'} size={20} />
                </span>
                <span className={`badge badge--${algorithm.security === 'recommended' ? 'ok' : 'warn'}`}>
                  {algorithm.security === 'recommended' ? 'Recommended' : 'Educational'}
                </span>
              </div>
              <h3 className="card-title">{algorithm.name}</h3>
              <p className="algo-kind">{algorithm.kind}</p>
              <p className="card-text">{algorithm.summary}</p>
              <dl className="algo-meta">
                <div>
                  <dt>Key</dt>
                  <dd>{algorithm.keyLabel}</dd>
                </div>
                <div>
                  <dt>Key space</dt>
                  <dd>{algorithm.keySpace}</dd>
                </div>
              </dl>
              <div className="algo-actions">
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => onNavigate('encrypt')}
                >
                  <Icon name="lock" size={15} /> Use it
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate('visualizer')}
                >
                  <Icon name="spark" size={15} /> Visualize
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="learning-title">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <Icon name="book" size={14} /> Learning
            </span>
            <h2 id="learning-title" className="section-title">
              Cryptography, explained simply
            </h2>
            <p className="section-sub">Start with the vocabulary, then try each idea in the lab.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('learn')}>
            All topics
            <Icon name="arrow" size={15} />
          </button>
        </div>

        <div className="grid grid--4">
          {LEARN_PREVIEW.map((item) => (
            <button
              key={item.title}
              type="button"
              className="card glass learn-preview"
              onClick={() => onNavigate('learn')}
            >
              <span className="card-icon">
                <Icon name={item.icon} size={20} />
              </span>
              <h3 className="card-title">{item.title}</h3>
              <p className="card-text">{item.text}</p>
              <span className="link-hint">
                Read more <Icon name="arrow" size={14} />
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="security-title">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <Icon name="shield" size={14} /> Security
            </span>
            <h2 id="security-title" className="section-title">
              Security information &amp; notices
            </h2>
          </div>
        </div>

        <div className="grid grid--2">
          {SECURITY_NOTES.map((note) => (
            <article key={note.title} className={`notice notice--${note.tone}`}>
              <span className="notice-icon">
                <Icon name={note.icon} size={18} />
              </span>
              <div>
                <h3 className="notice-title">{note.title}</h3>
                <p className="notice-text">{note.text}</p>
              </div>
            </article>
          ))}
        </div>

        <p className="disclaimer-line">
          <Icon name="info" size={15} />
          CryptoShield is a student teaching project. It has not been professionally security audited, and it
          must not be used to protect real confidential data.
        </p>
      </section>

      <section className="section">
        <HistoryPanel history={history} onClearHistory={onClearHistory} compact />
      </section>
    </div>
  );
}

import { useState } from 'react';
import Icon from './Icon.jsx';

const FAQS = [
  {
    q: 'Is my message or key sent to a server?',
    a: 'No. Every cipher runs in your browser with JavaScript and the Web Crypto API. There is no backend that receives messages, keys or IVs, and no analytics on your input.',
  },
  {
    q: 'Where is my encryption history stored?',
    a: 'In your browser’s localStorage, on this device only. Entries keep the algorithm, the direction, a timestamp and a short ciphertext preview. Secret keys and decrypted plaintext are never written to history.',
  },
  {
    q: 'Can I decrypt an AES message without the key or IV?',
    a: 'No. AES-256-GCM needs the exact 32-byte key and the 12-byte IV used during encryption. There is no recovery process — losing either means the message is gone forever.',
  },
  {
    q: 'Why does the same AES message produce different ciphertext each time?',
    a: 'Because a fresh random IV is generated for every encryption. That is required for GCM security: reusing an IV with the same key leaks information about the plaintext.',
  },
  {
    q: 'Is the IV secret?',
    a: 'No, the IV is public and can be shared. It only has to be unique per encryption. The secret key is the part you must protect.',
  },
  {
    q: 'Are Caesar and Vigenère secure?',
    a: 'No. Caesar has only 25 keys and Vigenère falls to frequency analysis or a known-plaintext attack. They are here to teach the concepts — never use them for real protection.',
  },
  {
    q: 'Why does decryption show an error instead of wrong text?',
    a: 'AES-GCM verifies its authentication tag before returning any plaintext. A wrong key, wrong IV or edited ciphertext fails that check, so the app reports an error rather than showing garbage.',
  },
  {
    q: 'Does this site work on Android phones?',
    a: 'Yes. The layout is responsive and tested in mobile Chrome. AES uses the browser Web Crypto API, which requires a modern browser and HTTPS (or localhost).',
  },
  {
    q: 'Has CryptoShield been security audited?',
    a: 'No. This is a first-year student project built for education. It demonstrates real algorithms, but it has not been professionally audited and must not protect confidential real-world data.',
  },
  {
    q: 'Can I use this project in my own report or demo?',
    a: 'Yes — it is a teaching project. Cite the algorithms you used (Caesar, Vigenère, AES-256-GCM) and mention that AES is provided by the browser’s Web Crypto API.',
  },
];

export default function Faq() {
  const [open, setOpen] = useState(0);

  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="info" size={14} /> FAQ
        </span>
        <h1 className="page-title">Frequently asked questions</h1>
        <p className="page-sub">Privacy, keys, errors and what this project can and cannot do.</p>
      </div>

      <div className="faq-list">
        {FAQS.map((item, index) => {
          const isOpen = open === index;
          return (
            <div key={item.q} className={`faq-item${isOpen ? ' is-open' : ''}`}>
              <button
                type="button"
                className="faq-q"
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${index}`}
                onClick={() => setOpen(isOpen ? -1 : index)}
              >
                <span>{item.q}</span>
                <Icon name={isOpen ? 'close' : 'arrow'} size={16} className="faq-icon" />
              </button>
              {isOpen && (
                <div id={`faq-panel-${index}`} className="faq-a" role="region">
                  <p>{item.a}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <section className="notice notice--info">
        <span className="notice-icon">
          <Icon name="shield" size={18} />
        </span>
        <div>
          <h3 className="notice-title">Privacy summary</h3>
          <p className="notice-text">
            No accounts, no cookies for tracking, no third-party scripts. Messages are processed in memory and
            only a short ciphertext preview is saved locally if you encrypt or decrypt.
          </p>
        </div>
      </section>
    </div>
  );
}

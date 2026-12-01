/**
 * QR generator. Runs entirely in the browser — the payload is never uploaded.
 * Signed-in Supabase accounts get a metadata-only history entry.
 */
import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { recordEncryption } from '../lib/cloud.js';

const MAX_LENGTH = 1200;

export default function QrGenerator({ onNavigate }) {
  const { user, isSupabase } = useAuth();
  const [text, setText] = useState('');
  const [label, setLabel] = useState('');
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const remaining = useMemo(() => MAX_LENGTH - text.length, [text]);

  async function generate(event) {
    event.preventDefault();
    const value = text.trim();
    setStatus('');
    setCopied(false);

    if (!value) {
      setError('Enter the text or link you want to encode.');
      return;
    }
    if (value.length > MAX_LENGTH) {
      setError(`QR payloads must be ${MAX_LENGTH} characters or fewer.`);
      return;
    }

    setError('');
    setBusy(true);
    try {
      // Loaded on demand so the QR library stays out of the main bundle.
      const QRCode = (await import('qrcode')).default;
      const url = await QRCode.toDataURL(value, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 512,
        color: { dark: '#04121fff', light: '#ffffffff' },
      });
      setDataUrl(url);
      setStatus('QR code generated in your browser. Nothing was uploaded.');

      if (isSupabase && user?.id) {
        recordEncryption({
          userId: user.id,
          algorithm: 'qr',
          operationType: 'generate',
          encryptedOutput: null,
        }).catch(() => setStatus('QR code generated. Cloud history could not be saved.'));
      }
    } catch (err) {
      setError(err?.message || 'Could not generate that QR code. Try shorter text.');
    } finally {
      setBusy(false);
    }
  }

  async function copyPayload() {
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      setStatus('Payload copied to your clipboard.');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Your browser blocked clipboard access. Select the text and copy it manually.');
    }
  }

  function download() {
    if (!dataUrl) return;
    const safeName = (label.trim() || 'cryptoshield-qr').replace(/[^a-z0-9-_]+/gi, '-').slice(0, 40);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setStatus('QR image downloaded as a PNG.');
  }

  function reset() {
    setText('');
    setLabel('');
    setDataUrl('');
    setError('');
    setStatus('');
    setCopied(false);
  }

  return (
    <div className="cloud-page">
      <section className="cloud-panel">
        <div className="cloud-head">
          <div>
            <p className="cloud-eyebrow">Tools · QR Generator</p>
            <h1 className="cloud-title">QR code generator</h1>
            <p className="cloud-sub">
              Turn text, a link or a ciphertext into a scannable QR code. Generation happens in your browser — the
              payload is never sent to a server.
            </p>
          </div>
          {!user && (
            <div className="cloud-actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate?.('login')}>
                <Icon name="user" size={16} />
                Sign in to keep history
              </button>
            </div>
          )}
        </div>

        <div className="cloud-qr-layout">
          <form className="cloud-form" onSubmit={generate}>
            <div className="cloud-field">
              <label className="cloud-label" htmlFor="qr-text">
                Text or link to encode
              </label>
              <textarea
                id="qr-text"
                className="cloud-textarea"
                placeholder="Paste a message, a URL, or ciphertext from the encryption tools…"
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={MAX_LENGTH}
                rows={5}
              />
              <p className="cloud-hint">
                {remaining} characters left of {MAX_LENGTH}. Ciphertext works well — never encode a PASS KEY.
              </p>
            </div>

            <div className="cloud-field">
              <label className="cloud-label" htmlFor="qr-label">
                File name for the download (optional)
              </label>
              <input
                id="qr-label"
                className="cloud-input"
                type="text"
                placeholder="cryptoshield-qr"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                maxLength={40}
              />
            </div>

            {error && (
              <p className="cloud-error" role="alert">
                <Icon name="warn" size={16} />
                {error}
              </p>
            )}

            {status && (
              <p className="cloud-note cloud-ok" role="status">
                <Icon name="check" size={16} />
                {status}
              </p>
            )}

            <div className="cloud-actions">
              <button type="submit" className="btn btn--primary" disabled={busy}>
                <Icon name="qr" size={16} />
                {busy ? 'Generating…' : 'Generate QR code'}
              </button>
              <button type="button" className="btn btn--ghost" onClick={copyPayload} disabled={!text.trim()}>
                <Icon name={copied ? 'check' : 'copy'} size={16} />
                {copied ? 'Copied' : 'Copy text'}
              </button>
              <button type="button" className="btn btn--ghost" onClick={reset}>
                <Icon name="close" size={16} />
                Clear
              </button>
            </div>
          </form>

          <div className="cloud-qr-preview">
            {dataUrl ? (
              <>
                <img className="cloud-qr-img" src={dataUrl} alt="Generated QR code" width="512" height="512" />
                <button type="button" className="btn btn--ghost btn--sm" onClick={download}>
                  <Icon name="download" size={16} />
                  Download PNG
                </button>
              </>
            ) : (
              <div className="cloud-qr-placeholder">
                <Icon name="qr" size={40} />
                <p>Your QR code appears here.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <p className="vault-footnote">
        <Icon name="info" size={16} />
        QR codes are not encryption. Anyone who scans one can read the contents, so encode only what you are
        comfortable sharing.
      </p>
    </div>
  );
}

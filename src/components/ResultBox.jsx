import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';

export async function copyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall back to the legacy path below */
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function ResultBox({
  label,
  value,
  hint,
  tone = 'ok',
  mono = true,
  downloadName,
  downloadBody,
  children,
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleCopy = async () => {
    const ok = await copyText(value);
    setCopied(ok);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`result-box result-box--${tone}`}>
      <div className="result-head">
        <span className="result-label">{label}</span>
        <div className="result-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleCopy}>
            <Icon name={copied ? 'check' : 'copy'} size={15} />
            {copied ? 'Copied' : 'Copy'}
          </button>
          {downloadName && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => downloadText(downloadName, downloadBody ?? String(value ?? ''))}
            >
              <Icon name="download" size={15} />
              .txt
            </button>
          )}
        </div>
      </div>
      <pre className={`result-value${mono ? ' mono' : ''}`}>{value}</pre>
      {hint && <p className="result-hint">{hint}</p>}
      {children && <div className="result-footer">{children}</div>}
    </div>
  );
}

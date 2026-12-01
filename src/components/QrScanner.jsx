/**
 * QR scanner + decryption.
 *
 * The camera stream and uploaded images are decoded entirely in the browser
 * (BarcodeDetector where the platform supports it, otherwise jsQR), and the
 * recovered ciphertext is decrypted with the same helpers the rest of the app
 * uses. Nothing — no frame, no payload, no key — is uploaded anywhere.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { caesarDecrypt, vigenereDecrypt } from '../lib/ciphers.js';
import { aesDecrypt } from '../lib/aes.js';
import { base64ToBytes, bytesToBase64 } from '../lib/encoding.js';
import { PAYLOAD_LABELS, describeQrPayload, parseQrPayload } from '../lib/qrpayload.js';
import { useAuth } from '../lib/auth.jsx';
import { recordEncryption } from '../lib/cloud.js';

const PASS_KEY_MIN = 8;
const PASS_KEY_ITERATIONS = 210000;
const MAX_FRAME_SIZE = 720;

const ALGORITHM_OPTIONS = [
  { value: 'caesar', label: 'Caesar cipher' },
  { value: 'vigenere', label: 'Vigenère cipher' },
  { value: 'aes', label: 'AES-256-GCM' },
];

let detectorPromise = null;

/** BarcodeDetector is fast on Android Chrome; other browsers fall back to jsQR. */
function getDetector() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return Promise.resolve(null);
  if (!detectorPromise) {
    detectorPromise = (async () => {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats?.();
        if (Array.isArray(supported) && supported.length > 0 && !supported.includes('qr_code')) {
          return null;
        }
        return new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        return null;
      }
    })();
  }
  return detectorPromise;
}

function toImageData(source) {
  const sourceWidth = source.videoWidth || source.width || source.naturalWidth || 0;
  const sourceHeight = source.videoHeight || source.height || source.naturalHeight || 0;
  if (!sourceWidth || !sourceHeight) return { data: null, width: 0, height: 0 };

  const scale = Math.min(1, MAX_FRAME_SIZE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return { data: null, width: 0, height: 0 };
  context.drawImage(source, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  return { data: image.data, width, height };
}

async function decodeSource(source) {
  const detector = await getDetector();
  if (detector) {
    try {
      const results = await detector.detect(source);
      const hit = results?.find((entry) => typeof entry.rawValue === 'string' && entry.rawValue !== '');
      if (hit) return { text: hit.rawValue, engine: 'BarcodeDetector' };
    } catch {
      // Detector refused this frame — jsQR below still gets a chance.
    }
  }

  const { data, width, height } = toImageData(source);
  if (!data || !width || !height) return null;

  const jsQR = (await import('jsqr')).default;
  const code = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  return code?.data ? { text: code.data, engine: 'jsQR' } : null;
}

async function loadImageFile(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    if (image.decode) await image.decode();
    else await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
    });
    return image;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/** PASS KEY → AES-256 key, matching the vault's PBKDF2-SHA256 stretching. */
async function deriveKeyFromPassKey(passKey, saltBase64) {
  const salt = base64ToBytes(saltBase64);
  const material = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passKey),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const key = await globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PASS_KEY_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
  return bytesToBase64(new Uint8Array(await globalThis.crypto.subtle.exportKey('raw', key)));
}

export default function QrScanner() {
  const { user, isSupabase } = useAuth();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const frameBusyRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [payload, setPayload] = useState('');
  const [engine, setEngine] = useState('');
  const [algorithm, setAlgorithm] = useState('caesar');
  const [shift, setShift] = useState(3);
  const [keyword, setKeyword] = useState('SECRET');
  const [keyInput, setKeyInput] = useState('');
  const [ivInput, setIvInput] = useState('');
  const [plaintext, setPlaintext] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

  const parsed = useMemo(() => parseQrPayload(payload), [payload]);
  const usesPassKey = Boolean(parsed?.salt);

  const stopCamera = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    frameBusyRef.current = false;
    setScanning(false);
  }, []);

  const acceptResult = useCallback((text, source) => {
    setPayload(text);
    setEngine(source);
    setPlaintext('');
    setError('');
    const envelope = parseQrPayload(text);
    if (envelope) {
      setAlgorithm(envelope.algorithm);
      setIvInput(envelope.iv || '');
      setStatus(`Scanned ${describeQrPayload(envelope)} — the algorithm was detected automatically.`);
    } else {
      setStatus('QR code decoded. Choose the algorithm and key that produced this ciphertext.');
    }
  }, []);

  const scanFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!streamRef.current || !video) return;

    if (!frameBusyRef.current && video.readyState >= 2 && video.videoWidth > 0) {
      frameBusyRef.current = true;
      try {
        const hit = await decodeSource(video);
        if (hit) {
          stopCamera();
          acceptResult(hit.text, hit.engine);
          return;
        }
      } catch {
        // Keep scanning; a single unreadable frame is normal.
      }
      frameBusyRef.current = false;
    }
    timerRef.current = setTimeout(scanFrame, 300);
  }, [acceptResult, stopCamera]);

  const startCamera = useCallback(async () => {
    setError('');
    setStatus('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        'This browser cannot open the camera here. Camera access needs HTTPS and a modern browser — upload a QR image instead.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      setStatus('Point the camera at the QR code and hold steady.');
      scanFrame();
    } catch (err) {
      stopCamera();
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError('Camera permission was blocked. Allow camera access for this site, or upload a QR image instead.');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setError('No camera was found on this device. Upload a QR image instead.');
      } else {
        setError(err?.message || 'Could not start the camera. Upload a QR image instead.');
      }
    }
  }, [scanFrame, stopCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    setStatus('');
    setPlaintext('');
    if (file.type && !file.type.startsWith('image/')) {
      setError('Choose an image file that contains the QR code (PNG, JPEG or WebP).');
      return;
    }

    try {
      const bitmap = await loadImageFile(file);
      const hit = await decodeSource(bitmap);
      if (typeof bitmap.close === 'function') bitmap.close();
      if (!hit) {
        setError('No QR code was found in that image. Try a sharper, well-lit photo or a screenshot.');
        return;
      }
      acceptResult(hit.text, hit.engine);
    } catch {
      setError('That image could not be read. Try a PNG or JPEG screenshot of the QR code.');
    }
  }

  async function handleDecrypt(event) {
    event.preventDefault();
    setError('');
    setPlaintext('');
    setCopied('');

    const scanned = payload.trim();
    if (!scanned) {
      setError('Scan a QR code, upload an image, or paste a payload first.');
      return;
    }
    if (parsed && parsed.algorithm !== algorithm) {
      const detected = ALGORITHM_OPTIONS.find((option) => option.value === parsed.algorithm)?.label ?? parsed.algorithm;
      setError(`This QR code holds ${describeQrPayload(parsed)}. Switch the algorithm to ${detected} to decrypt it.`);
      return;
    }

    const ciphertext = parsed ? parsed.ciphertext : scanned;
    setBusy(true);
    try {
      let result;
      if (algorithm === 'caesar') {
        const amount = Number(shift);
        if (!Number.isInteger(amount) || amount < 1 || amount > 25) {
          throw new Error('The Caesar shift must be a whole number from 1 to 25.');
        }
        result = caesarDecrypt(ciphertext, amount);
      } else if (algorithm === 'vigenere') {
        result = vigenereDecrypt(ciphertext, keyword);
      } else {
        const iv = parsed?.iv || ivInput.trim();
        if (!iv) {
          throw new Error('This AES payload needs its IV. Scan a tagged code or paste the Base64 IV.');
        }
        const entered = keyInput.trim();
        if (!entered) {
          throw new Error(
            usesPassKey
              ? 'Enter the PASS KEY used to encrypt this payload.'
              : 'Enter the Base64 AES key used to encrypt this payload.',
          );
        }
        let key = entered;
        if (usesPassKey) {
          if (entered.length < PASS_KEY_MIN) {
            throw new Error(`A PASS KEY must be at least ${PASS_KEY_MIN} characters long.`);
          }
          key = await deriveKeyFromPassKey(entered, parsed.salt);
        }
        result = await aesDecrypt(ciphertext, key, iv);
      }

      setPlaintext(result);
      setStatus('Decrypted in your browser — nothing was uploaded.');
      if (isSupabase && user?.id) {
        recordEncryption({
          userId: user.id,
          algorithm,
          operationType: 'decrypt',
          encryptedOutput: null,
        }).catch(() => {});
      }
    } catch (err) {
      setError(err?.message || 'Decryption failed. Check the ciphertext, key and IV.');
    } finally {
      setBusy(false);
    }
  }

  async function copyText(value, which) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      setStatus('Copied to your clipboard.');
      setTimeout(() => setCopied(''), 2200);
    } catch {
      setError('Your browser blocked clipboard access. Select the text and copy it manually.');
    }
  }

  function reset() {
    stopCamera();
    setPayload('');
    setEngine('');
    setPlaintext('');
    setError('');
    setStatus('');
    setCopied('');
    setKeyInput('');
    setIvInput('');
  }

  return (
    <div className="qr-scan-layout">
      <div className="qr-scan-capture">
        <div className="qr-video-frame">
          <video ref={videoRef} className="qr-video" playsInline muted autoPlay aria-label="Camera preview for QR scanning" />
          {!scanning && (
            <div className="qr-video-idle">
              <Icon name="qr" size={38} />
              <p>Start the camera or upload a QR image.</p>
            </div>
          )}
        </div>

        <div className="cloud-actions">
          <button type="button" className="btn btn--primary" onClick={startCamera} disabled={scanning}>
            <Icon name="qr" size={16} />
            {scanning ? 'Scanning…' : 'Start camera'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={stopCamera} disabled={!scanning}>
            <Icon name="close" size={16} />
            Stop
          </button>
          <label className="btn btn--ghost qr-upload">
            <Icon name="upload" size={16} />
            Upload image
            <input type="file" accept="image/*" onChange={handleFile} hidden />
          </label>
        </div>

        <p className="cloud-hint">
          Camera scanning needs HTTPS and camera permission. Frames and images are decoded on this device only.
          {engine ? ` Decoded with ${engine}.` : ''}
        </p>

        {error && (
          <p className="cloud-error" role="alert">
            <Icon name="warn" size={16} />
            {error}
          </p>
        )}

        {status && !error && (
          <p className="cloud-note cloud-ok" role="status">
            <Icon name="check" size={16} />
            {status}
          </p>
        )}
      </div>

      <form className="cloud-form" onSubmit={handleDecrypt}>
        <div className="cloud-field">
          <label className="cloud-label" htmlFor="qr-payload">
            Scanned payload
          </label>
          <textarea
            id="qr-payload"
            className="cloud-textarea"
            rows={4}
            placeholder="Scan a code, upload a QR image, or paste the payload here…"
            value={payload}
            onChange={(event) => {
              setPayload(event.target.value);
              setPlaintext('');
            }}
          />
          <p className="cloud-hint">
            {parsed
              ? `${describeQrPayload(parsed)} detected. You can correct a partially scanned code here.`
              : 'Plain text payload. Pick the algorithm and key that produced it.'}
          </p>
        </div>

        <div className="cloud-field">
          <label className="cloud-label" htmlFor="qr-algorithm">
            Algorithm
          </label>
          <select
            id="qr-algorithm"
            className="cloud-input"
            value={algorithm}
            onChange={(event) => {
              setAlgorithm(event.target.value);
              setPlaintext('');
              setError('');
            }}
          >
            {ALGORITHM_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {algorithm === 'caesar' && (
          <div className="cloud-field">
            <label className="cloud-label" htmlFor="qr-shift">
              Shift key (1–25)
            </label>
            <input
              id="qr-shift"
              className="cloud-input"
              type="number"
              min="1"
              max="25"
              value={shift}
              onChange={(event) => setShift(event.target.value)}
            />
          </div>
        )}

        {algorithm === 'vigenere' && (
          <div className="cloud-field">
            <label className="cloud-label" htmlFor="qr-keyword">
              Secret keyword
            </label>
            <input
              id="qr-keyword"
              className="cloud-input"
              type="text"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              autoComplete="off"
            />
          </div>
        )}

        {algorithm === 'aes' && (
          <>
            <div className="cloud-field">
              <label className="cloud-label" htmlFor="qr-aes-key">
                {usesPassKey ? 'PASS KEY' : 'AES key (Base64, 32 bytes)'}
              </label>
              <input
                id="qr-aes-key"
                className="cloud-input"
                type="password"
                placeholder={usesPassKey ? 'At least 8 characters' : '44-character Base64 key'}
                value={keyInput}
                onChange={(event) => setKeyInput(event.target.value)}
                autoComplete="off"
              />
              <p className="cloud-hint">
                {usesPassKey
                  ? 'This payload carries a salt, so the PASS KEY is stretched with PBKDF2-SHA256 exactly like the file vault.'
                  : 'Use the Base64 key shown by the AES message tool. Keys are never stored or sent anywhere.'}
              </p>
            </div>

            <div className="cloud-field">
              <label className="cloud-label" htmlFor="qr-aes-iv">
                IV (Base64){parsed?.iv ? ' — detected from the QR code' : ''}
              </label>
              <input
                id="qr-aes-iv"
                className="cloud-input"
                type="text"
                placeholder="16-character Base64 IV"
                value={parsed?.iv || ivInput}
                onChange={(event) => setIvInput(event.target.value)}
                readOnly={Boolean(parsed?.iv)}
                autoComplete="off"
              />
            </div>
          </>
        )}

        <div className="cloud-actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            <Icon name="unlock" size={16} />
            {busy ? 'Decrypting…' : 'Decrypt payload'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => copyText(payload, 'payload')}
            disabled={!payload.trim()}
          >
            <Icon name={copied === 'payload' ? 'check' : 'copy'} size={16} />
            {copied === 'payload' ? 'Copied' : 'Copy payload'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={reset}>
            <Icon name="close" size={16} />
            Clear
          </button>
        </div>

        {plaintext && (
          <div className="cloud-field">
            <label className="cloud-label" htmlFor="qr-plaintext">
              Decrypted message
            </label>
            <textarea id="qr-plaintext" className="cloud-textarea" rows={4} value={plaintext} readOnly />
            <div className="cloud-actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => copyText(plaintext, 'plain')}>
                <Icon name={copied === 'plain' ? 'check' : 'copy'} size={16} />
                {copied === 'plain' ? 'Copied' : 'Copy message'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

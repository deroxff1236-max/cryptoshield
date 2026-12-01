/**
 * CryptoShield QR payloads.
 *
 * A scanned QR code is just text, so a code produced here can be tagged with a
 * small envelope that tells the scanner which algorithm produced it. The
 * envelope deliberately never carries a secret: Caesar shifts and Vigenère
 * keywords are key material, so only the algorithm, the ciphertext and the
 * AES IV (which is public and required for decryption) travel in the code.
 *
 *   CSQR1:{"a":"caesar","ct":"KHOOR ZRUOG"}
 *   CSQR1:{"a":"aes","ct":"…","iv":"…"}
 *
 * Anything that does not start with the prefix is treated as plain text.
 */
export const QR_PREFIX = 'CSQR1:';
export const QR_PAYLOAD_MAX = 2000;

const ALGORITHMS = new Set(['caesar', 'vigenere', 'aes']);
const IV_BASE64_LENGTH = 16;

export const PAYLOAD_LABELS = {
  caesar: 'Caesar cipher',
  vigenere: 'Vigenère cipher',
  aes: 'AES-256-GCM',
};

/** True when the text is a CryptoShield envelope (not just any text). */
export function isQrPayload(text) {
  return typeof text === 'string' && text.trim().startsWith(QR_PREFIX);
}

/**
 * Wrap a ciphertext in a scannable envelope.
 * Returns the exact string to encode; throws a readable error on bad input.
 */
export function packQrPayload({ algorithm, ciphertext, iv, salt } = {}) {
  const alg = String(algorithm ?? '').trim().toLowerCase();
  if (!ALGORITHMS.has(alg)) {
    throw new Error('Choose Caesar, Vigenère or AES-256-GCM before tagging the payload.');
  }
  const ct = String(ciphertext ?? '');
  if (ct.trim() === '') {
    throw new Error('Enter the ciphertext you want to encode.');
  }

  const body = { a: alg, ct };
  if (alg === 'aes') {
    const ivValue = String(iv ?? '').trim();
    if (ivValue === '') {
      throw new Error('AES payloads need the Base64 IV shown when the message was encrypted.');
    }
    if (ivValue.length !== IV_BASE64_LENGTH) {
      throw new Error(`The IV must be ${IV_BASE64_LENGTH} Base64 characters (12 bytes).`);
    }
    body.iv = ivValue;
    if (salt) body.salt = String(salt).trim();
  }

  const packed = QR_PREFIX + JSON.stringify(body);
  if (packed.length > QR_PAYLOAD_MAX) {
    throw new Error(
      `That payload is ${packed.length} characters, which is too long for a reliable QR code. Keep it under ${QR_PAYLOAD_MAX}.`,
    );
  }
  return packed;
}

/**
 * Read an envelope. Returns null for plain text or anything malformed, so the
 * scanner can fall back to treating the scan as an ordinary string.
 */
export function parseQrPayload(text) {
  if (!isQrPayload(text)) return null;

  let body;
  try {
    body = JSON.parse(text.trim().slice(QR_PREFIX.length));
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object') return null;

  const algorithm = String(body.a ?? '').toLowerCase();
  if (!ALGORITHMS.has(algorithm)) return null;

  const ciphertext = typeof body.ct === 'string' ? body.ct : '';
  if (ciphertext.trim() === '') return null;

  const payload = { algorithm, ciphertext, iv: '', salt: '' };
  if (algorithm === 'aes') {
    const iv = typeof body.iv === 'string' ? body.iv.trim() : '';
    if (iv.length !== IV_BASE64_LENGTH) return null;
    payload.iv = iv;
    if (typeof body.salt === 'string' && body.salt.trim() !== '') {
      payload.salt = body.salt.trim();
    }
  }
  return payload;
}

/** Short human description used in the scanner status line. */
export function describeQrPayload(payload) {
  if (!payload) return 'Plain text payload';
  const label = PAYLOAD_LABELS[payload.algorithm] ?? payload.algorithm;
  return payload.algorithm === 'aes'
    ? `${label} ciphertext with its IV${payload.salt ? ' and salt' : ''}`
    : `${label} ciphertext`;
}

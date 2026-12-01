/**
 * Browser-side file cryptography for the vault.
 *
 * Files are encrypted with AES-256-GCM *before* they leave the device. The
 * AES-256 key is derived from the user's PASS KEY with PBKDF2-SHA256 and a
 * random 16-byte salt. Only the IV, salt and ciphertext are uploaded, so the
 * server can never read a file and never sees the PASS KEY.
 */
import { base64ToBytes, bytesToBase64 } from './encoding.js';

export const MAX_FILE_BYTES = 40 * 1024 * 1024;
export const PASS_KEY_MIN_LENGTH = 9;
const PBKDF2_ITERATIONS = 210000;
const IV_BYTES = 12;
const SALT_BYTES = 16;
const encoder = new TextEncoder();

export const KIND_LABELS = {
  image: 'Image',
  document: 'Document',
  audio: 'Audio',
  video: 'Video',
  archive: 'Archive',
  other: 'File',
};

const EXT_KINDS = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'heic', 'avif', 'tif', 'tiff'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma'],
  video: ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', 'ogv', 'wmv'],
  document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'md', 'json', 'rtf', 'odt'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
};

/**
 * A PASS KEY accepts any characters — letters, digits, symbols, spaces or
 * non-ASCII text. The only rule is that it must be longer than 8 characters.
 * Returns an empty string when the value is usable, otherwise a message.
 */
export function validatePassKey(value) {
  const passKey = String(value ?? '');
  if (passKey.length === 0) return 'Type a PASS KEY first.';
  if (passKey.length < PASS_KEY_MIN_LENGTH) {
    return `Your PASS KEY must be more than 8 characters (${passKey.length} typed, 9 needed).`;
  }
  return '';
}

export function detectKind(file) {
  const type = String(file?.type || '').toLowerCase();
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  if (type === 'application/pdf' || type.startsWith('text/')) return 'document';

  const ext = String(file?.name || '').split('.').pop()?.toLowerCase() ?? '';
  for (const [kind, list] of Object.entries(EXT_KINDS)) {
    if (list.includes(ext)) return kind;
  }
  return 'other';
}

export function formatBytes(value) {
  const bytes = Number(value) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function deriveKey(passKey, salt) {
  const problem = validatePassKey(passKey);
  if (problem) throw new Error(problem);
  const base = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(passKey)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptFileBytes(bytes, { passKey } = {}) {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error('That file is empty, so there is nothing to encrypt.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await deriveKey(passKey, salt);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return {
    cipher,
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
  };
}

export async function decryptFileBytes(cipher, { passKey, iv, salt } = {}) {
  try {
    const ivBytes = base64ToBytes(String(iv ?? ''));
    if (ivBytes.length !== IV_BYTES) throw new Error('bad iv');
    const saltBytes = base64ToBytes(String(salt ?? ''));
    if (saltBytes.length !== SALT_BYTES) throw new Error('bad salt');
    const key = await deriveKey(passKey, saltBytes);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, key, cipher);
    return new Uint8Array(plain);
  } catch (error) {
    if (/PASS KEY/i.test(error?.message ?? '')) throw error;
    throw new Error('Wrong pass key or damaged file: decryption failed.');
  }
}

export function downloadBytes(bytes, filename, type = 'application/octet-stream') {
  const blob = new Blob([bytes], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

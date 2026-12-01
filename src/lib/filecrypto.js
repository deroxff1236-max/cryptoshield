/**
 * Browser-side file cryptography for the vault.
 *
 * Files are encrypted with AES-256-GCM *before* they leave the device. The key
 * is either a random 32-byte Base64 key (shown once, saved by the user) or a
 * passphrase stretched with PBKDF2-SHA256. Only the IV, salt and ciphertext are
 * uploaded, so the server can never read a file.
 */
import { base64ToBytes, bytesToBase64 } from './encoding.js';

export const MAX_FILE_BYTES = 40 * 1024 * 1024;
const PBKDF2_ITERATIONS = 210000;
const KEY_BYTES = 32;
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

export function generateFileKey() {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

export function isValidKey(value) {
  try {
    return base64ToBytes(String(value ?? '').trim()).length === KEY_BYTES;
  } catch {
    return false;
  }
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

async function importRawKey(base64) {
  if (!isValidKey(base64)) {
    throw new Error('That file key is not a 32-byte Base64 key.');
  }
  return crypto.subtle.importKey('raw', base64ToBytes(String(base64).trim()), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

async function deriveKey(passphrase, salt) {
  if (String(passphrase ?? '').length < 8) {
    throw new Error('Use a passphrase with at least 8 characters.');
  }
  const base = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(passphrase)),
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

async function resolveKey({ mode, secret, salt }) {
  return mode === 'passphrase' ? deriveKey(secret, salt) : importRawKey(secret);
}

export async function encryptFileBytes(bytes, { mode = 'key', secret } = {}) {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error('That file is empty, so there is nothing to encrypt.');
  }
  const salt = mode === 'passphrase' ? crypto.getRandomValues(new Uint8Array(SALT_BYTES)) : null;
  const key = await resolveKey({ mode, secret, salt });
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return {
    cipher,
    iv: bytesToBase64(iv),
    salt: salt ? bytesToBase64(salt) : null,
  };
}

export async function decryptFileBytes(cipher, { mode = 'key', secret, iv, salt }) {
  try {
    const ivBytes = base64ToBytes(String(iv ?? ''));
    if (ivBytes.length !== IV_BYTES) throw new Error('bad iv');
    const saltBytes = mode === 'passphrase' ? base64ToBytes(String(salt ?? '')) : null;
    if (mode === 'passphrase' && saltBytes.length !== SALT_BYTES) throw new Error('bad salt');
    const key = await resolveKey({ mode, secret, salt: saltBytes });
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, key, cipher);
    return new Uint8Array(plain);
  } catch (error) {
    if (/passphrase|file key/i.test(error?.message ?? '')) throw error;
    throw new Error('Wrong key or damaged file: decryption failed.');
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

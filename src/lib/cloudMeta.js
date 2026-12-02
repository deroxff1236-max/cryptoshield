/**
 * Pure helpers shared by the Supabase data layer.
 *
 * These are kept free of any client import so they can be unit tested in Node
 * (scripts/test-supabase.js) without a browser or a network connection.
 */

export const HISTORY_LIMIT = 50;
export const OUTPUT_LIMIT = 4000;
export const MESSAGE_LIMIT = 100;
export const CIPHERTEXT_LIMIT = 8000;
export const IV_LIMIT = 64;
export const LABEL_LIMIT = 120;
export const LOG_LIMIT = 150;
export const DETAIL_LIMIT = 300;
export const FILE_NAME_LIMIT = 200;
export const KIND_LIMIT = 40;
export const MAX_LENGTH = 10000000;

export const HISTORY_COLUMNS =
  'id, user_id, algorithm, operation_type, encrypted_output, details, input_length, output_length, source, file_name, kind, created_at';

export const LOG_COLUMNS = 'id, user_id, action, detail, severity, context, created_at';

export const MESSAGE_COLUMNS = 'id, user_id, label, algorithm, ciphertext, iv, created_at';

export const ALGORITHM_LABELS = {
  caesar: 'Caesar Cipher',
  vigenere: 'Vigenère Cipher',
  aes: 'AES-256-GCM',
};

/** Human readable labels for the audit log entries written per account. */
export const LOG_ACTIONS = {
  register: 'Account created',
  login: 'Signed in',
  logout: 'Signed out',
  encrypt: 'Message encrypted',
  decrypt: 'Message decrypted',
  upload: 'File encrypted',
  download: 'File downloaded',
  delete: 'Item deleted',
  feedback: 'Feedback sent',
  password_reset: 'Password reset requested',
  password_change: 'Password changed',
  profile: 'Profile updated',
  settings: 'Settings updated',
};

const SEVERITIES = new Set(['info', 'success', 'warning']);

/** Context keys that are safe to keep: descriptions only, never secrets. */
const CONTEXT_KEYS = ['mode', 'algorithm', 'kind', 'fileName', 'bytes', 'tab', 'reason'];

/** Maps any internal operation wording onto the stored vocabulary. */
export function normalizeOperation(value) {
  const raw = String(value || '').toLowerCase();
  if (raw === 'decrypt' || raw === 'decrypted' || raw === 'decryption') return 'decrypt';
  if (raw === 'generate' || raw === 'generated') return 'generate';
  return 'encrypt';
}

export function algorithmLabel(algorithm) {
  if (!algorithm) return 'Unknown';
  return ALGORITHM_LABELS[algorithm] || String(algorithm).slice(0, 60);
}

/** Optional ciphertext metadata, trimmed to the column limit. Never plaintext. */
export function safeOutput(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, OUTPUT_LIMIT);
}

/** Saved ciphertext for the encrypted_messages table. Never plaintext. */
export function safeCiphertext(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, CIPHERTEXT_LIMIT);
}

/**
 * The AES-GCM IV is public data, not a secret: it is stored so the ciphertext can
 * be decrypted again, and it is useless without the user's PASS KEY.
 */
export function safeIv(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^[A-Za-z0-9+/=_-]+$/.test(trimmed)) return null;
  return trimmed.slice(0, IV_LIMIT);
}

/** A short user caption for a saved ciphertext — never the message body. */
export function safeLabel(value) {
  return safeDetail(value).slice(0, LABEL_LIMIT);
}

export function normalizeAction(value) {
  const raw = String(value || '').toLowerCase();
  return Object.hasOwn(LOG_ACTIONS, raw) ? raw : 'settings';
}

export function normalizeSeverity(value) {
  const raw = String(value || 'info').toLowerCase();
  return SEVERITIES.has(raw) ? raw : 'info';
}

/** One-line, bounded log message. Callers must not pass plaintext or keys. */
export function safeDetail(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, DETAIL_LIMIT);
}

/** Keeps a small, whitelisted set of descriptive fields for an operation. */
export function safeContext(input) {
  if (!input || typeof input !== 'object') return {};
  const out = {};
  for (const key of CONTEXT_KEYS) {
    const value = input[key];
    if (value === null || value === undefined) continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = Math.min(Math.max(Math.trunc(value), 0), MAX_LENGTH);
    } else if (typeof value === 'string') {
      const text = safeDetail(value).slice(0, 120);
      if (text) out[key] = text;
    }
  }
  return out;
}

export function safeLength(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.min(Math.trunc(number), MAX_LENGTH);
}

export function safeFileName(value) {
  if (typeof value !== 'string') return null;
  const name = value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, FILE_NAME_LIMIT);
  return name || null;
}

export function safeKind(value) {
  if (typeof value !== 'string') return null;
  const kind = value.trim().slice(0, KIND_LIMIT);
  return kind || null;
}

/** 'message' or 'file' — the two places an operation can start from. */
export function normalizeSource(value) {
  return String(value || '').toLowerCase() === 'file' ? 'file' : 'message';
}

export function describeSource(value) {
  return normalizeSource(value) === 'file' ? 'File' : 'Message';
}

export function describeSupabaseError(error) {
  const message = String(error?.message || error || 'Unknown Supabase error');
  if (/relation .* does not exist|schema cache|Could not find the table/i.test(message)) {
    return 'The Supabase tables are missing. Run supabase/schema.sql in your Supabase SQL editor, then reload.';
  }
  if (/row-level security|permission denied/i.test(message)) {
    return 'Supabase blocked that action (row-level security). Sign in again and retry.';
  }
  if (/jwt|token|not authenticated/i.test(message)) {
    return 'Your session expired. Please sign in again.';
  }
  return message;
}

/** Groups history rows into algorithm usage counts for the dashboard. */
export function summarizeAlgorithms(entries = []) {
  const counts = new Map();
  for (const entry of entries) {
    const name = entry?.algorithm || 'Unknown';
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([algorithm, count]) => ({ algorithm, count }))
    .sort((a, b) => b.count - a.count || a.algorithm.localeCompare(b.algorithm));
}

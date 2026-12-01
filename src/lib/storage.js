/**
 * Local-only persistence. Everything lives in this browser's localStorage:
 * no message, ciphertext or key is ever sent to a server.
 *
 * History entries deliberately store only a short ciphertext preview - never
 * the secret key and never the decrypted plaintext.
 */
import { truncate } from './encoding.js';

const HISTORY_KEY = 'cryptoshield.history.v1';
const STATS_KEY = 'cryptoshield.stats.v1';
const THEME_KEY = 'cryptoshield.theme.v1';
const FEEDBACK_KEY = 'cryptoshield.feedback.v1';
const HISTORY_LIMIT = 30;

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadStats() {
  const stored = readJson(STATS_KEY, null);
  const encrypted = Number(stored?.encrypted);
  const decrypted = Number(stored?.decrypted);
  return {
    encrypted: Number.isFinite(encrypted) && encrypted >= 0 ? Math.floor(encrypted) : 0,
    decrypted: Number.isFinite(decrypted) && decrypted >= 0 ? Math.floor(decrypted) : 0,
  };
}

export function saveStats(stats) {
  writeJson(STATS_KEY, { encrypted: stats.encrypted, decrypted: stats.decrypted });
}

export function loadHistory() {
  const stored = readJson(HISTORY_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((entry) => entry && typeof entry === 'object' && typeof entry.algorithm === 'string')
    .slice(0, HISTORY_LIMIT)
    .map((entry) => ({
      id: String(entry.id ?? `${entry.at ?? 0}-${Math.random().toString(36).slice(2, 8)}`),
      algorithm: entry.algorithm,
      mode: entry.mode === 'decrypted' ? 'decrypted' : 'encrypted',
      preview: truncate(entry.preview ?? '', 90),
      length: Number(entry.length) || 0,
      at: Number(entry.at) || Date.now(),
    }));
}

export function addHistoryEntry(list, { algorithm, mode, preview, length }) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    algorithm,
    mode: mode === 'decrypted' ? 'decrypted' : 'encrypted',
    preview: truncate(preview, 90),
    length: Number(length) || 0,
    at: Date.now(),
  };
  const next = [entry, ...(Array.isArray(list) ? list : [])].slice(0, HISTORY_LIMIT);
  writeJson(HISTORY_KEY, next);
  return next;
}

export function clearHistory() {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    /* storage may be blocked */
  }
  return [];
}

export function loadTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme === 'light' ? 'light' : 'dark');
  } catch {
    /* storage may be blocked */
  }
}

export function loadFeedback() {
  const stored = readJson(FEEDBACK_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveFeedback(entry) {
  const next = [entry, ...loadFeedback()].slice(0, 20);
  writeJson(FEEDBACK_KEY, next);
  return next;
}

export function clearFeedback() {
  try {
    window.localStorage.removeItem(FEEDBACK_KEY);
  } catch {
    /* storage may be blocked */
  }
}

export function formatTimestamp(ts) {
  const diff = Date.now() - Number(ts || 0);
  if (!Number.isFinite(diff) || diff < 0) return 'just now';
  if (diff < 60_000) return 'just now';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(Number(ts)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

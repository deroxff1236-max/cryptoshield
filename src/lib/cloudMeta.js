/**
 * Pure helpers shared by the Supabase data layer.
 *
 * These are kept free of any client import so they can be unit tested in Node
 * (scripts/test-supabase.js) without a browser or a network connection.
 */

export const HISTORY_LIMIT = 50;
export const OUTPUT_LIMIT = 4000;

export const ALGORITHM_LABELS = {
  caesar: 'Caesar Cipher',
  vigenere: 'Vigenère Cipher',
  aes: 'AES-256-GCM',
  qr: 'QR Generator',
};

/** Maps any internal operation wording onto the stored vocabulary. */
export function normalizeOperation(value) {
  const raw = String(value || '').toLowerCase();
  if (raw === 'decrypt' || raw === 'decrypted' || raw === 'decryption') return 'decrypt';
  if (raw === 'generate' || raw === 'generated' || raw === 'qr') return 'generate';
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

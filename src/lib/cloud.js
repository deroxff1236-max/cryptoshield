/**
 * Supabase data access for the signed-in user's dashboard and history.
 *
 * Privacy rules enforced here:
 *  - No plaintext message is ever sent to the database.
 *  - No PASS KEY, password or other secret is ever sent to the database.
 *  - Only algorithm name, operation type, and optional ciphertext are stored.
 *
 * Every query relies on Row Level Security (see supabase/schema.sql) as the real
 * access control; the user id filters are for correctness, not security.
 */
import { getSupabase } from './supabase.js';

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

export async function supabaseReady() {
  return Boolean(await getSupabase());
}

async function client() {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Supabase is not connected. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings → Environment variables.');
  return supabase;
}

/** Creates the profile row for a new account (idempotent). */
export async function ensureProfile(user) {
  if (!user?.id) return null;
  const supabase = await getSupabase();
  if (!supabase) return null;
  const email = String(user.email || '').slice(0, 320);
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, email }, { onConflict: 'id', ignoreDuplicates: true });
  // A duplicate profile is expected for returning users; anything else is real.
  if (error && !/duplicate|conflict/i.test(error.message)) return null;
  return true;
}

export async function fetchProfile(userId) {
  const supabase = await client();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, created_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(describeSupabaseError(error));
  return data ?? null;
}

/**
 * Records one operation. Only metadata plus optional ciphertext is stored.
 * Counter increments go through the bump_user_activity RPC so the client can
 * never write another user's row.
 */
export async function recordEncryption({ userId, algorithm, operationType, encryptedOutput = null }) {
  if (!userId) return null;
  const supabase = await client();
  const operation = normalizeOperation(operationType);

  const { data, error } = await supabase
    .from('encryption_history')
    .insert({
      user_id: userId,
      algorithm: algorithmLabel(algorithm),
      operation_type: operation,
      encrypted_output: safeOutput(encryptedOutput),
    })
    .select('id, user_id, algorithm, operation_type, encrypted_output, created_at')
    .single();
  if (error) throw new Error(describeSupabaseError(error));

  if (operation === 'encrypt' || operation === 'decrypt') {
    const { error: rpcError } = await supabase.rpc('bump_user_activity', {
      p_encryption: operation === 'encrypt' ? 1 : 0,
      p_decryption: operation === 'decrypt' ? 1 : 0,
    });
    // The history row is the important record; a counter hiccup must not lose it.
    if (rpcError) console.warn('[cloud] activity counter not updated:', rpcError.message);
  }

  return data;
}

export async function fetchHistory(userId, limit = HISTORY_LIMIT) {
  const supabase = await client();
  const { data, error } = await supabase
    .from('encryption_history')
    .select('id, algorithm, operation_type, encrypted_output, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(describeSupabaseError(error));
  return data ?? [];
}

export async function deleteHistoryEntry(id) {
  const supabase = await client();
  const { error } = await supabase.from('encryption_history').delete().eq('id', id);
  if (error) throw new Error(describeSupabaseError(error));
  return true;
}

export async function clearHistory(userId) {
  const supabase = await client();
  const { error } = await supabase.from('encryption_history').delete().eq('user_id', userId);
  if (error) throw new Error(describeSupabaseError(error));
  return true;
}

export async function fetchActivity(userId) {
  const supabase = await client();
  const { data, error } = await supabase
    .from('user_activity')
    .select('id, encryption_count, decryption_count, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(describeSupabaseError(error));
  return data ?? null;
}

/** Groups history rows into algorithm usage counts for the dashboard. */
export function summarizeAlgorithms(entries = []) {
  const counts = new Map();
  for (const entry of entries) {
    const name = entry.algorithm || 'Unknown';
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([algorithm, count]) => ({ algorithm, count }))
    .sort((a, b) => b.count - a.count || a.algorithm.localeCompare(b.algorithm));
}

/** One round trip set for the account dashboard. */
export async function fetchDashboard(userId) {
  const [profile, activity, history] = await Promise.all([
    fetchProfile(userId).catch(() => null),
    fetchActivity(userId).catch(() => null),
    fetchHistory(userId, HISTORY_LIMIT),
  ]);
  return {
    profile,
    activity,
    history,
    algorithms: summarizeAlgorithms(history),
  };
}

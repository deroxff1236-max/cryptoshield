/**
 * Supabase data access for the signed-in user's dashboard and history.
 *
 * Privacy rules enforced here:
 *  - No plaintext message is ever sent to the database.
 *  - No PASS KEY, password, IV or other secret is ever sent to the database.
 *  - Only algorithm name, operation type, optional ciphertext, descriptive
 *    details (lengths, source, file name) and short log summaries are stored.
 *
 * Every query relies on Row Level Security (see supabase/schema.sql) as the real
 * access control; the user id filters are for correctness, not security.
 */
import { getSupabase } from './supabase.js';
import {
  ALGORITHM_LABELS,
  HISTORY_COLUMNS,
  HISTORY_LIMIT,
  LOG_COLUMNS,
  LOG_LIMIT,
  MESSAGE_COLUMNS,
  MESSAGE_LIMIT,
  OUTPUT_LIMIT,
  algorithmLabel,
  describeSupabaseError,
  normalizeAction,
  normalizeOperation,
  normalizeSeverity,
  normalizeSource,
  safeCiphertext,
  safeContext,
  safeDetail,
  safeFileName,
  safeIv,
  safeKind,
  safeLabel,
  safeLength,
  safeOutput,
  summarizeAlgorithms,
} from './cloudMeta.js';

export {
  ALGORITHM_LABELS,
  HISTORY_LIMIT,
  LOG_LIMIT,
  MESSAGE_LIMIT,
  OUTPUT_LIMIT,
  algorithmLabel,
  describeSupabaseError,
  normalizeOperation,
  safeOutput,
  summarizeAlgorithms,
};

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
export async function recordEncryption({
  userId,
  algorithm,
  operationType,
  encryptedOutput = null,
  details = {},
  inputLength = null,
  outputLength = null,
  source = 'message',
  fileName = null,
  kind = null,
}) {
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
      details: safeContext(details),
      input_length: safeLength(inputLength),
      output_length: safeLength(outputLength),
      source: normalizeSource(source),
      file_name: safeFileName(fileName),
      kind: safeKind(kind),
    })
    .select(HISTORY_COLUMNS)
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
    .select(HISTORY_COLUMNS)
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

/* ------------------------------------------------------- activity logs -- */

/**
 * Writes one audit-log row for the signed-in user.
 * Logging must never break a user action, so failures are reported to the
 * console instead of thrown. Nothing secret is ever passed in here.
 */
export async function recordLog({ userId, action, detail = '', severity = 'info', context = {} }) {
  if (!userId) return null;
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('activity_logs')
    .insert({
      user_id: userId,
      action: normalizeAction(action),
      detail: safeDetail(detail),
      severity: normalizeSeverity(severity),
      context: safeContext(context),
    })
    .select(LOG_COLUMNS)
    .single();
  if (error) {
    console.warn('[cloud] activity log not stored:', error.message);
    return null;
  }
  return data;
}

export async function fetchLogs(userId, limit = LOG_LIMIT) {
  const supabase = await client();
  const { data, error } = await supabase
    .from('activity_logs')
    .select(LOG_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(describeSupabaseError(error));
  return data ?? [];
}

export async function deleteLog(id) {
  const supabase = await client();
  const { error } = await supabase.from('activity_logs').delete().eq('id', id);
  if (error) throw new Error(describeSupabaseError(error));
  return true;
}

export async function clearLogs(userId) {
  const supabase = await client();
  const { error } = await supabase.from('activity_logs').delete().eq('user_id', userId);
  if (error) throw new Error(describeSupabaseError(error));
  return true;
}

/** One round trip set for the account dashboard. */
export async function fetchDashboard(userId) {
  const [profile, activity, history, logs] = await Promise.all([
    fetchProfile(userId).catch(() => null),
    fetchActivity(userId).catch(() => null),
    fetchHistory(userId, HISTORY_LIMIT),
    fetchLogs(userId, 8).catch(() => []),
  ]);
  return {
    profile,
    activity,
    history,
    logs,
    algorithms: summarizeAlgorithms(history),
  };
}

/* ------------------------------------------------ saved encrypted messages -- */

/**
 * Saves one ciphertext to the signed-in user's encrypted_messages table.
 *
 * Stored: the ciphertext, the algorithm label, the public AES-GCM IV and an
 * optional short caption.
 * Never stored: the plaintext message, the PASS KEY, the password or any key
 * material — there is no column for them and none is sent.
 */
export async function saveEncryptedMessage({ userId, algorithm, ciphertext, iv = null, label = '' }) {
  if (!userId) throw new Error('Sign in to save an encrypted message.');
  const body = safeCiphertext(ciphertext);
  if (!body) throw new Error('There is no ciphertext to save.');
  const supabase = await client();
  const { data, error } = await supabase
    .from('encrypted_messages')
    .insert({
      user_id: userId,
      algorithm: algorithmLabel(algorithm),
      ciphertext: body,
      iv: safeIv(iv),
      label: safeLabel(label),
    })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) throw new Error(describeSupabaseError(error));
  return data;
}

export async function fetchEncryptedMessages(userId, limit = MESSAGE_LIMIT) {
  const supabase = await client();
  const { data, error } = await supabase
    .from('encrypted_messages')
    .select(MESSAGE_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(describeSupabaseError(error));
  return data ?? [];
}

export async function deleteEncryptedMessage(id) {
  const supabase = await client();
  const { error } = await supabase.from('encrypted_messages').delete().eq('id', id);
  if (error) throw new Error(describeSupabaseError(error));
  return true;
}

export async function clearEncryptedMessages(userId) {
  const supabase = await client();
  const { error } = await supabase.from('encrypted_messages').delete().eq('user_id', userId);
  if (error) throw new Error(describeSupabaseError(error));
  return true;
}

/**
 * Supabase configuration + access-token verification for the vault API.
 *
 * The browser signs in with Supabase Auth and sends the resulting access token
 * as `Authorization: Bearer <token>`. The server verifies that token against
 * the Supabase Auth API using the *publishable* key, so the vault can keep one
 * bucket per Supabase account without ever holding a service_role key.
 *
 * Only the publishable/anon key is ever read here. A service_role key is never
 * needed by this app and is never read or returned to the browser.
 */

const CACHE_TTL_MS = 5 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

/** token -> { user, expiresAt } */
const tokenCache = new Map();

function readSupabaseEnv() {
  const url = String(process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

  if (!url || !key) return null;

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  return { url, key };
}

/** True when the deployment has a Supabase URL and publishable key. */
export function supabaseConfigured() {
  return readSupabaseEnv() !== null;
}

/**
 * Public client configuration. Safe to send to the browser: the publishable key
 * is designed to be public and every table is protected by Row Level Security.
 */
export function publicSupabaseConfig() {
  const env = readSupabaseEnv();
  if (!env) return { configured: false, url: null, publishableKey: null };
  return { configured: true, url: env.url, publishableKey: env.key };
}

function pruneCache(now) {
  for (const [token, entry] of tokenCache) {
    if (entry.expiresAt <= now) tokenCache.delete(token);
  }
  if (tokenCache.size > MAX_CACHE_ENTRIES) {
    const overflow = tokenCache.size - MAX_CACHE_ENTRIES;
    let removed = 0;
    for (const token of tokenCache.keys()) {
      tokenCache.delete(token);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

/**
 * Verifies a Supabase access token and returns a minimal user record, or null.
 * Results are cached briefly so vault browsing does not hammer the Auth API.
 */
export async function verifySupabaseToken(token) {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (trimmed.length < 20 || trimmed.length > 4096) return null;

  const env = readSupabaseEnv();
  if (!env) return null;

  const now = Date.now();
  const cached = tokenCache.get(trimmed);
  if (cached && cached.expiresAt > now) return cached.user;

  try {
    const response = await fetch(`${env.url}/auth/v1/user`, {
      headers: { apikey: env.key, Authorization: `Bearer ${trimmed}` },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      tokenCache.set(trimmed, { user: null, expiresAt: now + NEGATIVE_TTL_MS });
      return null;
    }

    const data = await response.json();
    if (!data || typeof data.id !== 'string' || !data.id) {
      tokenCache.set(trimmed, { user: null, expiresAt: now + NEGATIVE_TTL_MS });
      return null;
    }

    const meta = data.user_metadata && typeof data.user_metadata === 'object' ? data.user_metadata : {};
    const email = typeof data.email === 'string' ? data.email : '';
    const rawName = meta.full_name || meta.name || (email ? email.split('@')[0] : 'Account');

    const user = {
      id: data.id,
      email,
      name: String(rawName).slice(0, 60),
      createdAt: typeof data.created_at === 'string' ? data.created_at : null,
      provider: 'supabase',
    };

    pruneCache(now);
    tokenCache.set(trimmed, { user, expiresAt: now + CACHE_TTL_MS });
    return user;
  } catch {
    return null;
  }
}

/** Test helper: drops cached token results. */
export function clearTokenCache() {
  tokenCache.clear();
}

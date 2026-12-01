/**
 * Supabase browser client.
 *
 * Configuration comes from the deployment environment and is fetched at runtime
 * from /api/config, so the same build works with or without Supabase. Only the
 * publishable (anon) key is ever handled here — a service_role key must never
 * reach the browser, and this app never needs one.
 *
 * The client is created lazily and cached, because supabase-js is only needed
 * once Supabase is actually configured.
 */
import { createClient } from '@supabase/supabase-js';

let configPromise = null;
let client = null;

function buildTimeConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) return { configured: true, url: String(url), publishableKey: String(key) };
  return null;
}

const NOT_CONFIGURED = { configured: false, url: null, publishableKey: null };

/** Reads the runtime configuration once and reuses the result. */
export async function loadSupabaseConfig() {
  if (!configPromise) {
    configPromise = (async () => {
      try {
        const response = await fetch('/api/config', { headers: { Accept: 'application/json' } });
        if (response.ok) {
          const data = await response.json();
          const config = data?.supabase;
          if (config?.configured && config.url && config.publishableKey) {
            return { configured: true, url: String(config.url), publishableKey: String(config.publishableKey) };
          }
          // Server answered and Supabase is not set up: do not fall back to
          // build-time values that would contradict it.
          return NOT_CONFIGURED;
        }
      } catch {
        /* offline or static preview — try build-time config below */
      }
      return buildTimeConfig() ?? NOT_CONFIGURED;
    })();
  }
  return configPromise;
}

/** Returns a ready Supabase client, or null when Supabase is not configured. */
export async function getSupabase() {
  if (client) return client;
  const config = await loadSupabaseConfig();
  if (!config.configured) return null;

  client = createClient(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
    },
  });
  return client;
}

/** Test helper: forget the cached client/config (not used by the app). */
export function resetSupabaseClient() {
  client = null;
  configPromise = null;
}

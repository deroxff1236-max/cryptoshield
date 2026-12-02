/**
 * Browser-side login throttling.
 *
 * This is a usability guard, not the real access control: Supabase Auth and the
 * local server both rate limit sign-in attempts themselves. Keeping a counter in
 * localStorage stops casual password guessing from the same browser and shows
 * the user exactly how long they have to wait.
 */

const STORAGE_KEY = 'cryptoshield:login-attempts';
const MAX_ATTEMPTS = 5;
const BASE_LOCK_MS = 60 * 1000;
const MAX_LOCK_MS = 15 * 60 * 1000;

function storage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readAll() {
  const store = storage();
  if (!store) return {};
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(value) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* Storage may be full or blocked; throttling simply stays in memory. */
  }
}

const keyFor = (email) => String(email || '').trim().toLowerCase().slice(0, 320);

/**
 * Current lock state for an email address.
 * @returns {{ locked: boolean, retryAfterMs: number, attempts: number }}
 */
export function lockState(email, now = Date.now()) {
  const key = keyFor(email);
  const record = readAll()[key];
  if (!key || !record) return { locked: false, retryAfterMs: 0, attempts: 0 };
  const until = Number(record.until) || 0;
  const attempts = Number(record.attempts) || 0;
  if (until > now) return { locked: true, retryAfterMs: until - now, attempts };
  return { locked: false, retryAfterMs: 0, attempts: until ? 0 : attempts };
}

/** Records a failed attempt and returns the new lock state. */
export function recordFailure(email, now = Date.now()) {
  const key = keyFor(email);
  if (!key) return { locked: false, retryAfterMs: 0, attempts: 0 };
  const all = readAll();
  const previous = all[key] || {};
  // A previous lock that has expired starts a fresh attempt window.
  const attempts = (Number(previous.until) || 0) > now ? Number(previous.attempts) || 0 : (Number(previous.attempts) || 0) + 1;
  let until = 0;
  if (attempts >= MAX_ATTEMPTS) {
    const over = attempts - MAX_ATTEMPTS;
    const wait = Math.min(BASE_LOCK_MS * 2 ** over, MAX_LOCK_MS);
    until = now + wait;
  }
  all[key] = { attempts, until };
  writeAll(all);
  return { locked: until > now, retryAfterMs: until > now ? until - now : 0, attempts };
}

/** Clears the counter after a successful sign-in. */
export function clearFailures(email) {
  const key = keyFor(email);
  if (!key) return;
  const all = readAll();
  if (all[key]) {
    delete all[key];
    writeAll(all);
  }
}

export function formatWait(ms) {
  const seconds = Math.max(0, Math.ceil(Number(ms) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} min`;
}

export const LOGIN_MAX_ATTEMPTS = MAX_ATTEMPTS;

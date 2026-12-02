/**
 * JSON API for accounts, the encrypted file vault and audit logs.
 *
 * The server only ever receives ciphertext plus public metadata (IV, salt,
 * key mode). The PASS KEY stays in the browser.
 */
import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword, newSessionToken, hashToken } from './auth.js';
import * as store from './store.js';
import { publicSupabaseConfig, verifySupabaseToken } from './supabaseAuth.js';

const SESSION_COOKIE = 'cs_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
const MAX_JSON_BYTES = 256 * 1024;
const KINDS = ['image', 'document', 'audio', 'video', 'archive', 'other'];
const KEY_MODES = ['passkey'];
const LOG_ACTIONS = [
  'register',
  'login',
  'logout',
  'encrypt',
  'upload',
  'download',
  'decrypt',
  'delete',
  'feedback',
];

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* --------------------------------------------------------------- helpers -- */

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...SECURITY_HEADERS,
  });
  res.end(body);
}

function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    out[key] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

function isSecureRequest(req) {
  return (
    req.socket?.encrypted === true ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https'
  );
}

function setSessionCookie(req, res, token) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function currentUser(req) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) return null;
  const session = store.findSession(hashToken(token));
  if (!session) return null;
  return store.findUserById(session.userId);
}

function bearerToken(req) {
  const header = String(req.headers.authorization || '');
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

/**
 * Resolves the caller: a Supabase access token first (Authorization: Bearer),
 * then the app's own cookie session. Supabase accounts are keyed by their
 * Supabase user id so the vault keeps one bucket per account.
 */
async function resolveUser(req) {
  const token = bearerToken(req);
  if (token) {
    const supabaseUser = await verifySupabaseToken(token);
    if (supabaseUser) return supabaseUser;
  }
  const cookieUser = currentUser(req);
  return cookieUser ? { ...store.publicUser(cookieUser), provider: 'local' } : null;
}

function requireUser(req) {
  const user = req.cryptoUser ?? null;
  if (!user) throw new HttpError(401, 'Please sign in to continue.');
  return user;
}

function clientIp(req) {
  return (
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown'
  );
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // same-origin fetches without Origin, or curl/tests
  try {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'That file is larger than the 40 MB vault limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const raw = await readBody(req, MAX_JSON_BYTES);
  if (raw.length === 0) return {};
  try {
    const parsed = JSON.parse(raw.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed;
  } catch {
    throw new HttpError(400, 'Expected a JSON object body.');
  }
}

/* ----------------------------------------------------------- validation -- */

function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (email.length < 5 || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  return email;
}

function cleanName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 40) {
    throw new HttpError(400, 'Your name must be between 2 and 40 characters.');
  }
  return name;
}

function cleanPassword(value) {
  const password = String(value || '');
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');
  if (password.length > 128) throw new HttpError(400, 'Use a password with at most 128 characters.');
  if (!/[A-Za-z]/.test(password)) throw new HttpError(400, 'Your password must include at least one letter.');
  if (!/[0-9]/.test(password)) throw new HttpError(400, 'Your password must include at least one number.');
  return password;
}

function isBase64(value, bytes) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  try {
    return Buffer.from(value, 'base64').length === bytes;
  } catch {
    return false;
  }
}

function publicFile(file) {
  return {
    id: file.id,
    name: file.name,
    type: file.type,
    kind: file.kind,
    size: file.size,
    cipherSize: file.cipherSize,
    keyMode: file.keyMode,
    iv: file.iv,
    salt: file.salt ?? null,
    sha256: file.sha256,
    createdAt: file.createdAt,
  };
}

function publicHistory(entry) {
  return {
    id: entry.id,
    action: entry.action,
    fileId: entry.fileId,
    fileName: entry.fileName,
    kind: entry.kind,
    size: entry.size,
    cipherSize: entry.cipherSize,
    keyMode: entry.keyMode,
    createdAt: entry.createdAt,
  };
}

/* --------------------------------------------------------------- routes -- */

const loginAttempts = new Map();

function throttleLogin(ip, email) {
  const key = `${ip}:${email}`;
  const now = Date.now();
  const record = loginAttempts.get(key);
  if (!record || record.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return;
  }
  record.count += 1;
  if (record.count > 10) {
    throw new HttpError(429, 'Too many sign-in attempts. Please wait five minutes and try again.');
  }
}

function logFor(user, action, detail, req) {
  return store.addLog({
    userId: user.id,
    action,
    detail,
    ip: clientIp(req),
  });
}

async function handleRegister(req, res) {
  const body = await readJson(req);
  const name = cleanName(body.name);
  const email = cleanEmail(body.email);
  const password = cleanPassword(body.password);

  if (store.findUserByEmail(email)) {
    throw new HttpError(409, 'An account with that email already exists. Try signing in.');
  }

  const { salt, hash } = hashPassword(password);
  const user = store.createUser({ name, email, salt, hash });
  const token = newSessionToken();
  store.createSession({
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  logFor(user, 'register', 'Account created', req);
  setSessionCookie(req, res, token);
  sendJson(res, 201, { user: store.publicUser(user) });
}

async function handleLogin(req, res) {
  const body = await readJson(req);
  const email = cleanEmail(body.email);
  const password = String(body.password || '');
  const ip = clientIp(req);
  throttleLogin(ip, email);

  const user = store.findUserByEmail(email);
  if (!user || !verifyPassword(password, user.salt, user.hash)) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }

  loginAttempts.delete(`${ip}:${email}`);
  const token = newSessionToken();
  store.createSession({
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  logFor(user, 'login', 'Signed in', req);
  setSessionCookie(req, res, token);
  sendJson(res, 200, { user: { ...store.publicUser(user), provider: 'local' } });
}

function handleLogout(req, res) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) store.deleteSession(hashToken(token));
  clearSessionCookie(res);
  sendJson(res, 200, { ok: true });
}

function handleMe(req, res) {
  const user = req.cryptoUser ?? null;
  if (!user) {
    sendJson(res, 401, { error: 'Not signed in.' });
    return;
  }
  sendJson(res, 200, { user });
}

async function handleUpload(req, res) {
  const user = requireUser(req);
  const name = decodeURIComponent(String(req.headers['x-file-name'] || '')).trim();
  if (!name || name.length > 200) throw new HttpError(400, 'A file name is required.');

  const type = String(req.headers['x-file-type'] || 'application/octet-stream').slice(0, 100);
  const kind = String(req.headers['x-file-kind'] || 'other');
  if (!KINDS.includes(kind)) throw new HttpError(400, 'Unknown file category.');

  const keyMode = String(req.headers['x-file-keymode'] || 'passkey');
  if (!KEY_MODES.includes(keyMode)) throw new HttpError(400, 'Unknown key mode.');

  const iv = String(req.headers['x-file-iv'] || '');
  if (!isBase64(iv, 12)) throw new HttpError(400, 'A 12-byte IV is required for AES-GCM.');

  const salt = req.headers['x-file-salt'] ? String(req.headers['x-file-salt']) : null;
  if (!isBase64(salt, 16)) {
    throw new HttpError(400, 'A 16-byte salt is required for PASS KEY encryption.');
  }

  const size = Number(req.headers['x-file-size']);
  if (!Number.isFinite(size) || size < 0) throw new HttpError(400, 'Invalid original file size.');

  const sha256 = String(req.headers['x-file-sha256'] || '');
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new HttpError(400, 'Invalid ciphertext checksum.');

  const body = await readBody(req, MAX_UPLOAD_BYTES);
  if (body.length === 0) throw new HttpError(400, 'The encrypted payload is empty.');
  if (body.length < 16) throw new HttpError(400, 'The encrypted payload is too short.');

  const record = {
    id: randomUUID(),
    userId: user.id,
    name,
    type,
    kind,
    size,
    cipherSize: body.length,
    keyMode,
    iv,
    salt,
    sha256,
    createdAt: new Date().toISOString(),
  };

  store.saveBlob(user.id, record.id, body);
  store.addFile(record);
  store.addHistory({
    userId: user.id,
    action: 'encrypted',
    fileId: record.id,
    fileName: record.name,
    kind: record.kind,
    size: record.size,
    cipherSize: record.cipherSize,
    keyMode: record.keyMode,
  });
  logFor(user, 'upload', `${name} · ${body.length} bytes ciphertext`, req);
  sendJson(res, 201, { file: publicFile(record) });
}

function handleListFiles(req, res) {
  const user = requireUser(req);
  sendJson(res, 200, { files: store.listFiles(user.id).map(publicFile) });
}

function handleDownload(req, res, id) {
  const user = requireUser(req);
  const file = store.findFile(id, user.id);
  if (!file) throw new HttpError(404, 'File not found in your vault.');
  const blob = store.readBlob(user.id, file.id);
  if (!blob) throw new HttpError(404, 'The encrypted file is missing from storage.');

  logFor(user, 'download', `${file.name} · encrypted copy`, req);
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': blob.length,
    'Content-Disposition': `attachment; filename="${file.id}.enc"`,
    'X-File-Name': encodeURIComponent(file.name),
    'X-File-Type': file.type,
    'X-File-Kind': file.kind,
    'X-File-Keymode': file.keyMode,
    'X-File-Iv': file.iv,
    'X-File-Salt': file.salt ?? '',
    'X-File-Sha256': file.sha256,
    ...SECURITY_HEADERS,
  });
  res.end(blob);
}

function handleDelete(req, res, id) {
  const user = requireUser(req);
  const file = store.deleteFileRecord(id, user.id);
  if (!file) throw new HttpError(404, 'File not found in your vault.');
  store.removeBlob(user.id, file.id);
  logFor(user, 'delete', file.name, req);
  sendJson(res, 200, { ok: true });
}

function handleLogs(req, res) {
  const user = requireUser(req);
  sendJson(res, 200, { logs: store.listLogs(user.id, 150) });
}

async function handleLogEvent(req, res) {
  const user = requireUser(req);
  const body = await readJson(req);
  const action = String(body.action || '');
  if (!LOG_ACTIONS.includes(action)) throw new HttpError(400, 'Unknown log action.');
  const detail = String(body.detail || '').slice(0, 300);
  const entry = logFor(user, action, detail, req);
  sendJson(res, 201, { log: entry });
}

function handleStats(req, res) {
  const user = requireUser(req);
  const files = store.listFiles(user.id);
  sendJson(res, 200, {
    stats: {
      files: files.length,
      cipherBytes: files.reduce((total, file) => total + file.cipherSize, 0),
      originalBytes: files.reduce((total, file) => total + file.size, 0),
      uploads: store.countLogs(user.id, 'upload'),
      downloads: store.countLogs(user.id, 'download'),
      decryptions: store.countLogs(user.id, 'decrypt'),
      logins: store.countLogs(user.id, 'login'),
      encryptedFiles: store.countHistory(user.id, 'encrypted'),
      decryptedFiles: store.countHistory(user.id, 'decrypted'),
    },
  });
}

function handleHistory(req, res) {
  const user = requireUser(req);
  sendJson(res, 200, {
    history: store.listHistory(user.id).map(publicHistory),
    counts: {
      encrypted: store.countHistory(user.id, 'encrypted'),
      decrypted: store.countHistory(user.id, 'decrypted'),
    },
  });
}

async function handleHistoryAdd(req, res) {
  const user = requireUser(req);
  const body = await readJson(req);
  const action = String(body.action || 'decrypted');
  if (!['encrypted', 'decrypted'].includes(action)) {
    throw new HttpError(400, 'Unknown history action.');
  }
  const file = store.findFile(String(body.fileId || ''), user.id);
  if (!file) throw new HttpError(404, 'File not found in your vault.');

  const entry = store.addHistory({
    userId: user.id,
    action,
    fileId: file.id,
    fileName: file.name,
    kind: file.kind,
    size: file.size,
    cipherSize: file.cipherSize,
    keyMode: file.keyMode,
  });
  if (action === 'decrypted') logFor(user, 'decrypt', file.name, req);
  sendJson(res, 201, { entry: publicHistory(entry) });
}

function handleHistoryClear(req, res) {
  const user = requireUser(req);
  const removed = store.clearHistory(user.id);
  sendJson(res, 200, { ok: true, removed });
}

async function handleFeedback(req, res) {
  const body = await readJson(req);
  const message = String(body.message || '').trim();
  if (message.length < 5) throw new HttpError(400, 'Please write at least a few words.');
  if (message.length > 2000) throw new HttpError(400, 'That message is too long.');
  const email = String(body.email || '').trim().slice(0, 120);
  const name = String(body.name || '').trim().slice(0, 60);
  const user = currentUser(req);
  store.addFeedback({
    id: randomUUID(),
    name,
    email,
    message,
    userId: user?.id ?? null,
    createdAt: new Date().toISOString(),
  });
  if (user) logFor(user, 'feedback', 'Feedback submitted', req);
  sendJson(res, 201, { ok: true });
}

/* --------------------------------------------------------------- router -- */

export async function handleApi(req, res, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/api';
  const method = req.method ?? 'GET';

  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(req)) {
    throw new HttpError(403, 'Cross-origin request blocked.');
  }

  // Resolve the caller once: Supabase bearer token or the local cookie session.
  req.cryptoUser = await resolveUser(req);

  if (path === '/api/config') {
    // Public client configuration only. The publishable key is safe to expose;
    // a service_role key is never read here and never sent to the browser.
    const supabase = publicSupabaseConfig();
    sendJson(res, 200, { supabase, authMode: supabase.configured ? 'supabase' : 'local' });
    return true;
  }

  if (path === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      service: 'cryptoshield',
      storage: 'server-side ciphertext vault',
      time: new Date().toISOString(),
    });
    return true;
  }

  if (path === '/api/auth/register' && method === 'POST') {
    await handleRegister(req, res);
    return true;
  }
  if (path === '/api/auth/login' && method === 'POST') {
    await handleLogin(req, res);
    return true;
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    handleLogout(req, res);
    return true;
  }
  if (path === '/api/auth/me' && method === 'GET') {
    handleMe(req, res);
    return true;
  }
  if (path === '/api/files' && method === 'GET') {
    handleListFiles(req, res);
    return true;
  }
  if (path === '/api/files' && method === 'POST') {
    await handleUpload(req, res);
    return true;
  }
  if (path === '/api/logs' && method === 'GET') {
    handleLogs(req, res);
    return true;
  }
  if (path === '/api/logs' && method === 'POST') {
    await handleLogEvent(req, res);
    return true;
  }
  if (path === '/api/stats' && method === 'GET') {
    handleStats(req, res);
    return true;
  }
  if (path === '/api/history' && method === 'GET') {
    handleHistory(req, res);
    return true;
  }
  if (path === '/api/history' && method === 'POST') {
    await handleHistoryAdd(req, res);
    return true;
  }
  if (path === '/api/history' && method === 'DELETE') {
    handleHistoryClear(req, res);
    return true;
  }
  if (path === '/api/feedback' && method === 'POST') {
    await handleFeedback(req, res);
    return true;
  }

  const download = path.match(/^\/api\/files\/([A-Za-z0-9-]{1,64})\/download$/);
  if (download && method === 'GET') {
    handleDownload(req, res, download[1]);
    return true;
  }
  const remove = path.match(/^\/api\/files\/([A-Za-z0-9-]{1,64})$/);
  if (remove && method === 'DELETE') {
    handleDelete(req, res, remove[1]);
    return true;
  }

  return false;
}

export { HttpError, SECURITY_HEADERS };

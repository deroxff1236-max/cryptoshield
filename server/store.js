/**
 * Dependency-free persistent store.
 *
 * Metadata lives in a single JSON document (atomic rename on write) and the
 * encrypted file blobs live beside it as raw binary files. Nothing in this
 * layer ever sees a plaintext file or a file key: the browser encrypts before
 * upload and decrypts after download.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const DATA_DIR = resolve(process.env.DATA_DIR || 'data');
const DB_FILE = join(DATA_DIR, 'db.json');
const BLOB_DIR = join(DATA_DIR, 'blobs');

const emptyState = () => ({
  users: [],
  sessions: [],
  files: [],
  logs: [],
  history: [],
  feedback: [],
});

let state = emptyState();
let loaded = false;

function ensureLoaded() {
  if (loaded) return;
  mkdirSync(BLOB_DIR, { recursive: true });
  if (existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(DB_FILE, 'utf8'));
      state = { ...emptyState(), ...parsed };
    } catch {
      state = emptyState();
    }
  }
  state.sessions = state.sessions.filter((session) => session.expiresAt > Date.now());
  loaded = true;
}

function persist() {
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(state), 'utf8');
  renameSync(tmp, DB_FILE);
}

/* ---------------------------------------------------------------- users -- */

export function createUser({ name, email, salt, hash }) {
  ensureLoaded();
  const user = {
    id: randomUUID(),
    name,
    email,
    salt,
    hash,
    createdAt: new Date().toISOString(),
  };
  state.users.push(user);
  persist();
  return user;
}

export function findUserByEmail(email) {
  ensureLoaded();
  const needle = String(email || '').trim().toLowerCase();
  return state.users.find((user) => user.email === needle) ?? null;
}

export function findUserById(id) {
  ensureLoaded();
  return state.users.find((user) => user.id === id) ?? null;
}

export function publicUser(user) {
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
}

/* ------------------------------------------------------------- sessions -- */

export function createSession({ userId, tokenHash, expiresAt }) {
  ensureLoaded();
  state.sessions = state.sessions.filter((session) => session.expiresAt > Date.now());
  state.sessions.push({ userId, tokenHash, expiresAt, createdAt: Date.now() });
  persist();
}

export function findSession(tokenHash) {
  ensureLoaded();
  const session = state.sessions.find((entry) => entry.tokenHash === tokenHash);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    state.sessions = state.sessions.filter((entry) => entry.tokenHash !== tokenHash);
    persist();
    return null;
  }
  return session;
}

export function deleteSession(tokenHash) {
  ensureLoaded();
  const before = state.sessions.length;
  state.sessions = state.sessions.filter((session) => session.tokenHash !== tokenHash);
  if (state.sessions.length !== before) persist();
}

/* ---------------------------------------------------------------- files -- */

export function addFile(record) {
  ensureLoaded();
  state.files.push(record);
  persist();
  return record;
}

export function listFiles(userId) {
  ensureLoaded();
  return state.files
    .filter((file) => file.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function findFile(id, userId) {
  ensureLoaded();
  return state.files.find((file) => file.id === id && file.userId === userId) ?? null;
}

export function deleteFileRecord(id, userId) {
  ensureLoaded();
  const file = findFile(id, userId);
  if (!file) return null;
  state.files = state.files.filter((entry) => entry.id !== id);
  persist();
  return file;
}

/* ---------------------------------------------------------------- blobs -- */

function blobPath(userId, fileId) {
  // Both ids are server-generated UUIDs, so the path cannot escape BLOB_DIR.
  return join(BLOB_DIR, userId, `${fileId}.bin`);
}

export function saveBlob(userId, fileId, buffer) {
  ensureLoaded();
  const dir = join(BLOB_DIR, userId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(blobPath(userId, fileId), buffer);
}

export function readBlob(userId, fileId) {
  ensureLoaded();
  const path = blobPath(userId, fileId);
  if (!existsSync(path)) return null;
  return readFileSync(path);
}

export function blobSize(userId, fileId) {
  ensureLoaded();
  try {
    return statSync(blobPath(userId, fileId)).size;
  } catch {
    return 0;
  }
}

export function removeBlob(userId, fileId) {
  ensureLoaded();
  try {
    rmSync(blobPath(userId, fileId), { force: true });
  } catch {
    /* already gone */
  }
}

/* ----------------------------------------------------------------- logs -- */

export function addLog({ userId, action, detail, ip }) {
  ensureLoaded();
  const entry = {
    id: randomUUID(),
    userId,
    action,
    detail: String(detail || '').slice(0, 300),
    ip: String(ip || '').slice(0, 60),
    createdAt: new Date().toISOString(),
  };
  state.logs.push(entry);
  if (state.logs.length > 5000) state.logs = state.logs.slice(-5000);
  persist();
  return entry;
}

export function listLogs(userId, limit = 100) {
  ensureLoaded();
  return state.logs
    .filter((log) => log.userId === userId)
    .slice(-limit)
    .reverse();
}

export function countLogs(userId, action) {
  ensureLoaded();
  return state.logs.filter((log) => log.userId === userId && log.action === action).length;
}

/* -------------------------------------------------------------- history -- */

/**
 * History of encrypted and decrypted files. Only file metadata is stored —
 * never a key, a passphrase or any plaintext.
 */
export function addHistory({ userId, action, fileId, fileName, kind, size, cipherSize, keyMode }) {
  ensureLoaded();
  const entry = {
    id: randomUUID(),
    userId,
    action: action === 'decrypted' ? 'decrypted' : 'encrypted',
    fileId: fileId ?? null,
    fileName: String(fileName || '').slice(0, 200),
    kind: String(kind || 'other').slice(0, 20),
    size: Number(size) || 0,
    cipherSize: Number(cipherSize) || 0,
    keyMode: keyMode === 'passphrase' ? 'passphrase' : 'key',
    createdAt: new Date().toISOString(),
  };
  state.history.push(entry);
  if (state.history.length > 5000) state.history = state.history.slice(-5000);
  persist();
  return entry;
}

export function listHistory(userId, limit = 300) {
  ensureLoaded();
  return state.history
    .filter((entry) => entry.userId === userId)
    .slice(-limit)
    .reverse();
}

export function countHistory(userId, action) {
  ensureLoaded();
  return state.history.filter((entry) => entry.userId === userId && entry.action === action).length;
}

export function clearHistory(userId) {
  ensureLoaded();
  const before = state.history.length;
  state.history = state.history.filter((entry) => entry.userId !== userId);
  const removed = before - state.history.length;
  if (removed > 0) persist();
  return removed;
}

/* ------------------------------------------------------------- feedback -- */

export function addFeedback(entry) {
  ensureLoaded();
  state.feedback.push(entry);
  if (state.feedback.length > 2000) state.feedback = state.feedback.slice(-2000);
  persist();
  return entry;
}

/* ---------------------------------------------------------------- misc --- */

export function dataDir() {
  return DATA_DIR;
}

export function resetForTests() {
  ensureLoaded();
  state = emptyState();
  persist();
}

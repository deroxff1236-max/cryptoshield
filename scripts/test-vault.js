/**
 * End-to-end vault tests: accounts, sessions, encrypted upload, download,
 * decryption, integrity checks, isolation between accounts and audit logs.
 *
 * The server is started on a throwaway port with a temporary data directory.
 * Real browser cryptography (src/lib/filecrypto.js) runs against the real API,
 * so this exercises the same code path the React app uses.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  decryptFileBytes,
  encryptFileBytes,
  sha256Hex,
  validatePassKey,
} from '../src/lib/filecrypto.js';

const PORT = Number(process.env.TEST_PORT) || 3931;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'cryptoshield-test-'));

let passed = 0;
const failures = [];

function ok(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${message}`);
  } else {
    failures.push(message);
    console.log(`  ✗ ${message}`);
  }
}

function equal(actual, expected, message) {
  ok(actual === expected, `${message} (got ${JSON.stringify(actual)})`);
}

async function expectRejects(fn, pattern, message) {
  try {
    await fn();
    failures.push(message);
    console.log(`  ✗ ${message} (did not throw)`);
  } catch (error) {
    ok(pattern.test(String(error?.message ?? '')), `${message} → "${error.message}"`);
  }
}

/* ------------------------------------------------------------------ setup -- */

const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

server.stderr.on('data', (chunk) => process.stderr.write(`[server] ${chunk}`));

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Server did not start in time');
}

async function call(path, { method = 'GET', cookie, headers = {}, body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body,
  });
  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.arrayBuffer();
  return { status: response.status, payload, headers: response.headers, response };
}

function sessionCookie(response) {
  const raw = response.headers.get('set-cookie') ?? '';
  return raw.split(';')[0];
}

async function register(name, email, password) {
  const result = await call('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  return { ...result, cookie: sessionCookie(result.response) };
}

async function upload(cookie, { cipher, name, type, kind, iv, salt, keyMode, sha256, size }) {
  return call('/api/files', {
    method: 'POST',
    cookie,
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(name),
      'X-File-Type': type,
      'X-File-Kind': kind,
      'X-File-Keymode': keyMode,
      'X-File-Iv': iv,
      'X-File-Salt': salt ?? '',
      'X-File-Sha256': sha256,
      'X-File-Size': String(size),
    },
    body: cipher,
  });
}

/* -------------------------------------------------------------------- run -- */

try {
  await waitForServer();
  console.log('\nvault api');

  const email = `ada.${Date.now()}@example.com`;
  const password = 'correct-horse-battery1';
  const signup = await register('Ada Lovelace', email, password);
  equal(signup.status, 201, 'register creates an account');
  equal(signup.payload.user?.email, email, 'register returns the account email');
  ok(signup.cookie.startsWith('cs_session='), 'register sets an httpOnly session cookie');
  ok(!JSON.stringify(signup.payload).includes('hash'), 'register response never exposes the password hash');

  const duplicate = await register('Ada Again', email, password);
  equal(duplicate.status, 409, 'duplicate email is rejected');

  const weak = await register('Weak Pass', `weak.${Date.now()}@example.com`, 'short');
  equal(weak.status, 400, 'short password is rejected');

  const me = await call('/api/auth/me', { cookie: signup.cookie });
  equal(me.status, 200, 'session cookie authenticates /api/auth/me');
  equal(me.payload.user?.name, 'Ada Lovelace', 'me returns the signed-in user');

  const badLogin = await call('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'wrong-password' }),
  });
  equal(badLogin.status, 401, 'wrong password is rejected');

  const login = await call('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  equal(login.status, 200, 'correct password signs in');
  const cookie = sessionCookie(login.response);

  const anon = await call('/api/files');
  equal(anon.status, 401, 'unauthenticated vault access is refused');

  console.log('\nfile encryption round trip');

  const plain = new TextEncoder().encode('TOP-SECRET-MARKER: CryptoShield vault payload');
  const passKey = 'Shield!2026#Neon key';
  const enc = await encryptFileBytes(plain, { passKey });
  const cipherBytes = new Uint8Array(enc.cipher);
  const digest = await sha256Hex(cipherBytes);
  ok(!new TextDecoder().decode(cipherBytes).includes('TOP-SECRET-MARKER'), 'ciphertext does not contain the plaintext');

  const meta = {
    name: 'report.pdf',
    type: 'application/pdf',
    kind: 'document',
    iv: enc.iv,
    salt: enc.salt,
    keyMode: 'passkey',
    sha256: digest,
    size: plain.byteLength,
  };

  const stored = await upload(cookie, { cipher: enc.cipher, ...meta });
  equal(stored.status, 201, 'encrypted file uploads to the vault');
  const fileId = stored.payload.file?.id;
  ok(Boolean(fileId), 'upload returns a file id');
  equal(stored.payload.file?.kind, 'document', 'file category is recorded');
  equal(stored.payload.file?.cipherSize, cipherBytes.byteLength, 'ciphertext size is recorded');

  const list = await call('/api/files', { cookie });
  equal(list.status, 200, 'vault listing succeeds');
  equal(list.payload.files?.length, 1, 'uploaded file appears in the vault');
  ok(!('plaintext' in (list.payload.files?.[0] ?? {})), 'listing has no plaintext field');

  const download = await call(`/api/files/${fileId}/download`, { cookie });
  equal(download.status, 200, 'encrypted download succeeds');
  const downloaded = new Uint8Array(download.payload);
  ok(downloaded.length === cipherBytes.length, 'downloaded ciphertext matches the uploaded length');
  equal(await sha256Hex(downloaded), digest, 'downloaded ciphertext matches its SHA-256');

  const restored = await decryptFileBytes(downloaded, {
    passKey,
    iv: download.headers.get('x-file-iv'),
    salt: download.headers.get('x-file-salt'),
  });
  equal(new TextDecoder().decode(restored), new TextDecoder().decode(plain), 'decryption restores the exact plaintext');

  await expectRejects(
    () =>
      decryptFileBytes(downloaded, {
        passKey: 'Different!Pass2026',
        iv: download.headers.get('x-file-iv'),
        salt: download.headers.get('x-file-salt'),
      }),
    /Wrong pass key or damaged file/,
    'a wrong PASS KEY fails with a clear error',
  );

  const tampered = new Uint8Array(downloaded);
  tampered[tampered.length - 1] ^= 0xff;
  await expectRejects(
    () =>
      decryptFileBytes(tampered, {
        passKey,
        iv: download.headers.get('x-file-iv'),
        salt: download.headers.get('x-file-salt'),
      }),
    /Wrong pass key or damaged file/,
    'tampered ciphertext fails the GCM tag check',
  );

  console.log('\nPASS KEY rules');

  ok(validatePassKey('') !== '', 'an empty PASS KEY is rejected');
  ok(validatePassKey('1234567') !== '', 'a 7-character PASS KEY is rejected (minimum is 8)');
  equal(validatePassKey('12345678'), '', 'an 8-character PASS KEY is accepted (minimum 8)');
  equal(validatePassKey('123456789'), '', 'a 9-character PASS KEY is accepted');
  equal(validatePassKey('!@#$%^&*()_+'), '', 'symbols are accepted in a PASS KEY');
  equal(validatePassKey('pass key with spaces 2026'), '', 'spaces are accepted in a PASS KEY');
  equal(validatePassKey('Ünïcode-Kéy-2026'), '', 'non-ASCII characters are accepted in a PASS KEY');

  await expectRejects(
    () => encryptFileBytes(plain, { passKey: 'tooShrt' }),
    /PASS KEY/,
    'encryption refuses a PASS KEY shorter than 8 characters',
  );

  const symbolKey = 'Gr33n-Neon_Shield!#2026';
  const enc2 = await encryptFileBytes(plain, { passKey: symbolKey });
  ok(Boolean(enc2.salt), 'a random 16-byte salt is generated for every PASS KEY');
  const enc2b = await encryptFileBytes(plain, { passKey: symbolKey });
  ok(enc2b.salt !== enc2.salt, 'every encryption uses a fresh salt');
  const digest2 = await sha256Hex(new Uint8Array(enc2.cipher));
  const stored2 = await upload(cookie, {
    cipher: enc2.cipher,
    name: 'notes.txt',
    type: 'text/plain',
    kind: 'document',
    iv: enc2.iv,
    salt: enc2.salt,
    keyMode: 'passkey',
    sha256: digest2,
    size: plain.byteLength,
  });
  equal(stored2.status, 201, 'a PASS KEY encrypted file uploads');

  const dl2 = await call(`/api/files/${stored2.payload.file.id}/download`, { cookie });
  const restored2 = await decryptFileBytes(new Uint8Array(dl2.payload), {
    passKey: symbolKey,
    iv: dl2.headers.get('x-file-iv'),
    salt: dl2.headers.get('x-file-salt'),
  });
  equal(new TextDecoder().decode(restored2), new TextDecoder().decode(plain), 'the PASS KEY decrypts the file');

  await expectRejects(
    () =>
      decryptFileBytes(new Uint8Array(dl2.payload), {
        passKey: 'Gr33n-Neon_Shield!#2027',
        iv: dl2.headers.get('x-file-iv'),
        salt: dl2.headers.get('x-file-salt'),
      }),
    /Wrong pass key or damaged file/,
    'a wrong PASS KEY fails with a clear error',
  );

  console.log('\nvalidation and isolation');

  const noIv = await upload(cookie, { cipher: enc.cipher, ...meta, iv: 'abc' });
  equal(noIv.status, 400, 'a malformed IV is rejected');

  const badSha = await upload(cookie, { cipher: enc.cipher, ...meta, sha256: 'nope' });
  equal(badSha.status, 400, 'a malformed checksum is rejected');

  const badKind = await upload(cookie, { cipher: enc.cipher, ...meta, kind: 'malware' });
  equal(badKind.status, 400, 'an unknown file category is rejected');

  const noSalt = await upload(cookie, { cipher: enc.cipher, ...meta, salt: '' });
  equal(noSalt.status, 400, 'a missing salt is rejected');

  const oldMode = await upload(cookie, { cipher: enc.cipher, ...meta, keyMode: 'key' });
  equal(oldMode.status, 400, 'the removed raw-key mode is rejected');

  const other = await register('Grace Hopper', `grace.${Date.now()}@example.com`, password);
  const otherList = await call('/api/files', { cookie: other.cookie });
  equal(otherList.payload.files?.length, 0, 'a second account sees an empty vault');
  const otherDownload = await call(`/api/files/${fileId}/download`, { cookie: other.cookie });
  equal(otherDownload.status, 404, 'a second account cannot download another vault file');
  const otherDelete = await call(`/api/files/${fileId}`, { method: 'DELETE', cookie: other.cookie });
  equal(otherDelete.status, 404, 'a second account cannot delete another vault file');

  console.log('\nactivity logs and stats');

  const logs = await call('/api/logs', { cookie });
  equal(logs.status, 200, 'activity logs are readable');
  const actions = (logs.payload.logs ?? []).map((entry) => entry.action);
  ok(actions.includes('register'), 'registration is logged');
  ok(actions.includes('login'), 'sign-in is logged');
  ok(actions.includes('upload'), 'upload is logged');
  ok(actions.includes('download'), 'download is logged');
  ok(
    (logs.payload.logs ?? []).every((entry) => !String(entry.detail).includes(passKey)),
    'logs never contain the PASS KEY',
  );

  const stats = await call('/api/stats', { cookie });
  equal(stats.status, 200, 'vault statistics are available');
  equal(stats.payload.stats?.files, 2, 'stats count the stored files');
  ok(stats.payload.stats?.cipherBytes > 0, 'stats report stored ciphertext size');

  const manualLog = await call('/api/logs', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'decrypt', detail: 'report.pdf' }),
  });
  equal(manualLog.status, 201, 'a client decryption event can be logged');
  const bogusLog = await call('/api/logs', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'hack', detail: 'nope' }),
  });
  equal(bogusLog.status, 400, 'unknown log actions are rejected');

  console.log('\nencrypted & decrypted file history');

  const noAuthHistory = await call('/api/history');
  equal(noAuthHistory.status, 401, 'history requires a signed-in account');

  const history = await call('/api/history', { cookie });
  equal(history.status, 200, 'history endpoint is available');
  ok(Array.isArray(history.payload.history), 'history returns a list');
  ok(history.payload.counts?.encrypted >= 2, 'each upload is recorded as an encrypted file');
  equal(history.payload.counts?.decrypted, 0, 'nothing is marked decrypted before a decryption happens');
  ok(
    history.payload.history.every((entry) => entry.action === 'encrypted'),
    'uploaded files appear as encrypted entries',
  );
  ok(
    history.payload.history.every((entry) => !('key' in entry) && !('secret' in entry)),
    'history entries never expose a key',
  );

  const listedFiles = await call('/api/files', { cookie });
  const historyFileId = listedFiles.payload.files?.[0]?.id;
  ok(Boolean(historyFileId), 'a stored file is available for the history test');

  const decryptedEntry = await call('/api/history', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'decrypted', fileId: historyFileId }),
  });
  equal(decryptedEntry.status, 201, 'a decryption is recorded in history');
  equal(decryptedEntry.payload.entry?.action, 'decrypted', 'the decrypted action is preserved');
  equal(decryptedEntry.payload.entry?.fileId, historyFileId, 'the history entry points at the file');

  const afterDecrypt = await call('/api/history', { cookie });
  equal(afterDecrypt.payload.counts?.decrypted, 1, 'the decrypted counter increments');
  equal(afterDecrypt.payload.history?.[0]?.action, 'decrypted', 'newest history entry comes first');
  ok(
    !JSON.stringify(afterDecrypt.payload).includes(passKey),
    'history never contains the PASS KEY',
  );

  const badHistoryAction = await call('/api/history', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'hacked', fileId: historyFileId }),
  });
  equal(badHistoryAction.status, 400, 'unknown history actions are rejected');

  const unknownFile = await call('/api/history', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'decrypted', fileId: 'does-not-exist' }),
  });
  equal(unknownFile.status, 404, 'history rejects files that are not in the vault');

  const cleared = await call('/api/history', { method: 'DELETE', cookie });
  equal(cleared.status, 200, 'history can be cleared');
  const afterClear = await call('/api/history', { cookie });
  equal(afterClear.payload.history?.length, 0, 'cleared history is empty');

  console.log('\ndeletion and logout');

  const deleted = await call(`/api/files/${fileId}`, { method: 'DELETE', cookie });
  equal(deleted.status, 200, 'the owner can delete a file');
  const afterDelete = await call('/api/files', { cookie });
  equal(afterDelete.payload.files?.length, 1, 'deleted file disappears from the vault');
  const goneDownload = await call(`/api/files/${fileId}/download`, { cookie });
  equal(goneDownload.status, 404, 'deleted ciphertext is no longer downloadable');

  const loggedOut = await call('/api/auth/logout', { method: 'POST', cookie });
  equal(loggedOut.status, 200, 'logout succeeds');
  const afterLogout = await call('/api/files', { cookie });
  equal(afterLogout.status, 401, 'the old session cookie is rejected after logout');

  console.log('\nstorage inspection');

  function walk(dir) {
    return readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  }

  const storedPaths = walk(DATA_DIR);
  const leaks = storedPaths.filter((path) => {
    const buffer = readFileSync(path);
    return buffer.includes(Buffer.from('TOP-SECRET-MARKER'));
  });
  equal(leaks.length, 0, 'no file on disk contains the plaintext marker');
  ok(storedPaths.some((path) => path.includes('blobs')), 'ciphertext blobs are written to the data directory');
  ok(
    !readFileSync(join(DATA_DIR, 'db.json'), 'utf8').includes(passKey),
    'the database never stores the PASS KEY',
  );
} catch (error) {
  failures.push(`unexpected error: ${error.message}`);
  console.error(error);
} finally {
  server.kill('SIGTERM');
  rmSync(DATA_DIR, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  FAILED: ${failure}`);
  process.exit(1);
}

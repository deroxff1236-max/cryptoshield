/**
 * Functional checks for the real cryptography code.
 *
 * Run with: npm test
 * Covers Caesar, Vigenere, Base64 helpers, AES-256-GCM (via Node's Web Crypto)
 * and the guarantee that history entries never contain a secret key.
 */
import assert from 'node:assert/strict';
import {
  caesarDecrypt,
  caesarEncrypt,
  caesarShift,
  caesarTrace,
  normalizeKeyword,
  vigenereDecrypt,
  vigenereEncrypt,
  vigenereTrace,
} from '../src/lib/ciphers.js';
import { aesDecrypt, aesEncrypt, generateIvBase64, generateKeyBase64 } from '../src/lib/aes.js';
import { base64ToBytes, bytesToBase64, truncate } from '../src/lib/encoding.js';

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      throw new Error('async test must be awaited');
    }
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures.push({ name, message: error.message });
    console.log(`  FAIL ${name}\n       ${error.message}`);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures.push({ name, message: error.message });
    console.log(`  FAIL ${name}\n       ${error.message}`);
  }
}

function throws(fn, matcher) {
  let threw = false;
  try {
    fn();
  } catch (error) {
    threw = true;
    if (matcher) assert.match(error.message, matcher);
  }
  assert.equal(threw, true, 'expected the call to throw');
}

console.log('\nCaesar cipher');
test('encrypts the classic HELLO WORLD example', () => {
  assert.equal(caesarEncrypt('HELLO WORLD', 3), 'KHOOR ZRUOG');
});
test('decrypts back to the original message', () => {
  assert.equal(caesarDecrypt('KHOOR ZRUOG', 3), 'HELLO WORLD');
});
test('preserves lower case', () => {
  assert.equal(caesarEncrypt('hello world', 3), 'khoor zruog');
});
test('wraps around the alphabet', () => {
  assert.equal(caesarShift('XYZ', 3), 'ABC');
  assert.equal(caesarShift('abc', 25), 'zab');
});
test('leaves digits, punctuation and emoji untouched', () => {
  assert.equal(caesarEncrypt('Meet at 5pm! 🔐', 3), 'Phhw dw 5sp! 🔐');
});
test('round-trips every shift from 1 to 25', () => {
  const message = 'The quick brown fox jumps over 13 lazy dogs.';
  for (let shift = 1; shift <= 25; shift += 1) {
    assert.equal(caesarDecrypt(caesarEncrypt(message, shift), shift), message);
  }
});
test('rejects an invalid shift', () => {
  throws(() => caesarEncrypt('abc', 0), /between 1 and 25/);
  throws(() => caesarEncrypt('abc', 26), /between 1 and 25/);
  throws(() => caesarEncrypt('abc', 3.5), /between 1 and 25/);
  throws(() => caesarEncrypt('abc', 'abc'), /between 1 and 25/);
});

console.log('\nVigenere cipher');
test('matches the ATTACKATDAWN + LEMON vector', () => {
  assert.equal(vigenereEncrypt('ATTACKATDAWN', 'LEMON'), 'LXFOPVEFRNHR');
});
test('decrypts back to the original message', () => {
  assert.equal(vigenereDecrypt('LXFOPVEFRNHR', 'LEMON'), 'ATTACKATDAWN');
});
test('keeps case and skips spaces when advancing the keyword', () => {
  const encrypted = vigenereEncrypt('Attack at dawn', 'LEMON');
  assert.equal(encrypted, 'Lxfopv ef rnhr');
  assert.equal(vigenereDecrypt(encrypted, 'LEMON'), 'Attack at dawn');
});
test('normalises the keyword (case and non-letters)', () => {
  assert.equal(normalizeKeyword('le mon!'), 'LEMON');
  assert.equal(vigenereEncrypt('ATTACK', 'le mon'), vigenereEncrypt('ATTACK', 'LEMON'));
});
test('round-trips a longer mixed message', () => {
  const message = 'CryptoShield demo: 256-bit keys, IVs and tags!';
  const encrypted = vigenereEncrypt(message, 'SHIELD');
  assert.notEqual(encrypted, message);
  assert.equal(vigenereDecrypt(encrypted, 'SHIELD'), message);
});
test('rejects an empty keyword', () => {
  throws(() => vigenereEncrypt('abc', ''), /at least one letter/);
  throws(() => vigenereEncrypt('abc', '123'), /at least one letter/);
});

console.log('\nTracing helpers');
test('caesar trace shows the shift per letter', () => {
  const rows = caesarTrace('AB', 3);
  assert.deepEqual(
    rows.map((row) => [row.char, row.out]),
    [
      ['A', 'D'],
      ['B', 'E'],
    ],
  );
});
test('vigenere trace aligns the keyword and skips spaces', () => {
  const { rows, key } = vigenereTrace('A B', 'LE');
  assert.equal(key, 'LE');
  assert.equal(rows[1].passthrough, true);
  assert.equal(rows[0].keyChar, 'L');
  assert.equal(rows[2].keyChar, 'E');
});

console.log('\nEncoding helpers');
test('base64 round-trips random bytes', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 255, 128]);
  assert.deepEqual([...base64ToBytes(bytesToBase64(bytes))], [...bytes]);
});
test('rejects invalid base64', () => {
  throws(() => base64ToBytes('not base64!!'), /valid Base64/);
  throws(() => base64ToBytes(''), /Base64/);
});
test('truncate shortens long values', () => {
  assert.equal(truncate('abcdef', 3), 'abc…');
  assert.equal(truncate('abc', 10), 'abc');
});

console.log('\nAES-256-GCM');
await testAsync('round-trips a message with a generated key', async () => {
  const key = generateKeyBase64();
  const { ciphertext, iv } = await aesEncrypt('Protect Your Message.', key);
  assert.equal(base64ToBytes(key).length, 32);
  assert.equal(base64ToBytes(iv).length, 12);
  assert.notEqual(ciphertext, 'Protect Your Message.');
  assert.equal(await aesDecrypt(ciphertext, key, iv), 'Protect Your Message.');
});
await testAsync('uses a fresh IV for every encryption', async () => {
  const key = generateKeyBase64();
  const first = await aesEncrypt('same message', key);
  const second = await aesEncrypt('same message', key);
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, second.ciphertext);
  assert.equal(await aesDecrypt(second.ciphertext, key, second.iv), 'same message');
});
await testAsync('round-trips unicode and newlines', async () => {
  const key = generateKeyBase64();
  const message = 'Line one\nLine two — keys 🔐 and café';
  const { ciphertext, iv } = await aesEncrypt(message, key);
  assert.equal(await aesDecrypt(ciphertext, key, iv), message);
});
await testAsync('rejects a wrong key', async () => {
  const { ciphertext, iv } = await aesEncrypt('secret', generateKeyBase64());
  await assert.rejects(() => aesDecrypt(ciphertext, generateKeyBase64(), iv), /Decryption failed/);
});
await testAsync('rejects a wrong IV', async () => {
  const key = generateKeyBase64();
  const { ciphertext } = await aesEncrypt('secret', key);
  await assert.rejects(() => aesDecrypt(ciphertext, key, generateIvBase64()), /Decryption failed/);
});
await testAsync('detects a tampered ciphertext', async () => {
  const key = generateKeyBase64();
  const { ciphertext, iv } = await aesEncrypt('integrity matters', key);
  const bytes = base64ToBytes(ciphertext);
  bytes[0] ^= 0xff;
  await assert.rejects(() => aesDecrypt(bytesToBase64(bytes), key, iv), /Decryption failed/);
});
await testAsync('reports a key of the wrong length', async () => {
  const shortKey = bytesToBase64(new Uint8Array(16));
  await assert.rejects(() => aesEncrypt('x', shortKey), /32-byte key/);
  await assert.rejects(() => aesEncrypt('x', 'not-base64!!'), /valid Base64/);
});
await testAsync('requires ciphertext and IV', async () => {
  const key = generateKeyBase64();
  await assert.rejects(() => aesEncrypt('', key), /Enter a message/);
  await assert.rejects(() => aesDecrypt('', key, generateIvBase64()), /ciphertext/);
  const { ciphertext } = await aesEncrypt('x', key);
  await assert.rejects(() => aesDecrypt(ciphertext, key, ''), /needs its IV/);
});

console.log('\nLocal history');
await testAsync('never stores keys or plaintext', async () => {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  };
  const { addHistoryEntry, loadHistory, clearHistory, loadStats, saveStats } = await import(
    '../src/lib/storage.js'
  );

  const entry = addHistoryEntry([], {
    algorithm: 'aes',
    mode: 'encrypted',
    preview: 'q83vJ0aB…',
    length: 24,
  });
  assert.equal(entry.length, 1);
  assert.equal(entry[0].algorithm, 'aes');
  assert.equal('key' in entry[0], false);
  assert.equal('iv' in entry[0], false);
  assert.equal('plaintext' in entry[0], false);

  const persisted = JSON.stringify([...store.values()]);
  assert.doesNotMatch(persisted, /"key"/);
  assert.doesNotMatch(persisted, /"iv"/);

  assert.equal(loadHistory().length, 1);
  saveStats({ encrypted: 2, decrypted: 1 });
  assert.deepEqual(loadStats(), { encrypted: 2, decrypted: 1 });
  assert.deepEqual(clearHistory(), []);
  assert.equal(loadHistory().length, 0);
  delete globalThis.window;
});

console.log(`\n${passed} passed, ${failures.length} failed\n`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`- ${failure.name}: ${failure.message}`);
  process.exit(1);
}

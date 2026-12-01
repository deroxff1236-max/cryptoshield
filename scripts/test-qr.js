/**
 * QR scanning tests.
 *
 * A QR code is rendered from the qrcode module matrix into raw RGBA pixels and
 * decoded with jsQR — the same decoder the scanner falls back to in the browser.
 * The recovered payload is then decrypted with the app's own cipher helpers, so
 * the scan → parse → decrypt path is exercised end to end without a camera.
 */
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { QR_PAYLOAD_MAX, describeQrPayload, isQrPayload, packQrPayload, parseQrPayload } from '../src/lib/qrpayload.js';
import { caesarDecrypt, caesarEncrypt, vigenereDecrypt, vigenereEncrypt } from '../src/lib/ciphers.js';
import { aesDecrypt, aesEncrypt, generateKeyBase64 } from '../src/lib/aes.js';

if (!globalThis.crypto) {
  globalThis.crypto = (await import('node:crypto')).webcrypto;
}

let passed = 0;

function ok(value, label) {
  assert.ok(value, label);
  passed += 1;
  console.log(`  ok   ${label}`);
}

function equal(actual, expected, label) {
  assert.equal(actual, expected, `${label} (got ${JSON.stringify(actual)})`);
  passed += 1;
  console.log(`  ok   ${label}`);
}

function throws(fn, label) {
  assert.throws(fn, undefined, label);
  passed += 1;
  console.log(`  ok   ${label}`);
}

/** Paint a real QR code into an RGBA buffer so jsQR has actual pixels to read. */
function renderQrToRgba(text, { scale = 5, quiet = 4 } = {}) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const modules = qr.modules;
  const size = modules.size;
  const dimension = (size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(dimension * dimension * 4);

  for (let y = 0; y < dimension; y += 1) {
    for (let x = 0; x < dimension; x += 1) {
      const mx = Math.floor(x / scale) - quiet;
      const my = Math.floor(y / scale) - quiet;
      const inside = mx >= 0 && my >= 0 && mx < size && my < size;
      const dark = inside ? modules.data[my * size + mx] : 0;
      const value = dark ? 0 : 255;
      const index = (y * dimension + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }

  return { data, width: dimension, height: dimension };
}

function scanQr(text) {
  const frame = renderQrToRgba(text);
  const decoded = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'attemptBoth' });
  return decoded?.data ?? null;
}

console.log('\nCryptoShield — QR scanning and decryption\n');

// ---------------------------------------------------------------- envelope --
const caesarEnvelope = packQrPayload({ algorithm: 'caesar', ciphertext: caesarEncrypt('HELLO WORLD', 3) });
ok(isQrPayload(caesarEnvelope), 'packed payload carries the CryptoShield prefix');

const parsedCaesar = parseQrPayload(caesarEnvelope);
equal(parsedCaesar.algorithm, 'caesar', 'envelope records the Caesar algorithm');
equal(parsedCaesar.ciphertext, 'KHOOR ZRUOG', 'envelope carries the Caesar ciphertext');
equal(parsedCaesar.iv, '', 'Caesar envelope has no IV');
ok(!caesarEnvelope.includes('3'), 'Caesar envelope never leaks the shift');

equal(parseQrPayload('KHOOR ZRUOG'), null, 'plain text is not treated as an envelope');
equal(parseQrPayload('CSQR1:not-json'), null, 'malformed envelope is rejected');
equal(parseQrPayload('CSQR1:{"a":"rot13","ct":"abc"}'), null, 'unknown algorithm is rejected');
equal(parseQrPayload('CSQR1:{"a":"caesar","ct":"  "}'), null, 'empty ciphertext is rejected');
throws(() => packQrPayload({ algorithm: 'aes', ciphertext: 'abc' }), 'AES envelope without an IV is refused');
throws(() => packQrPayload({ algorithm: 'caesar', ciphertext: '' }), 'empty ciphertext cannot be packed');
throws(
  () => packQrPayload({ algorithm: 'caesar', ciphertext: 'A'.repeat(QR_PAYLOAD_MAX) }),
  'payloads too long for a QR code are refused',
);

// ------------------------------------------------------------- scan to text --
equal(scanQr('CryptoShield scan test'), 'CryptoShield scan test', 'jsQR decodes a rendered QR code');

const scannedCaesar = scanQr(caesarEnvelope);
equal(scannedCaesar, caesarEnvelope, 'scanned code returns the tagged Caesar payload');
const scannedParsed = parseQrPayload(scannedCaesar);
equal(caesarDecrypt(scannedParsed.ciphertext, 3), 'HELLO WORLD', 'scanned Caesar payload decrypts with shift 3');
ok(
  caesarDecrypt(scannedParsed.ciphertext, 5) !== 'HELLO WORLD',
  'the wrong Caesar shift does not return the message',
);

// ------------------------------------------------------------ Vigenère path --
const vigenereEnvelope = packQrPayload({
  algorithm: 'vigenere',
  ciphertext: vigenereEncrypt('ATTACK AT DAWN', 'LEMON'),
});
const scannedVigenere = parseQrPayload(scanQr(vigenereEnvelope));
equal(scannedVigenere.algorithm, 'vigenere', 'scanned code identifies the Vigenère algorithm');
equal(vigenereDecrypt(scannedVigenere.ciphertext, 'LEMON'), 'ATTACK AT DAWN', 'scanned Vigenère payload decrypts');
ok(!vigenereEnvelope.toUpperCase().includes('LEMON'), 'Vigenère envelope never leaks the keyword');
throws(() => vigenereDecrypt(scannedVigenere.ciphertext, 'ORANGE') === 'ATTACK AT DAWN' ? null : (() => { throw new Error('mismatch'); })(), 'wrong keyword does not decrypt');

// ------------------------------------------------------------------ AES path --
const aesKey = generateKeyBase64();
const secret = 'QR scan decryption with AES-256-GCM';
const encrypted = await aesEncrypt(secret, aesKey);
const aesEnvelope = packQrPayload({ algorithm: 'aes', ciphertext: encrypted.ciphertext, iv: encrypted.iv });

const scannedAes = scanQr(aesEnvelope);
const parsedAes = parseQrPayload(scannedAes);
equal(parsedAes.algorithm, 'aes', 'scanned code identifies the AES algorithm');
equal(parsedAes.iv, encrypted.iv, 'scanned AES payload carries its IV');
equal(await aesDecrypt(parsedAes.ciphertext, aesKey, parsedAes.iv), secret, 'scanned AES payload decrypts to the message');

const otherKey = generateKeyBase64();
await assert.rejects(() => aesDecrypt(parsedAes.ciphertext, otherKey, parsedAes.iv), /Decryption failed/);
passed += 1;
console.log('  ok   a different AES key fails loudly instead of returning garbage');

await assert.rejects(() => aesDecrypt(parsedAes.ciphertext, aesKey, 'AAAAAAAAAAAAAAAA'), /Decryption failed/);
passed += 1;
console.log('  ok   a wrong AES IV fails loudly instead of returning garbage');

// ------------------------------------------------------------- descriptions --
equal(describeQrPayload(parsedAes), 'AES-256-GCM ciphertext with its IV', 'AES payload is described for the status line');
equal(describeQrPayload(parsedCaesar), 'Caesar cipher ciphertext', 'Caesar payload is described for the status line');
equal(describeQrPayload(null), 'Plain text payload', 'plain text payload is described');

console.log(`\n${passed} QR checks passed\n`);

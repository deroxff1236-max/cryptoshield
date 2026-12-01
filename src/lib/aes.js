/**
 * AES-256-GCM through the Web Crypto API.
 *
 * - Keys are 32 random bytes (256 bits) transported as Base64.
 * - A fresh random 96-bit IV is generated for every single encryption.
 * - The GCM authentication tag is appended to the ciphertext by Web Crypto,
 *   so any tampering (or a wrong key/IV) makes decryption fail loudly.
 */
import { base64ToBytes, bytesToBase64 } from './encoding.js';

export const AES_KEY_BYTES = 32;
export const AES_IV_BYTES = 12;

function getCrypto() {
  const webcrypto = globalThis.crypto;
  if (!webcrypto || !webcrypto.subtle) {
    throw new Error(
      'The Web Crypto API is not available. Use a modern browser and open the site over HTTPS or localhost.',
    );
  }
  return webcrypto;
}

function getSubtle() {
  return getCrypto().subtle;
}

/** Cryptographically random 32-byte key, encoded as Base64. */
export function generateKeyBase64() {
  const bytes = new Uint8Array(AES_KEY_BYTES);
  getCrypto().getRandomValues(bytes);
  return bytesToBase64(bytes);
}

/** Random 12-byte IV, encoded as Base64 (one per encryption). */
export function generateIvBase64() {
  const bytes = new Uint8Array(AES_IV_BYTES);
  getCrypto().getRandomValues(bytes);
  return bytesToBase64(bytes);
}

export async function importAesKey(keyBase64) {
  let bytes;
  try {
    bytes = base64ToBytes(keyBase64);
  } catch {
    throw new Error('The AES key must be valid Base64. Use “Generate key” to create one.');
  }
  if (bytes.length !== AES_KEY_BYTES) {
    throw new Error(
      `AES-256 needs a 32-byte key, but this key is ${bytes.length} byte${bytes.length === 1 ? '' : 's'}. Use “Generate key” to create a valid 44-character Base64 key.`,
    );
  }
  return getSubtle().importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function aesEncrypt(plaintext, keyBase64) {
  const message = String(plaintext ?? '');
  if (message.length === 0) {
    throw new Error('Enter a message to encrypt.');
  }
  const key = await importAesKey(keyBase64);
  const iv = new Uint8Array(AES_IV_BYTES);
  getCrypto().getRandomValues(iv);
  const encoded = new TextEncoder().encode(message);
  const buffer = await getSubtle().encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    ciphertext: bytesToBase64(new Uint8Array(buffer)),
    iv: bytesToBase64(iv),
  };
}

export async function aesDecrypt(ciphertextBase64, keyBase64, ivBase64) {
  if (String(ciphertextBase64 ?? '').trim() === '') {
    throw new Error('Paste the Base64 ciphertext produced by the encryptor.');
  }
  if (String(ivBase64 ?? '').trim() === '') {
    throw new Error('This AES message needs its IV. Paste the Base64 IV shown when it was encrypted.');
  }
  const key = await importAesKey(keyBase64);

  let iv;
  try {
    iv = base64ToBytes(ivBase64);
  } catch {
    throw new Error('The IV must be valid Base64.');
  }
  if (iv.length !== AES_IV_BYTES) {
    throw new Error(`The IV must be 12 bytes (16 Base64 characters), but it is ${iv.length} bytes.`);
  }

  let data;
  try {
    data = base64ToBytes(ciphertextBase64);
  } catch {
    throw new Error('The ciphertext must be valid Base64.');
  }
  if (data.length <= AES_IV_BYTES) {
    throw new Error('This ciphertext is too short to be an AES-GCM message.');
  }

  let buffer;
  try {
    buffer = await getSubtle().decrypt({ name: 'AES-GCM', iv }, key, data);
  } catch {
    throw new Error(
      'Decryption failed: the key, the IV or the ciphertext is incorrect, or the message was modified. AES-GCM verifies integrity before returning any plaintext.',
    );
  }
  return new TextDecoder().decode(buffer);
}

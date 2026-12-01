/**
 * Password hashing and opaque session tokens.
 *
 * Passwords are stored as scrypt hashes with a per-user random salt; session
 * tokens are random 32-byte values whose SHA-256 hash is what the server keeps,
 * so a stolen database copy cannot be replayed as a live session.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(String(password), salt, KEY_LENGTH).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const candidate = scryptSync(String(password), salt, KEY_LENGTH);
  const expected = Buffer.from(expectedHash, 'hex');
  if (expected.length !== candidate.length) return false;
  return timingSafeEqual(candidate, expected);
}

export function newSessionToken() {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

export function newId() {
  return randomBytes(16).toString('hex');
}

/**
 * Small, dependency-free encoding helpers shared by the browser app and the
 * Node test runner. Base64 is used to move raw AES bytes in and out of the UI.
 */

export function bytesToBase64(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < view.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, view.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('Expected a Base64 value.');
  }
  const normalized = value.replace(/\s+/g, '');
  let binary;
  try {
    binary = atob(normalized);
  } catch {
    throw new Error('This value is not valid Base64.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function truncate(value, max = 90) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

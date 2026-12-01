/**
 * Classical cipher implementations.
 *
 * Everything here is real arithmetic on character codes - no simulated or
 * hard-coded outputs. Both functions are pure and are covered by
 * scripts/test-ciphers.js.
 */

export const ALGORITHMS = {
  caesar: {
    id: 'caesar',
    name: 'Caesar Cipher',
    kind: 'Classical substitution',
    tagline: 'Shift every letter by a fixed number of places.',
    keyLabel: 'Shift key (1–25)',
    security: 'educational',
    keySpace: '25 possible shifts',
    summary:
      'Each letter is replaced by the letter 1–25 positions further along the alphabet. Julius Caesar reportedly used a shift of 3.',
  },
  vigenere: {
    id: 'vigenere',
    name: 'Vigenère Cipher',
    kind: 'Polyalphabetic substitution',
    tagline: 'Shift each letter using the letters of a secret keyword.',
    keyLabel: 'Secret keyword',
    security: 'educational',
    keySpace: '26ⁿ keywords of length n',
    summary:
      'A keyword repeats across the message and gives every letter a different shift, which hides simple letter-frequency patterns.',
  },
  aes: {
    id: 'aes',
    name: 'AES-256-GCM',
    kind: 'Modern symmetric cipher',
    tagline: 'A 256-bit key, a fresh random IV and authenticated encryption.',
    keyLabel: 'Secret key (Base64, 32 bytes)',
    security: 'recommended',
    keySpace: '2²⁵⁶ possible keys',
    summary:
      'The Advanced Encryption Standard in Galois/Counter Mode. It encrypts and authenticates the message, so tampering is detected on decryption.',
  },
};

export const ALGORITHM_LIST = Object.values(ALGORITHMS);

/** Validate a Caesar shift and return it as an integer. */
export function normalizeShift(shift) {
  const value = Number(shift);
  if (!Number.isInteger(value) || value < 1 || value > 25) {
    throw new Error('Shift must be a whole number between 1 and 25.');
  }
  return value;
}

/**
 * Shift every A–Z / a–z character by `shift` places (may be negative).
 * Spaces, digits, punctuation and emoji are preserved unchanged.
 */
export function caesarShift(text, shift) {
  const amount = ((Number(shift) % 26) + 26) % 26;
  let output = '';
  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0);
    if (code >= 65 && code <= 90) {
      output += String.fromCharCode(((code - 65 + amount) % 26) + 65);
    } else if (code >= 97 && code <= 122) {
      output += String.fromCharCode(((code - 97 + amount) % 26) + 97);
    } else {
      output += char;
    }
  }
  return output;
}

export function caesarEncrypt(text, shift) {
  return caesarShift(text, normalizeShift(shift));
}

export function caesarDecrypt(text, shift) {
  return caesarShift(text, -normalizeShift(shift));
}

/** Keep only A–Z from a keyword and upper-case it. */
export function normalizeKeyword(keyword) {
  const letters = String(keyword ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (letters.length === 0) {
    throw new Error('Keyword must contain at least one letter (A–Z).');
  }
  return letters;
}

/** Shared Vigenère loop; direction 1 encrypts, -1 decrypts. */
export function vigenereTransform(text, keyword, direction = 1) {
  const key = normalizeKeyword(keyword);
  const step = direction >= 0 ? 1 : -1;
  let keyIndex = 0;
  let output = '';

  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0);
    const isUpper = code >= 65 && code <= 90;
    const isLower = code >= 97 && code <= 122;
    if (!isUpper && !isLower) {
      output += char;
      continue;
    }
    const base = isUpper ? 65 : 97;
    const shift = key.charCodeAt(keyIndex % key.length) - 65;
    keyIndex += 1;
    const index = (((code - base + step * shift) % 26) + 26) % 26;
    output += String.fromCharCode(base + index);
  }
  return output;
}

export function vigenereEncrypt(text, keyword) {
  return vigenereTransform(text, keyword, 1);
}

export function vigenereDecrypt(text, keyword) {
  return vigenereTransform(text, keyword, -1);
}

/** Letter-by-letter trace used by the visualisation panel. */
export function caesarTrace(text, shift, direction = 1) {
  const amount = normalizeShift(shift) * (direction >= 0 ? 1 : -1);
  return [...String(text ?? '')].slice(0, 60).map((char) => {
    const code = char.codePointAt(0);
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    const out = caesarShift(char, amount);
    return {
      char,
      keyChar: isLetter ? (amount >= 0 ? `+${Math.abs(amount)}` : `−${Math.abs(amount)}`) : '',
      shift: isLetter ? amount : 0,
      out,
      passthrough: !isLetter,
    };
  });
}

/** Letter-by-letter trace with the repeating keyword aligned. */
export function vigenereTrace(text, keyword, direction = 1) {
  const key = normalizeKeyword(keyword);
  const step = direction >= 0 ? 1 : -1;
  let keyIndex = 0;
  const rows = [];

  for (const char of [...String(text ?? '')].slice(0, 60)) {
    const code = char.codePointAt(0);
    const isUpper = code >= 65 && code <= 90;
    const isLower = code >= 97 && code <= 122;
    if (!isUpper && !isLower) {
      rows.push({ char, keyChar: '', shift: 0, out: char, passthrough: true });
      continue;
    }
    const base = isUpper ? 65 : 97;
    const keyChar = key[keyIndex % key.length];
    const shift = keyChar.charCodeAt(0) - 65;
    keyIndex += 1;
    const index = (((code - base + step * shift) % 26) + 26) % 26;
    rows.push({ char, keyChar, shift: step * shift, out: String.fromCharCode(base + index), passthrough: false });
  }
  return { key, rows };
}

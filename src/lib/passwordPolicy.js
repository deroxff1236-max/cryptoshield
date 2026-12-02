/**
 * Password rules shared by the sign-up form, the reset form and the local
 * server. Kept dependency-free so it can be unit tested in Node.
 *
 * Policy: at least 8 characters, at most 128, containing a letter and a digit.
 * Longer passwords, mixed case and symbols increase the strength score.
 */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** A short deny-list of passwords that appear in every credential dump. */
const COMMON = new Set([
  'password',
  'password1',
  'password123',
  'passw0rd',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyui',
  'iloveyou',
  'letmein1',
  'welcome1',
  'admin123',
  'abc12345',
  'cryptoshield',
]);

const LABELS = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];

/** 0 (too weak) … 4 (very strong) — display only, never a security claim. */
export function passwordScore(password) {
  const value = String(password || '');
  if (!value) return 0;
  let score = 0;
  if (value.length >= PASSWORD_MIN) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/[0-9]/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  if (value.length < PASSWORD_MIN) score = Math.min(score, 1);
  return Math.max(0, Math.min(4, score));
}

export function passwordLabel(password) {
  return LABELS[passwordScore(password)];
}

/**
 * Validates a password and returns every problem that must be fixed.
 * `ok` is true only when the list of issues is empty.
 */
export function evaluatePassword(password) {
  const value = String(password || '');
  const issues = [];

  if (value.length < PASSWORD_MIN) issues.push(`Use at least ${PASSWORD_MIN} characters.`);
  if (value.length > PASSWORD_MAX) issues.push(`Use at most ${PASSWORD_MAX} characters.`);
  if (!/[A-Za-z]/.test(value)) issues.push('Include at least one letter.');
  if (!/[0-9]/.test(value)) issues.push('Include at least one number.');
  if (COMMON.has(value.toLowerCase())) issues.push('That password is too common. Choose something unique.');
  // Fewer than three distinct characters means the password is effectively
  // repeated filler ("aaaaaaa1"), even when it satisfies the length rule.
  if (value.length > 0 && new Set(value).size < 3) issues.push('Avoid repeating the same characters.');

  const score = passwordScore(value);
  return {
    ok: issues.length === 0,
    issues,
    score,
    label: LABELS[score],
    /** Recommendation only — not required for a valid password. */
    advice: score < 3 ? 'Add length, mixed case or a symbol to make it stronger.' : '',
  };
}

/** True when the two entries match (used by sign-up and reset forms). */
export function passwordsMatch(password, confirmation) {
  return String(password || '') !== '' && String(password || '') === String(confirmation || '');
}

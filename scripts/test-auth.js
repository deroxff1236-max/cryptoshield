/**
 * Password policy and sign-in throttling checks.
 *
 * Both modules are pure so they can run in Node. The throttle reads
 * window.localStorage, so a tiny in-memory shim is installed first; the module
 * only touches storage when a function is called, which keeps this safe.
 */
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  evaluatePassword,
  passwordScore,
  passwordsMatch,
} from '../src/lib/passwordPolicy.js';
import {
  LOGIN_MAX_ATTEMPTS,
  clearFailures,
  formatWait,
  lockState,
  recordFailure,
} from '../src/lib/loginThrottle.js';

const memory = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  },
};

let passed = 0;
const failures = [];

function ok(condition, message) {
  if (condition) {
    passed += 1;
  } else {
    failures.push(message);
  }
}

function equal(actual, expected, message) {
  ok(
    actual === expected,
    `${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`,
  );
}

console.log('Password policy');

equal(PASSWORD_MIN, 8, 'minimum length is 8 characters');
equal(PASSWORD_MAX, 128, 'maximum length is 128 characters');

ok(!evaluatePassword('').ok, 'an empty password is rejected');
ok(!evaluatePassword('Ab1').ok, 'a 3 character password is rejected');
ok(
  evaluatePassword('Ab1').issues.some((issue) => /at least 8/.test(issue)),
  'the short password explains the length rule',
);
ok(!evaluatePassword('onlyletters').ok, 'a password without a digit is rejected');
ok(
  evaluatePassword('onlyletters').issues.some((issue) => /number/.test(issue)),
  'the missing-digit message mentions a number',
);
ok(!evaluatePassword('12345678').ok, 'a password without a letter is rejected');
ok(!evaluatePassword('password123').ok, 'a common password is rejected');
ok(!evaluatePassword('aaaaaaaaa1').ok, 'a repeated-character password is rejected');ok(!evaluatePassword(`${'a1'.repeat(70)}`).ok, 'a password over 128 characters is rejected');

const strong = evaluatePassword('Str0ng-Passphrase');
ok(strong.ok, 'a long password with a letter, digit and symbol is accepted');
equal(strong.issues.length, 0, 'a valid password reports no issues');
equal(strong.score, 4, 'a long mixed password scores 4');
equal(strong.label, 'Very strong', 'a long mixed password is labelled very strong');

const weak = evaluatePassword('abcdefg1');
ok(weak.ok, 'an 8 character alphanumeric password is accepted');
ok(weak.score < strong.score, 'the weaker password scores lower');
ok(weak.advice.length > 0, 'a weak-but-valid password suggests how to improve');

equal(passwordScore(''), 0, 'an empty password scores 0');
equal(passwordScore('abc'), 0, 'a 3 character password scores 0');
equal(passwordScore('Ab1!'), 1, 'a short but varied password is capped at 1');

ok(passwordsMatch('abc12345', 'abc12345'), 'identical entries match');
ok(!passwordsMatch('abc12345', 'abc12346'), 'different entries do not match');
ok(!passwordsMatch('', ''), 'two empty entries are not a match');
ok(!passwordsMatch('abc12345', ''), 'a missing confirmation does not match');

console.log('\nSign-in throttling');

const email = 'Student@Example.com';
const lower = 'student@example.com';

equal(lockState(email).locked, false, 'a new address is not locked');
equal(LOGIN_MAX_ATTEMPTS, 5, 'five attempts are allowed before a pause');

let state = { locked: false, retryAfterMs: 0, attempts: 0 };
for (let attempt = 1; attempt < LOGIN_MAX_ATTEMPTS; attempt += 1) {
  state = recordFailure(email);
}
equal(state.attempts, LOGIN_MAX_ATTEMPTS - 1, 'attempts are counted');
equal(state.locked, false, 'the account is still open before the limit');

state = recordFailure(email);
equal(state.locked, true, 'the fifth failure locks sign-in');
ok(state.retryAfterMs > 59_000 && state.retryAfterMs <= 60_000, 'the first pause is about one minute');

equal(lockState(lower).locked, true, 'the lock is shared across email casing and spacing');
equal(lockState('  student@example.com  ').locked, true, 'the lock ignores surrounding spaces');

const during = lockState(email, Date.now() + 30_000);
equal(during.locked, true, 'the lock still applies halfway through the pause');
ok(during.retryAfterMs < 31_000, 'the remaining wait shrinks');

const after = lockState(email, Date.now() + 61_000);
equal(after.locked, false, 'the lock expires after the pause');
equal(after.attempts, 0, 'an expired lock starts a fresh attempt window');

const escalated = recordFailure(email, Date.now() + 61_000);
equal(escalated.attempts, LOGIN_MAX_ATTEMPTS + 1, 'a failure after a pause continues the count');
ok(escalated.retryAfterMs > 60_000, 'a repeated pause is longer than the first');

clearFailures(email);
equal(lockState(email).attempts, 0, 'a successful sign-in clears the counter');
equal(lockState(email).locked, false, 'a successful sign-in removes the lock');

equal(formatWait(45_000), '45s', 'short waits are shown in seconds');
equal(formatWait(60_000), '1 min', 'a full minute is shown in minutes');
equal(formatWait(120_000), '2 min', 'longer waits are shown in minutes');
equal(formatWait(-5), '0s', 'a negative wait is shown as zero');

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log('Failures:');
  for (const failure of failures) console.log(` - ${failure}`);
  process.exit(1);
}

/**
 * Supabase integration checks.
 *
 * The Supabase project itself is not reachable from CI here, so this test
 * verifies the parts that are deterministic and local:
 *   1. The metadata helpers used by every cloud write (privacy rules).
 *   2. supabase/schema.sql really defines the tables, RLS policies, trigger and
 *      counter RPC the client depends on.
 *   3. No secret (service_role) key is referenced by server or client code.
 *
 * Live provider behaviour (registration, login, RLS isolation) needs real
 * credentials and is verified separately against the deployed app.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CIPHERTEXT_LIMIT,
  IV_LIMIT,
  LOG_COLUMNS,
  MESSAGE_COLUMNS,
  OUTPUT_LIMIT,
  algorithmLabel,
  describeSupabaseError,
  normalizeAction,
  normalizeOperation,
  normalizeSeverity,
  safeCiphertext,
  safeContext,
  safeDetail,
  safeFileName,
  safeIv,
  safeLabel,
  safeOutput,
  summarizeAlgorithms,
} from '../src/lib/cloudMeta.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(ROOT, relative), 'utf8');

const schema = read('supabase/schema.sql');
const authServer = read('server/supabaseAuth.js');
const apiServer = read('server/api.js');
const cloudClient = read('src/lib/cloud.js');

/** Comments may describe the security posture; only executable code matters here. */
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const authServerCode = stripComments(authServer);
const cloudClientCode = stripComments(cloudClient);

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

console.log('\nMetadata helpers');
equal(normalizeOperation('encrypted'), 'encrypt', 'encrypted maps to encrypt');
equal(normalizeOperation('Decrypted'), 'decrypt', 'Decrypted maps to decrypt');
equal(normalizeOperation('decrypt'), 'decrypt', 'decrypt maps to decrypt');
equal(normalizeOperation('generate'), 'generate', 'generate is preserved');
equal(normalizeOperation(undefined), 'encrypt', 'missing operation defaults to encrypt');
equal(algorithmLabel('aes'), 'AES-256-GCM', 'aes is labelled AES-256-GCM');
equal(algorithmLabel('vigenere'), 'Vigenère Cipher', 'vigenere is labelled');
equal(algorithmLabel(''), 'Unknown', 'empty algorithm is Unknown');
equal(safeOutput(null), null, 'null ciphertext stays null');
equal(safeOutput('   '), null, 'blank ciphertext is not stored');
equal(safeOutput('  QUJD  '), 'QUJD', 'ciphertext is trimmed');
equal(safeOutput('x'.repeat(OUTPUT_LIMIT + 50)).length, OUTPUT_LIMIT, 'ciphertext is truncated to the column limit');
equal(safeOutput({ secret: 'plaintext' }), null, 'non-string values are rejected');

const grouped = summarizeAlgorithms([
  { algorithm: 'Caesar Cipher' },
  { algorithm: 'AES-256-GCM' },
  { algorithm: 'Caesar Cipher' },
]);
equal(grouped[0].algorithm, 'Caesar Cipher', 'most used algorithm sorts first');
equal(grouped[0].count, 2, 'algorithm usage is counted');
equal(grouped.length, 2, 'distinct algorithms are grouped');

ok(
  describeSupabaseError(new Error('relation "profiles" does not exist')).includes('supabase/schema.sql'),
  'missing-table errors point at the schema file',
);
ok(
  describeSupabaseError(new Error('new row violates row-level security policy')).includes('row-level security'),
  'RLS errors are explained',
);
ok(
  describeSupabaseError(new Error('JWT expired')).includes('sign in again'),
  'expired token errors ask the user to sign in again',
);

console.log('\nSchema (supabase/schema.sql)');
for (const table of ['profiles', 'encryption_history', 'user_activity']) {
  ok(
    new RegExp(`create table if not exists public\\.${table}`, 'i').test(schema),
    `defines public.${table}`,
  );
  ok(
    new RegExp(`alter table public\\.${table} enable row level security`, 'i').test(schema),
    `enables row level security on ${table}`,
  );
}
equal((schema.match(/enable row level security/gi) || []).length >= 3, true, 'RLS is enabled on all three tables');
ok(/references auth\.users/i.test(schema), 'user ids reference auth.users');
ok((schema.match(/auth\.uid\(\) = user_id|auth\.uid\(\)\s*=\s*user_id/gi) || []).length >= 2, 'policies scope rows to auth.uid()');
ok(/handle_new_user/i.test(schema), 'new accounts get a profile row via trigger');
ok(/bump_user_activity/i.test(schema), 'activity counters are bumped through an RPC');
ok(/security definer/i.test(schema), 'the counter RPC runs as security definer');
ok(!/create table[^;]*\b(password|pass_key|plaintext)\b/i.test(schema), 'no password, PASS KEY or plaintext column exists');

console.log('\nSecret handling');
ok(!/service_role/i.test(authServerCode), 'server Supabase helper never references service_role in code');
ok(!/SERVICE_ROLE/.test(authServerCode), 'server Supabase helper reads no service-role variable');
ok(/publishableKey/.test(authServer), 'server exposes only the publishable key');
ok(/publishableKey/.test(apiServer) || /publicSupabaseConfig/.test(apiServer), '/api/config serves the public config');
ok(!/service_role/i.test(cloudClientCode), 'client data layer never references service_role in code');
ok(!/from\('encryption_history'\)[\s\S]{0,200}\bmessage\b/.test(cloudClientCode), 'no message column is written to history');

console.log('\nActivity logs and history details');
ok(/create table if not exists public\.activity_logs/i.test(schema), 'activity_logs table is defined');
ok(/add column if not exists details/i.test(schema), 'history rows keep a details column');
ok(/add column if not exists input_length/i.test(schema), 'history rows keep the input length');
ok(/add column if not exists output_length/i.test(schema), 'history rows keep the output length');
ok(/add column if not exists source/i.test(schema), 'history rows keep the source (message or file)');
ok(/add column if not exists file_name/i.test(schema), 'history rows keep the file name');
ok(
  /activity_logs[\s\S]{0,600}enable row level security/i.test(schema),
  'activity_logs enables row level security',
);
for (const policy of ['logs select own', 'logs insert own', 'logs delete own']) {
  ok(schema.includes(policy), `activity_logs has the "${policy}" policy`);
}
ok(
  /create policy "logs (select|insert|delete) own"[\s\S]{0,200}auth\.uid\(\) = user_id/i.test(schema),
  'log policies are scoped to the owning user',
);
ok(/check \(char_length\(detail\) <= 300\)/.test(schema), 'log details are length limited');
ok(/revoke all on public\.activity_logs from anon/.test(schema), 'anonymous users cannot read logs');
const logsTable = (() => {
  const start = schema.indexOf('create table if not exists public.activity_logs');
  return start === -1 ? '' : schema.slice(start, schema.indexOf(');', start) + 2);
})();
ok(
  !/^\s*(message|plaintext|pass_key|password|secret|ciphertext)\b/mi.test(logsTable),
  'the log table has no message, ciphertext or key column',
);

console.log('\nLog metadata helpers');
equal(normalizeAction('login'), 'login', 'known log actions are kept');
equal(normalizeAction('DROP TABLE'), 'settings', 'unknown actions fall back to a safe value');
equal(normalizeSeverity('warning'), 'warning', 'known severities are kept');
equal(normalizeSeverity('critical'), 'info', 'unknown severities fall back to info');
equal(safeDetail('line one\nline two'), 'line one line two', 'log details are collapsed to one line');
equal(safeDetail('x'.repeat(400)).length, 300, 'log details are truncated to the column limit');

const safe = safeContext({ algorithm: 'aes', bytes: 1024.7, password: 'hunter2', key: 'abc', message: 'secret' });
equal(safe.algorithm, 'aes', 'the algorithm is kept in the log context');
equal(safe.bytes, 1024, 'numeric context is truncated to an integer');
ok(!('password' in safe), 'a password is never copied into log context');
ok(!('key' in safe), 'a key is never copied into log context');
ok(!('message' in safe), 'a message is never copied into log context');
equal(safeFileName('report.pdf'), 'report.pdf', 'file names are kept');
equal(safeFileName('   '), null, 'blank file names are dropped');
ok(!/plaintext|message,/.test(LOG_COLUMNS), 'history select list asks for no message column');

console.log('\nSaved encrypted messages');
ok(
  /create table if not exists public\.encrypted_messages/i.test(schema),
  'defines public.encrypted_messages',
);
ok(
  /alter table public\.encrypted_messages enable row level security/i.test(schema),
  'enables row level security on encrypted_messages',
);
for (const policy of ['messages select own', 'messages insert own', 'messages delete own']) {
  ok(schema.includes(policy), `encrypted_messages has the "${policy}" policy`);
}
ok(
  /create policy "messages select own"[\s\S]{0,200}auth\.uid\(\) = user_id/i.test(schema),
  'saved messages are scoped to the owning user',
);
ok(/revoke all on public\.encrypted_messages from anon/.test(schema), 'anonymous users cannot read saved messages');

const messagesTable = (() => {
  const start = schema.indexOf('create table if not exists public.encrypted_messages');
  return start === -1 ? '' : schema.slice(start, schema.indexOf(');', start) + 2);
})();
ok(
  !/^\s*(message|plaintext|pass_key|password|secret|key)\b/mi.test(messagesTable),
  'the saved-message table has no plaintext message or key column',
);

equal(safeCiphertext('  QUJD  '), 'QUJD', 'saved ciphertext is trimmed');
equal(safeCiphertext('   '), null, 'blank ciphertext is not saved');
equal(
  safeCiphertext('x'.repeat(CIPHERTEXT_LIMIT + 20)).length,
  CIPHERTEXT_LIMIT,
  'saved ciphertext respects the column limit',
);
equal(safeIv('AAAA+BBB/CC=='), 'AAAA+BBB/CC==', 'a base64 IV is kept');
equal(safeIv('not base64!!'), null, 'a malformed IV is rejected');
equal(safeIv('x'.repeat(IV_LIMIT + 10)).length, IV_LIMIT, 'the IV is bounded');
equal(safeLabel('  Team update  '), 'Team update', 'the label is trimmed');
equal(safeLabel(''), '', 'an empty label is allowed');
ok(!/plaintext|pass_key|password/.test(MESSAGE_COLUMNS), 'the saved-message select list asks for no secret column');

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log('Failures:');
  for (const failure of failures) console.log(` - ${failure}`);
  process.exit(1);
}

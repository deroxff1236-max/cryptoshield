import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';
import { PASSWORD_MIN, evaluatePassword, passwordsMatch } from '../lib/passwordPolicy.js';
import { clearFailures, formatWait, lockState, recordFailure } from '../lib/loginThrottle.js';

const RESEND_MS = 60 * 1000;
const STRENGTH_TONE = ['danger', 'danger', 'warn', 'ok', 'ok'];

export default function Login({ onNavigate }) {
  const { user, ready, isSupabase, signIn, signUp, logout, requestPasswordReset } = useAuth();
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [lockUntil, setLockUntil] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const policy = useMemo(() => evaluatePassword(form.password), [form.password]);
  const remaining = Math.max(0, lockUntil - now);
  const resendIn = Math.max(0, resendAt - now);

  // One shared ticker drives the lockout and resend countdowns.
  useEffect(() => {
    if (!lockUntil && !resendAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [lockUntil, resendAt]);

  // A lock is remembered per email address in this browser.
  useEffect(() => {
    if (!form.email.trim()) {
      setLockUntil(0);
      return;
    }
    const state = lockState(form.email);
    if (state.locked) setLockUntil(Date.now() + state.retryAfterMs);
  }, [form.email]);

  const update = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  function switchMode(next) {
    setMode(next);
    setError('');
    setNotice('');
    setReveal(false);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    const email = form.email.trim();

    if (mode === 'forgot') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        setError('Enter the email address for your account.');
        return;
      }
      if (resendIn > 0) return;
      setBusy(true);
      try {
        await requestPasswordReset(email);
        setResendAt(Date.now() + RESEND_MS);
        setNotice(
          'If that email has an account, a reset link is on its way. The link expires shortly, so open it on this device and choose a new password.',
        );
      } catch (err) {
        setError(err.message || 'Could not send the reset email. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }

    if (mode === 'signup') {
      if (!policy.ok) {
        setError(policy.issues[0] || `Choose a stronger password with at least ${PASSWORD_MIN} characters.`);
        return;
      }
      if (!passwordsMatch(form.password, form.confirm)) {
        setError('The two passwords do not match.');
        return;
      }
    } else if (!form.password) {
      setError('Enter your password.');
      return;
    }

    if (remaining > 0) {
      setError(`Too many failed attempts. Try again in ${formatWait(remaining)}.`);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const result = await signUp({ name: form.name.trim(), email, password: form.password });
        setForm({ name: '', email: '', password: '', confirm: '' });
        if (result?.needsConfirmation) {
          setNotice('Account created. Check your inbox for the confirmation link, then sign in.');
          setMode('signin');
        } else {
          onNavigate?.('account');
        }
      } else {
        await signIn({ email, password: form.password });
        clearFailures(email);
        setLockUntil(0);
        setForm({ name: '', email: '', password: '', confirm: '' });
        onNavigate?.('account');
      }
    } catch (err) {
      const message = err.message || 'Something went wrong. Please try again.';
      if (mode === 'signin') {
        const next = recordFailure(email);
        if (next.locked) {
          setLockUntil(Date.now() + next.retryAfterMs);
          setError(
            `Too many failed attempts. Sign-in is paused for ${formatWait(next.retryAfterMs)}. Use “Forgot your password?” if you need to reset it.`,
          );
        } else {
          const left = Math.max(0, 5 - next.attempts);
          setError(`${message} ${left} attempt${left === 1 ? '' : 's'} left before a short pause.`);
        }
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <section className="card glass auth-card">
        <p className="muted">Checking your session…</p>
      </section>
    );
  }

  if (user) {
    return (
      <section className="auth-card card glass">
        <div className="auth-icon">
          <Icon name="check" size={22} />
        </div>
        <h1 className="section-title">You are signed in</h1>
        <p className="section-sub">
          Welcome back, {user.name}. Signed in as {user.email}
          {isSupabase ? ' through Supabase Auth' : ' on this device'}.
        </p>
        <div className="auth-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate?.('account')}>
            <Icon name="user" size={16} />
            My dashboard
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate?.('encrypt-file')}>
            <Icon name="folder" size={16} />
            Encrypt a file
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={async () => {
              await logout();
              setMode('signin');
            }}
          >
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </section>
    );
  }

  const title =
    mode === 'signup'
      ? 'Create your account'
      : mode === 'forgot'
        ? 'Reset your password'
        : 'Sign in to CryptoShield';

  return (
    <section className="auth-layout">
      <div className="auth-card card glass">
        <div className="auth-icon">
          <Icon name={mode === 'forgot' ? 'key' : 'lock'} size={22} />
        </div>
        <h1 className="section-title">{title}</h1>
        <p className="section-sub">
          {mode === 'forgot'
            ? 'Enter your account email and we will send you a secure, time-limited link to set a new password.'
            : 'An account gives you a private vault for encrypted files plus your own encryption history and activity log. Files are encrypted in your browser before upload, so the server only ever stores ciphertext.'}
        </p>

        {mode !== 'forgot' && (
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab${mode === 'signin' ? ' is-active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab${mode === 'signup' ? ' is-active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Create account
            </button>
          </div>
        )}

        <form className="auth-form" onSubmit={submit} noValidate>
          {mode === 'signup' && (
            <div className="field">
              <label className="label" htmlFor="login-name">
                Full name
              </label>
              <input
                id="login-name"
                className="input"
                type="text"
                autoComplete="name"
                placeholder="Ada Lovelace"
                value={form.name}
                onChange={update('name')}
                required
              />
            </div>
          )}

          <div className="field">
            <label className="label" htmlFor="login-email">
              Email address
            </label>
            <input
              id="login-email"
              className="input"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={update('email')}
              required
            />
          </div>

          {mode !== 'forgot' && (
            <div className="field">
              <label className="label" htmlFor="login-password">
                Password
              </label>
              <div className="auth-password">
                <input
                  id="login-password"
                  className="input"
                  type={reveal ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={`At least ${PASSWORD_MIN} characters`}
                  value={form.password}
                  onChange={update('password')}
                  minLength={PASSWORD_MIN}
                  required
                />
                <button
                  type="button"
                  className="auth-eye"
                  onClick={() => setReveal((prev) => !prev)}
                  aria-label={reveal ? 'Hide password' : 'Show password'}
                  aria-pressed={reveal}
                >
                  <Icon name={reveal ? 'unlock' : 'lock'} size={16} />
                </button>
              </div>

              {mode === 'signup' && form.password && (
                <>
                  <div className="pw-meter" aria-hidden="true">
                    {[0, 1, 2, 3].map((index) => (
                      <span
                        key={index}
                        className={`pw-bar${index < policy.score ? ` is-${STRENGTH_TONE[policy.score]}` : ''}`}
                      />
                    ))}
                  </div>
                  <p className="field-foot">
                    Strength: <strong>{policy.label}</strong>
                    {policy.advice ? ` — ${policy.advice}` : ''}
                  </p>
                  {!policy.ok && (
                    <ul className="pw-req">
                      {policy.issues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              <p className="field-foot">
                {isSupabase
                  ? 'Handled by Supabase Auth — this app never receives or stores your password.'
                  : 'Stored as a salted scrypt hash — never in plain text.'}
              </p>
            </div>
          )}

          {mode === 'signup' && (
            <div className="field">
              <label className="label" htmlFor="login-confirm">
                Confirm password
              </label>
              <input
                id="login-confirm"
                className="input"
                type={reveal ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repeat your password"
                value={form.confirm}
                onChange={update('confirm')}
                required
              />
              {form.confirm && !passwordsMatch(form.password, form.confirm) && (
                <p className="field-error">The two passwords do not match.</p>
              )}
            </div>
          )}

          {error && (
            <p className="auth-error" role="alert">
              <Icon name="warn" size={16} />
              {error}
            </p>
          )}

          {notice && (
            <p className="auth-note cloud-ok" role="status">
              <Icon name="check" size={16} />
              {notice}
            </p>
          )}

          <button
            type="submit"
            className="btn btn--primary auth-submit"
            disabled={busy || (mode === 'forgot' && resendIn > 0) || (mode === 'signin' && remaining > 0)}
          >
            {busy
              ? 'Please wait…'
              : mode === 'signup'
                ? 'Create account'
                : mode === 'forgot'
                  ? resendIn > 0
                    ? `Resend in ${formatWait(resendIn)}`
                    : 'Send reset link'
                  : remaining > 0
                    ? `Try again in ${formatWait(remaining)}`
                    : 'Sign in'}
          </button>
        </form>

        {mode === 'signin' && (
          <button type="button" className="auth-link" onClick={() => switchMode('forgot')}>
            Forgot your password?
          </button>
        )}

        {mode === 'forgot' && (
          <>
            <button type="button" className="auth-link" onClick={() => switchMode('signin')}>
              Back to sign in
            </button>
            <p className="auth-note">
              {isSupabase
                ? 'Reset emails are sent by Supabase Auth. If nothing arrives within a few minutes, check spam or ask the site owner to confirm email delivery is enabled.'
                : 'Password reset emails need Supabase. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings → Environment variables, then run supabase/schema.sql. Until then, sign in with your existing password.'}
            </p>
          </>
        )}

        <p className="auth-note">
          {isSupabase
            ? 'Sessions are managed by Supabase Auth and stored in this browser. Repeated failed sign-ins are paused automatically.'
            : 'Sessions use an httpOnly cookie that expires after seven days. Repeated failed sign-ins are paused automatically.'}
        </p>
      </div>

      <aside className="auth-aside card glass">
        <h2 className="card-title">How your vault works</h2>
        <ol className="auth-steps">
          <li>
            <span>1</span>
            <div>
              <strong>Encrypt locally</strong>
              <p>Your file is encrypted with AES-256-GCM inside this browser tab.</p>
            </div>
          </li>
          <li>
            <span>2</span>
            <div>
              <strong>Upload ciphertext</strong>
              <p>Only the encrypted bytes, IV and salt are sent to your private vault.</p>
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              <strong>Decrypt with your PASS KEY</strong>
              <p>Your PASS KEY never leaves your device, so nobody else can open the file.</p>
            </div>
          </li>
        </ol>
        <p className="auth-warning">
          <Icon name="warn" size={16} />
          Losing your PASS KEY means the file cannot be recovered — there is no reset.
        </p>
      </aside>
    </section>
  );
}

import { useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';

const MIN_PASSWORD = 8;

export default function Login({ onNavigate }) {
  const { user, ready, isSupabase, signIn, signUp, logout, requestPasswordReset } = useAuth();
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  function switchMode(next) {
    setMode(next);
    setError('');
    setNotice('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (mode === 'forgot') {
      if (!form.email.trim()) {
        setError('Enter the email address for your account.');
        return;
      }
      setBusy(true);
      try {
        await requestPasswordReset(form.email);
        setNotice(
          'If that email has an account, a password reset link is on its way. Open the link to choose a new password.',
        );
      } catch (err) {
        setError(err.message || 'Could not send the reset email. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'signup' && form.password.length < MIN_PASSWORD) {
      setError(`Choose a password with at least ${MIN_PASSWORD} characters.`);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const result = await signUp(form);
        setForm({ name: '', email: '', password: '' });
        if (result?.needsConfirmation) {
          setNotice('Account created. Check your inbox for the confirmation link, then sign in.');
          setMode('signin');
        } else {
          onNavigate?.('account');
        }
      } else {
        await signIn({ email: form.email, password: form.password });
        setForm({ name: '', email: '', password: '' });
        onNavigate?.('account');
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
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
            ? 'Enter your account email and we will send you a secure link to set a new password.'
            : 'An account gives you a private vault for encrypted files plus your own encryption history. Files are encrypted in your browser before upload, so the server only ever stores ciphertext.'}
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
              <input
                id="login-password"
                className="input"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder="At least 8 characters"
                value={form.password}
                onChange={update('password')}
                minLength={MIN_PASSWORD}
                required
              />
              <p className="field-foot">
                {isSupabase
                  ? 'Handled by Supabase Auth — this app never receives or stores your password.'
                  : 'Stored as a salted scrypt hash — never in plain text.'}
              </p>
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

          <button type="submit" className="btn btn--primary auth-submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'signup'
                ? 'Create account'
                : mode === 'forgot'
                  ? 'Send reset link'
                  : 'Sign in'}
          </button>
        </form>

        {mode === 'signin' && (
          <button type="button" className="auth-link" onClick={() => switchMode('forgot')}>
            Forgot your password?
          </button>
        )}

        {mode === 'forgot' && (
          <button type="button" className="auth-link" onClick={() => switchMode('signin')}>
            Back to sign in
          </button>
        )}

        <p className="auth-note">
          {isSupabase
            ? 'Sessions are managed by Supabase Auth and stored in this browser. No tracking, no third-party sign-in.'
            : 'Sessions use an httpOnly cookie that expires after seven days. Connect Supabase to enable email confirmation and password reset emails.'}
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

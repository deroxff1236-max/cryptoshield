import { useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function Login({ onNavigate }) {
  const { user, ready, login, register, logout } = useAuth();
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        await register(form);
      } else {
        await login({ email: form.email, password: form.password });
      }
      setForm({ name: '', email: '', password: '' });
      onNavigate?.('encrypt-file');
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
          Welcome back, {user.name}. Your vault is unlocked for this session on this device.
        </p>
        <div className="auth-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate?.('encrypt-file')}>
            <Icon name="folder" size={16} />
            Encrypt a file
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate?.('logs')}>
            <Icon name="list" size={16} />
            View activity logs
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

  return (
    <section className="auth-layout">
      <div className="auth-card card glass">
        <div className="auth-icon">
          <Icon name="lock" size={22} />
        </div>
        <h1 className="section-title">{mode === 'signup' ? 'Create your account' : 'Sign in to CryptoShield'}</h1>
        <p className="section-sub">
          An account gives you a private vault for encrypted files. Files are encrypted in your browser before
          upload, so the server only ever stores ciphertext.
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`auth-tab${mode === 'signin' ? ' is-active' : ''}`}
            onClick={() => {
              setMode('signin');
              setError('');
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`auth-tab${mode === 'signup' ? ' is-active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError('');
            }}
          >
            Create account
          </button>
        </div>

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
              required
            />
            <p className="field-foot">Stored as a salted scrypt hash — never in plain text.</p>
          </div>

          {error && (
            <p className="auth-error" role="alert">
              <Icon name="warn" size={16} />
              {error}
            </p>
          )}

          <button type="submit" className="btn btn--primary auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-note">
          No third-party sign-in and no tracking. Sessions use an httpOnly cookie that expires after seven days.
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
              <strong>Decrypt with your key</strong>
              <p>The key never leaves your device, so nobody else can open the file.</p>
            </div>
          </li>
        </ol>
        <p className="auth-warning">
          <Icon name="warn" size={16} />
          Losing the file key means the file cannot be recovered — there is no reset.
        </p>
      </aside>
    </section>
  );
}

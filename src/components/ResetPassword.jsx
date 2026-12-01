/**
 * Set a new password after following a Supabase recovery link.
 * Supabase Auth handles the token; this form only sends the new password.
 */
import { useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../lib/auth.jsx';

const MIN_PASSWORD = 8;

export default function ResetPassword({ onNavigate }) {
  const { user, ready, isSupabase, recovery, updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password.length < MIN_PASSWORD) {
      setError(`Choose a password with at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('Both passwords must match.');
      return;
    }
    setBusy(true);
    try {
      await updatePassword(password);
      setDone(true);
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(err.message || 'Could not update your password. Please try again.');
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

  if (!isSupabase) {
    return (
      <section className="cloud-page">
        <div className="cloud-panel">
          <div className="cloud-head">
            <div>
              <p className="cloud-eyebrow">Account</p>
              <h1 className="cloud-title">Password reset</h1>
              <p className="cloud-sub">
                Password reset emails need a connected Supabase project. Add SUPABASE_URL and
                SUPABASE_PUBLISHABLE_KEY in Settings → Environment variables, then run supabase/schema.sql.
              </p>
            </div>
          </div>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate?.('login')}>
            <Icon name="arrow" size={16} />
            Back to sign in
          </button>
        </div>
      </section>
    );
  }

  if (done) {
    return (
      <section className="card glass auth-card">
        <div className="auth-icon">
          <Icon name="check" size={22} />
        </div>
        <h1 className="section-title">Password updated</h1>
        <p className="section-sub">
          Your new password is active. Use it the next time you sign in — existing encrypted files keep working
          because they are unlocked with your PASS KEY, not your account password.
        </p>
        <div className="auth-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate?.('account')}>
            <Icon name="user" size={16} />
            Go to my dashboard
          </button>
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="card glass auth-card">
        <div className="auth-icon">
          <Icon name="key" size={22} />
        </div>
        <h1 className="section-title">Open your reset link</h1>
        <p className="section-sub">
          This page is used from the link in your password reset email. Request a new link if yours has expired,
          then open it on this device.
        </p>
        <div className="auth-actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate?.('login')}>
            <Icon name="mail" size={16} />
            Request a reset link
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="auth-card card glass">
      <div className="auth-icon">
        <Icon name="key" size={22} />
      </div>
      <h1 className="section-title">Choose a new password</h1>
      <p className="section-sub">
        {recovery
          ? 'Your recovery link is verified. Set a new password for '
          : 'Set a new password for '}
        <strong>{user.email}</strong>.
      </p>

      <form className="auth-form" onSubmit={submit} noValidate>
        <div className="field">
          <label className="label" htmlFor="reset-password">
            New password
          </label>
          <input
            id="reset-password"
            className="input"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={MIN_PASSWORD}
            required
          />
        </div>

        <div className="field">
          <label className="label" htmlFor="reset-confirm">
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            className="input"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Repeat the password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            minLength={MIN_PASSWORD}
            required
          />
        </div>

        <label className="check-row">
          <input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} />
          Show passwords
        </label>

        {error && (
          <p className="auth-error" role="alert">
            <Icon name="warn" size={16} />
            {error}
          </p>
        )}

        <button type="submit" className="btn btn--primary auth-submit" disabled={busy}>
          {busy ? 'Updating…' : 'Update password'}
        </button>
      </form>

      <p className="auth-note">
        Passwords are hashed by Supabase Auth. This app never sees or stores them, and your PASS KEY is not
        affected by a password change.
      </p>
    </section>
  );
}

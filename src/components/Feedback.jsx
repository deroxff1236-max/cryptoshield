import { useState } from 'react';
import Icon from './Icon.jsx';
import { clearFeedback, formatTimestamp, loadFeedback, saveFeedback } from '../lib/storage.js';

const CATEGORIES = ['General feedback', 'Bug report', 'Suggestion', 'Project question'];

export default function Feedback() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [entries, setEntries] = useState(loadFeedback);

  const handleSubmit = (event) => {
    event.preventDefault();
    setError('');
    setSent(false);

    const trimmed = message.trim();
    if (trimmed.length < 10) {
      setError('Please write at least 10 characters so the feedback is useful.');
      return;
    }
    if (email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('That email address does not look valid. Leave it blank if you prefer.');
      return;
    }

    const next = saveFeedback({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim().slice(0, 60) || 'Anonymous',
      email: email.trim().slice(0, 120),
      category,
      message: trimmed.slice(0, 600),
      at: Date.now(),
    });

    setEntries(next);
    setSent(true);
    setMessage('');
    setName('');
    setEmail('');
  };

  const handleClear = () => {
    clearFeedback();
    setEntries([]);
    setSent(false);
    setError('');
  };

  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="mail" size={14} /> Contact &amp; feedback
        </span>
        <h1 className="page-title">Share your feedback</h1>
        <p className="page-sub">
          Found a bug, or want to suggest a cipher for the lab? Leave a note for the project demonstration.
        </p>
      </div>

      <div className="work-grid">
        <form className="card glass form-card" onSubmit={handleSubmit}>
          <div className="card-head">
            <div>
              <h2 className="card-title">Feedback form</h2>
              <p className="card-sub">Saved in this browser only — there is no mail server behind this site.</p>
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label className="label" htmlFor="feedback-name">
                Name (optional)
              </label>
              <input
                id="feedback-name"
                className="input"
                value={name}
                maxLength={60}
                placeholder="Your name"
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="feedback-email">
                Email (optional)
              </label>
              <input
                id="feedback-email"
                className="input"
                type="email"
                value={email}
                maxLength={120}
                placeholder="you@college.edu"
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="feedback-category">
              Topic
            </label>
            <select
              id="feedback-category"
              className="input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="feedback-message">
              Message
            </label>
            <textarea
              id="feedback-message"
              className="input textarea"
              rows={5}
              value={message}
              maxLength={600}
              placeholder="What worked, what confused you, what should be added?"
              onChange={(event) => setMessage(event.target.value)}
            />
            <span className="hint">{message.trim().length} / 600 characters (minimum 10)</span>
          </div>

          {error && (
            <p className="field-error" role="alert">
              <Icon name="warn" size={16} />
              {error}
            </p>
          )}

          {sent && (
            <div className="notice notice--ok notice--tight" role="status">
              <span className="notice-icon">
                <Icon name="check" size={16} />
              </span>
              <p className="notice-text">
                Saved locally. Nothing was transmitted — this is a static demonstration project.
              </p>
            </div>
          )}

          <div className="form-actions">
            <button type="submit" className="btn btn--primary">
              <Icon name="mail" size={16} /> Save feedback
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setName('');
                setEmail('');
                setMessage('');
                setError('');
                setSent(false);
              }}
            >
              <Icon name="refresh" size={16} /> Clear form
            </button>
          </div>
        </form>

        <div className="stack">
          <section className="card glass">
            <div className="card-head">
              <div>
                <h2 className="card-title">
                  <Icon name="history" size={18} /> Saved notes ({entries.length})
                </h2>
                <p className="card-sub">Local feedback entries on this device.</p>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={handleClear}
                disabled={entries.length === 0}
              >
                <Icon name="trash" size={15} /> Clear
              </button>
            </div>

            {entries.length === 0 ? (
              <div className="empty-state">
                <Icon name="mail" size={26} />
                <p>No feedback saved yet.</p>
              </div>
            ) : (
              <ul className="history-list">
                {entries.map((entry) => (
                  <li key={entry.id} className="history-item">
                    <span className="history-dot history-dot--in">
                      <Icon name="mail" size={14} />
                    </span>
                    <div className="history-body">
                      <div className="history-meta">
                        <span className="history-algo">{entry.name}</span>
                        <span className="badge badge--muted">{entry.category}</span>
                        <span className="history-time">{formatTimestamp(entry.at)}</span>
                      </div>
                      <p className="history-preview">{entry.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="notice notice--info">
            <span className="notice-icon">
              <Icon name="info" size={18} />
            </span>
            <div>
              <h3 className="notice-title">For a live demo</h3>
              <p className="notice-text">
                Open the browser console and run{' '}
                <code>localStorage.getItem('cryptoshield.feedback.v1')</code> to show the saved notes during your
                presentation.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

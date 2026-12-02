/**
 * Cloud history list shared by the dashboard and the history section.
 * Renders only non-sensitive metadata: algorithm, operation type and timestamp.
 */
import Icon from './Icon.jsx';

const OPERATION = {
  encrypt: { label: 'Encrypted', icon: 'lock', tone: 'blue' },
  decrypt: { label: 'Decrypted', icon: 'unlock', tone: 'violet' },
};

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Formats a timestamp, tolerating missing or invalid values. */
export function formatWhen(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMAT.format(date);
}

/**
 * One line of non-sensitive detail stored with the operation: where it came
 * from, its size and (for files) the file name and kind.
 */
export function describeEntry(entry = {}) {
  const isFile = entry.source === 'file';
  const unit = isFile ? 'bytes' : 'chars';
  const bits = [isFile ? 'File' : 'Message'];
  if (entry.file_name) bits.push(String(entry.file_name));
  if (entry.kind) bits.push(String(entry.kind));
  if (Number.isFinite(entry.input_length)) bits.push(`${entry.input_length} ${unit} in`);
  if (Number.isFinite(entry.output_length)) bits.push(`${entry.output_length} ${unit} out`);
  return bits.join(' · ');
}

export default function CloudHistory({
  entries = [],
  loading = false,
  error = '',
  busyId = null,
  onDelete,
  onClear,
  emptyText = 'No cloud history yet. Encrypt a message while signed in and it will appear here.',
}) {
  return (
    <div className="cloud-history">
      {error && (
        <p className="cloud-error" role="alert">
          <Icon name="warn" size={16} />
          {error}
        </p>
      )}

      {loading && <p className="cloud-muted">Loading your history…</p>}

      {!loading && !error && entries.length === 0 && <p className="cloud-muted">{emptyText}</p>}

      {entries.length > 0 && (
        <ul className="cloud-history-list">
          {entries.map((entry) => {
            const meta = OPERATION[entry.operation_type] ?? { label: entry.operation_type, icon: 'info', tone: 'muted' };
            return (
              <li className="cloud-history-row" key={entry.id}>
                <span className={`cloud-op cloud-op--${meta.tone}`}>
                  <Icon name={meta.icon} size={14} />
                  {meta.label}
                </span>
                <div className="cloud-history-main">
                  <strong>{entry.algorithm}</strong>
                  <small>{formatWhen(entry.created_at)}</small>
                  <p className="cloud-history-detail">{describeEntry(entry)}</p>
                </div>
                {onDelete && (
                  <button
                    type="button"
                    className="cloud-delete"
                    onClick={() => onDelete(entry.id)}
                    disabled={busyId === entry.id}
                    aria-label={`Delete ${entry.algorithm} ${meta.label.toLowerCase()} record`}
                    title="Delete this record"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {onClear && entries.length > 0 && (
        <button type="button" className="btn btn--ghost btn--sm danger cloud-clear" onClick={onClear}>
          <Icon name="trash" size={15} />
          Delete all history
        </button>
      )}
    </div>
  );
}

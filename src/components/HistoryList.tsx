import type { HistoryEntry } from '../core/history.ts';

interface Props {
  entries: HistoryEntry[];
  onOpen: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

export default function HistoryList({ entries, onOpen, onDelete, onClear }: Props) {
  return (
    <section className="card" aria-label="Diagnosis history">
      <div className="history-head">
        <h2>History</h2>
        {entries.length > 0 && (
          <button type="button" className="link-btn" onClick={onClear}>
            Clear all
          </button>
        )}
      </div>
      <p className="muted">Saved on this device only (localStorage). Viewable offline.</p>
      {entries.length === 0 ? (
        <p className="muted">No diagnoses yet.</p>
      ) : (
        <ul className="history-list">
          {entries.map((e) => (
            <li key={e.id} className="history-item">
              <button type="button" className="history-open" onClick={() => onOpen(e)}>
                {e.imageDataUrl && <img src={e.imageDataUrl} alt="" />}
                <span className="history-text">
                  <strong>{e.diagnosis.plant} — {e.diagnosis.condition}</strong>
                  <span>
                    {new Date(e.createdAt).toLocaleString()} · {e.diagnosis.confidence}% · {e.source}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={() => onDelete(e.id)}
                aria-label={`Delete history entry for ${e.diagnosis.plant}`}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

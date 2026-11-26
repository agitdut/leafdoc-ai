export interface RoutingEntry {
  id: string;
  at: number;
  feature: string;
  mode: string;
  source: string;
  model: string;
  latencyMs: number;
  reason: string;
}

interface Props {
  entries: RoutingEntry[];
}

export default function RoutingLog({ entries }: Props) {
  return (
    <section className="card" aria-label="How this answer was made">
      <h2>How this answer was made</h2>
      <p className="muted">
        Every AI call in this session, with the source actually reported by the model — never assumed.
      </p>
      {entries.length === 0 ? (
        <p className="muted">No AI calls yet. Diagnose a leaf or ask a question to see the routing log.</p>
      ) : (
        <table className="log-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Feature</th>
              <th>Mode requested</th>
              <th>Actual source</th>
              <th>Model</th>
              <th>Latency</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {[...entries].reverse().map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.at).toLocaleTimeString()}</td>
                <td>{e.feature}</td>
                <td><code>{e.mode}</code></td>
                <td>{e.source}</td>
                <td><code>{e.model}</code></td>
                <td>{(e.latencyMs / 1000).toFixed(1)}s</td>
                <td className="log-reason">{e.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

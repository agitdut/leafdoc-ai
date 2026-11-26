import type { Diagnosis } from '../core/schema.ts';
import { sourceLabel } from '../core/ai.ts';
import type { InferenceSource } from '../core/ai.ts';

interface Props {
  diagnosis: Diagnosis;
  source: InferenceSource;
  model: string;
  latencyMs: number;
  imageUrl: string | null;
  imageName: string;
}

const SEVERITY_CLASS: Record<string, string> = {
  low: 'sev-low',
  moderate: 'sev-moderate',
  high: 'sev-high',
  critical: 'sev-critical',
};

export default function DiagnosisCard({ diagnosis, source, model, latencyMs, imageUrl, imageName }: Props) {
  return (
    <article className="card diagnosis" aria-label="Diagnosis result">
      <div className="diagnosis-head">
        <h2>{diagnosis.plant}</h2>
        <span className={`badge badge-source`}>{sourceLabel(source)}</span>
      </div>
      {imageUrl && (
        <img className="diagnosis-photo" src={imageUrl} alt={`Leaf photo: ${imageName}`} />
      )}
      <p className="condition">{diagnosis.condition}</p>
      <dl className="facts">
        <div>
          <dt>Confidence</dt>
          <dd>
            <span className="confidence-bar" aria-hidden="true">
              <span style={{ width: `${diagnosis.confidence}%` }} />
            </span>
            {diagnosis.confidence}%
          </dd>
        </div>
        <div>
          <dt>Severity</dt>
          <dd>
            <span className={`severity ${SEVERITY_CLASS[diagnosis.severity] ?? ''}`}>
              {diagnosis.severity}
            </span>
          </dd>
        </div>
        <div>
          <dt>Urgency</dt>
          <dd>{diagnosis.urgency === 'urgent' ? 'Act today' : diagnosis.urgency === 'soon' ? 'Act in 1–3 days' : 'Routine monitoring'}</dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>
            {model} · {(latencyMs / 1000).toFixed(1)}s
          </dd>
        </div>
      </dl>

      <h3>What to do</h3>
      <ol className="steps">
        {diagnosis.treatmentSteps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>

      {diagnosis.prevention.length > 0 && (
        <>
          <h3>Prevent it next time</h3>
          <ul className="steps">
            {diagnosis.prevention.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </>
      )}

      <p className="disclaimer">{diagnosis.disclaimer}</p>
    </article>
  );
}

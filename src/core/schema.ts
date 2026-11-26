/**
 * LeafDoc diagnosis schema + tolerant parsing of model output.
 *
 * The model is asked for structured JSON (see `diagnosisJsonSchema`, passed
 * to Firebase AI Logic as `responseJsonSchema`). Models still wrap JSON in
 * prose or ```json fences, so `parseDiagnosis` repairs that once before
 * giving up — it never invents field values.
 */

export type Severity = 'low' | 'moderate' | 'high' | 'critical';
export type Urgency = 'routine' | 'soon' | 'urgent';

export interface Diagnosis {
  plant: string;
  condition: string;
  confidence: number; // 0–100
  severity: Severity;
  treatmentSteps: string[];
  prevention: string[];
  urgency: Urgency;
  disclaimer: string;
}

export const DEFAULT_DISCLAIMER =
  'AI-assisted preliminary assessment only — not a substitute for a professional agronomist. When in doubt, consult your local extension service.';

/**
 * Plain JSON Schema (draft 2020-12 subset) for the diagnosis object.
 * Passed verbatim as `responseJsonSchema` in the cloud generation config.
 */
export const diagnosisJsonSchema = {
  type: 'object',
  properties: {
    plant: { type: 'string', description: 'Common name of the plant, e.g. "Tomato".' },
    condition: {
      type: 'string',
      description:
        'Identified condition or disease, e.g. "Late blight (Phytophthora infestans)" or "Healthy".',
    },
    confidence: {
      type: 'integer',
      minimum: 0,
      maximum: 100,
      description: 'Confidence in the identification, 0-100.',
    },
    severity: {
      type: 'string',
      enum: ['low', 'moderate', 'high', 'critical'],
      description: 'How serious the condition is for the plant.',
    },
    treatmentSteps: {
      type: 'array',
      items: { type: 'string' },
      description: 'Ordered, practical treatment steps for a smallholder.',
    },
    prevention: {
      type: 'array',
      items: { type: 'string' },
      description: 'How to prevent recurrence / spread.',
    },
    urgency: {
      type: 'string',
      enum: ['routine', 'soon', 'urgent'],
      description: 'How quickly the grower should act.',
    },
    disclaimer: {
      type: 'string',
      description: 'Short disclaimer that this is a preliminary AI assessment.',
    },
  },
  required: ['plant', 'condition', 'confidence', 'severity', 'treatmentSteps'],
} as const;

export interface ParseResult {
  ok: boolean;
  diagnosis?: Diagnosis;
  /** true when the raw text had to be repaired (fence/prose stripped) */
  repaired: boolean;
  error?: string;
}

const SEVERITIES: Severity[] = ['low', 'moderate', 'high', 'critical'];
const URGENCIES: Urgency[] = ['routine', 'soon', 'urgent'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function stringList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
}

/** Validate a parsed JSON value into a Diagnosis, filling safe defaults. */
export function validateDiagnosis(value: unknown): ParseResult {
  if (!isRecord(value)) {
    return { ok: false, repaired: false, error: 'Model output is not a JSON object.' };
  }
  const plant = typeof value.plant === 'string' ? value.plant.trim() : '';
  const condition = typeof value.condition === 'string' ? value.condition.trim() : '';
  if (!plant) return { ok: false, repaired: false, error: 'Missing "plant".' };
  if (!condition) return { ok: false, repaired: false, error: 'Missing "condition".' };

  const rawConfidence = value.confidence;
  const confidence =
    typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)
      ? Math.round(Math.min(100, Math.max(0, rawConfidence)))
      : NaN;
  if (Number.isNaN(confidence)) {
    return { ok: false, repaired: false, error: 'Missing or invalid "confidence" (0-100).' };
  }

  const severity =
    typeof value.severity === 'string' && (SEVERITIES as string[]).includes(value.severity)
      ? (value.severity as Severity)
      : null;
  if (!severity) return { ok: false, repaired: false, error: 'Missing or invalid "severity".' };

  const treatmentSteps = stringList(value.treatmentSteps);
  if (treatmentSteps.length === 0) {
    return { ok: false, repaired: false, error: 'Missing or empty "treatmentSteps".' };
  }

  const urgency =
    typeof value.urgency === 'string' && (URGENCIES as string[]).includes(value.urgency)
      ? (value.urgency as Urgency)
      : 'routine';
  const prevention = stringList(value.prevention);
  const disclaimer =
    typeof value.disclaimer === 'string' && value.disclaimer.trim()
      ? value.disclaimer.trim()
      : DEFAULT_DISCLAIMER;

  return {
    ok: true,
    repaired: false,
    diagnosis: { plant, condition, confidence, severity, treatmentSteps, prevention, urgency, disclaimer },
  };
}

/** Extract the first {...} JSON object from text (handles prose + fences). */
export function extractJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  return raw.slice(start, end + 1);
}

/**
 * Parse model output into a Diagnosis.
 * Attempt 1: strict JSON.parse. Attempt 2 (repair): strip fences/prose and
 * extract the first JSON object, then parse again. Anything else fails.
 */
export function parseDiagnosis(raw: string): ParseResult {
  const text = raw.trim();
  if (!text) return { ok: false, repaired: false, error: 'Empty model output.' };

  try {
    const result = validateDiagnosis(JSON.parse(text));
    return result;
  } catch {
    // fall through to repair
  }

  const candidate = extractJsonObject(text);
  if (!candidate || candidate === text) {
    return { ok: false, repaired: false, error: 'Model output is not valid JSON.' };
  }
  try {
    const result = validateDiagnosis(JSON.parse(candidate));
    if (result.ok) return { ...result, repaired: true };
    return { ...result, repaired: true };
  } catch {
    return { ok: false, repaired: true, error: 'Model output is not valid JSON, even after repair.' };
  }
}

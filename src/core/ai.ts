/**
 * LeafDoc AI layer — one `AIClient` interface, two implementations.
 *
 * - `FakeAIClient` (mock mode, `VITE_AI_MODE=mock`): canned answers so the
 *   whole UI/demo works with zero Firebase config.
 * - `FirebaseAIClient` (live mode): Firebase AI Logic hybrid API, exactly
 *   as documented in RESEARCH.md §3 — one `getGenerativeModel()` call wraps
 *   both worlds (`mode` + `inCloudParams` + `onDeviceParams`), and the real
 *   source of every answer is read from `response.inferenceSource`.
 *
 * NOTE (verified against the installed SDK, @firebase/ai 3.1.0): the SDK
 * reports `inferenceSource` as lowercase `'on_device'` / `'in_cloud'`
 * (not the uppercase values shown in some articles). We map those raw
 * values to display labels and never claim a source we did not read.
 *
 * Firebase is imported lazily (dynamic `import()`) so this module — and the
 * mock-mode app — never touches the Firebase SDK until live mode is used.
 */

import type { Diagnosis } from './schema.ts';
import { parseDiagnosis, diagnosisJsonSchema } from './schema.ts';
import type { InferenceMode, NanoAvailability, RoutePlan } from './router.ts';
import { ON_DEVICE_MAX_CHARS } from './router.ts';
import { chunkText, capChunks } from './chunk.ts';

export type InferenceSource = 'on_device' | 'in_cloud' | 'mock' | 'rules';

export interface AIResponse {
  text: string;
  source: InferenceSource;
  /** model that actually answered, e.g. 'gemini-3.5-flash-lite' / 'gemini-nano' */
  model: string;
  latencyMs: number;
  /** the inference mode that was requested */
  mode: InferenceMode;
}

export interface DiagnoseInput {
  base64: string; // raw base64, no data: prefix
  mimeType: string; // image/jpeg | image/png | image/webp
  fileName: string;
}

export interface DiagnoseResult {
  diagnosis: Diagnosis;
  source: InferenceSource;
  model: string;
  latencyMs: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatInput {
  question: string;
  diagnosis?: Diagnosis | null;
  history: ChatMessage[];
  plan: RoutePlan;
}

export interface AIClient {
  readonly kind: 'mock' | 'live';
  diagnose(input: DiagnoseInput): Promise<DiagnoseResult>;
  chat(input: ChatInput): Promise<AIResponse>;
}

export const CLOUD_MODEL = 'gemini-3.5-flash-lite';
export const ON_DEVICE_MODEL = 'gemini-nano';
export const CLOUD_TIMEOUT_MS = 30_000;
export const ON_DEVICE_TIMEOUT_MS = 180_000;

/** Human label for a raw inference source. */
export function sourceLabel(source: InferenceSource): string {
  switch (source) {
    case 'on_device':
      return 'On-device · Gemini Nano';
    case 'in_cloud':
      return 'Cloud · Gemini Flash';
    case 'mock':
      return 'Mock · canned answer';
    case 'rules':
      return 'Local rules · no AI call';
  }
}

// ---------------------------------------------------------------------------
// Env / config
// ---------------------------------------------------------------------------

export function isFirebaseConfigured(): boolean {
  const env = import.meta.env;
  return Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);
}

export function createAIClient(): AIClient {
  if (import.meta.env.VITE_AI_MODE === 'mock' || !isFirebaseConfigured()) {
    return new FakeAIClient();
  }
  return new FirebaseAIClient();
}

// ---------------------------------------------------------------------------
// Nano availability probe (3 s race — LanguageModel.availability can hang)
// ---------------------------------------------------------------------------

declare global {
  interface Window {
    LanguageModel?: {
      availability: (options?: Record<string, unknown>) => Promise<string>;
    };
  }
}

export async function checkNanoAvailability(): Promise<NanoAvailability> {
  try {
    const lm = globalThis.window?.LanguageModel;
    if (!lm || typeof lm.availability !== 'function') return 'unavailable';
    const result = await Promise.race([
      lm.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }] }),
      new Promise<string>((resolve) => setTimeout(() => resolve('timeout'), 3000)),
    ]);
    if (result === 'timeout') return 'unknown';
    return result === 'available' ? 'available' : 'unavailable';
  } catch {
    return 'unknown';
  }
}

// ---------------------------------------------------------------------------
// Rules-only fallback (no AI call at all — used when the router says so)
// ---------------------------------------------------------------------------

export function rulesOnlyChatAnswer(question: string, diagnosis?: Diagnosis | null): string {
  const q = question.toLowerCase();
  const plant = diagnosis?.plant ?? 'your plant';
  const condition = diagnosis?.condition ?? 'the diagnosed condition';
  if (/(water|watering|how often)/.test(q)) {
    return (
      `Local care rule (no AI available): water ${plant} at the base, in the morning, ` +
      `only when the top 2–3 cm of soil feel dry. Avoid wetting the leaves — wet foliage ` +
      `helps ${condition} spread.`
    );
  }
  if (/(spread|contagious|other plants|neighbors)/.test(q)) {
    return (
      `Local care rule (no AI available): remove affected leaves promptly, do not compost them, ` +
      `and wash your hands and tools afterwards. Keep ${plant} separated from healthy plants ` +
      `until new growth looks clean.`
    );
  }
  if (/(treat|spray|medicine|fungicide| cure)/.test(q)) {
    return diagnosis
      ? `Local care rule (no AI available). Your diagnosis lists these steps for ${condition}: ` +
        diagnosis.treatmentSteps.map((s, i) => `${i + 1}. ${s}`).join(' ')
      : 'Local care rule (no AI available): diagnose the leaf first — treatment depends on the exact condition.';
  }
  return (
    `Local care rule (no AI available): I could not reach an AI model for this question. ` +
    `For ${plant} (${condition}), the safest general steps are: remove visibly affected leaves, ` +
    `improve airflow and sunlight, avoid overhead watering, and check the plant again in 2–3 days.`
  );
}

// ---------------------------------------------------------------------------
// FakeAIClient — mock mode
// ---------------------------------------------------------------------------

const MOCK_DIAGNOSES: Record<string, Diagnosis> = {
  'tomato-late-blight': {
    plant: 'Tomato',
    condition: 'Late blight (Phytophthora infestans)',
    confidence: 87,
    severity: 'high',
    treatmentSteps: [
      'Remove and destroy (do not compost) all leaves with dark, water-soaked lesions.',
      'Improve airflow: space plants and prune lower leaves touching the soil.',
      'Apply a copper-based fungicide or chlorothalonil spray, following the label dose.',
      'Water at the base in the morning; keep foliage dry.',
    ],
    prevention: [
      'Rotate tomatoes to a new bed each season; avoid planting near potatoes.',
      'Mulch to stop soil splashing onto lower leaves.',
      'Choose resistant varieties next season.',
    ],
    urgency: 'urgent',
    disclaimer:
      'Mock answer — canned sample, not a real AI diagnosis. A real diagnosis needs the cloud model.',
  },
  'rice-blast': {
    plant: 'Rice',
    condition: 'Rice blast (Magnaporthe oryzae)',
    confidence: 84,
    severity: 'high',
    treatmentSteps: [
      'Remove heavily lesioned leaves; avoid excess nitrogen fertilizer, which worsens blast.',
      'Apply a recommended blast fungicide (e.g. tricyclazole) per local extension guidance.',
      'Keep the field drained for a short period if the variety tolerates it.',
    ],
    prevention: [
      'Use blast-resistant varieties and certified seed.',
      'Balance NPK fertilizer; avoid late nitrogen top-dressing.',
      'Destroy infected stubble after harvest.',
    ],
    urgency: 'soon',
    disclaimer:
      'Mock answer — canned sample, not a real AI diagnosis. A real diagnosis needs the cloud model.',
  },
  'chili-leaf-curl': {
    plant: 'Chili pepper',
    condition: 'Leaf curl / yellowing (pepper yellow leaf curl virus)',
    confidence: 81,
    severity: 'moderate',
    treatmentSteps: [
      'Remove the most curled shoots to reduce virus inoculum; control whiteflies, the vector.',
      'Spray soapy water or a recommended insecticide against whiteflies, focusing on leaf undersides.',
      'Support the plant with balanced fertilizer so new growth can outgrow symptoms.',
    ],
    prevention: [
      'Use virus-free seedlings and insect-proof nursery netting.',
      'Install yellow sticky traps and remove weed hosts around the plot.',
      'Rotate with non-solanaceous crops.',
    ],
    urgency: 'soon',
    disclaimer:
      'Mock answer — canned sample, not a real AI diagnosis. A real diagnosis needs the cloud model.',
  },
  healthy: {
    plant: 'Tomato',
    condition: 'Healthy — no visible disease symptoms',
    confidence: 92,
    severity: 'low',
    treatmentSteps: [
      'No treatment needed. Continue regular watering at the base.',
      'Keep monitoring new growth weekly for spots or curling.',
    ],
    prevention: [
      'Mulch and space plants for airflow.',
      'Avoid overhead watering and rotate crops each season.',
    ],
    urgency: 'routine',
    disclaimer:
      'Mock answer — canned sample, not a real AI diagnosis. A real diagnosis needs the cloud model.',
  },
};

function pickMockDiagnosis(fileName: string): Diagnosis {
  const name = fileName.toLowerCase();
  if (name.includes('late-blight')) return MOCK_DIAGNOSES['tomato-late-blight'];
  if (name.includes('rice-blast')) return MOCK_DIAGNOSES['rice-blast'];
  if (name.includes('chili') || name.includes('leaf-curl')) return MOCK_DIAGNOSES['chili-leaf-curl'];
  if (name.includes('healthy')) return MOCK_DIAGNOSES.healthy;
  return {
    plant: 'Unknown plant',
    condition: 'Could not identify from this sample (mock)',
    confidence: 35,
    severity: 'low',
    treatmentSteps: [
      'Retake the photo in daylight, filling the frame with a single affected leaf.',
      'Try one of the sample photos in the gallery to see a full diagnosis.',
    ],
    prevention: ['Check the plant again in a few days and compare with the sample gallery.'],
    urgency: 'routine',
    disclaimer:
      'Mock answer — canned sample, not a real AI diagnosis. A real diagnosis needs the cloud model.',
  };
}

function mockChatAnswer(question: string, diagnosis?: Diagnosis | null): string {
  const q = question.toLowerCase();
  const plant = diagnosis?.plant ?? 'your plant';
  if (/(water|watering|how often)/.test(q)) {
    return (
      `Mock answer: water ${plant} at the base in the morning, only when the top soil feels dry. ` +
      `Avoid wetting the leaves. (Canned mock reply — live mode answers with Gemini Nano or Flash.)`
    );
  }
  if (/(spread|contagious|other)/.test(q)) {
    return (
      `Mock answer: yes, it can spread — remove affected leaves, do not compost them, wash tools, ` +
      `and keep ${plant} away from healthy plants until new growth looks clean. ` +
      `(Canned mock reply — live mode answers with Gemini Nano or Flash.)`
    );
  }
  if (/(treat|spray|fungicide|cure)/.test(q) && diagnosis) {
    return (
      `Mock answer for ${diagnosis.condition}: ` +
      diagnosis.treatmentSteps.map((s, i) => `${i + 1}. ${s}`).join(' ') +
      ` (Canned mock reply — live mode answers with Gemini Nano or Flash.)`
    );
  }
  return (
    `Mock answer: for ${plant}, keep the basics right — morning watering at the base, good airflow, ` +
    `remove affected leaves promptly, and re-check in 2–3 days. ` +
    `(Canned mock reply — live mode answers with Gemini Nano or Flash.)`
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class FakeAIClient implements AIClient {
  readonly kind = 'mock' as const;

  async diagnose(input: DiagnoseInput): Promise<DiagnoseResult> {
    const started = Date.now();
    await sleep(350 + Math.random() * 350);
    return {
      diagnosis: pickMockDiagnosis(input.fileName),
      source: 'mock',
      model: 'mock-diagnosis-v1',
      latencyMs: Date.now() - started,
    };
  }

  async chat(input: ChatInput): Promise<AIResponse> {
    const started = Date.now();
    await sleep(250 + Math.random() * 300);
    return {
      text: mockChatAnswer(input.question, input.diagnosis),
      source: 'mock',
      model: 'mock-chat-v1',
      latencyMs: Date.now() - started,
      mode: input.plan.mode,
    };
  }
}

// ---------------------------------------------------------------------------
// FirebaseAIClient — live mode (Firebase AI Logic, hybrid API)
// ---------------------------------------------------------------------------

type FirebaseAiModule = typeof import('firebase/ai');
type FirebaseApp = import('firebase/app').FirebaseApp;

interface LoadedFirebase {
  ai: FirebaseAiModule;
  app: FirebaseApp;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export type AppCheckMode =
  | { kind: 'none' }
  | { kind: 'debug'; siteKey: string }
  | { kind: 'recaptcha'; siteKey: string };

/**
 * Decide which App Check provider to use, from env alone (pure — unit-tested).
 *
 * - `debug`: VITE_FIREBASE_APPCHECK_DEBUG_TOKEN === 'true' (localhost dev
 *   only). The provider arg keeps the old passthrough: the configured
 *   reCAPTCHA key when set, otherwise the literal 'debug'. The debug token
 *   flag takes precedence at token exchange, so the site key value is
 *   irrelevant in this mode — but the expression is preserved verbatim.
 * - `recaptcha`: production (deployed URL). Debug flag off AND a non-empty
 *   VITE_FIREBASE_RECAPTCHA_KEY → ReCaptchaEnterpriseProvider(siteKey).
 *   This is the ONLY way live AI works on a deployed URL: enforcement for
 *   firebasevertexai.googleapis.com is ON, and without a valid token every
 *   AI call fails 401 (same as localhost before the debug token was
 *   registered).
 * - `none`: no App Check at all (e.g. mock mode, or live without any key).
 */
export function resolveAppCheckMode(env: {
  VITE_FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
  VITE_FIREBASE_RECAPTCHA_KEY?: string;
}): AppCheckMode {
  if (env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN === 'true') {
    return { kind: 'debug', siteKey: env.VITE_FIREBASE_RECAPTCHA_KEY || 'debug' };
  }
  const key = (env.VITE_FIREBASE_RECAPTCHA_KEY ?? '').trim();
  if (key) return { kind: 'recaptcha', siteKey: key };
  return { kind: 'none' };
}

export class FirebaseAIClient implements AIClient {
  readonly kind = 'live' as const;
  private aiPromise: Promise<LoadedFirebase> | null = null;

  private async load(): Promise<LoadedFirebase> {
    if (!this.aiPromise) {
      this.aiPromise = (async () => {
        const appMod = await import('firebase/app');
        const aiMod = await import('firebase/ai');
        const config = {
          apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
          authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
          projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
          storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
          messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
          appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
        };
        const app =
          appMod.getApps().length > 0
            ? appMod.getApp()
            : appMod.initializeApp(config);
        // App Check: debug provider on localhost (opt-in), reCAPTCHA
        // Enterprise on a deployed URL. See resolveAppCheckMode().
        const appCheckMode = resolveAppCheckMode(import.meta.env);
        if (appCheckMode.kind !== 'none') {
          const appCheckMod = await import('firebase/app-check');
          if (appCheckMode.kind === 'debug') {
            (globalThis as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
          }
          appCheckMod.initializeAppCheck(app, {
            provider: new appCheckMod.ReCaptchaEnterpriseProvider(appCheckMode.siteKey),
            isTokenAutoRefreshEnabled: true,
          });
        }
        return { ai: aiMod, app };
      })();
    }
    return this.aiPromise;
  }

  private async getModel(mode: InferenceMode, forDiagnosis: boolean) {
    const { ai, app } = await this.load();
    const backend = new ai.GoogleAIBackend();
    const aiInstance = ai.getAI(app, { backend });
    // NOTE (Day 2, verified live 26 Nov): do NOT add `thinkingLevel` here.
    // The SDK type allows it, but the live backend rejects the request with
    // 400 "Unknown name thinkingLevel at 'generation_config': Cannot find
    // field" — the field is not supported on this endpoint/model. The model
    // runs at its default thinking level; latency is handled by timeouts.
    const inCloudParams = {
      model: CLOUD_MODEL,
      generationConfig: forDiagnosis
        ? {
            responseMimeType: 'application/json',
            responseJsonSchema: diagnosisJsonSchema,
            temperature: 0.2,
            maxOutputTokens: 2048,
          }
        : { temperature: 0.3, maxOutputTokens: 1024 },
    };
    // Hybrid call: one getGenerativeModel() wraps both worlds.
    return ai.getGenerativeModel(aiInstance, {
      mode,
      inCloudParams,
      onDeviceParams: {
        createOptions: {
          expectedInputs: [{ type: 'text', languages: ['en'] }],
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
        },
      },
    });
  }

  async diagnose(input: DiagnoseInput): Promise<DiagnoseResult> {
    const started = Date.now();
    const model = await this.getModel('only_in_cloud', true);
    const prompt =
      'You are a plant doctor for smallholder farmers. Look at this leaf photo and ' +
      'identify the plant and its condition (disease, pest damage, deficiency, or healthy). ' +
      'Be specific about visible symptoms. If the plant or condition is unclear, say so and ' +
      'lower the confidence — never guess a disease. Reply with JSON only, following the schema.';
    const result = await withTimeout(
      model.generateContent([
        { type: 'inlineData', inlineData: { mimeType: input.mimeType, data: input.base64 } },
        { type: 'text', text: prompt },
      ]),
      CLOUD_TIMEOUT_MS,
      'Cloud diagnosis',
    );
    const raw = result.response.text();
    const parsed = parseDiagnosis(raw);
    if (!parsed.ok || !parsed.diagnosis) {
      throw new Error(`Diagnosis parse failed: ${parsed.error ?? 'unknown error'}`);
    }
    // The SDK reports the real source on every response; for a photo call it
    // must be in_cloud. Read it, don't assume it.
    const source = (result.response.inferenceSource ?? 'in_cloud') as InferenceSource;
    return {
      diagnosis: parsed.diagnosis,
      source,
      model: CLOUD_MODEL,
      latencyMs: Date.now() - started,
    };
  }

  async chat(input: ChatInput): Promise<AIResponse> {
    const started = Date.now();
    const plan = input.plan;
    const diagnosisContext = input.diagnosis
      ? `Current diagnosis — plant: ${input.diagnosis.plant}; condition: ${input.diagnosis.condition} ` +
        `(severity ${input.diagnosis.severity}, confidence ${input.diagnosis.confidence}%). ` +
        `Treatment: ${input.diagnosis.treatmentSteps.join(' ')} ` +
        `Prevention: ${input.diagnosis.prevention.join(' ')}`
      : 'No diagnosis yet — give general, safe plant-care advice and suggest diagnosing a leaf photo first.';
    const historyText = input.history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Farmer' : 'LeafDoc'}: ${m.text}`)
      .join('\n');
    let context = `${diagnosisContext}\n\nConversation so far:\n${historyText}\n\nFarmer's question: ${input.question}\n\nAnswer briefly (2-4 short sentences), practically, for a smallholder farmer. Stay tied to the diagnosis above; if the question goes beyond it, say so.`;
    // Keep on-device prompts inside Nano's window.
    if (context.length > ON_DEVICE_MAX_CHARS) {
      const chunks = capChunks(chunkText(context));
      context = chunks.join('\n[...]\n');
    }
    const model = await this.getModel(plan.mode, false);
    const timeoutMs = plan.mode === 'only_on_device' || plan.mode === 'prefer_on_device'
      ? ON_DEVICE_TIMEOUT_MS
      : CLOUD_TIMEOUT_MS;
    const result = await withTimeout(model.generateContent(context), timeoutMs, 'Care chat');
    const source = (result.response.inferenceSource ?? 'in_cloud') as InferenceSource;
    return {
      text: result.response.text().trim(),
      source,
      model: source === 'on_device' ? ON_DEVICE_MODEL : CLOUD_MODEL,
      latencyMs: Date.now() - started,
      mode: plan.mode,
    };
  }
}

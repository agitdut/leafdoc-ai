import { useEffect, useMemo, useState } from 'react';
import UploadZone from './components/UploadZone.tsx';
import DiagnosisCard from './components/DiagnosisCard.tsx';
import CareChat from './components/CareChat.tsx';
import HistoryList from './components/HistoryList.tsx';
import RoutingLog from './components/RoutingLog.tsx';
import type { RoutingEntry } from './components/RoutingLog.tsx';
import PrivacySelector from './components/PrivacySelector.tsx';
import { createAIClient, checkNanoAvailability, isFirebaseConfigured } from './core/ai.ts';
import type { DiagnoseResult, InferenceSource } from './core/ai.ts';
import { routeRequest } from './core/router.ts';
import type { NanoAvailability, PrivacyMode } from './core/router.ts';
import type { PreparedImage } from './core/image.ts';
import type { Diagnosis } from './core/schema.ts';
import {
  loadHistory,
  addHistoryEntry,
  removeHistoryEntry,
  clearHistory,
} from './core/history.ts';
import type { HistoryEntry } from './core/history.ts';

const PRIVACY_KEY = 'leafdoc.privacy.v1';

function loadPrivacy(): PrivacyMode {
  try {
    const v = localStorage.getItem(PRIVACY_KEY);
    if (v === 'private' || v === 'cloud' || v === 'balanced') return v;
  } catch {
    // ignore
  }
  return 'balanced';
}

export default function App() {
  const client = useMemo(() => createAIClient(), []);
  const firebaseConfigured = useMemo(() => isFirebaseConfigured(), []);
  const [privacy, setPrivacy] = useState<PrivacyMode>(loadPrivacy);
  const [nano, setNano] = useState<NanoAvailability>('unknown');
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [diagMeta, setDiagMeta] = useState<{ source: InferenceSource; model: string; latencyMs: number } | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState('');
  const [busy, setBusy] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [log, setLog] = useState<RoutingEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    void checkNanoAvailability().then((v) => {
      if (!cancelled) setNano(v);
    });
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PRIVACY_KEY, privacy);
    } catch {
      // ignore
    }
  }, [privacy]);

  function addLog(entry: RoutingEntry) {
    setLog((prev) => [...prev, entry].slice(-50));
  }

  async function handleImage(img: PreparedImage, label: string) {
    setDiagError(null);
    setBusy(true);
    setImageUrl(img.previewUrl);
    setImageName(label);
    // In mock mode the FakeAIClient IS the diagnosis path, so it counts as
    // "configured" for routing purposes.
    const configured = firebaseConfigured || client.kind === 'mock';
    const plan = routeRequest({
      kind: 'diagnosis',
      privacy,
      online,
      nano,
      firebaseConfigured: configured,
      textLengthChars: 0,
    });
    const started = Date.now();
    try {
      if (plan.useRulesFallback) {
        throw new Error(plan.reason);
      }
      const result: DiagnoseResult = await client.diagnose({
        base64: img.base64,
        mimeType: img.mimeType,
        fileName: img.fileName,
      });
      setDiagnosis(result.diagnosis);
      setDiagMeta({ source: result.source, model: result.model, latencyMs: result.latencyMs });
      setHistory(
        addHistoryEntry({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: Date.now(),
          imageName: label,
          imageDataUrl: img.thumbnailUrl || null,
          diagnosis: result.diagnosis,
          source: result.source,
          latencyMs: result.latencyMs,
        }),
      );
      addLog({
        id: `${Date.now()}-diag`,
        at: Date.now(),
        feature: 'Diagnose',
        mode: 'only_in_cloud',
        source: result.source,
        model: result.model,
        latencyMs: result.latencyMs,
        reason:
          result.source === 'mock'
            ? 'Mock mode — canned sample diagnosis, no AI call was made.'
            : 'Photo diagnosis always runs in the cloud — Gemini Nano is text-only and cannot read images.',
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Diagnosis failed.';
      setDiagError(msg);
      addLog({
        id: `${Date.now()}-diag-err`,
        at: Date.now(),
        feature: 'Diagnose',
        mode: 'only_in_cloud',
        source: 'rules',
        model: 'error',
        latencyMs: Date.now() - started,
        reason: `Diagnosis failed: ${msg}`,
      });
    } finally {
      setBusy(false);
    }
  }

  function openHistory(entry: HistoryEntry) {
    setDiagnosis(entry.diagnosis);
    setDiagMeta({ source: entry.source as InferenceSource, model: 'history', latencyMs: entry.latencyMs });
    setImageUrl(entry.imageDataUrl);
    setImageName(entry.imageName);
    setDiagError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const nanoLabel =
    nano === 'available'
      ? 'Gemini Nano: available on this device'
      : nano === 'unavailable'
        ? 'Gemini Nano: not available on this device'
        : 'Gemini Nano: availability unknown';

  return (
    <div className="app">
      <header className="hero">
        <div>
          <h1>🌱 LeafDoc — AI Plant Doctor</h1>
          <p className="tagline">Snap a leaf. Get a diagnosis. Ask follow-ups — even offline.</p>
        </div>
        <div className="status-chips" aria-label="Runtime status">
          <span className={`chip ${client.kind === 'mock' ? 'chip-mock' : 'chip-live'}`}>
            {client.kind === 'mock' ? 'Mock mode — no Firebase config' : 'Live mode — Firebase AI Logic'}
          </span>
          <span className="chip">{nanoLabel}</span>
          <span className={`chip ${online ? '' : 'chip-offline'}`}>{online ? 'Online' : 'Offline'}</span>
        </div>
      </header>

      <main className="layout">
        <div className="col-main">
          <PrivacySelector value={privacy} onChange={setPrivacy} />
          {privacy === 'private' && (
            <p className="notice" role="note">
              Private mode: chat stays on-device. Photo diagnosis still needs the cloud model —
              you will be warned before any photo leaves this device.
            </p>
          )}
          <UploadZone onImage={(img, label) => void handleImage(img, label)} disabled={busy} />
          {busy && <p className="muted">Diagnosing your leaf…</p>}
          {diagError && (
            <p className="error" role="alert">
              {diagError}
            </p>
          )}
          {diagnosis && diagMeta && (
            <DiagnosisCard
              diagnosis={diagnosis}
              source={diagMeta.source}
              model={diagMeta.model}
              latencyMs={diagMeta.latencyMs}
              imageUrl={imageUrl}
              imageName={imageName}
            />
          )}
          <CareChat
            client={client}
            diagnosis={diagnosis}
            privacy={privacy}
            online={online}
            nano={nano}
            firebaseConfigured={firebaseConfigured}
            onLog={addLog}
          />
          <RoutingLog entries={log} />
        </div>

        <aside className="col-side">
          <HistoryList
            entries={history}
            onOpen={openHistory}
            onDelete={(id) => setHistory(removeHistoryEntry(id))}
            onClear={() => {
              clearHistory();
              setHistory([]);
            }}
          />
          <section className="card" aria-label="About">
            <h2>About LeafDoc</h2>
            <p>
              LeafDoc is a demo for the BuildHybridAI 2026 hackathon. Photo diagnosis runs in the
              cloud (<strong>Gemini 3.5 Flash-Lite</strong> via Firebase AI Logic); follow-up care
              questions prefer <strong>Gemini Nano on-device</strong> and fall back to the cloud —
              every answer shows which one actually answered it.
            </p>
            <p>
              Sample photos are real, freely licensed photographs. “Close-Up of Tomato Plant” by{' '}
              <a href="https://www.flickr.com/photos/8893609@N07/6145997157" target="_blank" rel="noreferrer">
                Vancour
              </a>{' '}
              (CC BY 2.0); tomato late blight by{' '}
              <a
                href="https://commons.wikimedia.org/wiki/File:Tomato_late_blight_leaf_sporulating_lesions_1_(5816170621).jpg"
                target="_blank"
                rel="noreferrer"
              >
                Scot Nelson
              </a>{' '}
              (CC0); rice blast, Wikimedia Commons (public domain); chili leaf curl by{' '}
              <a href="https://commons.wikimedia.org/wiki/File:Kuning_cabai.JPG" target="_blank" rel="noreferrer">
                Kembangraps
              </a>{' '}
              (CC BY-SA 3.0). Full credits:{' '}
              <a href="/samples/SOURCES.md" target="_blank" rel="noreferrer">
                SOURCES.md
              </a>
              .
            </p>
            <p className="muted">
              Diagnoses are preliminary AI assessments, not a substitute for a professional agronomist.
            </p>
          </section>
        </aside>
      </main>

      <footer className="footer">
        <p>
          LeafDoc · BuildHybridAI 2026 · Built with Firebase AI Logic (hybrid on-device + cloud) ·{' '}
          <a href="https://github.com/agitdut/leafdoc-ai" target="_blank" rel="noreferrer">
            github.com/agitdut/leafdoc-ai
          </a>
        </p>
      </footer>
    </div>
  );
}

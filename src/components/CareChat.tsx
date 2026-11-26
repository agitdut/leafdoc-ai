import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Diagnosis } from '../core/schema.ts';
import type { AIClient, AIResponse } from '../core/ai.ts';
import { sourceLabel, rulesOnlyChatAnswer } from '../core/ai.ts';
import { routeRequest } from '../core/router.ts';
import type { InferenceMode, NanoAvailability, PrivacyMode, RoutePlan } from '../core/router.ts';
import { checkGrounding } from '../core/grounding.ts';
import type { RoutingEntry } from './RoutingLog.tsx';

export interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  source?: string;
  reason?: string;
  grounded?: boolean | null;
}

interface Props {
  client: AIClient;
  diagnosis: Diagnosis | null;
  privacy: PrivacyMode;
  online: boolean;
  nano: NanoAvailability;
  firebaseConfigured: boolean;
  onLog: (entry: RoutingEntry) => void;
}

const SUGGESTIONS = [
  'How often should I water it?',
  'Will it spread to my other plants?',
  'What should I spray on it?',
  'How do I prevent this next season?',
];

export default function CareChat({ client, diagnosis, privacy, online, nano, firebaseConfigured, onLog }: Props) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setError(null);
    setBusy(true);
    const userMsg: ChatMsg = { role: 'user', text: q };
    const history = [...messages, userMsg].map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    const plan: RoutePlan = routeRequest({
      kind: 'chat',
      privacy,
      online,
      nano,
      // In mock mode the FakeAIClient answers, so it counts as "configured".
      firebaseConfigured: firebaseConfigured || client.kind === 'mock',
      textLengthChars: q.length + (diagnosis ? JSON.stringify(diagnosis).length : 0),
    });

    const started = Date.now();
    try {
      let response: AIResponse;
      if (plan.useRulesFallback) {
        response = {
          text: rulesOnlyChatAnswer(q, diagnosis),
          source: 'rules',
          model: 'local-care-rules',
          latencyMs: Date.now() - started,
          mode: plan.mode as InferenceMode,
        };
      } else {
        response = await client.chat({ question: q, diagnosis, history, plan });
      }

      // Honest reason: rewrite from the ACTUAL source, not the planned one.
      const actual = response.source;
      const reason =
        actual === 'on_device'
          ? 'Answered on-device by Gemini Nano — nothing left your device.'
          : actual === 'in_cloud'
            ? 'Answered in the cloud by Gemini Flash — on-device was unavailable or the context was too long.'
            : actual === 'mock'
              ? 'Mock mode — canned answer, no AI call was made.'
              : 'No AI model was reachable — answered from local care rules.';

      const grounding = diagnosis ? checkGrounding(response.text, diagnosis) : null;
      const assistantMsg: ChatMsg = {
        role: 'assistant',
        text: response.text,
        source: sourceLabel(actual),
        reason,
        grounded: grounding ? grounding.grounded : null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      onLog({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: Date.now(),
        feature: 'Care Chat',
        mode: response.mode,
        source: actual,
        model: response.model,
        latencyMs: response.latencyMs,
        reason,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Chat failed.';
      setError(msg);
      onLog({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: Date.now(),
        feature: 'Care Chat',
        mode: plan.mode,
        source: 'rules',
        model: 'error',
        latencyMs: Date.now() - started,
        reason: `AI call failed (${msg}) — no answer given.`,
      });
    } finally {
      setBusy(false);
      requestAnimationFrame(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
      });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(input);
  }

  return (
    <section className="card" aria-label="Care chat">
      <h2>Care Chat</h2>
      <p className="muted">
        Ask follow-ups about {diagnosis ? `your ${diagnosis.plant} (${diagnosis.condition})` : 'plant care'}.
        {privacy === 'private'
          ? ' Private mode: on-device only.'
          : privacy === 'cloud'
            ? ' Cloud-first mode.'
            : ' Balanced mode: on-device first, cloud as fallback.'}
        {!online && ' You are offline — on-device only.'}
      </p>

      <div className="chat-log" ref={listRef}>
        {messages.length === 0 && (
          <p className="muted">No questions yet. Try one of the suggestions below.</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg ${m.role}`}>
            <p>{m.text}</p>
            {m.role === 'assistant' && m.source && (
              <p className="chat-meta">
                <span className="badge badge-source">{m.source}</span>
                {m.grounded !== null && m.grounded !== undefined && (
                  <span className={`grounded ${m.grounded ? 'yes' : 'no'}`}>
                    {m.grounded ? '✓ grounded in your diagnosis' : '○ not clearly tied to your diagnosis'}
                  </span>
                )}
                {m.reason && <span className="chat-reason">{m.reason}</span>}
              </p>
            )}
          </div>
        ))}
        {busy && <p className="muted">Thinking…</p>}
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <div className="suggestions">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" onClick={() => void ask(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="chat-form">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about watering, spread, treatment…"
          aria-label="Your question"
          disabled={busy}
        />
        <button type="submit" disabled={busy || !input.trim()}>
          Ask
        </button>
      </form>
    </section>
  );
}

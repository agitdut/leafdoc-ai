# LeafDoc — AI Plant Doctor

> Snap a leaf. Get a diagnosis. Ask follow-ups — even offline.

LeafDoc is a web app built for the **BuildHybridAI 2026** hackathon (Google / Devpost).
It shows what **Firebase AI Logic hybrid inference** looks like when the split is
forced by capability, not contrived:

- **Photo diagnosis must be cloud** — Gemini Nano is text-only, so a leaf photo
  can only be read by a multimodal cloud model (`gemini-3.5-flash-lite`).
- **Care Q&A prefers on-device** — short follow-up questions run on **Gemini Nano**
  (Chrome Prompt API) when available and fall back to the cloud, honestly reported.
- Every answer displays the source **actually reported by the model**
  (`response.inferenceSource`), never assumed.

Audience: smallholder farmers with no agronomist access — including farmers in the
field with no signal, who keep on-device Q&A + history while offline.

## Try it (no setup)

```bash
npm install
npm run dev        # mock mode by default — no Firebase config needed
```

Open http://localhost:5173, click a sample photo (healthy tomato, tomato late
blight, rice blast, chili leaf curl) and ask a follow-up question. Everything
works with canned answers in mock mode.

## Live mode (Firebase AI Logic)

You need your own Firebase project (created by you, in your own console):

1. Firebase console → create a project (Analytics not needed).
2. **AI Services → AI Logic → Get started** → choose **Gemini Developer API**
   (free tier, no billing — Spark OK).
3. Register a **web app** and copy its `firebaseConfig`.
4. App Check: for localhost, use the **Debug Provider** — register a debug token
   in the console (App Check → Manage debug tokens) and set
   `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=true`. For a deployed URL, use a
   reCAPTCHA Enterprise site key instead.
5. Wait a few minutes after setup before the first request (otherwise the
   first call can 404 with "genai config not found").

```bash
cp .env.example .env   # then fill in YOUR OWN values
# VITE_AI_MODE=live
npm run dev
```

**Never commit `.env`** — it is git-ignored. `.env.example` contains placeholders only.

## How hybrid inference works here

One `getGenerativeModel()` call wraps both worlds (Firebase AI Logic web SDK,
`firebase/ai`):

```ts
getGenerativeModel(ai, {
  mode, // 'prefer_on_device' | 'only_on_device' | 'prefer_in_cloud' | 'only_in_cloud'
  inCloudParams: {
    model: 'gemini-3.5-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: diagnosisSchema, // structured output for diagnosis
      temperature: 0.2,
    },
  },
  onDeviceParams: {
    createOptions: { expectedInputs: [{ type: 'text', languages: ['en'] }] },
  },
});
const result = await model.generateContent(prompt);
const source = result.response.inferenceSource; // 'on_device' | 'in_cloud'
```

Routing is a **pure function** (`src/core/router.ts`): inputs are request kind,
privacy mode, online status, Nano availability, and whether Firebase is
configured. It always returns a plan that works — when neither cloud nor
on-device is usable, the app answers from local care rules and says so.

Privacy modes: **Balanced** (default — on-device first, cloud fallback),
**Private** (chat never leaves the device; photo diagnosis warns it needs the
cloud), **Cloud-first**.

### Verified against the installed SDK

Against `@firebase/ai` 3.1.0 (bundled with `firebase@13.4.0`):

- The hybrid `HybridParams` shape above is exactly as typed in the SDK.
- `response.inferenceSource` returns **lowercase** `'on_device'` / `'in_cloud'`
  (not the uppercase values shown in some articles) — LeafDoc reads the raw
  value and maps it to a display label.
- `LanguageModel.availability()` can hang, so LeafDoc races it with a 3 s timeout.
- Diagnosis uses `responseJsonSchema` (plain JSON Schema) — supported by the SDK.

## Architecture

```
src/
  core/
    router.ts     # pure routing function (decision table) — unit-tested
    ai.ts         # AIClient interface, FakeAIClient (mock), FirebaseAIClient (live)
    schema.ts     # diagnosis JSON schema + tolerant parse/repair + validation
    grounding.ts  # checks chat answers stay tied to the diagnosis
    chunk.ts      # splits long context for Nano's ~9k-token window
    history.ts    # localStorage history (offline-viewable)
    image.ts      # HEIC→JPEG via canvas, downscale, thumbnails
  data/samples.ts # sample gallery metadata + photo attribution
  components/
    UploadZone.tsx      # file input + drag-drop + 1-click sample gallery
    DiagnosisCard.tsx   # diagnosis result card
    CareChat.tsx        # hybrid chat with honest source badges
    HistoryList.tsx     # localStorage history
    RoutingLog.tsx      # "How this answer was made" — every AI call
    PrivacySelector.tsx # Balanced / Private / Cloud-first
  App.tsx         # composition + status chips + About
```

No backend, no database — the Firebase client SDK only. Firestore sync is a
stretch goal and is intentionally **not** included yet.

## Tests

```bash
npm test          # node:test unit tests — router decision table, schema
                  # parse/repair, grounding, chunking (46 tests)
npm run build     # TypeScript strict + Vite production build
npx playwright test   # headless smoke test in mock mode (dev server must run)
```

Smoke test: sample diagnosis appears → one chat question answered → history
entry saved → routing log shows both calls → history survives reload.
Screenshots: `docs/screenshots/`.

## Sample photos & attribution

All four sample photos are **real photographs** (not AI-generated), freely
licensed. Full sources: [`public/samples/SOURCES.md`](public/samples/SOURCES.md).

- “Close-Up of Tomato Plant” by **Vancour**, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
- Tomato late blight by **Scot Nelson**, [CC0 1.0](http://creativecommons.org/publicdomain/zero/1.0/)
- Rice blast, Wikimedia Commons, public domain
- Chili leaf curl by **Kembangraps**, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)

## Mock vs live — what differs

| | Mock (`VITE_AI_MODE=mock`) | Live (`VITE_AI_MODE=live`) |
|---|---|---|
| Diagnosis | Canned answer per sample filename | `gemini-3.5-flash-lite` vision, structured JSON |
| Chat | Canned keyword-based answers | Gemini Nano on-device / Flash in cloud, via router |
| Source badge | "Mock · canned answer" | Real `response.inferenceSource` |
| Needs | Nothing | Your Firebase project + App Check |

Mock answers are labelled as mock everywhere they appear; nothing in mock mode
pretends to be a real diagnosis.

## Live verification (26 Nov 2026)

Verified end-to-end against a real Firebase project (`leafdoc-feb20`, Gemini
Developer API, App Check debug token registered):

- Tomato late blight photo → structured JSON: Late blight (*Phytophthora
  infestans*), **92% confidence**, severity **High**, urgency **"Act today"**,
  in **7.7 s**, badge "Cloud · Gemini Flash".
- Care Chat ("How often should I water it?") → grounded answer in **3.8 s**,
  badge "Cloud · Gemini Flash", with an honest note that on-device was
  unavailable.
- Gemini Nano was **not available** on the test machine (headless Chromium),
  so chat fell back to the cloud and said so — no on-device claim is made
  from this run. On a desktop Chrome with "On-device AI" enabled, chat
  prefers Nano.
- Screenshots: [`docs/screenshots/04-diagnosis-live.png`](docs/screenshots/04-diagnosis-live.png),
  [`docs/screenshots/05-chat-live.png`](docs/screenshots/05-chat-live.png).
- 46/46 unit tests + production build pass in live mode.

## References

- Firebase AI Logic docs — https://firebase.google.com/docs/ai-logic
- Firebase AI Logic web SDK (`firebase/ai`), hybrid inference — Firebase docs,
  "Use Gemini Nano with hybrid inference"
- Plain Terms (Chrome extension + web app using the same hybrid API; **API
  reference only** — different idea, no code copied) —
  https://github.com/agebreakco-prog/plain-terms
- BuildHybridAI 2026 rules — https://firebasehybridaihackathon.devpost.com/

## License

Apache License 2.0 — see [LICENSE](LICENSE). Sample photos keep their own
licenses (see above).

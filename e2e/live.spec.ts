// Live-mode smoke test (Day 2, BuildHybridAI 2026).
// Runs the REAL app against Firebase AI Logic (gemini-3.5-flash-lite).
// Proxy for the browser context is read from HTTPS_PROXY at runtime —
// the credential is never written into this file or into any log.
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';

const EVIDENCE_PATH = '/tmp/leafdoc-live-evidence.json';

function proxyFromEnv() {
  const raw = process.env.HTTPS_PROXY || process.env.https_proxy || '';
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return {
      server: `${u.protocol}//${u.hostname}:${u.port}`,
      username: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      // Localhost must bypass the egress proxy (the dev server runs here).
      bypass: 'localhost,127.0.0.1',
    };
  } catch {
    return undefined;
  }
}

const proxy = proxyFromEnv();
if (proxy) {
  test.use({ proxy });
}

test.describe('LeafDoc LIVE mode (Firebase AI Logic)', () => {
  test.setTimeout(180_000);

  test('live diagnosis on tomato late blight sample', async ({ page }) => {
    const consoleLines: string[] = [];
    const failedRequests: string[] = [];
    const badResponses: string[] = [];
    // Declared BEFORE the handlers: the SDK prints the debug token as
    // soon as the page loads, i.e. before any later declaration runs.
    const evidence: Record<string, unknown> = { mode: 'live' };
    page.on('console', (msg) => {
      const t = msg.text();
      // The Firebase SDK prints the App Check debug token here when the
      // debug provider is enabled. Capture it into the evidence file
      // (NOT into stdout) so it can be registered in the Firebase console.
      const m = t.match(/app check debug token:\s*([0-9a-fA-F-]{36})/i);
      if (m) {
        evidence.debugToken = m[1];
        consoleLines.push('[console] App Check debug token printed (value stored in evidence file, not in logs)');
      } else {
        consoleLines.push(`[console:${msg.type()}] ${t.slice(0, 500)}`);
      }
    });
    page.on('pageerror', (err) => consoleLines.push(`[pageerror] ${String(err).slice(0, 500)}`));
    page.on('requestfailed', (req) => {
      const u = new URL(req.url());
      failedRequests.push(`${req.method()} ${u.host}${u.pathname} :: ${req.failure()?.errorText ?? 'failed'}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        const u = new URL(res.url());
        badResponses.push(`${res.status()} ${u.host}${u.pathname}`);
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'LeafDoc — AI Plant Doctor' })).toBeVisible();
    // Live-mode chip proves the client is the Firebase one, not the mock.
    await expect(page.locator('.chip-live')).toHaveText('Live mode — Firebase AI Logic');
    const nanoChip = await page.locator('.status-chips .chip').nth(1).innerText();

    // 1. Live diagnosis via the sample gallery.
    const t0 = Date.now();
    await page.getByRole('button', { name: /Diagnose sample: Tomato late blight/ }).click();
    const condition = page.locator('.condition', { hasText: 'late blight' });
    const diagError = page.locator('.error[role="alert"]');
    await Promise.race([
      condition.waitFor({ timeout: 90_000 }).then(() => 'ok'),
      diagError.waitFor({ timeout: 90_000 }).then(() => 'error'),
    ]);
    const diagMs = Date.now() - t0;

    evidence.nanoChip = nanoChip;
    evidence.diagnosisMs = diagMs;
    evidence.consoleLines = consoleLines;
    evidence.failedRequests = failedRequests;
    evidence.badResponses = badResponses;

    if (await diagError.isVisible().catch(() => false)) {
      evidence.diagnosis = 'FAILED';
      evidence.diagnosisError = await diagError.innerText();
      const logText = await page.locator('.log-table').innerText().catch(() => '');
      evidence.routingLog = logText;
      fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
      throw new Error(`Live diagnosis failed in UI: ${evidence.diagnosisError}`);
    }

    await expect(condition).toBeVisible();
    const badge = await page.locator('.diagnosis .badge-source').first().innerText();
    const cardText = await page.locator('.diagnosis').innerText();
    const logText = await page.locator('.log-table').innerText();
    evidence.diagnosis = 'OK';
    evidence.diagnosisBadge = badge;
    evidence.diagnosisCardText = cardText;
    evidence.routingLogAfterDiagnosis = logText;
    await page.screenshot({ path: 'docs/screenshots/04-diagnosis-live.png', fullPage: true });

    // 2. Care chat: one follow-up question (Nano unavailable in this VM's
    // headless Chromium — the honest fallback must be visible on the badge).
    const ct0 = Date.now();
    await page.getByRole('button', { name: 'How often should I water it?' }).click();
    const assistant = page.locator('.chat-msg.assistant').first();
    await expect(assistant).toBeVisible({ timeout: 90_000 });
    const chatMs = Date.now() - ct0;
    const chatText = await assistant.innerText();
    const chatBadge = await page.locator('.chat-msg.assistant .badge-source').first().innerText().catch(() => '(no badge)');
    const logAfterChat = await page.locator('.log-table').innerText();
    evidence.chat = 'OK';
    evidence.chatMs = chatMs;
    evidence.chatBadge = chatBadge;
    evidence.chatText = chatText;
    evidence.routingLogAfterChat = logAfterChat;
    await page.screenshot({ path: 'docs/screenshots/05-chat-live.png', fullPage: true });

    // 3. History entry recorded.
    await expect(page.locator('.history-item').first()).toContainText('Tomato');

    fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
    // Print the human-readable evidence (no secrets: no tokens, no keys).
    console.log('LIVE-EVIDENCE ' + JSON.stringify({
      diagnosisMs: diagMs,
      diagnosisBadge: badge,
      chatMs,
      chatBadge,
      nanoChip,
      badResponses,
      failedRequests,
    }, null, 2));
    console.log('DIAGNOSIS-CARD:\n' + cardText);
    console.log('CHAT-ANSWER:\n' + chatText);
  });
});

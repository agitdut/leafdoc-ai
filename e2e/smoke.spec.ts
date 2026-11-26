import { test, expect } from '@playwright/test';

test.describe('LeafDoc smoke (mock mode)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'LeafDoc — AI Plant Doctor' })).toBeVisible();
  });

  test('sample diagnosis, care chat, and history persist', async ({ page }) => {
    // 1. Diagnose via the sample gallery (one click).
    await page.getByRole('button', { name: /Diagnose sample: Tomato late blight/ }).click();
    await expect(page.locator('.condition', { hasText: 'Late blight (Phytophthora infestans)' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.diagnosis .badge-source').first()).toHaveText('Mock · canned answer');
    await page.screenshot({ path: 'docs/screenshots/01-diagnosis.png', fullPage: true });

    // 2. Care chat: one question via suggestion button.
    await page.getByRole('button', { name: 'How often should I water it?' }).click();
    await expect(page.locator('.chat-msg.assistant').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.chat-msg.assistant').first()).toContainText('Mock answer');
    await expect(page.locator('.chat-msg.assistant .badge-source').first()).toBeVisible();
    await page.screenshot({ path: 'docs/screenshots/02-chat.png', fullPage: true });

    // 3. History: the diagnosis is saved and listed.
    await expect(page.locator('.history-item').first()).toContainText('Tomato');
    await expect(page.locator('.history-item').first()).toContainText('Late blight');

    // 4. Routing log: both calls recorded with source + latency.
    await expect(page.locator('.log-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.log-table')).toContainText('Diagnose');
    await expect(page.locator('.log-table')).toContainText('Care Chat');

    // 5. History survives a reload (localStorage).
    await page.reload();
    await expect(page.locator('.history-item').first()).toContainText('Late blight');
    await page.screenshot({ path: 'docs/screenshots/03-history-after-reload.png', fullPage: true });
  });

  test('privacy modes switch and sample gallery shows attribution', async ({ page }) => {
    await expect(page.getByText('Photo: Vancour').first()).toBeVisible();
    await expect(page.getByText('CC BY 2.0').first()).toBeVisible();
    await expect(page.getByText('CC BY-SA 3.0').first()).toBeVisible();
    await page.getByRole('radio', { name: /Private/ }).check();
    await expect(page.getByText('Private mode: chat stays on-device.')).toBeVisible();
    await page.getByRole('radio', { name: /Cloud-first/ }).check();
    await page.getByRole('radio', { name: /Balanced/ }).check();
  });
});

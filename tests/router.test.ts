import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { routeRequest } from '../src/core/router.ts';
import type { RouteInput } from '../src/core/router.ts';

const base: RouteInput = {
  kind: 'chat',
  privacy: 'balanced',
  online: true,
  nano: 'available',
  firebaseConfigured: true,
  textLengthChars: 100,
};

describe('router — diagnosis (always cloud)', () => {
  it('routes diagnosis to only_in_cloud when everything is ready', () => {
    const plan = routeRequest({ ...base, kind: 'diagnosis' });
    assert.equal(plan.mode, 'only_in_cloud');
    assert.equal(plan.useRulesFallback, false);
    assert.match(plan.reason, /text-only/);
  });

  it('falls back to rules when offline (photo cannot be diagnosed)', () => {
    const plan = routeRequest({ ...base, kind: 'diagnosis', online: false });
    assert.equal(plan.mode, 'only_in_cloud');
    assert.equal(plan.useRulesFallback, true);
    assert.match(plan.reason, /offline/);
  });

  it('falls back to rules when Firebase is not configured', () => {
    const plan = routeRequest({ ...base, kind: 'diagnosis', firebaseConfigured: false });
    assert.equal(plan.useRulesFallback, true);
    assert.match(plan.reason, /mock mode/);
  });

  it('warns in private mode but still routes to cloud (capability split)', () => {
    const plan = routeRequest({ ...base, kind: 'diagnosis', privacy: 'private' });
    assert.equal(plan.mode, 'only_in_cloud');
    assert.equal(plan.useRulesFallback, false);
    assert.match(plan.reason, /Private mode/);
  });
});

describe('router — chat, balanced (default)', () => {
  it('prefers on-device when Nano is available', () => {
    const plan = routeRequest(base);
    assert.equal(plan.mode, 'prefer_on_device');
    assert.equal(plan.useRulesFallback, false);
  });

  it('goes only_on_device when offline + Nano available', () => {
    const plan = routeRequest({ ...base, online: false });
    assert.equal(plan.mode, 'only_on_device');
    assert.equal(plan.useRulesFallback, false);
    assert.match(plan.reason, /offline/);
  });

  it('falls back to rules when offline + Nano unavailable', () => {
    const plan = routeRequest({ ...base, online: false, nano: 'unavailable' });
    assert.equal(plan.useRulesFallback, true);
  });

  it('prefers cloud when Nano is unavailable but Firebase is configured', () => {
    const plan = routeRequest({ ...base, nano: 'unavailable' });
    assert.equal(plan.mode, 'prefer_in_cloud');
    assert.equal(plan.useRulesFallback, false);
  });

  it('falls back to rules when Nano is unavailable and Firebase is missing', () => {
    const plan = routeRequest({ ...base, nano: 'unavailable', firebaseConfigured: false });
    assert.equal(plan.useRulesFallback, true);
  });

  it('prefers cloud for long context that exceeds the on-device window', () => {
    const plan = routeRequest({ ...base, textLengthChars: 20000 });
    assert.equal(plan.mode, 'prefer_in_cloud');
    assert.match(plan.reason, /long context/);
  });

  it('still tries on-device first when Nano availability is unknown', () => {
    const plan = routeRequest({ ...base, nano: 'unknown' });
    assert.equal(plan.mode, 'prefer_on_device');
    assert.equal(plan.useRulesFallback, false);
  });
});

describe('router — chat, private mode', () => {
  it('is only_on_device when Nano is available', () => {
    const plan = routeRequest({ ...base, privacy: 'private' });
    assert.equal(plan.mode, 'only_on_device');
    assert.equal(plan.useRulesFallback, false);
    assert.match(plan.reason, /Private mode/);
  });

  it('falls back to rules (never cloud) when Nano is unavailable', () => {
    const plan = routeRequest({ ...base, privacy: 'private', nano: 'unavailable' });
    assert.equal(plan.mode, 'only_on_device');
    assert.equal(plan.useRulesFallback, true);
    assert.match(plan.reason, /blocks the cloud/);
  });

  it('never routes to cloud even when offline + Firebase configured', () => {
    const plan = routeRequest({ ...base, privacy: 'private', online: false, nano: 'unavailable' });
    assert.notEqual(plan.mode, 'prefer_in_cloud');
    assert.notEqual(plan.mode, 'only_in_cloud');
  });
});

describe('router — chat, cloud-first mode', () => {
  it('prefers cloud when online + Firebase configured', () => {
    const plan = routeRequest({ ...base, privacy: 'cloud' });
    assert.equal(plan.mode, 'prefer_in_cloud');
    assert.equal(plan.useRulesFallback, false);
  });

  it('falls back to on-device when the cloud is unreachable', () => {
    const plan = routeRequest({ ...base, privacy: 'cloud', online: false });
    assert.equal(plan.mode, 'only_on_device');
    assert.equal(plan.useRulesFallback, false);
  });

  it('falls back to rules when neither cloud nor Nano is usable', () => {
    const plan = routeRequest({
      ...base,
      privacy: 'cloud',
      online: false,
      nano: 'unavailable',
    });
    assert.equal(plan.useRulesFallback, true);
  });
});

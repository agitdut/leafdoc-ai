import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveAppCheckMode } from '../src/core/ai.ts';

// resolveAppCheckMode is pure (env in → mode out), so it runs under plain
// node:test even though ai.ts itself uses import.meta.env (Vite-only) inside
// its client code. These tests pin the deploy-critical branching:
// localhost debug must keep working exactly as before, and a deployed URL
// (debug flag off + real reCAPTCHA site key) must switch to the production
// provider — otherwise every AI call on the live URL fails 401 because
// App Check enforcement for firebasevertexai.googleapis.com is ON.

describe('resolveAppCheckMode — debug (localhost)', () => {
  it("debug flag 'true' with no key → debug mode, siteKey 'debug'", () => {
    assert.deepEqual(resolveAppCheckMode({ VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: 'true' }), {
      kind: 'debug',
      siteKey: 'debug',
    });
  });

  it("debug flag 'true' with an empty key → debug mode, siteKey 'debug'", () => {
    assert.deepEqual(
      resolveAppCheckMode({ VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: 'true', VITE_FIREBASE_RECAPTCHA_KEY: '' }),
      { kind: 'debug', siteKey: 'debug' },
    );
  });

  it('debug flag wins over a configured key (old passthrough preserved)', () => {
    // Old code passed (VITE_FIREBASE_RECAPTCHA_KEY || 'debug') as the
    // provider arg while also setting the debug flag — keep that exactly.
    assert.deepEqual(
      resolveAppCheckMode({
        VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: 'true',
        VITE_FIREBASE_RECAPTCHA_KEY: '6LdXxxxx-PLACEHOLDER',
      }),
      { kind: 'debug', siteKey: '6LdXxxxx-PLACEHOLDER' },
    );
  });
});

describe('resolveAppCheckMode — reCAPTCHA (deployed URL)', () => {
  it('debug flag off + non-empty key → recaptcha mode with that key', () => {
    assert.deepEqual(
      resolveAppCheckMode({
        VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: 'false',
        VITE_FIREBASE_RECAPTCHA_KEY: '6LdXxxxx-PLACEHOLDER',
      }),
      { kind: 'recaptcha', siteKey: '6LdXxxxx-PLACEHOLDER' },
    );
  });

  it('debug flag absent + non-empty key → recaptcha mode', () => {
    assert.deepEqual(resolveAppCheckMode({ VITE_FIREBASE_RECAPTCHA_KEY: '6LdXxxxx-PLACEHOLDER' }), {
      kind: 'recaptcha',
      siteKey: '6LdXxxxx-PLACEHOLDER',
    });
  });

  it("only the exact string 'true' counts as debug ('TRUE' does not)", () => {
    assert.deepEqual(
      resolveAppCheckMode({
        VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: 'TRUE',
        VITE_FIREBASE_RECAPTCHA_KEY: '6LdXxxxx-PLACEHOLDER',
      }),
      { kind: 'recaptcha', siteKey: '6LdXxxxx-PLACEHOLDER' },
    );
  });
});

describe('resolveAppCheckMode — none (no App Check)', () => {
  it('no debug flag + empty key → none', () => {
    assert.deepEqual(resolveAppCheckMode({ VITE_FIREBASE_RECAPTCHA_KEY: '' }), { kind: 'none' });
  });

  it('no debug flag + key absent → none', () => {
    assert.deepEqual(resolveAppCheckMode({}), { kind: 'none' });
  });

  it('whitespace-only key counts as absent → none', () => {
    assert.deepEqual(resolveAppCheckMode({ VITE_FIREBASE_RECAPTCHA_KEY: '   ' }), { kind: 'none' });
  });
});

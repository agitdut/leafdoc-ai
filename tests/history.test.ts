import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadHistory, MAX_ENTRIES } from '../src/core/history.ts';

describe('history (no browser storage in Node)', () => {
  it('returns an empty list when localStorage is unavailable', () => {
    assert.deepEqual(loadHistory(), []);
  });

  it('caps the entry limit at a sane number', () => {
    assert.equal(MAX_ENTRIES, 50);
  });
});

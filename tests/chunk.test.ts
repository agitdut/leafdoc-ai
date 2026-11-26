import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chunkText, capChunks, totalChars } from '../src/core/chunk.ts';

describe('chunkText', () => {
  it('returns short text as a single chunk', () => {
    assert.deepEqual(chunkText('hello world'), ['hello world']);
    assert.deepEqual(chunkText(''), []);
    assert.deepEqual(chunkText('   '), []);
  });

  it('splits long text at sentence boundaries under the cap', () => {
    const sentence = 'This is a sentence about tomato leaves. ';
    const text = sentence.repeat(400); // ~16k chars
    const chunks = chunkText(text, 9000);
    assert.ok(chunks.length > 1);
    for (const c of chunks) assert.ok(c.length <= 9000, `chunk too long: ${c.length}`);
    assert.equal(chunks.join(' '), text.replace(/\s+/g, ' ').trim());
  });

  it('hard-splits a single over-long sentence', () => {
    const text = 'x'.repeat(25000);
    const chunks = chunkText(text, 9000);
    assert.equal(chunks.length, 3);
    assert.ok(chunks.every((c) => c.length <= 9000));
    assert.equal(chunks.join(''), text);
  });

  it('keeps every chunk within the cap for mixed content', () => {
    const text = [
      'Short one.',
      'A'.repeat(12000) + '.',
      'Another normal sentence here. And one more.',
    ].join(' ');
    const chunks = chunkText(text, 9000);
    assert.ok(chunks.every((c) => c.length <= 9000));
    // Chunks lose at most one separator space per boundary when rejoined.
    const cleanedLen = text.replace(/\s+/g, ' ').trim().length;
    assert.ok(totalChars(chunks) <= cleanedLen);
    assert.ok(totalChars(chunks) >= cleanedLen - chunks.length);
  });
});

describe('capChunks', () => {
  it('keeps the most recent chunks when over the cap', () => {
    const chunks = ['a', 'b', 'c', 'd', 'e'];
    assert.deepEqual(capChunks(chunks, 3), ['c', 'd', 'e']);
    assert.deepEqual(capChunks(chunks, 8), chunks);
  });
});

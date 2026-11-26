/**
 * Text chunking for on-device prompts.
 *
 * Gemini Nano's window (~9k tokens, prompt + output shared) is small, so
 * long chat context is split into ~9k-char chunks at sentence boundaries
 * and capped at 8 chunks; anything beyond that goes to the cloud instead
 * (see router.ts). Pure function, no browser dependency.
 */

export const DEFAULT_CHUNK_CHARS = 9000;
export const MAX_CHUNKS = 8;

/** Split text into chunks of at most `maxChars`, preferring sentence ends. */
export function chunkText(text: string, maxChars: number = DEFAULT_CHUNK_CHARS): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  // Split on sentence boundaries (keep the punctuation with the sentence).
  const sentences = clean.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (current.length + s.length + 1 <= maxChars) {
      current = current ? `${current} ${s}` : s;
      continue;
    }
    if (current) chunks.push(current);
    // A single over-long sentence is hard-split so no chunk exceeds the cap.
    if (s.length > maxChars) {
      for (let i = 0; i < s.length; i += maxChars) {
        chunks.push(s.slice(i, i + maxChars));
      }
      current = '';
    } else {
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Keep at most `maxChunks` chunks, preferring the most recent (tail) ones. */
export function capChunks(chunks: string[], maxChunks: number = MAX_CHUNKS): string[] {
  if (chunks.length <= maxChunks) return chunks;
  return chunks.slice(chunks.length - maxChunks);
}

/** Total characters across all chunks. */
export function totalChars(chunks: string[]): number {
  return chunks.reduce((sum, c) => sum + c.length, 0);
}

/**
 * Grounding check for chat answers.
 *
 * A care-chat answer should stay tied to the diagnosis it follows up on:
 * it should mention the plant / condition or reuse terms from the treatment
 * and prevention lists, not drift into generic advice. This is a deliberately
 * simple keyword-overlap check — a heuristic shown in the UI ("grounded in
 * your diagnosis"), never a claim of factual correctness.
 */

import type { Diagnosis } from './schema.ts';

export interface GroundingResult {
  /** share of key terms from the diagnosis that appear in the answer (0-1) */
  score: number;
  matchedTerms: string[];
  missingTerms: string[];
  grounded: boolean;
}

export const GROUNDED_THRESHOLD = 0.3;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'your', 'plant', 'plants', 'leaf', 'leaves',
  'this', 'that', 'from', 'into', 'should', 'will', 'can', 'may', 'use',
  'using', 'apply', 'after', 'before', 'when', 'then', 'also', 'keep',
  'make', 'sure', 'avoid', 'remove', 'check', 'water', 'soil', 'growth',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

/** Key terms for a diagnosis: plant + condition words + treatment/prevention words. */
export function keyTerms(diagnosis: Diagnosis): string[] {
  const bag = [
    diagnosis.plant,
    diagnosis.condition,
    ...diagnosis.treatmentSteps,
    ...diagnosis.prevention,
  ].join(' ');
  return [...new Set(tokenize(bag))];
}

export function checkGrounding(answer: string, diagnosis: Diagnosis): GroundingResult {
  const terms = keyTerms(diagnosis);
  if (terms.length === 0) {
    return { score: 1, matchedTerms: [], missingTerms: [], grounded: true };
  }
  const answerWords = new Set(tokenize(answer));
  const matchedTerms = terms.filter((t) => answerWords.has(t));
  const missingTerms = terms.filter((t) => !answerWords.has(t));
  const score = matchedTerms.length / terms.length;
  return { score, matchedTerms, missingTerms, grounded: score >= GROUNDED_THRESHOLD };
}

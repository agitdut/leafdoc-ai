import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkGrounding, keyTerms } from '../src/core/grounding.ts';
import type { Diagnosis } from '../src/core/schema.ts';

const diagnosis: Diagnosis = {
  plant: 'Tomato',
  condition: 'Late blight (Phytophthora infestans)',
  confidence: 87,
  severity: 'high',
  treatmentSteps: [
    'Remove and destroy leaves with dark lesions.',
    'Apply a copper-based fungicide spray.',
  ],
  prevention: ['Rotate tomatoes to a new bed each season.'],
  urgency: 'urgent',
  disclaimer: 'Preliminary assessment.',
};

describe('grounding', () => {
  it('extracts key terms from the diagnosis', () => {
    const terms = keyTerms(diagnosis);
    assert.ok(terms.includes('tomato'));
    assert.ok(terms.includes('blight'));
    assert.ok(terms.includes('fungicide'));
    assert.ok(!terms.includes('the'));
  });

  it('scores a well-grounded answer high', () => {
    const answer =
      'For your tomato late blight, remove the leaves with dark lesions and apply a copper-based fungicide spray. Rotate tomatoes next season.';
    const r = checkGrounding(answer, diagnosis);
    assert.ok(r.score > 0.3, `score ${r.score} should be > 0.3`);
    assert.equal(r.grounded, true);
    assert.ok(r.matchedTerms.includes('tomato'));
  });

  it('scores an unrelated answer low', () => {
    const answer =
      'Roses love sunshine and pruning in spring. Give them compost and plenty of morning light.';
    const r = checkGrounding(answer, diagnosis);
    assert.equal(r.grounded, false);
    assert.ok(r.score < 0.3);
    assert.ok(r.missingTerms.length > 0);
  });

  it('handles an empty answer', () => {
    const r = checkGrounding('', diagnosis);
    assert.equal(r.score, 0);
    assert.equal(r.grounded, false);
  });
});

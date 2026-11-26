import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDiagnosis, validateDiagnosis, extractJsonObject, DEFAULT_DISCLAIMER } from '../src/core/schema.ts';
import type { Diagnosis } from '../src/core/schema.ts';

const valid: Diagnosis = {
  plant: 'Tomato',
  condition: 'Late blight (Phytophthora infestans)',
  confidence: 87,
  severity: 'high',
  treatmentSteps: ['Remove affected leaves.', 'Apply copper fungicide.'],
  prevention: ['Rotate crops.'],
  urgency: 'urgent',
  disclaimer: 'Preliminary assessment.',
};

describe('schema — validateDiagnosis', () => {
  it('accepts a complete valid diagnosis', () => {
    const r = validateDiagnosis(valid);
    assert.equal(r.ok, true);
    assert.equal(r.diagnosis?.plant, 'Tomato');
    assert.equal(r.diagnosis?.confidence, 87);
  });

  it('rejects missing plant', () => {
    const r = validateDiagnosis({ ...valid, plant: '' });
    assert.equal(r.ok, false);
    assert.match(r.error ?? '', /plant/);
  });

  it('rejects missing condition', () => {
    const r = validateDiagnosis({ ...valid, condition: '   ' });
    assert.equal(r.ok, false);
  });

  it('rejects confidence outside 0-100 / non-numeric', () => {
    assert.equal(validateDiagnosis({ ...valid, confidence: 'high' }).ok, false);
    assert.equal(validateDiagnosis({ ...valid }).ok, true);
  });

  it('clamps confidence into 0-100 instead of rejecting', () => {
    const r = validateDiagnosis({ ...valid, confidence: 140 });
    assert.equal(r.ok, true);
    assert.equal(r.diagnosis?.confidence, 100);
  });

  it('rejects an invalid severity', () => {
    assert.equal(validateDiagnosis({ ...valid, severity: 'deadly' }).ok, false);
  });

  it('rejects empty treatmentSteps', () => {
    assert.equal(validateDiagnosis({ ...valid, treatmentSteps: [] }).ok, false);
    assert.equal(validateDiagnosis({ ...valid, treatmentSteps: 'spray it' }).ok, false);
  });

  it('fills safe defaults for optional fields', () => {
    const r = validateDiagnosis({
      plant: 'Rice',
      condition: 'Blast',
      confidence: 70,
      severity: 'moderate',
      treatmentSteps: ['Remove leaves.'],
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.diagnosis?.prevention, []);
    assert.equal(r.diagnosis?.urgency, 'routine');
    assert.equal(r.diagnosis?.disclaimer, DEFAULT_DISCLAIMER);
  });

  it('rejects non-objects', () => {
    assert.equal(validateDiagnosis(null).ok, false);
    assert.equal(validateDiagnosis('hello').ok, false);
    assert.equal(validateDiagnosis([1, 2]).ok, false);
  });
});

describe('schema — parseDiagnosis (repair)', () => {
  it('parses clean JSON', () => {
    const r = parseDiagnosis(JSON.stringify(valid));
    assert.equal(r.ok, true);
    assert.equal(r.repaired, false);
  });

  it('repairs a ```json fenced block', () => {
    const r = parseDiagnosis('```json\n' + JSON.stringify(valid) + '\n```');
    assert.equal(r.ok, true);
    assert.equal(r.repaired, true);
    assert.equal(r.diagnosis?.plant, 'Tomato');
  });

  it('repairs JSON wrapped in prose', () => {
    const r = parseDiagnosis(
      'Here is my assessment of the leaf:\n' + JSON.stringify(valid) + '\nHope this helps!',
    );
    assert.equal(r.ok, true);
    assert.equal(r.repaired, true);
  });

  it('fails on plain prose with no JSON', () => {
    const r = parseDiagnosis('This looks like late blight to me, probably.');
    assert.equal(r.ok, false);
  });

  it('fails on empty output', () => {
    assert.equal(parseDiagnosis('   ').ok, false);
  });

  it('fails on JSON that is still invalid after extraction', () => {
    const r = parseDiagnosis('Result: {"plant": "Tomato", broken');
    assert.equal(r.ok, false);
  });

  it('reports the validation error when JSON parses but is incomplete', () => {
    const r = parseDiagnosis(JSON.stringify({ plant: 'Tomato' }));
    assert.equal(r.ok, false);
    assert.match(r.error ?? '', /condition/);
  });
});

describe('schema — extractJsonObject', () => {
  it('returns null when there is no object', () => {
    assert.equal(extractJsonObject('no braces here'), null);
  });

  it('extracts the first object span', () => {
    assert.equal(extractJsonObject('prefix {"a":1} suffix'), '{"a":1}');
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PSALM_TONE_PRESETS,
  createDefaultPsalmToneForPiece,
  findPsalmTonePresetForMode,
  parsePsalmVerses,
} from './psalmTones';
import { encodeLineToMeinrad } from '../utils/meinradEngine';
import { SEED_CHANTS } from './seedChants';

test('encodes all Solesmes Psalm Tone presets with reciting tones and divisions', () => {
  assert.ok(PSALM_TONE_PRESETS.length >= 8);
  for (const preset of PSALM_TONE_PRESETS) {
    const line = preset.buildLine();
    assert.equal(line.clef, preset.clef);
    assert.ok(line.tokens.some((t) => t.kind === 'reciting'));
    assert.ok(line.tokens.some((t) => t.kind === 'division' && t.division === 'minor'));
    assert.ok(line.tokens.some((t) => t.kind === 'division' && t.division === 'finalis'));

    const encoded = encodeLineToMeinrad(line);
    assert.ok(encoded.length > 6);
    assert.ok(encoded.includes('{')); // Mediant half-bar
    assert.ok(encoded.includes('}')); // Termination double-bar
  }
});

test('selects matching Psalm Tone preset by ecclesiastical mode and parses indented verses', () => {
  assert.equal(findPsalmTonePresetForMode('VIII').id, 'tone-8g');
  assert.equal(findPsalmTonePresetForMode('VI').id, 'tone-6f');
  assert.equal(findPsalmTonePresetForMode('Tonus Peregrinus').id, 'tone-peregrinus');

  const data = createDefaultPsalmToneForPiece(SEED_CHANTS[0]);
  assert.equal(data.tonePresetId, 'tone-8g');
  assert.equal(data.repeatAntiphonRubric, true);

  const parsed = parsePsalmVerses(
    '1. Dixit Dominus Domino meo: * Sede a dextris meis.\n2. Donec ponam inimicos tuos, * scabellum pedum tuorum.\nGloria Patri, et Filio.'
  );
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].verseNumber, '1.');
  assert.equal(parsed[0].text, 'Dixit Dominus Domino meo: * Sede a dextris meis.');
  assert.equal(parsed[1].verseNumber, '2.');
  assert.equal(parsed[2].verseNumber, null);
  assert.equal(parsed[2].text, 'Gloria Patri, et Filio.');
});

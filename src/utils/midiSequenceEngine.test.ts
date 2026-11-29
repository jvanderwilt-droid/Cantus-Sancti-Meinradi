import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMidiClusterToToken,
  computeRhythmicGuides,
  detectBreathDivisionForGap,
  findAdjacentSyllableTarget,
  findFirstAvailableSyllableTarget,
  parseSyllableUnderlay,
  splitAutoSyncInput,
  tokenAcceptsSyllable,
} from './midiSequenceEngine';
import type { ChantLine } from '../types/chant';

test('classifies ascending, descending, arch, and valley MIDI clusters into Solesmes neumes', () => {
  // Ascending 2 notes -> Podatus (F3 -> A3 on C4 clef: pos 4 -> pos 6)
  const pod = classifyMidiClusterToToken(
    [
      { midi: 53, timestampMs: 100 },
      { midi: 57, timestampMs: 220 },
    ],
    'C4'
  );
  assert.equal(pod?.kind, 'podatus');
  assert.deepEqual(pod?.pitches, [4, 6]);

  // Descending 2 notes -> Clivis (A3 -> G3: pos 6 -> pos 5)
  const cliv = classifyMidiClusterToToken(
    [
      { midi: 57, timestampMs: 100 },
      { midi: 55, timestampMs: 240 },
    ],
    'C4'
  );
  assert.equal(cliv?.kind, 'clivis');
  assert.deepEqual(cliv?.pitches, [6, 5]);

  // Arch 3 notes -> Torculus (G3 -> A3 -> G3: pos 5 -> 6 -> 5)
  const torc = classifyMidiClusterToToken(
    [
      { midi: 55, timestampMs: 100 },
      { midi: 57, timestampMs: 200 },
      { midi: 55, timestampMs: 310 },
    ],
    'C4'
  );
  assert.equal(torc?.kind, 'torculus');
  assert.deepEqual(torc?.pitches, [5, 6, 5]);

  // Valley 3 notes -> Porrectus (A3 -> F3 -> G3: pos 6 -> 4 -> 5)
  const porr = classifyMidiClusterToToken(
    [
      { midi: 57, timestampMs: 100 },
      { midi: 53, timestampMs: 210 },
      { midi: 55, timestampMs: 320 },
    ],
    'C4'
  );
  assert.equal(porr?.kind, 'porrectus');
  assert.deepEqual(porr?.pitches, [6, 4, 5]);

  // Descending 3 notes -> Climacus
  const clim = classifyMidiClusterToToken(
    [
      { midi: 57, timestampMs: 100 },
      { midi: 55, timestampMs: 200 },
      { midi: 53, timestampMs: 300 },
    ],
    'C4'
  );
  assert.equal(clim?.kind, 'climacus');
  assert.deepEqual(clim?.pitches, [6, 5, 4]);

  // Simultaneous 2-note chord (within 120ms) with Cephalicus selected -> Cephalicus descending [high, low] regardless of arrival order
  const cephChord = classifyMidiClusterToToken(
    [
      { midi: 50, timestampMs: 100 }, // D3 (pos 2)
      { midi: 57, timestampMs: 112 }, // A3 (pos 6)
    ],
    'C4',
    0,
    'cephalicus'
  );
  assert.equal(cephChord?.kind, 'cephalicus');
  assert.deepEqual(cephChord?.pitches, [6, 2]);

  // Simultaneous 2-note chord with Epiphonus selected -> Epiphonus ascending [low, high] regardless of arrival order
  const epiphChord = classifyMidiClusterToToken(
    [
      { midi: 57, timestampMs: 100 }, // A3 (pos 6)
      { midi: 50, timestampMs: 108 }, // D3 (pos 2)
    ],
    'C4',
    0,
    'epiphonus'
  );
  assert.equal(epiphChord?.kind, 'epiphonus');
  assert.deepEqual(epiphChord?.pitches, [2, 6]);

  // Simultaneous 3-note chord with Porrectus selected -> [high, low, mid] (e.g. B3 -> F3 -> G3)
  const porrChord = classifyMidiClusterToToken(
    [
      { midi: 53, timestampMs: 100 }, // F3 (pos 4)
      { midi: 55, timestampMs: 105 }, // G3 (pos 5)
      { midi: 59, timestampMs: 115 }, // B3 (pos 7)
    ],
    'C4',
    0,
    'porrectus'
  );
  assert.equal(porrChord?.kind, 'porrectus');
  assert.deepEqual(porrChord?.pitches, [7, 4, 5]);
});

test('detects automatic breathing marks from MIDI silence gaps', () => {
  assert.equal(detectBreathDivisionForGap(400), null);
  assert.equal(detectBreathDivisionForGap(1300), 'virgula');
  assert.equal(detectBreathDivisionForGap(2500), 'minima');
});

test('parses hyphenated Latin chant text into clean syllable underlay slots', () => {
  const result = parseSyllableUnderlay('Ad te le-va-vi * a-ni-mam me-am:');
  assert.deepEqual(result, [
    'Ad',
    'te',
    'le-',
    'va-',
    'vi',
    '*',
    'a-',
    'ni-',
    'mam',
    'me-',
    'am:',
  ]);
});

test('computes Solesmes rhythmic pulse guides and melodic intervals for error checking', () => {
  const line: ChantLine = {
    id: 'l1',
    clef: 'C4',
    bFlatKey: false,
    tokens: [
      { id: 't1', kind: 'punctum', pitches: [4], syllable: 'Ad', trailingSpace: 1 },
      { id: 't2', kind: 'podatus', pitches: [5, 6], syllable: 'te', mora: true, trailingSpace: 1 },
      { id: 't3', kind: 'division', division: 'minima', pitches: [], syllable: '', trailingSpace: 1 },
    ],
  };

  const guides = computeRhythmicGuides(line);
  assert.equal(guides.t1.pulses, 1);
  assert.equal(guides.t1.intervalFromPrev, 'Opening');
  assert.equal(guides.t2.pulses, 3); // 2 notes + mora dot
  assert.equal(guides.t2.intervalFromPrev, '+M2'); // F3 -> G3
  assert.equal(guides.t2.pitchSummary, 'G3→A3');
  assert.equal(guides.t3.groupLabel, 'Breath');
});

test('Auto-Sync Lyrics skips non-syllable tokens, crosses line breaks, and splits space/hyphen input', () => {
  const lines: ChantLine[] = [
    {
      id: 'l1',
      clef: 'C4',
      tokens: [
        { id: 't1', kind: 'punctum', pitches: [4], syllable: 'Ad' },
        { id: 'div1', kind: 'division', division: 'virgula', pitches: [], syllable: '' },
        { id: 'sp1', kind: 'spacer', spacer: '1', pitches: [], syllable: '' },
        { id: 't2', kind: 'podatus', pitches: [5, 6], syllable: '' },
      ],
    },
    {
      id: 'l2',
      clef: 'C4',
      tokens: [
        { id: 'lit1', kind: 'liturgical', liturgical: 'versicle', pitches: [], syllable: '' },
        { id: 't3', kind: 'clivis', pitches: [6, 5], syllable: '' },
      ],
    },
  ];

  assert.equal(tokenAcceptsSyllable(lines[0].tokens[0]), true);
  assert.equal(tokenAcceptsSyllable(lines[0].tokens[1]), false);
  assert.equal(tokenAcceptsSyllable(lines[0].tokens[2]), false);
  assert.equal(tokenAcceptsSyllable(lines[1].tokens[0]), false);

  // Prefers first empty syllable-accepting token on active line
  const first = findFirstAvailableSyllableTarget(lines, 0);
  assert.equal(first?.tokenId, 't2');
  assert.equal(first?.lineIdx, 0);

  // Advances from t1 -> t2 (skipping division and spacer)
  const afterT1 = findAdjacentSyllableTarget(lines, 0, 't1', 1);
  assert.equal(afterT1?.tokenId, 't2');

  // Advances from t2 across line boundary -> t3 (skipping liturgical sign)
  const afterT2 = findAdjacentSyllableTarget(lines, 0, 't2', 1);
  assert.equal(afterT2?.lineIdx, 1);
  assert.equal(afterT2?.tokenId, 't3');

  // Steps backward from t3 -> t2
  const beforeT3 = findAdjacentSyllableTarget(lines, 1, 't3', -1);
  assert.equal(beforeT3?.lineIdx, 0);
  assert.equal(beforeT3?.tokenId, 't2');

  // Parses real-time typing delimiters
  assert.deepEqual(splitAutoSyncInput('Ad '), { committed: ['Ad'], draft: '' });
  assert.deepEqual(splitAutoSyncInput('le-'), { committed: ['le-'], draft: '' });
  assert.deepEqual(splitAutoSyncInput('Ad te le-va'), {
    committed: ['Ad', 'te', 'le-'],
    draft: 'va',
  });
  assert.deepEqual(splitAutoSyncInput('va'), { committed: [], draft: 'va' });
});


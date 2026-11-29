import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEF_CHARS,
  LEDGER_ABOVE,
  LEDGER_BELOW,
  encodeLineToMeinrad,
  encodePieceToPlainText,
  encodeTokenToMeinrad,
  getBFlatStaffPos,
  getStaffPitchLabel,
  midiToStaffPos,
  staffPosToMidi,
} from './meinradEngine';
import { buildMeinradDocx, buildPieceSvg } from './docxExporter';
import type { ChantLine, ChantPiece, ChantToken } from '../types/chant';

test('encodes punctum pitches across all 12 Saint Meinrad staff positions with ledger lines', () => {
  const expected: Array<[number, string]> = [
    [0, `${LEDGER_BELOW}=`],
    [1, 'a'],
    [2, 's'],
    [3, 'd'],
    [4, 'f'],
    [5, 'g'],
    [6, 'h'],
    [7, 'j'],
    [8, 'k'],
    [9, 'l'],
    [10, `${LEDGER_ABOVE};`],
    [11, `${LEDGER_ABOVE}\uEA3B`],
  ];

  for (const [pos, glyph] of expected) {
    const token: ChantToken = {
      id: `t_${pos}`,
      kind: 'punctum',
      pitches: [pos as any],
      syllable: '',
      trailingSpace: 0,
    };
    assert.equal(encodeTokenToMeinrad(token), glyph);
  }
});

test('encodes Podatus of 2nd, 3rd, and 4th with automatic connecting sidebar', () => {
  const pod2: ChantToken = {
    id: 'p2',
    kind: 'podatus',
    pitches: [4, 5],
    syllable: 'Ad',
    trailingSpace: 0,
  };
  assert.equal(encodeTokenToMeinrad(pod2), 'FT');

  const pod3: ChantToken = {
    id: 'p3',
    kind: 'podatus',
    pitches: [4, 6],
    syllable: 'te',
    trailingSpace: 0,
  };
  assert.equal(encodeTokenToMeinrad(pod3), 'FY');

  // Fourth (4 -> 7) must automatically insert connecting sidebar U+EC95 and U+EC96
  const pod4: ChantToken = {
    id: 'p4',
    kind: 'podatus',
    pitches: [4, 7],
    syllable: 'le',
    trailingSpace: 0,
  };
  assert.equal(encodeTokenToMeinrad(pod4), 'FU\uEC95\uEC96');
});

test('encodes Clivis of 2nd and 3rd with automatic sidebar and Mora dots', () => {
  const cliv2: ChantToken = {
    id: 'c2',
    kind: 'clivis',
    pitches: [6, 5],
    syllable: '',
    mora: true,
    trailingSpace: 0,
  };
  // pos 6 left-virga 'y' + pos 5 punctum 'g' + pos 5 higher dot '<'
  assert.equal(encodeTokenToMeinrad(cliv2), 'yg<');

  const cliv3: ChantToken = {
    id: 'c3',
    kind: 'clivis',
    pitches: [6, 4],
    syllable: '',
    trailingSpace: 0,
  };
  // pos 6 left-virga 'y' + left sidebar U+EC76 + pos 4 punctum 'f'
  assert.equal(encodeTokenToMeinrad(cliv3), 'y\uEC76f');
});

test('encodes Solesmes Torculus, Porrectus, Climacus, Quilisma, and Divisions', () => {
  const torc: ChantToken = {
    id: 'torc',
    kind: 'torculus',
    pitches: [4, 6, 5],
    syllable: 'va',
    trailingSpace: 0,
  };
  assert.equal(encodeTokenToMeinrad(torc), 'fyg');

  const porr: ChantToken = {
    id: 'porr',
    kind: 'porrectus',
    pitches: [6, 5, 6],
    syllable: 'vi',
    trailingSpace: 0,
  };
  assert.equal(encodeTokenToMeinrad(porr), '\uEC76\uEAD6Y');

  const clim: ChantToken = {
    id: 'clim',
    kind: 'climacus',
    pitches: [6, 5, 4],
    syllable: '',
    trailingSpace: 0,
  };
  assert.equal(encodeTokenToMeinrad(clim), '6z%b$');

  const div: ChantToken = {
    id: 'div',
    kind: 'division',
    pitches: [],
    division: 'finalis',
    syllable: '',
    trailingSpace: 1,
  };
  assert.equal(encodeTokenToMeinrad(div), 'v}v');
});

test('maps MIDI notes to Meinrad staff positions accurately across C4, C3, and F3 clefs', () => {
  // C4 clef: pos 8 = C4 (MIDI 60), pos 7 = B3 (MIDI 59), pos 4 = F3 (MIDI 53)
  assert.equal(staffPosToMidi(8, 'C4'), 60);
  assert.equal(staffPosToMidi(4, 'C4'), 53);
  assert.equal(getBFlatStaffPos('C4'), 7);
  assert.equal(staffPosToMidi(7, 'C4', true), 58); // B-flat 3

  const mC4 = midiToStaffPos(60, 'C4');
  assert.equal(mC4.pos, 8);
  assert.equal(mC4.accidental, undefined);

  const mBb3 = midiToStaffPos(58, 'C4');
  assert.equal(mBb3.pos, 7);
  assert.equal(mBb3.accidental, 'flat');

  // C3 clef: pos 6 = C4 (MIDI 60)
  assert.equal(staffPosToMidi(6, 'C3'), 60);
  assert.equal(midiToStaffPos(60, 'C3').pos, 6);
  assert.equal(getStaffPitchLabel(6, 'C3').solfege, 'Do');

  // F3 clef: pos 6 = F3 (MIDI 53)
  assert.equal(staffPosToMidi(6, 'F3'), 53);
  assert.equal(midiToStaffPos(53, 'F3').pos, 6);
});

test('encodes full line with clef, B-flat signature, and automatic Custos', () => {
  const line: ChantLine = {
    id: 'l1',
    clef: 'C3',
    bFlatKey: true,
    showCustos: true,
    tokens: [
      { id: 't1', kind: 'punctum', pitches: [4], syllable: 'Ky-', trailingSpace: 1 },
      { id: 't2', kind: 'podatus', pitches: [4, 6], syllable: 'ri-', trailingSpace: 1 },
    ],
  };
  const encoded = encodeLineToMeinrad(line, 5);
  assert.ok(encoded.startsWith(CLEF_CHARS.C3 + 'v\uEC05v')); // C3 clef + Bb on pos 5
  assert.ok(encoded.endsWith('v\uEAA5')); // Custos on pos 5
});

test('builds valid OpenXML DOCX archive and standalone SVG export', () => {
  const piece: ChantPiece = {
    id: 'p1',
    title: 'Ad te levavi',
    liturgicalType: 'Introit',
    mode: 'VIII',
    sourceRef: 'Graduale Romanum',
    rubricNote: 'First Sunday of Advent',
    dropCap: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    lines: [
      {
        id: 'l1',
        clef: 'C4',
        tokens: [
          { id: 't1', kind: 'punctum', pitches: [4], syllable: 'Ad', trailingSpace: 1 },
          { id: 't2', kind: 'podatus', pitches: [5, 6], syllable: 'te', trailingSpace: 1 },
        ],
      },
    ],
  };

  const plain = encodePieceToPlainText(piece, true);
  assert.ok(plain.includes('Bvv'));
  assert.ok(plain.includes('Ad te'));

  const docx = buildMeinradDocx(piece, { includeLyrics: true });
  // PK\x03\x04 ZIP magic header
  assert.equal(docx[0], 0x50);
  assert.equal(docx[1], 0x4b);
  assert.equal(docx[2], 0x03);
  assert.equal(docx[3], 0x04);

  const docxText = new TextDecoder().decode(docx);
  assert.ok(docxText.includes('word/document.xml'));
  assert.ok(docxText.includes('w:ascii="Meinrad"'));
  assert.ok(docxText.includes('Ad te levavi'));

  const svg = buildPieceSvg(piece);
  assert.ok(svg.startsWith('<?xml'));
  assert.ok(svg.includes('font-family="Meinrad, serif"'));
});

test('every neume type across ALL 12 staff positions (0..11), intervals, and marks emits ONLY codepoints present in meinrad-2021-05-09.ttf', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { buildDefaultShapePitches, normalizeMultiPitchNeume } = await import('./meinradEngine');

  // Parse actual cmap format 4 from public/fonts/meinrad-2021-05-09.ttf
  const ttfPath = path.resolve(process.cwd(), 'public/fonts/meinrad-2021-05-09.ttf');
  const buf = fs.readFileSync(ttfPath);
  const numTables = buf.readUInt16BE(4);
  let cmapOffset = 0;
  for (let i = 0; i < numTables; i++) {
    const tag = buf.toString('ascii', 12 + i * 16, 16 + i * 16);
    if (tag === 'cmap') {
      cmapOffset = buf.readUInt32BE(20 + i * 16);
      break;
    }
  }
  assert.ok(cmapOffset > 0, 'cmap table must exist in Meinrad TTF');

  const validCodepoints = new Set<number>();
  const numSubtables = buf.readUInt16BE(cmapOffset + 2);
  for (let i = 0; i < numSubtables; i++) {
    const subOff = cmapOffset + buf.readUInt32BE(cmapOffset + 8 + i * 8);
    if (buf.readUInt16BE(subOff) === 4) {
      const segCount = buf.readUInt16BE(subOff + 6) / 2;
      const endCodesOffset = subOff + 14;
      const startCodesOffset = endCodesOffset + segCount * 2 + 2;
      const idDeltaOffset = startCodesOffset + segCount * 2;
      const idRangeOffsetPos = idDeltaOffset + segCount * 2;
      for (let s = 0; s < segCount; s++) {
        const start = buf.readUInt16BE(startCodesOffset + s * 2);
        const end = buf.readUInt16BE(endCodesOffset + s * 2);
        const delta = buf.readInt16BE(idDeltaOffset + s * 2);
        const rangeOff = buf.readUInt16BE(idRangeOffsetPos + s * 2);
        if (start === 0xffff) continue;
        for (let cp = start; cp <= end; cp++) {
          let gid: number;
          if (rangeOff === 0) {
            gid = (cp + delta) & 0xffff;
          } else {
            const ptr = idRangeOffsetPos + s * 2 + rangeOff + (cp - start) * 2;
            gid = buf.readUInt16BE(ptr);
            if (gid !== 0) gid = (gid + delta) & 0xffff;
          }
          if (gid !== 0) validCodepoints.add(cp);
        }
      }
      break;
    }
  }

  const assertAllGlyphsExist = (label: string, encoded: string) => {
    assert.ok(encoded.length > 0, `${label} produced empty string`);
    for (const ch of encoded) {
      const cp = ch.codePointAt(0)!;
      assert.ok(
        validCodepoints.has(cp),
        `${label} emitted missing glyph U+${cp.toString(16).toUpperCase().padStart(4, '0')} in "${encoded}"`
      );
    }
  };

  const allKinds = [
    'punctum',
    'virga',
    'rhombus',
    'podatus',
    'clivis',
    'torculus',
    'porrectus',
    'climacus',
    'scandicus',
    'quilisma',
    'oriscus',
    'apostropha',
    'epiphonus',
    'cephalicus',
    'bistropha',
    'tristropha',
    'bivirga',
    'reciting',
  ] as const;

  const allPositions = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

  // 1. Test every neume kind at every staff position 0..11 with marks (mora, episema, ictus, flat, natural, romanian)
  for (const kind of allKinds) {
    for (const pos of allPositions) {
      const pitches = buildDefaultShapePitches(kind, pos);
      const encoded = encodeTokenToMeinrad({
        id: `${kind}_${pos}`,
        kind,
        pitches,
        syllable: '',
        mora: true,
        episema: true,
        ictus: true,
        accidental: pos % 2 === 0 ? 'flat' : 'natural',
        romanian: pos % 2 === 0 ? 'tenete' : 'celeriter',
        trailingSpace: 1,
      });
      assertAllGlyphsExist(`${kind}@${pos}`, encoded);
    }
  }

  // 2. Test ALL pairs (a, b) in 0..11 for 2-note neumes (podatus, clivis, quilisma, epiphonus, cephalicus)
  for (const kind of ['podatus', 'clivis', 'quilisma', 'epiphonus', 'cephalicus'] as const) {
    for (const a of allPositions) {
      for (const b of allPositions) {
        const encoded = encodeTokenToMeinrad({
          id: `${kind}_${a}_${b}`,
          kind,
          pitches: [a, b],
          syllable: '',
          trailingSpace: 0,
        });
        assertAllGlyphsExist(`${kind}[${a},${b}]`, encoded);
      }
    }
  }

  // 3. Test wide intervals & extreme boundaries for 3-note neumes (torculus, porrectus, climacus, scandicus)
  const wideTriplets: Array<[number, number, number]> = [
    [0, 5, 0],
    [0, 11, 2],
    [2, 7, 1],
    [10, 11, 10],
    [11, 6, 10], // porrectus starting at pos 11 with wide drop of 5 steps
    [9, 2, 8],   // porrectus with drop of 7 steps and rise of 6 steps
    [6, 3, 9],   // porrectus with drop of 3 and rise of 6
    [1, 0, 1],
    [11, 7, 2],
    [0, 4, 11],
  ];
  for (const kind of ['torculus', 'porrectus', 'climacus', 'scandicus'] as const) {
    for (const [a, b, c] of wideTriplets) {
      const encoded = encodeTokenToMeinrad({
        id: `${kind}_${a}_${b}_${c}`,
        kind,
        pitches: [a as any, b as any, c as any],
        syllable: '',
        trailingSpace: 0,
      });
      assertAllGlyphsExist(`${kind}[${a},${b},${c}]`, encoded);
    }
  }

  // 4. Verify Quilisma uses full 'v' staff spacer (aw=84) instead of narrow 'b' (aw=21) so notes never collide
  const quil = encodeTokenToMeinrad({
    id: 'q1',
    kind: 'quilisma',
    pitches: [5, 6],
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(quil, '\uEA95vh');

  // 5. Verify wide Clivis (4th & 5th) emits connecting bars across all intermediate steps
  const cliv5 = encodeTokenToMeinrad({
    id: 'c5',
    kind: 'clivis',
    pitches: [8, 4],
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(cliv5, 'i\uEC95\uEC96\uEC97f');

  // 6. Verify wide Epiphonus and Cephalicus emit vertical right-edge connecting bars (U+EC9x) for 3rds, 4ths, 5ths+
  const epiph3 = encodeTokenToMeinrad({
    id: 'ep3',
    kind: 'epiphonus',
    pitches: [4, 6],
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(epiph3, '\uEB54\uEB46\uEC95');

  const epiph5 = encodeTokenToMeinrad({
    id: 'ep5',
    kind: 'epiphonus',
    pitches: [2, 6],
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(epiph5, '\uEB52\uEB46\uEC93\uEC94\uEC95');

  const ceph3 = encodeTokenToMeinrad({
    id: 'cp3',
    kind: 'cephalicus',
    pitches: [6, 4],
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(ceph3, '\uEB66\uEB74v\uEC95');

  const ceph5 = encodeTokenToMeinrad({
    id: 'cp5',
    kind: 'cephalicus',
    pitches: [7, 3],
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(ceph5, '\uEB67\uEB73v\uEC94\uEC95\uEC96');

  // 7. Verify Porrectus starting more than 1 step above two adjacent final pitches (drop=2,3,4; rise=1)
  const porrDrop3 = encodeTokenToMeinrad({
    id: 'pr3',
    kind: 'porrectus',
    pitches: [6, 4, 5], // A3 -> F3 -> G3 (3rd drop, 2nd rise)
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(porrDrop3, '\uEC76\uEAF6T');

  const porrDrop4 = encodeTokenToMeinrad({
    id: 'pr4',
    kind: 'porrectus',
    pitches: [7, 4, 5], // B3 -> F3 -> G3 (4th drop, 2nd rise)
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(porrDrop4, '\uEC77\uEB17T');

  const porrDrop5 = encodeTokenToMeinrad({
    id: 'pr5',
    kind: 'porrectus',
    pitches: [8, 4, 5], // C4 -> F3 -> G3 (5th drop, 2nd rise — composite over-type)
    syllable: '',
    trailingSpace: 0,
  });
  assert.equal(porrDrop5, 'i\uEC95\uEC96\uEC97FT');

  // 8. Verify normalizeMultiPitchNeume honors selected multi-pitch neumes for both simultaneous chords & sequential entry
  assert.deepEqual(normalizeMultiPitchNeume('podatus', [6, 2], { isChord: true }), {
    kind: 'podatus',
    pitches: [2, 6],
  });
  assert.deepEqual(normalizeMultiPitchNeume('epiphonus', [7, 3], { isChord: true }), {
    kind: 'epiphonus',
    pitches: [3, 7],
  });
  assert.deepEqual(normalizeMultiPitchNeume('cephalicus', [3, 7], { isChord: true }), {
    kind: 'cephalicus',
    pitches: [7, 3],
  });
  assert.deepEqual(normalizeMultiPitchNeume('clivis', [2, 6]), {
    kind: 'clivis',
    pitches: [6, 2],
  });
  assert.deepEqual(normalizeMultiPitchNeume('porrectus', [4, 5, 7], { isChord: true }), {
    kind: 'porrectus',
    pitches: [7, 4, 5],
  });
  assert.deepEqual(normalizeMultiPitchNeume('porrectus', [7, 4, 5]), {
    kind: 'porrectus',
    pitches: [7, 4, 5],
  });
  assert.deepEqual(normalizeMultiPitchNeume('quilisma', [5, 8]), {
    kind: 'quilisma',
    pitches: [5, 8],
  });

  // 9. Verify adaptPitchesForNeumeKind preserves wide intervals when switching neume types
  const { adaptPitchesForNeumeKind } = await import('./meinradEngine');
  assert.deepEqual(adaptPitchesForNeumeKind([2, 6], 'epiphonus'), [2, 6]);
  assert.deepEqual(adaptPitchesForNeumeKind([2, 6], 'cephalicus'), [6, 2]);
  assert.deepEqual(adaptPitchesForNeumeKind([2, 6], 'porrectus'), [6, 2, 3]);
});


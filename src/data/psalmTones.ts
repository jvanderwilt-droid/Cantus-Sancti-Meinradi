import type { ChantLine, ChantPiece, ClefType, PsalmToneData, StaffPos } from '../types/chant';
import { createLineId, createTokenId } from '../utils/meinradEngine';

export interface PsalmTonePreset {
  id: string;
  label: string;
  mode: string;
  clef: ClefType;
  bFlatKey?: boolean;
  tenorLabel: string;
  buildLine: () => ChantLine;
}

function makeToneLine(
  clef: ClefType,
  bFlatKey: boolean,
  intonation: StaffPos[],
  tenor1: StaffPos,
  mediant: StaffPos[],
  tenor2: StaffPos,
  termination: StaffPos[]
): ChantLine {
  const tokens: ChantLine['tokens'] = [];

  intonation.forEach((p, idx) => {
    tokens.push({
      id: createTokenId(),
      kind: 'punctum',
      pitches: [p],
      syllable: idx === 0 ? 'Int.' : '',
      trailingSpace: 1,
    });
  });

  tokens.push({
    id: createTokenId(),
    kind: 'reciting',
    pitches: [tenor1],
    syllable: 'Tenor',
    trailingSpace: 1.5,
  });

  mediant.forEach((p, idx) => {
    tokens.push({
      id: createTokenId(),
      kind: 'punctum',
      pitches: [p],
      syllable: idx === 0 ? 'Med.' : '',
      mora: idx === mediant.length - 1 ? true : undefined,
      trailingSpace: 1,
    });
  });

  tokens.push({
    id: createTokenId(),
    kind: 'division',
    division: 'minor',
    pitches: [],
    syllable: '*',
    trailingSpace: 1.5,
  });

  tokens.push({
    id: createTokenId(),
    kind: 'reciting',
    pitches: [tenor2],
    syllable: 'Tenor',
    trailingSpace: 1.5,
  });

  termination.forEach((p, idx) => {
    tokens.push({
      id: createTokenId(),
      kind: 'punctum',
      pitches: [p],
      syllable: idx === 0 ? 'Term.' : '',
      mora: idx === termination.length - 1 ? true : undefined,
      trailingSpace: 1,
    });
  });

  tokens.push({
    id: createTokenId(),
    kind: 'division',
    division: 'finalis',
    pitches: [],
    syllable: '',
    trailingSpace: 0,
  });

  return {
    id: createLineId(),
    clef,
    bFlatKey,
    showCustos: false,
    tokens,
  };
}

export const PSALM_TONE_PRESETS: PsalmTonePreset[] = [
  {
    id: 'tone-8g',
    label: 'Tone VIII G (Mode VIII)',
    mode: 'VIII',
    clef: 'C4',
    tenorLabel: 'C4',
    buildLine: () => makeToneLine('C4', false, [5, 6], 8, [9, 8], 8, [7, 8, 6, 5]),
  },
  {
    id: 'tone-1g',
    label: 'Tone I g (Mode I)',
    mode: 'I',
    clef: 'C4',
    bFlatKey: true,
    tenorLabel: 'A3',
    buildLine: () => makeToneLine('C4', true, [4, 5], 6, [7, 6, 5, 6], 6, [5, 4, 5, 6, 5]),
  },
  {
    id: 'tone-1d',
    label: 'Tone I D (Mode I)',
    mode: 'I',
    clef: 'C4',
    bFlatKey: true,
    tenorLabel: 'A3',
    buildLine: () => makeToneLine('C4', true, [4, 5], 6, [7, 6, 5, 6], 6, [5, 4, 5, 3, 2]),
  },
  {
    id: 'tone-2d',
    label: 'Tone II D (Mode II)',
    mode: 'II',
    clef: 'F3',
    tenorLabel: 'F3',
    buildLine: () => makeToneLine('F3', false, [3, 4], 6, [7, 6], 6, [5, 3, 4]),
  },
  {
    id: 'tone-4e',
    label: 'Tone IV E (Mode IV)',
    mode: 'IV',
    clef: 'C4',
    tenorLabel: 'A3',
    buildLine: () => makeToneLine('C4', false, [6, 5], 6, [5, 6, 7, 6], 6, [5, 6, 7, 5, 4, 3]),
  },
  {
    id: 'tone-5a',
    label: 'Tone V a (Mode V)',
    mode: 'V',
    clef: 'C3',
    tenorLabel: 'C4',
    buildLine: () => makeToneLine('C3', false, [2, 4], 6, [7, 6], 6, [7, 5, 6, 4]),
  },
  {
    id: 'tone-6f',
    label: 'Tone VI F (Mode VI)',
    mode: 'VI',
    clef: 'C4',
    bFlatKey: true,
    tenorLabel: 'A3',
    buildLine: () => makeToneLine('C4', true, [4, 5], 6, [5, 6, 7, 6], 6, [4, 5, 6, 5, 4]),
  },
  {
    id: 'tone-7a',
    label: 'Tone VII a (Mode VII)',
    mode: 'VII',
    clef: 'C3',
    tenorLabel: 'D4',
    buildLine: () => makeToneLine('C3', false, [5, 6], 7, [8, 7, 6, 7], 7, [8, 7, 6, 7, 5]),
  },
  {
    id: 'tone-peregrinus',
    label: 'Tonus Peregrinus',
    mode: 'Tonus Peregrinus',
    clef: 'C4',
    bFlatKey: true,
    tenorLabel: 'A3 → G3',
    buildLine: () => makeToneLine('C4', true, [6, 7], 6, [5, 7, 6, 5], 5, [2, 4, 5, 4, 2]),
  },
];

export const DEFAULT_PSALM_TEXT = `1. Vias tuas, Domine, demonstra mihi: * et semitas tuas edoce me.
2. Dirige me in veritate tua, et doce me: † quia tu es Deus Salvator meus, * et te sustinui tota die.
3. Reminiscere miserationum tuarum, Domine, * et misericordiarum tuarum quæ a sæculo sunt.
4. Gloria Patri, et Filio, * et Spiritui Sancto.
5. Sicut erat in principio, et nunc, et semper, * et in sæcula sæculorum. Amen.`;

export function findPsalmTonePresetForMode(mode: string): PsalmTonePreset {
  const normalized = mode.trim().toLowerCase();
  const exact = PSALM_TONE_PRESETS.find((p) => p.mode.toLowerCase() === normalized);
  return exact ?? PSALM_TONE_PRESETS[0];
}

export function createDefaultPsalmToneForPiece(piece: ChantPiece): PsalmToneData {
  const preset = findPsalmTonePresetForMode(piece.mode);
  return {
    tonePresetId: preset.id,
    toneLine: preset.buildLine(),
    psalmTitle: piece.sourceRef
      ? `Psalmody · ${piece.sourceRef}`
      : 'Psalm 24 (25) · Ad te, Domine, levavi',
    psalmText: DEFAULT_PSALM_TEXT,
    repeatAntiphonRubric: true,
  };
}

export interface ParsedPsalmLine {
  verseNumber: string | null;
  text: string;
  isBlank: boolean;
}

/**
 * Splits single-spaced psalm text into structured lines, extracting optional leading
 * verse numbers (e.g. "1.", "2.") for rubricated hanging-indent liturgical display.
 */
export function parsePsalmVerses(rawText: string): ParsedPsalmLine[] {
  return rawText.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return { verseNumber: null, text: '', isBlank: true };
    }
    const match = trimmed.match(/^(\d+[a-z]?\.?)\s+(.*)$/);
    if (match) {
      return {
        verseNumber: match[1].endsWith('.') ? match[1] : `${match[1]}.`,
        text: match[2],
        isBlank: false,
      };
    }
    return { verseNumber: null, text: trimmed, isBlank: false };
  });
}

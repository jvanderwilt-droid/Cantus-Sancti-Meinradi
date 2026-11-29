import type {
  AccidentalType,
  ChantLine,
  ChantToken,
  ClefType,
  DivisionType,
  NeumeKind,
  StaffPos,
} from '../types/chant';
import {
  createTokenId,
  getStaffPitchLabel,
  midiToStaffPos,
  normalizeMultiPitchNeume,
  staffPosToMidi,
} from './meinradEngine';

export interface TimedMidiNote {
  midi: number;
  timestampMs: number;
}

export interface MidiSequenceConfig {
  /** Max gap between notes (ms) to group into a single compound Solesmes neume */
  neumeWindowMs: number;
  /** Max spread (ms) between first and last note to classify as a simultaneous chord */
  chordWindowMs: number;
  /** Silence gap (ms) before a new note that triggers an automatic breathing mark (virgula) */
  breathPauseMs: number;
  /** Longer silence gap (ms) that triggers a quarter bar (divisio minima) */
  phrasePauseMs: number;
}

export const DEFAULT_MIDI_CONFIG: MidiSequenceConfig = {
  neumeWindowMs: 360,
  chordWindowMs: 120,
  breathPauseMs: 1150,
  phrasePauseMs: 2200,
};

/**
 * Classifies a timed cluster of 1 to 4 MIDI pitches (either sequential legato notes
 * or simultaneous chord keypresses) into the exact Solesmes neume shape and Saint Meinrad token.
 */
export function classifyMidiClusterToToken(
  notes: TimedMidiNote[],
  clef: ClefType,
  transposeSemitones = 0,
  preferredKind?: NeumeKind
): ChantToken | null {
  if (notes.length === 0) return null;

  const mapped = notes.map((n) => midiToStaffPos(n.midi, clef, transposeSemitones));
  const pitches: StaffPos[] = mapped.map((m) => m.pos);
  const firstAccidental: AccidentalType | undefined = mapped[0].accidental;

  const spanMs =
    notes.length >= 2 ? notes[notes.length - 1].timestampMs - notes[0].timestampMs : Infinity;
  const isChord = notes.length >= 2 && spanMs <= DEFAULT_MIDI_CONFIG.chordWindowMs;

  if (isChord && pitches.length >= 2) {
    const chordKind: NeumeKind =
      preferredKind &&
      (pitches.length === 2
        ? ['podatus', 'clivis', 'epiphonus', 'cephalicus', 'quilisma'].includes(preferredKind)
        : ['porrectus', 'torculus', 'scandicus', 'climacus'].includes(preferredKind))
        ? preferredKind
        : pitches.length === 2
        ? 'podatus'
        : 'porrectus';

    const resolved = normalizeMultiPitchNeume(chordKind, pitches.slice(0, 3), { isChord: true });
    return {
      id: createTokenId(),
      kind: resolved.kind,
      pitches: resolved.pitches,
      syllable: '',
      accidental: firstAccidental,
      trailingSpace: 1,
    };
  }

  let kind: NeumeKind = 'punctum';

  if (pitches.length === 1) {
    kind = 'punctum';
  } else if (pitches.length === 2) {
    const [p0, p1] = pitches;
    if (p1 > p0) {
      kind =
        preferredKind === 'epiphonus' || preferredKind === 'quilisma' ? preferredKind : 'podatus';
    } else if (p1 < p0) {
      kind = preferredKind === 'cephalicus' ? 'cephalicus' : 'clivis';
    } else {
      kind = 'bistropha';
    }
  } else if (pitches.length === 3) {
    const [p0, p1, p2] = pitches;
    if (p0 === p1 && p1 === p2) {
      kind = 'tristropha';
    } else if (p1 > p0 && p2 < p1) {
      kind = 'torculus';
    } else if (p1 < p0 && p2 > p1) {
      kind = 'porrectus';
    } else if (p0 < p1 && p1 < p2) {
      kind = 'scandicus';
    } else if (p0 > p1 && p1 > p2) {
      kind = 'climacus';
    } else {
      kind = p1 >= p0 ? 'torculus' : 'porrectus';
    }
  } else {
    // 4+ descending notes form a 4-note Climacus; otherwise fall back to Torculus/Scandicus
    const [p0, p1, p2, p3] = pitches;
    if (p0 > p1 && p1 >= p2 && p2 >= p3) {
      kind = 'climacus';
    } else if (p0 < p1 && p1 < p2) {
      kind = 'scandicus';
    } else {
      kind = 'torculus';
    }
  }

  return {
    id: createTokenId(),
    kind,
    pitches: kind === 'bistropha' || kind === 'tristropha' ? [pitches[0]] : pitches.slice(0, 4),
    syllable: '',
    accidental: firstAccidental,
    trailingSpace: 1,
  };
}

/**
 * Determines whether a real-time pause between MIDI note clusters should
 * automatically insert a Gregorian breathing mark or phrase division.
 */
export function detectBreathDivisionForGap(
  gapMs: number,
  config: MidiSequenceConfig = DEFAULT_MIDI_CONFIG
): DivisionType | null {
  if (gapMs >= config.phrasePauseMs) return 'minima';
  if (gapMs >= config.breathPauseMs) return 'virgula';
  return null;
}

/**
 * Splits a hyphenated Latin or English chant phrase into syllable underlay slots
 * (e.g. "Ad te le-va-vi * a-ni-mam" -> ["Ad", "te", "le-", "va-", "vi", "*", "a-", "ni-", "mam"]).
 */
export function parseSyllableUnderlay(text: string): string[] {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const syllables: string[] = [];
  for (const word of words) {
    if (!word.includes('-') || word === '-') {
      syllables.push(word);
      continue;
    }
    const parts = word.split('-').filter(Boolean);
    parts.forEach((part, idx) => {
      syllables.push(idx < parts.length - 1 ? `${part}-` : part);
    });
  }
  return syllables;
}

export interface TokenRhythmicGuide {
  tokenId: string;
  pulses: number;
  hasIctus: boolean;
  groupSize: 2 | 3 | null;
  groupLabel: string;
  pitchSummary: string;
  intervalFromPrev: string;
}

function semitoneIntervalName(semis: number): string {
  if (semis === 0) return 'Unison';
  const dir = semis > 0 ? '+' : '−';
  const abs = Math.abs(semis);
  const names: Record<number, string> = {
    1: 'm2',
    2: 'M2',
    3: 'm3',
    4: 'M3',
    5: 'P4',
    6: 'TT',
    7: 'P5',
    8: 'm6',
    9: 'M6',
    10: 'm7',
    11: 'M7',
    12: 'P8',
  };
  return `${dir}${names[abs] ?? `${abs}st`}`;
}

/**
 * Computes Solesmes rhythmic pulse guides (ictus grouping, beat counts, and
 * melodic interval verification labels) for every token on a ChantLine.
 */
export function computeRhythmicGuides(line: ChantLine): Record<string, TokenRhythmicGuide> {
  const guides: Record<string, TokenRhythmicGuide> = {};
  let pulseCounter = 0;
  let lastMidi: number | null = null;

  for (const token of line.tokens) {
    if (token.kind === 'division') {
      // Divisions reset the Solesmes rhythmic phrase counter
      pulseCounter = 0;
      guides[token.id] = {
        tokenId: token.id,
        pulses: 0,
        hasIctus: false,
        groupSize: null,
        groupLabel:
          token.division === 'finalis'
            ? 'End'
            : token.division === 'maior'
            ? 'Full'
            : token.division === 'minor'
            ? 'Half'
            : 'Breath',
        pitchSummary: '—',
        intervalFromPrev: 'Phrase break',
      };
      continue;
    }

    if (token.pitches.length === 0) {
      guides[token.id] = {
        tokenId: token.id,
        pulses: 0,
        hasIctus: false,
        groupSize: null,
        groupLabel: '',
        pitchSummary: '—',
        intervalFromPrev: '',
      };
      continue;
    }

    const noteCount =
      token.kind === 'bistropha' || token.kind === 'bivirga'
        ? 2
        : token.kind === 'tristropha'
        ? 3
        : token.pitches.length;

    const basePulses = noteCount + (token.mora ? 1 : 0);
    const explicitIctus = Boolean(token.ictus);
    const autoIctus =
      explicitIctus ||
      pulseCounter === 0 ||
      token.mora === true ||
      noteCount >= 2 ||
      pulseCounter % 2 === 0;

    const groupSize: 2 | 3 = noteCount === 3 || (noteCount === 2 && token.mora) ? 3 : 2;

    const firstPos = token.pitches[0];
    const firstMidi = staffPosToMidi(firstPos, line.clef, Boolean(line.bFlatKey), token.accidental);
    const lastPos = token.pitches[token.pitches.length - 1];
    const endMidi = staffPosToMidi(lastPos, line.clef, Boolean(line.bFlatKey));

    const pitchNames = token.pitches.map(
      (p) => getStaffPitchLabel(p, line.clef, Boolean(line.bFlatKey)).pitchName
    );
    const intervalFromPrev =
      lastMidi === null ? 'Opening' : semitoneIntervalName(firstMidi - lastMidi);

    const pulseLabel = token.mora
      ? `${basePulses}♩·`
      : token.episema
      ? `${basePulses}♩—`
      : `${basePulses}♩`;

    guides[token.id] = {
      tokenId: token.id,
      pulses: basePulses,
      hasIctus: autoIctus,
      groupSize,
      groupLabel: pulseLabel,
      pitchSummary: pitchNames.join('→'),
      intervalFromPrev,
    };

    pulseCounter += basePulses;
    lastMidi = endMidi;
  }

  return guides;
}

/**
 * Returns true if a chant token represents a melodic neume that accepts a lyric syllable
 * (excludes divisions/barlines, staff spacers, and standalone liturgical signs).
 */
export function tokenAcceptsSyllable(token: ChantToken): boolean {
  return (
    token.kind !== 'division' &&
    token.kind !== 'spacer' &&
    token.kind !== 'liturgical'
  );
}

export interface SyllableTarget {
  lineIdx: number;
  tokenId: string;
  tokenIndex: number;
  syllable: string;
}

function listSyllableTargets(lines: ChantLine[]): SyllableTarget[] {
  const targets: SyllableTarget[] = [];
  lines.forEach((line, lineIdx) => {
    line.tokens.forEach((tok, tokenIndex) => {
      if (tokenAcceptsSyllable(tok)) {
        targets.push({
          lineIdx,
          tokenId: tok.id,
          tokenIndex,
          syllable: tok.syllable,
        });
      }
    });
  });
  return targets;
}

/**
 * Finds the best initial syllable-accepting token when enabling Auto-Sync Lyrics:
 * prefers the first empty neume on the active line, then any empty neume after it,
 * then falls back to the first neume on the active line (or piece).
 */
export function findFirstAvailableSyllableTarget(
  lines: ChantLine[],
  preferredLineIdx: number
): SyllableTarget | null {
  const all = listSyllableTargets(lines);
  if (all.length === 0) return null;

  const emptyOnPreferred = all.find(
    (t) => t.lineIdx === preferredLineIdx && t.syllable.trim().length === 0
  );
  if (emptyOnPreferred) return emptyOnPreferred;

  const emptyAfterPreferred = all.find(
    (t) => t.lineIdx > preferredLineIdx && t.syllable.trim().length === 0
  );
  if (emptyAfterPreferred) return emptyAfterPreferred;

  const anyEmpty = all.find((t) => t.syllable.trim().length === 0);
  if (anyEmpty) return anyEmpty;

  const firstOnPreferred = all.find((t) => t.lineIdx === preferredLineIdx);
  return firstOnPreferred ?? all[0];
}

/**
 * Steps forward (+1) or backward (-1) across all syllable-accepting chant tokens,
 * automatically skipping divisions/breathing marks, spacers, and liturgical signs,
 * and seamlessly crossing line boundaries.
 */
export function findAdjacentSyllableTarget(
  lines: ChantLine[],
  currentLineIdx: number,
  currentTokenId: string | null,
  direction: 1 | -1 = 1,
  emptyOnly = false
): SyllableTarget | null {
  const all = listSyllableTargets(lines);
  if (all.length === 0) return null;

  const currIdx = currentTokenId
    ? all.findIndex((t) => t.lineIdx === currentLineIdx && t.tokenId === currentTokenId)
    : -1;

  if (currIdx === -1) {
    return direction === 1
      ? findFirstAvailableSyllableTarget(lines, currentLineIdx)
      : all[all.length - 1];
  }

  for (let i = currIdx + direction; i >= 0 && i < all.length; i += direction) {
    if (!emptyOnly || all[i].syllable.trim().length === 0) {
      return all[i];
    }
  }
  return null;
}

/**
 * Parses real-time typing inside the Auto-Sync syllable field:
 * - Trailing spaces commit a complete word/syllable (without trailing space) and advance.
 * - Hyphens commit the syllable WITH its hyphen ("le-") and advance.
 * - Any remaining characters stay in `draft` for live preview on the current token.
 */
export function splitAutoSyncInput(rawValue: string): {
  committed: string[];
  draft: string;
} {
  const committed: string[] = [];
  let buffer = '';

  for (let i = 0; i < rawValue.length; i += 1) {
    const ch = rawValue[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      if (buffer.trim().length > 0) {
        committed.push(buffer.trim());
      }
      buffer = '';
    } else if (ch === '-') {
      if (buffer.trim().length > 0) {
        committed.push(`${buffer.trim()}-`);
      }
      buffer = '';
    } else {
      buffer += ch;
    }
  }

  return { committed, draft: buffer };
}


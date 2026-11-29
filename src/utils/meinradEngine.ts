import type {
  AccidentalType,
  ChantLine,
  ChantPiece,
  ChantToken,
  ClefType,
  DivisionType,
  LiturgicalSignType,
  NeumeKind,
  SpacerSize,
  StaffPos,
} from '../types/chant';

/**
 * Authentic Saint Meinrad (2021-05-09) TTF character mappings.
 * Verified directly against meinrad-2021-05-09.ttf cmap/glyf tables and
 * Saint Meinrad Archabbey documentation.
 */

export const CLEF_CHARS: Record<ClefType, string> = {
  C4: 'B', // U+0042 / U+EA00 — Do on 4th (top) line
  C3: 'V', // U+0056 / U+EA01 — Do on 3rd line
  C2: 'C', // U+0043 / U+EA02 — Do on 2nd line
  C1: '\uEA04', // U+EA04 — Do on 1st (bottom) line
  F3: 'X', // U+0058 / U+EA03 — Fa on 3rd line
  F2: 'Z', // U+005A / U+EA05 — Fa on 2nd line
};

export const CLEF_LABELS: Record<ClefType, { name: string; detail: string; anchorPos: StaffPos; anchorMidi: number }> = {
  C4: { name: 'C4 Clef', detail: 'Do on 4th line', anchorPos: 8, anchorMidi: 60 },
  C3: { name: 'C3 Clef', detail: 'Do on 3rd line', anchorPos: 6, anchorMidi: 60 },
  C2: { name: 'C2 Clef', detail: 'Do on 2nd line', anchorPos: 4, anchorMidi: 60 },
  C1: { name: 'C1 Clef', detail: 'Do on 1st line', anchorPos: 2, anchorMidi: 60 },
  F3: { name: 'F3 Clef', detail: 'Fa on 3rd line', anchorPos: 6, anchorMidi: 53 },
  F2: { name: 'F2 Clef', detail: 'Fa on 2nd line', anchorPos: 4, anchorMidi: 53 },
};

export const SPACER_CHARS: Record<SpacerSize, string> = {
  '3': 'c', // w=252
  '1': 'v', // w=84
  '3/8': 'z', // w=31
  '1/4': 'b', // w=21
  '1/8': 'x', // w=10
};

export const DIVISION_CHARS: Record<DivisionType, string> = {
  minima: '[', // Quarter bar / incise (top line)
  minor: '{', // Half bar / median (middle two spaces)
  maior: ']', // Full bar (all four lines)
  finalis: '}', // Double bar
  virgula: '\\', // Breath mark above top line
  comma: '\uEBF5', // Breath comma on staff
};

export const LITURGICAL_CHARS: Record<LiturgicalSignType, string> = {
  versicle: '\uEBF0', // ℣
  response: '\uEBF1', // ℟
  cross: '\uEBF2', // ✠
};

// Ledger lines (zero-width overlays on staff)
export const LEDGER_ABOVE = '\uEA15';
export const LEDGER_BELOW = '\uEA16';

// Standard ASCII pitch-indexed rows (positions 0..10 = hex 0..A, plus PUA fallback for 11 = hex B)
const PUNCTUM_MAP: readonly string[] = [
  '=', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', '\uEA3B',
];

// Bottom of podatus (zero-width overlays; positions 0..10 exist in meinrad-2021-05-09.ttf;
// a podatus lower note is always <= 10 because the upper note must be strictly higher <= 11)
const BOTTOM_MAP: readonly string[] = [
  '+', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ':',
];

// Top of podatus (uppercase Q-P corresponds to positions 1..10; 0 & 11 via PUA EA5)
const TOP_MAP: readonly string[] = [
  '\uEA50', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '\uEA5B',
];

// Left virga / clivis upper note (lowercase q-p corresponds to positions 1..10; 0 & 11 via PUA EA6)
const CLIVIS_LEFT_MAP: readonly string[] = [
  '\uEA60', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '\uEA6B',
];

// Virga (right stem, digits 1-0 correspond to positions 1..10; 11 = U+EA7B;
// note: U+EA70 does NOT exist in meinrad-2021-05-09.ttf, so pos 0 uses valid left-virga U+EA60)
const VIRGA_MAP: readonly string[] = [
  '\uEA60', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '\uEA7B',
];

// Rhombus / Punctum inclinatum (shifted digits !-) correspond to positions 1..10; 0 & 11 via PUA EA8)
const RHOMBUS_MAP: readonly string[] = [
  '\uEA80', '!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '\uEA8B',
];

// Punctum mora dots (zero-width; U+EC30..U+EC3A exist in TTF; pos 11 clamps to highest dot U+EC3A)
const DOT_BY_PITCH: readonly string[] = [
  'n', // pos 0 (below ledger line) -> U+EC30
  'N', // pos 1 (space below L1) -> U+EC31
  'm', // pos 2 (L1) -> U+EC32
  'M', // pos 3 (space 1) -> U+EC33
  ',', // pos 4 (L2) -> U+EC34
  '<', // pos 5 (space 2) -> U+EC35
  '.', // pos 6 (L3) -> U+EC36
  '>', // pos 7 (space 3) -> U+EC37
  '/', // pos 8 (L4) -> U+EC38
  '?', // pos 9 (space above L4) -> U+EC39
  '~', // pos 10 (upper ledger) -> U+EC3A
  '\uEC3A', // pos 11 (clamped to highest valid dot in font)
];

export function clampPos(n: number): StaffPos {
  return Math.max(0, Math.min(11, Math.round(n))) as StaffPos;
}

export function pua(prefixHex: number, pos: number): string {
  const clamped = Math.max(0, Math.min(15, Math.round(pos)));
  return String.fromCharCode((prefixHex << 4) | clamped);
}

export function accidentalChar(acc: AccidentalType, pos: StaffPos): string {
  // Verified against meinrad-2021-05-09.ttf cmap:
  // Flat (0xEC0x) exists for 0..9; Natural (0xEC1x) and Sharp (0xEC2x) exist for 0..10.
  if (acc === 'flat') return pua(0xEC0, Math.min(pos, 9));
  if (acc === 'natural') return pua(0xEC1, Math.min(pos, 10));
  return pua(0xEC2, Math.min(pos, 10));
}

export function episemaChar(pos: StaffPos, wide = false): string {
  // Verified against TTF: 0xEC50..0xEC5B and 0xEC60..0xEC6B exist (0..11)
  const idx = Math.max(0, Math.min(pos + 1, 11));
  return wide ? pua(0xEC6, idx) : pua(0xEC5, idx);
}

export function ictusChar(pos: StaffPos): string {
  // Verified against TTF: 0xEC40..0xEC4B exist (0..11)
  return pua(0xEC4, Math.max(0, Math.min(pos, 11)));
}

export function dotChar(pos: StaffPos): string {
  return DOT_BY_PITCH[clampPos(pos)] ?? '\uEC34';
}

export function ledgerForPos(pos: StaffPos): string {
  if (pos === 0) return LEDGER_BELOW;
  if (pos >= 10) return LEDGER_ABOVE;
  return '';
}

/**
 * Generates boundary-safe default pitch arrays for 1-Click Shape entry across all 12 staff positions (0..11).
 * Guarantees valid melodic intervals even on the lowest (pos 0) and highest (pos 11) staff positions.
 */
export function buildDefaultShapePitches(kind: NeumeKind, anchor: StaffPos): StaffPos[] {
  const a = clampPos(anchor);
  switch (kind) {
    case 'podatus':
    case 'epiphonus':
    case 'quilisma': {
      const low = a >= 11 ? (10 as StaffPos) : a;
      return [low, clampPos(low + 1)];
    }
    case 'clivis':
    case 'cephalicus': {
      const high = a <= 0 ? (1 as StaffPos) : a;
      return [high, clampPos(high - 1)];
    }
    case 'torculus': {
      const base = a >= 11 ? (10 as StaffPos) : a;
      return [base, clampPos(base + 1), base];
    }
    case 'porrectus': {
      const top = a <= 0 ? (1 as StaffPos) : a;
      return [top, clampPos(top - 1), top];
    }
    case 'climacus': {
      const top = Math.max(2, a) as StaffPos;
      return [top, clampPos(top - 1), clampPos(top - 2)];
    }
    case 'scandicus': {
      const bot = Math.min(9, a) as StaffPos;
      return [bot, clampPos(bot + 1), clampPos(bot + 2)];
    }
    default:
      return [a];
  }
}

/**
 * Resolves user-entered multi-pitch inputs (either played simultaneously as a chord
 * or entered sequentially) into the exact Solesmes neume and pitch contour.
 * Always honors the user's explicitly selected multi-pitch neume (Podatus, Clivis,
 * Epiphonus, Cephalicus, Quilisma, Porrectus, Torculus, Scandicus, Climacus) across
 * ANY interval on the 12-step staff, without hijacking or splitting into multiple neumes.
 */
export function normalizeMultiPitchNeume(
  requestedKind: NeumeKind,
  rawPitches: StaffPos[],
  options?: { isChord?: boolean }
): { kind: NeumeKind; pitches: StaffPos[] } {
  const pitches = rawPitches.map(clampPos);
  const isChord = Boolean(options?.isChord);
  if (pitches.length === 0) return { kind: 'punctum', pitches: [5] };
  if (pitches.length === 1) return { kind: requestedKind, pitches };

  if (pitches.length === 2) {
    const [a, b] = pitches;
    if (a === b) {
      if (requestedKind === 'bivirga') return { kind: 'bivirga', pitches: [a] };
      return { kind: 'bistropha', pitches: [a] };
    }

    const low = Math.min(a, b) as StaffPos;
    const high = Math.max(a, b) as StaffPos;

    // Ascending 2-note neumes: combine ANY two distinct pitches ascending [low, high]
    // whether played simultaneously as a chord or entered sequentially in either order.
    if (
      requestedKind === 'podatus' ||
      requestedKind === 'epiphonus' ||
      requestedKind === 'quilisma'
    ) {
      return { kind: requestedKind, pitches: [low, high] };
    }

    // Descending 2-note neumes: combine ANY two distinct pitches descending [high, low]
    // whether played simultaneously as a chord or entered sequentially in either order.
    if (requestedKind === 'clivis' || requestedKind === 'cephalicus') {
      return { kind: requestedKind, pitches: [high, low] };
    }

    // Generic fallback when no specific 2-note neume was selected
    if (isChord) return { kind: 'podatus', pitches: [low, high] };
    return a < b ? { kind: 'podatus', pitches: [a, b] } : { kind: 'clivis', pitches: [a, b] };
  }

  // 3+ pitches: honor explicitly selected 3-note neume across arbitrary wide intervals
  const [a, b, c] = pitches;
  const sortedAsc = [a, b, c].sort((x, y) => x - y) as [StaffPos, StaffPos, StaffPos];
  const [low, mid, high] = sortedAsc;

  if (a === b && b === c) {
    return { kind: 'tristropha', pitches: [a] };
  }

  if (requestedKind === 'porrectus') {
    // High -> Low -> High (including wide start drop > 1 step + adjacent or wide final rise)
    if (!isChord && a > b && b < c) {
      return { kind: 'porrectus', pitches: [a, b, c] };
    }
    if (low < high) {
      // Simultaneous 3-note chord (e.g. {F3, G3, B3}) -> [B3, F3, G3] (high start, low dip, middle end)
      const endPitch = mid > low ? mid : high;
      return { kind: 'porrectus', pitches: [high, low, endPitch] };
    }
    return { kind: 'porrectus', pitches: [a, b, c] };
  }

  if (requestedKind === 'torculus') {
    // Low -> High -> Low
    if (!isChord && a < b && b > c) {
      return { kind: 'torculus', pitches: [a, b, c] };
    }
    if (low < high) {
      const endPitch = mid < high ? mid : low;
      return { kind: 'torculus', pitches: [low, high, endPitch] };
    }
    return { kind: 'torculus', pitches: [a, b, c] };
  }

  if (requestedKind === 'scandicus') {
    if (!isChord && a < b && b < c) {
      return { kind: 'scandicus', pitches: [a, b, c] };
    }
    if (low < mid && mid < high) {
      return { kind: 'scandicus', pitches: [low, mid, high] };
    }
    // Deduplicate if 2 pitches collided while still honoring ascending shape
    const n1 = Math.min(low, 9) as StaffPos;
    const n2 = Math.min(Math.max(n1 + 1, mid), 10) as StaffPos;
    const n3 = clampPos(Math.max(n2 + 1, high));
    return { kind: 'scandicus', pitches: [n1, n2, n3] };
  }

  if (requestedKind === 'climacus') {
    if (!isChord && a > b && b > c) {
      return { kind: 'climacus', pitches: pitches.slice(0, 4) };
    }
    if (high > mid && mid > low) {
      return { kind: 'climacus', pitches: [high, mid, low] };
    }
    const n1 = Math.max(high, 2) as StaffPos;
    const n2 = Math.max(Math.min(n1 - 1, mid), 1) as StaffPos;
    const n3 = clampPos(Math.min(n2 - 1, low));
    return { kind: 'climacus', pitches: [n1, n2, n3] };
  }

  // Generic contour fallback when requestedKind is not a specific 3-note neume
  if (a < b && b > c) return { kind: 'torculus', pitches: [a, b, c] };
  if (a > b && b < c) return { kind: 'porrectus', pitches: [a, b, c] };
  if (a < b && b < c) return { kind: 'scandicus', pitches: [a, b, c] };
  if (a > b && b > c) return { kind: 'climacus', pitches: pitches.slice(0, 4) };
  return { kind: requestedKind, pitches };
}

/**
 * Preserves a token's wide intervals when switching its neume type in-place
 * (e.g. Podatus [D3, A3] <-> Epiphonus [D3, A3] <-> Clivis [A3, D3] <-> Cephalicus [A3, D3]).
 */
export function adaptPitchesForNeumeKind(
  currentPitches: StaffPos[],
  targetKind: NeumeKind
): StaffPos[] {
  const safe = currentPitches.length > 0 ? currentPitches.map(clampPos) : [5 as StaffPos];
  const anchor = safe[0];

  switch (targetKind) {
    case 'podatus':
    case 'epiphonus':
    case 'quilisma': {
      if (safe.length >= 2) {
        const low = Math.min(safe[0], safe[1]) as StaffPos;
        const high = Math.max(safe[0], safe[1]) as StaffPos;
        if (low < high) return [low, high];
      }
      return buildDefaultShapePitches(targetKind, anchor);
    }
    case 'clivis':
    case 'cephalicus': {
      if (safe.length >= 2) {
        const low = Math.min(safe[0], safe[1]) as StaffPos;
        const high = Math.max(safe[0], safe[1]) as StaffPos;
        if (low < high) return [high, low];
      }
      return buildDefaultShapePitches(targetKind, anchor);
    }
    case 'porrectus': {
      if (safe.length >= 3) {
        return normalizeMultiPitchNeume('porrectus', safe.slice(0, 3)).pitches;
      }
      if (safe.length === 2) {
        const low = Math.min(safe[0], safe[1]) as StaffPos;
        const high = Math.max(safe[0], safe[1]) as StaffPos;
        if (low < high) {
          // Preserve wide drop from high to low, rising 1 step to final pitch
          return [high, low, clampPos(low + 1)];
        }
      }
      return buildDefaultShapePitches(targetKind, anchor);
    }
    case 'torculus': {
      if (safe.length >= 3) {
        return normalizeMultiPitchNeume('torculus', safe.slice(0, 3)).pitches;
      }
      if (safe.length === 2) {
        const low = Math.min(safe[0], safe[1]) as StaffPos;
        const high = Math.max(safe[0], safe[1]) as StaffPos;
        if (low < high) {
          return [low, high, clampPos(high - 1)];
        }
      }
      return buildDefaultShapePitches(targetKind, anchor);
    }
    case 'scandicus':
    case 'climacus': {
      if (safe.length >= 3) {
        return normalizeMultiPitchNeume(targetKind, safe.slice(0, 3)).pitches;
      }
      return buildDefaultShapePitches(targetKind, anchor);
    }
    default:
      return [anchor];
  }
}

function encodeSpacing(units: number | undefined): string {
  if (!units || units <= 0) return '';
  // Allow fractional steps in quarters (0.25 = 'b', 1 = 'v', 3 = 'c')
  let remainingQuarters = Math.round(units * 4);
  let out = '';
  while (remainingQuarters >= 12) {
    out += 'c';
    remainingQuarters -= 12;
  }
  while (remainingQuarters >= 4) {
    out += 'v';
    remainingQuarters -= 4;
  }
  while (remainingQuarters >= 1) {
    out += 'b';
    remainingQuarters -= 1;
  }
  return out;
}

/**
 * Builds continuous vertical connecting bars (U+EC9x, 1-step segments at x=-5)
 * spanning every intermediate pitch strictly between `fromPos` and `toPos`.
 */
function buildConnectingBars(lowPos: StaffPos, highPos: StaffPos): string {
  let bars = '';
  for (let step = lowPos + 1; step < highPos; step++) {
    bars += pua(0xEC9, Math.min(step, 11));
  }
  return bars;
}

/**
 * Encodes a single high-level ChantToken into its exact Saint Meinrad TTF string.
 * Handles sidebars, ledger lines, mora dots, episema, ictus, Romanian letters, and spacing
 * across all 12 staff positions (0..11) and all intervals without ever emitting missing glyphs.
 */
export function encodeTokenToMeinrad(token: ChantToken): string {
  const trail = encodeSpacing(token.trailingSpace ?? 1);

  if (token.kind === 'raw') {
    return (token.rawChars ?? '') + encodeSpacing(token.trailingSpace ?? 0);
  }
  if (token.kind === 'spacer') {
    return SPACER_CHARS[token.spacer ?? '1'];
  }
  if (token.kind === 'clef') {
    return CLEF_CHARS[token.clef ?? 'C4'] + trail;
  }
  if (token.kind === 'division') {
    const divChar = DIVISION_CHARS[token.division ?? 'minima'];
    const lead = token.division === 'finalis' ? 'v' : '';
    return lead + divChar + trail;
  }
  if (token.kind === 'liturgical') {
    return LITURGICAL_CHARS[token.liturgical ?? 'versicle'] + (token.trailingSpace ? trail : '');
  }
  if (token.kind === 'accidental') {
    const p = clampPos(token.pitches[0] ?? 7);
    return accidentalChar(token.accidental ?? 'flat', p) + encodeSpacing(token.trailingSpace ?? 0.25);
  }
  if (token.kind === 'custos') {
    const p = clampPos(token.pitches[0] ?? 5);
    return pua(0xEAA, Math.min(p, 11)) + encodeSpacing(token.trailingSpace ?? 0);
  }

  const pitches = token.pitches.length > 0 ? token.pitches.map(clampPos) : [5 as StaffPos];
  const p0 = pitches[0];
  const p1 = pitches[1] ?? clampPos(p0 + 1);
  const p2 = pitches[2] ?? clampPos(p0);

  let prefix = '';
  if (token.accidental) {
    prefix += accidentalChar(token.accidental, p0) + 'b';
  }
  if (token.romanian === 'tenete') {
    // Verified against TTF: 0xECA0..0xECAA exist (0..10)
    prefix += pua(0xECA, Math.min(Math.max(...pitches) + 1, 10));
  } else if (token.romanian === 'celeriter') {
    // Verified against TTF: 0xECB0..0xECB6 exist (0..6)
    prefix += pua(0xECB, Math.min(Math.max(...pitches) + 1, 6));
  }

  // Zero-width markings attached before main glyph
  const maxPitch = Math.max(...pitches) as StaffPos;
  const minPitch = Math.min(...pitches) as StaffPos;
  const isWideNeume = pitches.length >= 3 || token.kind === 'porrectus' || token.kind === 'torculus';

  if (token.episema) {
    prefix += episemaChar(maxPitch, isWideNeume);
  }
  if (token.ictus) {
    prefix += ictusChar(minPitch);
  }

  let body = '';

  switch (token.kind) {
    case 'punctum': {
      body = ledgerForPos(p0) + PUNCTUM_MAP[p0];
      break;
    }
    case 'virga': {
      body = ledgerForPos(p0) + VIRGA_MAP[p0];
      break;
    }
    case 'rhombus': {
      body = ledgerForPos(p0) + RHOMBUS_MAP[p0];
      break;
    }
    case 'quilisma': {
      // Quilisma (U+EA90..U+EA9A, zero-width overlay spanning x=-2..88) sits on 'v' (aw=84)
      // so a rising resolution punctum sits cleanly adjacent without colliding.
      const qPos = Math.min(p0, 10) as StaffPos;
      if (token.pitches.length >= 2) {
        const target = p1 > qPos ? p1 : clampPos(qPos + 1);
        const interval = target - qPos;
        const sidebar = interval >= 3 ? buildConnectingBars(qPos, target) : '';
        body =
          ledgerForPos(qPos) +
          pua(0xEA9, qPos) +
          'v' +
          sidebar +
          ledgerForPos(target) +
          PUNCTUM_MAP[target];
      } else {
        body = ledgerForPos(qPos) + pua(0xEA9, qPos) + 'v';
      }
      break;
    }
    case 'oriscus': {
      // Verified against TTF: 0xEB80..0xEB8A exist (0..10)
      const oPos = Math.min(p0, 10) as StaffPos;
      body = ledgerForPos(oPos) + pua(0xEB8, oPos);
      break;
    }
    case 'apostropha': {
      // Verified against TTF: 0xEB90..0xEB9A exist (0..10)
      const aPos = Math.min(p0, 10) as StaffPos;
      body = ledgerForPos(aPos) + pua(0xEB9, aPos);
      break;
    }
    case 'reciting': {
      // Verified against TTF: 0xEAB0..0xEABA exist (0..10)
      const rPos = Math.min(p0, 10) as StaffPos;
      body = ledgerForPos(rPos) + pua(0xEAB, rPos);
      break;
    }
    case 'podatus': {
      let low = Math.min(p0, p1) as StaffPos;
      let high = Math.max(p0, p1) as StaffPos;
      if (low === high) {
        low = high > 0 ? ((high - 1) as StaffPos) : (0 as StaffPos);
        high = clampPos(low + 1);
      }
      if (low > 10) low = 10 as StaffPos;
      const interval = high - low;
      // Bottom note (zero-width) + Top note + connecting sidebar for intervals >= 3 steps (4th or wider)
      const sidebar = interval >= 3 ? buildConnectingBars(low, high) : '';
      body =
        ledgerForPos(low) +
        ledgerForPos(high) +
        BOTTOM_MAP[low] +
        TOP_MAP[high] +
        sidebar;
      break;
    }
    case 'clivis': {
      let high = Math.max(p0, p1) as StaffPos;
      let low = Math.min(p0, p1) as StaffPos;
      if (high === low) {
        high = low < 11 ? ((low + 1) as StaffPos) : (11 as StaffPos);
        low = clampPos(high - 1);
      }
      const interval = high - low;
      // Left virga on upper pitch + connecting sidebar (U+EC7x for 3rd, U+EC9x segments for 4th+) + lower punctum
      let sidebar = '';
      if (interval === 2) {
        sidebar = pua(0xEC7, Math.min(high, 11));
      } else if (interval >= 3) {
        sidebar = buildConnectingBars(low, high);
      }
      body =
        ledgerForPos(high) +
        CLIVIS_LEFT_MAP[high] +
        sidebar +
        ledgerForPos(low) +
        PUNCTUM_MAP[low];
      break;
    }
    case 'epiphonus': {
      // Podatus liquescent: U+EB5x (0..10, zero-width) + top diminished U+EB4x (1..11, aw=84)
      // Over-types vertical right-edge connecting bars (U+EC9x) for ANY interval >= 3rd (2+ steps).
      let low = Math.min(p0, p1) as StaffPos;
      let high = Math.max(p0, p1) as StaffPos;
      if (low === high) {
        low = high > 0 ? ((high - 1) as StaffPos) : (0 as StaffPos);
        high = clampPos(low + 1);
      }
      if (low > 10) low = 10 as StaffPos;
      high = Math.max(1, Math.min(high, 11)) as StaffPos;
      const sidebar = high - low >= 2 ? buildConnectingBars(low, high) : '';
      body =
        ledgerForPos(low) +
        ledgerForPos(high) +
        pua(0xEB5, low) +
        pua(0xEB4, high) +
        sidebar;
      break;
    }
    case 'cephalicus': {
      // Clivis liquescent: U+EB6x (0..11, zero-width) + diminished lower curve U+EB7x (0..10, zero-width) + staff 'v'
      // Over-types vertical right-edge connecting bars (U+EC9x after 'v', landing at x=79..88)
      // so Cephalicus seamlessly connects ANY two pitches (3rd, 4th, 5th, 6th, 7th, octave+).
      let high = Math.max(p0, p1) as StaffPos;
      let low = Math.min(p0, p1) as StaffPos;
      if (high === low) {
        high = low < 11 ? ((low + 1) as StaffPos) : (11 as StaffPos);
        low = clampPos(high - 1);
      }
      low = Math.min(low, 10) as StaffPos;
      const sidebar = high - low >= 2 ? buildConnectingBars(low, high) : '';
      body =
        ledgerForPos(high) +
        ledgerForPos(low) +
        pua(0xEB6, high) +
        pua(0xEB7, low) +
        'v' +
        sidebar;
      break;
    }
    case 'bistropha': {
      const aPos = Math.min(p0, 10) as StaffPos;
      const a = pua(0xEB9, aPos);
      body = ledgerForPos(aPos) + a + 'b' + a;
      break;
    }
    case 'tristropha': {
      const aPos = Math.min(p0, 10) as StaffPos;
      const a = pua(0xEB9, aPos);
      body = ledgerForPos(aPos) + a + 'b' + a + 'b' + a;
      break;
    }
    case 'bivirga': {
      const v = VIRGA_MAP[p0];
      body = ledgerForPos(p0) + v + 'z' + v;
      break;
    }
    case 'torculus': {
      // Low - High - Low: punctum + optional rise bar + clivis-left + optional drop bar + punctum
      const start = Math.min(p0, 10) as StaffPos;
      const peak = clampPos(Math.max(p1, start + 1));
      const end = (p2 < peak ? p2 : clampPos(peak - 1)) as StaffPos;
      const rise = peak - start;
      const drop = peak - end;
      const riseBar = rise >= 3 ? buildConnectingBars(start, peak) : '';
      let dropBar = '';
      if (drop === 2) {
        dropBar = pua(0xEC7, Math.min(peak, 11));
      } else if (drop >= 3) {
        dropBar = buildConnectingBars(end, peak);
      }
      body =
        ledgerForPos(start) +
        PUNCTUM_MAP[start] +
        riseBar +
        ledgerForPos(peak) +
        CLIVIS_LEFT_MAP[peak] +
        dropBar +
        ledgerForPos(end) +
        PUNCTUM_MAP[end];
      break;
    }
    case 'porrectus': {
      // High - Low - High: authentic porrectus stroke (drop 1..3, start 1..10)
      // or exact composite High-Low-High for drops >= 4 or start === 11.
      const start = Math.max(1, p0) as StaffPos;
      const dip = clampPos(Math.min(p1, start - 1));
      const end = clampPos(Math.max(p2, dip + 1));
      const drop = start - dip;
      const rise = end - dip;

      if (drop <= 3 && start <= 10) {
        const isStraight = token.porrectusStyle === 'straight' || rise >= 2;
        // 2nd (drop 1): EAD (curved) / EAE (straight) — valid 0..10
        // 3rd (drop 2): EAF (curved) / EB0 (straight) — valid 1..10
        // 4th (drop 3): EB1 (curved) / EB2 (straight) — valid 2..10
        let block = 0xEAD;
        if (drop === 1) block = isStraight ? 0xEAE : 0xEAD;
        else if (drop === 2) block = isStraight ? 0xEB0 : 0xEAF;
        else block = isStraight ? 0xEB2 : 0xEB1;

        const leftBar = pua(0xEC7, start);
        const porrPos = Math.max(drop - 1, Math.min(10, start));
        const finalTop = rise >= 2 ? pua(0xEB3, Math.max(1, Math.min(end, 11))) : TOP_MAP[end];
        const riseBar = rise >= 3 ? buildConnectingBars(dip, end) : '';
        body =
          ledgerForPos(start) +
          ledgerForPos(dip) +
          leftBar +
          pua(block, porrPos) +
          ledgerForPos(end) +
          finalTop +
          riseBar;
      } else {
        // Wide porrectus (5th+ drop or top-space start=11): exact composite clivis-to-podatus
        const dropBar = buildConnectingBars(dip, start);
        const riseBar = rise >= 3 ? buildConnectingBars(dip, end) : '';
        body =
          ledgerForPos(start) +
          CLIVIS_LEFT_MAP[start] +
          dropBar +
          ledgerForPos(dip) +
          ledgerForPos(end) +
          BOTTOM_MAP[Math.min(dip, 10)] +
          TOP_MAP[end] +
          riseBar;
      }
      break;
    }
    case 'climacus': {
      // Virga followed by 2 or 3 descending puncta inclinata (rhombi)
      const start = p0;
      const second = clampPos(p1 < start ? p1 : Math.max(0, start - 1));
      const third = clampPos(p2 < second ? p2 : Math.max(0, second - 1));
      body =
        ledgerForPos(start) +
        VIRGA_MAP[start] +
        'z' +
        ledgerForPos(second) +
        RHOMBUS_MAP[second] +
        'b' +
        ledgerForPos(third) +
        RHOMBUS_MAP[third];
      if (pitches.length >= 4) {
        const fourth = clampPos(pitches[3]);
        body += 'b' + ledgerForPos(fourth) + RHOMBUS_MAP[fourth];
      }
      break;
    }
    case 'scandicus': {
      // Ascending 3 notes: punctum + podatus (boundary-safe across 0..11)
      const n1 = Math.min(p0, 9) as StaffPos;
      const n2 = Math.min(Math.max(n1 + 1, p1), 10) as StaffPos;
      const n3 = clampPos(Math.max(n2 + 1, p2));
      const interval = n3 - n2;
      const sidebar = interval >= 3 ? buildConnectingBars(n2, n3) : '';
      body =
        ledgerForPos(n1) +
        PUNCTUM_MAP[n1] +
        'b' +
        ledgerForPos(n2) +
        ledgerForPos(n3) +
        BOTTOM_MAP[n2] +
        TOP_MAP[n3] +
        sidebar;
      break;
    }
    default: {
      body = ledgerForPos(p0) + PUNCTUM_MAP[p0];
    }
  }

  let suffix = '';
  if (token.mora) {
    const lastPitch = pitches[pitches.length - 1];
    suffix += dotChar(lastPitch);
    if (token.moraCount === 2 && pitches.length >= 2) {
      suffix += dotChar(pitches[pitches.length - 2]);
    }
  }

  return prefix + body + suffix + trail;
}

/**
 * Encodes an entire ChantLine including clef, optional B-flat signature,
 * all neumes/tokens, and optional automatic Custos at the end of the staff.
 */
export function encodeLineToMeinrad(line: ChantLine, nextLineFirstPitch?: StaffPos): string {
  let out = CLEF_CHARS[line.clef] + 'v';
  if (line.bFlatKey) {
    const bPos = getBFlatStaffPos(line.clef);
    if (bPos !== null) {
      out += accidentalChar('flat', bPos) + 'v';
    }
  } else {
    out += 'v';
  }

  for (const token of line.tokens) {
    out += encodeTokenToMeinrad(token);
  }

  if (line.showCustos && nextLineFirstPitch !== undefined) {
    out += 'v' + pua(0xEAA, Math.min(nextLineFirstPitch, 10));
  }

  return out;
}

export function getFirstPitchOfLine(line: ChantLine): StaffPos | undefined {
  for (const t of line.tokens) {
    if (t.pitches.length > 0 && t.kind !== 'accidental' && t.kind !== 'custos') {
      return t.pitches[0];
    }
  }
  return undefined;
}

/**
 * Encodes an entire ChantPiece as plain Meinrad lines (with optional lyric lines underneath)
 * suitable for copying and pasting straight into Microsoft Word or LibreOffice.
 */
export function encodePieceToPlainText(piece: ChantPiece, includeLyrics = true): string {
  return piece.lines
    .map((line, idx) => {
      const nextPitch = idx < piece.lines.length - 1 ? getFirstPitchOfLine(piece.lines[idx + 1]) : undefined;
      const music = encodeLineToMeinrad(line, nextPitch);
      if (!includeLyrics) return music;
      const lyrics = line.tokens
        .map((t) => t.syllable.trim())
        .filter(Boolean)
        .join(' ');
      return lyrics ? `${music}\n${lyrics}` : music;
    })
    .join('\n\n');
}

// --- Diatonic Pitch & MIDI Conversion Math ---

const DIATONIC_OFFSETS = [0, 2, 4, 5, 7, 9, 11]; // C, D, E, F, G, A, B
const NOTE_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SOLFEGE_NAMES = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti'];

function getClefAnchorDiatonicIndex(clef: ClefType): { anchorPos: StaffPos; anchorDiatonic: number } {
  // Diatonic index 0 = C4 (MIDI 60). F3 = -4 (MIDI 53).
  switch (clef) {
    case 'C4': return { anchorPos: 8, anchorDiatonic: 0 }; // C4 on pos 8
    case 'C3': return { anchorPos: 6, anchorDiatonic: 0 }; // C4 on pos 6
    case 'C2': return { anchorPos: 4, anchorDiatonic: 0 }; // C4 on pos 4
    case 'C1': return { anchorPos: 2, anchorDiatonic: 0 }; // C4 on pos 2
    case 'F3': return { anchorPos: 6, anchorDiatonic: -4 }; // F3 on pos 6
    case 'F2': return { anchorPos: 4, anchorDiatonic: -4 }; // F3 on pos 4
  }
}

export function getBFlatStaffPos(clef: ClefType): StaffPos | null {
  const { anchorPos, anchorDiatonic } = getClefAnchorDiatonicIndex(clef);
  // Find staff position in [1..9] whose note letter is B (diatonic mod 7 === 6)
  for (let p = 2; p <= 9; p++) {
    const d = anchorDiatonic + (p - anchorPos);
    const letterIdx = ((d % 7) + 7) % 7;
    if (letterIdx === 6) return p as StaffPos;
  }
  return null;
}

export function staffPosToMidi(pos: StaffPos, clef: ClefType, bFlat = false, accidental?: AccidentalType): number {
  const { anchorPos, anchorDiatonic } = getClefAnchorDiatonicIndex(clef);
  const d = anchorDiatonic + (pos - anchorPos);
  const octaveOffset = Math.floor(d / 7);
  const letterIdx = ((d % 7) + 7) % 7;
  let midi = 60 + octaveOffset * 12 + DIATONIC_OFFSETS[letterIdx];

  if (accidental === 'flat') {
    midi -= 1;
  } else if (accidental === 'sharp') {
    midi += 1;
  } else if (accidental !== 'natural' && bFlat && letterIdx === 6) {
    midi -= 1;
  }
  return midi;
}

export function getStaffPitchLabel(
  pos: StaffPos,
  clef: ClefType,
  bFlat = false
): { pitchName: string; solfege: string; isLine: boolean; isFlatByKey: boolean } {
  const { anchorPos, anchorDiatonic } = getClefAnchorDiatonicIndex(clef);
  const d = anchorDiatonic + (pos - anchorPos);
  const octave = 4 + Math.floor(d / 7);
  const letterIdx = ((d % 7) + 7) % 7;
  const isFlatByKey = bFlat && letterIdx === 6;
  const pitchName = `${NOTE_NAMES[letterIdx]}${isFlatByKey ? '♭' : ''}${octave}`;
  const solfege = isFlatByKey ? 'Te' : SOLFEGE_NAMES[letterIdx];
  const isLine = pos % 2 === 0; // 0 (ledger), 2 (L1), 4 (L2), 6 (L3), 8 (L4), 10 (ledger)
  return { pitchName, solfege, isLine, isFlatByKey };
}

/**
 * Maps an incoming MIDI note number (e.g., from a USB/Bluetooth MIDI keyboard)
 * to the nearest Saint Meinrad staff position (0..11) for the active clef,
 * automatically detecting B-flat / F-sharp / C-sharp accidentals.
 */
export function midiToStaffPos(
  midiNote: number,
  clef: ClefType,
  transposeSemitones = 0
): { pos: StaffPos; accidental?: AccidentalType; pitchName: string; solfege: string } {
  const adjusted = midiNote + transposeSemitones;
  const { anchorPos, anchorDiatonic } = getClefAnchorDiatonicIndex(clef);

  // Semitone within octave relative to C
  const semisFromC4 = adjusted - 60;
  const octaveOffset = Math.floor(semisFromC4 / 12);
  const pc = ((semisFromC4 % 12) + 12) % 12;

  // Map chromatic pitch class to diatonic degree + accidental (favoring Gregorian B-flat!)
  const chromaticMap: Record<number, { deg: number; acc?: AccidentalType }> = {
    0: { deg: 0 }, // C
    1: { deg: 0, acc: 'sharp' }, // C#
    2: { deg: 1 }, // D
    3: { deg: 2, acc: 'flat' }, // Eb
    4: { deg: 2 }, // E
    5: { deg: 3 }, // F
    6: { deg: 3, acc: 'sharp' }, // F#
    7: { deg: 4 }, // G
    8: { deg: 5, acc: 'flat' }, // Ab
    9: { deg: 5 }, // A
    10: { deg: 6, acc: 'flat' }, // Bb (standard chant te)
    11: { deg: 6 }, // B natural
  };

  const { deg, acc } = chromaticMap[pc];
  const targetDiatonic = octaveOffset * 7 + deg;
  const rawPos = anchorPos + (targetDiatonic - anchorDiatonic);
  const pos = clampPos(rawPos);
  const info = getStaffPitchLabel(pos, clef, acc === 'flat' && deg === 6);

  return {
    pos,
    accidental: acc,
    pitchName: info.pitchName,
    solfege: info.solfege,
  };
}

export function formatCodepoints(str: string): string {
  return Array.from(str)
    .map((ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)
    .join(' ');
}

export function getNeumeDisplayName(kind: NeumeKind): string {
  const labels: Record<NeumeKind, string> = {
    punctum: 'Punctum',
    virga: 'Virga',
    rhombus: 'Punctum Inclinatum',
    quilisma: 'Quilisma',
    oriscus: 'Oriscus',
    apostropha: 'Apostropha',
    reciting: 'Reciting Tone',
    podatus: 'Podatus (Pes)',
    clivis: 'Clivis',
    epiphonus: 'Epiphonus (Liquescent)',
    cephalicus: 'Cephalicus (Liquescent)',
    bistropha: 'Bistropha',
    bivirga: 'Bivirga',
    torculus: 'Torculus',
    porrectus: 'Porrectus',
    climacus: 'Climacus',
    scandicus: 'Scandicus',
    tristropha: 'Tristropha',
    division: 'Division / Breath',
    clef: 'Clef Change',
    accidental: 'Accidental',
    custos: 'Custos',
    spacer: 'Staff Spacer',
    liturgical: 'Liturgical Sign',
    raw: 'Raw Meinrad',
  };
  return labels[kind];
}

export function createTokenId(): string {
  return `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createLineId(): string {
  return `line_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

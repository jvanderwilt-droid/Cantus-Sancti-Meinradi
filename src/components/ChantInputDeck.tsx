import { useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Delete,
  Keyboard,
  Trash2,
} from 'lucide-react';
import type {
  AccidentalType,
  ChantLine,
  ChantToken,
  DivisionType,
  LiturgicalSignType,
  NeumeKind,
  SpacerSize,
  StaffPos,
} from '../types/chant';
import {
  adaptPitchesForNeumeKind,
  clampPos,
  encodeTokenToMeinrad,
  formatCodepoints,
  getNeumeDisplayName,
  getStaffPitchLabel,
} from '../utils/meinradEngine';

export interface EntryModifiers {
  mora: boolean;
  episema: boolean;
  ictus: boolean;
  accidental: AccidentalType | null;
}

interface ChantInputDeckProps {
  activeLine: ChantLine;
  activeNeume: NeumeKind;
  entryStyle: 'multi' | 'auto' | 'smart-midi';
  modifiers: EntryModifiers;
  pendingPitches: StaffPos[];
  lastMidiPitch: { pos: StaffPos; pitchName: string; midi: number } | null;
  cursorIndex: number;
  selectedToken: ChantToken | null;
  selectedTokenIndex: number;
  totalTokensInLine: number;
  onSelectNeume: (kind: NeumeKind) => void;
  onChangeEntryStyle: (style: 'multi' | 'auto' | 'smart-midi') => void;
  onToggleModifier: (key: keyof EntryModifiers, val?: AccidentalType | null) => void;
  onPitchInput: (pos: StaffPos, accidental?: AccidentalType) => void;
  onClearPending: () => void;
  onInsertDivision: (division: DivisionType) => void;
  onInsertSpacer: (spacer: SpacerSize) => void;
  onInsertLiturgical: (sign: LiturgicalSignType) => void;
  onUpdateSelectedToken: (patch: Partial<ChantToken>) => void;
  onNudgeSelectedPitch: (delta: number, noteIndex?: number) => void;
  onBackspace: () => void;
  onDeleteForward: () => void;
  onMoveCursor: (direction: -1 | 1) => void;
}

const NEUME_BUTTONS: Array<{
  kind: NeumeKind;
  label: string;
  notes: number;
  preview: string;
}> = [
  { kind: 'punctum', label: 'Punctum', notes: 1, preview: 'vgv' },
  { kind: 'podatus', label: 'Podatus', notes: 2, preview: 'vFTv' },
  { kind: 'clivis', label: 'Clivis', notes: 2, preview: 'vygv' },
  { kind: 'torculus', label: 'Torculus', notes: 3, preview: 'vfygv' },
  { kind: 'porrectus', label: 'Porrectus', notes: 3, preview: 'v\uEC76\uEAD6Yv' },
  { kind: 'climacus', label: 'Climacus', notes: 3, preview: 'v6z%b$v' },
  { kind: 'scandicus', label: 'Scandicus', notes: 3, preview: 'vfGYv' },
  { kind: 'virga', label: 'Virga', notes: 1, preview: 'v6v' },
  { kind: 'rhombus', label: 'Rhombus', notes: 1, preview: 'v%v' },
  { kind: 'quilisma', label: 'Quilisma', notes: 2, preview: 'v\uEA95vhv' },
  { kind: 'oriscus', label: 'Oriscus', notes: 1, preview: 'v\uEB85v' },
  { kind: 'apostropha', label: 'Apostropha', notes: 1, preview: 'v\uEB95v' },
  { kind: 'bistropha', label: 'Bistropha', notes: 1, preview: 'v\uEB96b\uEB96v' },
  { kind: 'epiphonus', label: 'Epiphonus', notes: 2, preview: 'v\uEB54\uEB45v' },
  { kind: 'cephalicus', label: 'Cephalicus', notes: 2, preview: 'v\uEB65\uEB72vv' },
  { kind: 'reciting', label: 'Tenor', notes: 1, preview: 'v\uEAB6v' },
];

const EDITABLE_NEUME_TYPES: NeumeKind[] = [
  'punctum',
  'podatus',
  'clivis',
  'torculus',
  'porrectus',
  'climacus',
  'scandicus',
  'virga',
  'rhombus',
  'quilisma',
  'oriscus',
  'apostropha',
  'bistropha',
  'tristropha',
  'bivirga',
  'epiphonus',
  'cephalicus',
  'reciting',
];

const DIVISIONS: Array<{ type: DivisionType; label: string; sample: string }> = [
  { type: 'virgula', label: 'Breath', sample: 'v\\v' },
  { type: 'minima', label: 'Quarter', sample: 'v[v' },
  { type: 'minor', label: 'Half', sample: 'v{v' },
  { type: 'maior', label: 'Full', sample: 'v]v' },
  { type: 'finalis', label: 'Double', sample: 'v}v' },
  { type: 'comma', label: 'Comma', sample: 'v\uEBF5v' },
];

const MEINRAD_KEYS: readonly string[] = ['=', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', 'B'];
const POSITIONS: StaffPos[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function requiredNotesForNeume(kind: NeumeKind): number {
  switch (kind) {
    case 'podatus':
    case 'clivis':
    case 'quilisma':
    case 'epiphonus':
    case 'cephalicus':
      return 2;
    case 'torculus':
    case 'porrectus':
    case 'climacus':
    case 'scandicus':
      return 3;
    default:
      return 1;
  }
}

export function ChantInputDeck({
  activeLine,
  activeNeume,
  entryStyle,
  modifiers,
  pendingPitches,
  lastMidiPitch,
  cursorIndex,
  selectedToken,
  selectedTokenIndex,
  totalTokensInLine,
  onSelectNeume,
  onChangeEntryStyle,
  onToggleModifier,
  onPitchInput,
  onClearPending,
  onInsertDivision,
  onInsertSpacer,
  onInsertLiturgical,
  onUpdateSelectedToken,
  onNudgeSelectedPitch,
  onBackspace,
  onDeleteForward,
  onMoveCursor,
}: ChantInputDeckProps) {
  const syllableRef = useRef<HTMLInputElement | null>(null);
  const needed = entryStyle === 'multi' ? requiredNotesForNeume(activeNeume) : 1;

  // Keep syllable input clean if selection changes
  useEffect(() => {
    // Do not steal focus aggressively while clicking neumes, only keep ref ready
  }, [selectedToken?.id]);

  return (
    <section
      aria-label="Chant engraving controls"
      className="no-print space-y-4 rounded-lg border border-[#E2DBD0] bg-[#F3EFE7]/75 p-4 sm:p-5"
    >
      {/* Row 1: Solesmes Neume Palette + Divisions & Breathing Marks */}
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#1C1917]">
              Solesmes Neumes
            </h2>

            {/* Segmented switch: Exact Pitches / Chord (default) vs 1-Click Preset vs Smart MIDI */}
            <div
              role="group"
              aria-label="Neume pitch entry mode"
              className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => onChangeEntryStyle('multi')}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                  entryStyle === 'multi'
                    ? 'bg-[#1C1917] text-white'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Exact Pitches / Chord
              </button>
              <button
                type="button"
                onClick={() => onChangeEntryStyle('auto')}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                  entryStyle === 'auto'
                    ? 'bg-[#1C1917] text-white'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                1-Click Preset
              </button>
              <button
                type="button"
                onClick={() => onChangeEntryStyle('smart-midi')}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                  entryStyle === 'smart-midi'
                    ? 'bg-[#9B2226] text-white'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Smart MIDI Flow
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {NEUME_BUTTONS.map((btn) => {
              const isActive = activeNeume === btn.kind;
              return (
                <button
                  key={btn.kind}
                  type="button"
                  onClick={() => onSelectNeume(btn.kind)}
                  aria-pressed={isActive}
                  className={`flex flex-col items-center justify-center rounded-md border px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9B2226] ${
                    isActive
                      ? 'border-[#9B2226] bg-white text-[#9B2226]'
                      : 'border-[#E2DBD0] bg-[#FBF9F5] text-[#1C1917] hover:border-[#C7BEB0] hover:bg-white'
                  }`}
                >
                  <span
                    className="font-meinrad text-[44px] leading-none"
                    aria-hidden="true"
                  >
                    {btn.preview}
                  </span>
                  <span className="mt-1.5 text-[11px] font-medium leading-none whitespace-nowrap">
                    {btn.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Divisions, Breathing Marks & Liturgical Signs */}
        <div className="flex flex-col justify-between gap-3 border-t border-[#E2DBD0] pt-3 lg:w-72 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          <div>
            <h2 className="mb-2 text-xs font-semibold text-[#1C1917]">
              Breathing Marks & Divisions
            </h2>
            <div className="grid grid-cols-3 gap-1.5">
              {DIVISIONS.map((d) => (
                <button
                  key={d.type}
                  type="button"
                  onClick={() => onInsertDivision(d.type)}
                  className="flex flex-col items-center justify-center rounded-md border border-[#E2DBD0] bg-[#FBF9F5] px-2 py-2 text-[#1C1917] transition-colors hover:border-[#9B2226] hover:bg-white"
                >
                  <span className="font-meinrad text-[42px] leading-none" aria-hidden="true">
                    {d.sample}
                  </span>
                  <span className="mt-1 text-[11px] font-medium whitespace-nowrap">{d.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DBD0] pt-2.5">
            <div className="flex items-center gap-1">
              <span className="mr-1 text-[11px] font-medium text-[#78716C]">Staff:</span>
              {(['1/4', '1', '3'] as SpacerSize[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onInsertSpacer(sp)}
                  title={`Insert empty staff width ${sp}`}
                  className="rounded border border-[#E2DBD0] bg-[#FBF9F5] px-2 py-1 font-mono text-[11px] text-[#1C1917] hover:border-[#9B2226] hover:bg-white"
                >
                  +{sp}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  ['versicle', '℣'],
                  ['response', '℟'],
                  ['cross', '✠'],
                ] as Array<[LiturgicalSignType, string]>
              ).map(([sign, glyph]) => (
                <button
                  key={sign}
                  type="button"
                  onClick={() => onInsertLiturgical(sign)}
                  aria-label={`Insert ${sign} sign`}
                  className="rounded border border-[#E2DBD0] bg-[#FBF9F5] px-2 py-1 font-serif text-xs font-semibold text-[#9B2226] hover:border-[#9B2226] hover:bg-white"
                >
                  {glyph}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Rhythmic Modifiers + 12-Step Staff Pitch Input Rail (Click or MIDI) */}
      <div className="border-t border-[#E2DBD0] pt-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#1C1917]">
              Staff Pitch Input ({activeLine.clef} Clef)
            </span>
            <span className="text-xs text-[#78716C]">·</span>
            <span className="text-xs text-[#57534E]">
              {entryStyle === 'smart-midi'
                ? 'Play chord or legato notes (<360ms) to auto-form neumes at any interval; pause (>1.1s) for breath marks'
                : entryStyle === 'multi' && needed === 2
                ? `Play both pitches together (MIDI chord) or enter pitch ${pendingPitches.length + 1} of 2 for ${getNeumeDisplayName(activeNeume)} (any interval)`
                : entryStyle === 'multi' && needed === 3
                ? `Play all 3 pitches together (chord) or sequentially (${pendingPitches.length + 1} of 3) for ${getNeumeDisplayName(activeNeume)} (any interval)`
                : `Click a staff step or play MIDI to insert ${getNeumeDisplayName(activeNeume)}`}
            </span>

            {pendingPitches.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9B2226]">
                <span aria-hidden="true">·</span>
                <span>
                  Buffered ({pendingPitches.length}/{needed}):{' '}
                  {pendingPitches
                    .map((p) => getStaffPitchLabel(p, activeLine.clef, activeLine.bFlatKey).pitchName)
                    .join(' → ')}
                </span>
                <button
                  type="button"
                  onClick={onClearPending}
                  className="underline hover:text-[#7D1B1E]"
                >
                  Clear
                </button>
              </span>
            )}
          </div>

          {/* Pre-entry Solesmes Rhythmic Modifiers */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#78716C]">Next note:</span>
            <button
              type="button"
              onClick={() => onToggleModifier('mora')}
              aria-pressed={modifiers.mora}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                modifiers.mora
                  ? 'border-[#9B2226] bg-[#9B2226] text-white'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-white'
              }`}
            >
              Mora Dot
            </button>
            <button
              type="button"
              onClick={() => onToggleModifier('episema')}
              aria-pressed={modifiers.episema}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                modifiers.episema
                  ? 'border-[#9B2226] bg-[#9B2226] text-white'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-white'
              }`}
            >
              Episema
            </button>
            <button
              type="button"
              onClick={() => onToggleModifier('ictus')}
              aria-pressed={modifiers.ictus}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                modifiers.ictus
                  ? 'border-[#9B2226] bg-[#9B2226] text-white'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-white'
              }`}
            >
              Ictus
            </button>
            <button
              type="button"
              onClick={() =>
                onToggleModifier('accidental', modifiers.accidental === 'flat' ? null : 'flat')
              }
              aria-pressed={modifiers.accidental === 'flat'}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                modifiers.accidental === 'flat'
                  ? 'border-[#9B2226] bg-[#9B2226] text-white'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-white'
              }`}
            >
              Flat ♭
            </button>
            <button
              type="button"
              onClick={() =>
                onToggleModifier(
                  'accidental',
                  modifiers.accidental === 'natural' ? null : 'natural'
                )
              }
              aria-pressed={modifiers.accidental === 'natural'}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                modifiers.accidental === 'natural'
                  ? 'border-[#9B2226] bg-[#9B2226] text-white'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-white'
              }`}
            >
              Natural ♮
            </button>
          </div>
        </div>

        {/* 12-Step Interactive Staff Pitch Rail */}
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {POSITIONS.map((pos) => {
            const info = getStaffPitchLabel(pos, activeLine.clef, activeLine.bFlatKey);
            const isRecentMidi = lastMidiPitch?.pos === pos;
            const isBuffered = pendingPitches.includes(pos);
            const isStaffLine = pos >= 2 && pos <= 8 && info.isLine;
            const isLedger = pos === 0 || pos >= 10;

            return (
              <button
                key={pos}
                type="button"
                onClick={() => onPitchInput(pos)}
                aria-label={`Insert pitch ${info.pitchName} (${info.solfege}), staff position ${pos.toString(16).toUpperCase()}`}
                className={`relative flex flex-col items-center justify-between rounded-md border px-1.5 py-2.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9B2226] ${
                  isRecentMidi
                    ? 'border-[#9B2226] bg-[#9B2226] text-white'
                    : isBuffered
                    ? 'border-[#9B2226] bg-[#9B2226]/12 text-[#9B2226]'
                    : isStaffLine
                    ? 'border-[#C7BEB0] bg-white text-[#1C1917] hover:border-[#9B2226]'
                    : 'border-[#E2DBD0] bg-[#FBF9F5] text-[#1C1917] hover:border-[#9B2226] hover:bg-white'
                }`}
              >
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    isRecentMidi ? 'text-white/80' : 'text-[#78716C]'
                  }`}
                >
                  {isLedger ? 'Ledg' : isStaffLine ? `L${pos / 2}` : `Sp`}
                </span>
                <span className="mt-0.5 text-sm font-semibold tabular-nums leading-tight">
                  {info.pitchName}
                </span>
                <span
                  className={`text-[11px] ${
                    isRecentMidi ? 'text-white/90' : 'text-[#57534E]'
                  }`}
                >
                  {info.solfege}
                </span>
                <span
                  className={`mt-1 font-mono text-[10px] ${
                    isRecentMidi ? 'text-white/80' : 'text-[#78716C]'
                  }`}
                >
                  key {MEINRAD_KEYS[pos]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 3: Cursor Navigation, Backspace/Delete & Selected Token Inspector */}
      <div className="space-y-3 border-t border-[#E2DBD0] pt-4">
        {/* Persistent Cursor & Editing Controls (always available even at start of line or empty line) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Cursor movement controls"
              className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-white"
            >
              <button
                type="button"
                data-testid="cursor-left-btn"
                onClick={() => onMoveCursor(-1)}
                aria-label="Move cursor left (ArrowLeft)"
                title="Move cursor left (←)"
                className="p-1.5 text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                data-testid="cursor-position-readout"
                className="px-2 font-mono text-xs tabular-nums text-[#57534E]"
                title="Caret position in active staff line"
              >
                Caret {cursorIndex}/{totalTokensInLine}
              </span>
              <button
                type="button"
                data-testid="cursor-right-btn"
                onClick={() => onMoveCursor(1)}
                aria-label="Move cursor right (ArrowRight)"
                title="Move cursor right (→)"
                className="p-1.5 text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              data-testid="cursor-backspace-btn"
              onClick={onBackspace}
              disabled={cursorIndex === 0 && pendingPitches.length === 0}
              aria-label="Backspace (erase neume before cursor)"
              title="Erase neume before cursor (Backspace)"
              className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#9B2226] hover:text-[#9B2226] disabled:opacity-40"
            >
              <Delete className="h-3.5 w-3.5" />
              <span>Backspace</span>
            </button>

            <button
              type="button"
              data-testid="cursor-delete-btn"
              onClick={onDeleteForward}
              disabled={totalTokensInLine === 0}
              aria-label="Delete (erase neume at or after cursor)"
              title="Erase neume after cursor or selected (Delete)"
              className="inline-flex items-center gap-1 rounded border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#9B2226] transition-colors hover:border-[#9B2226] hover:bg-[#9B2226]/5 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#78716C]">
            <Keyboard className="h-3.5 w-3.5 shrink-0" />
            <span>← → Move · Backspace / Del Erase · ↑ ↓ Pitch · Ctrl+Z Undo</span>
          </span>
        </div>

        {selectedToken ? (
          <div className="flex flex-col gap-3 rounded-md border border-[#E2DBD0] bg-[#FBF9F5] p-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {/* Syllable Underlay Input */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="token-syllable-input"
                  className="text-xs font-semibold text-[#1C1917] whitespace-nowrap"
                >
                  Syllable #{selectedTokenIndex + 1}
                </label>
                <input
                  ref={syllableRef}
                  id="token-syllable-input"
                  type="text"
                  value={selectedToken.syllable}
                  onChange={(e) => onUpdateSelectedToken({ syllable: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onMoveCursor(1);
                    }
                  }}
                  placeholder="e.g. le- or vi"
                  className="w-32 rounded-md border border-[#D6CEBE] bg-white px-2.5 py-1.5 font-serif text-base text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
                />
              </div>

              {/* Change Neume Type in-place (for melodic tokens) */}
              {selectedToken.pitches.length > 0 && EDITABLE_NEUME_TYPES.includes(selectedToken.kind) ? (
                <label className="flex items-center gap-1.5 text-xs text-[#57534E]">
                  <span className="font-medium">Type</span>
                  <select
                    aria-label="Change selected neume type"
                    value={selectedToken.kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as NeumeKind;
                      const nextPitches = adaptPitchesForNeumeKind(selectedToken.pitches, nextKind);
                      onUpdateSelectedToken({ kind: nextKind, pitches: nextPitches });
                    }}
                    className="rounded border border-[#D6CEBE] bg-white px-2 py-1 text-xs font-medium text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
                  >
                    {EDITABLE_NEUME_TYPES.map((k) => (
                      <option key={k} value={k}>
                        {getNeumeDisplayName(k)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="text-xs font-medium text-[#1C1917]">
                  {getNeumeDisplayName(selectedToken.kind)}
                </span>
              )}

              {/* Per-note pitch steppers for compound neumes */}
              {selectedToken.pitches.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {selectedToken.pitches.map((p, idx) => {
                    const info = getStaffPitchLabel(p, activeLine.clef, activeLine.bFlatKey);
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded border border-[#D6CEBE] bg-white text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => onNudgeSelectedPitch(-1, idx)}
                          aria-label={`Lower note ${idx + 1} pitch`}
                          className="px-1.5 py-0.5 text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
                        >
                          −
                        </button>
                        <span className="px-1 font-mono font-semibold text-[#1C1917] tabular-nums">
                          {info.pitchName}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNudgeSelectedPitch(1, idx)}
                          aria-label={`Raise note ${idx + 1} pitch`}
                          className="px-1.5 py-0.5 text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
                        >
                          +
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <span className="font-mono text-[11px] text-[#78716C]">
                {formatCodepoints(encodeTokenToMeinrad(selectedToken)).slice(0, 26)}
              </span>
            </div>

            {/* Selected Token Adjustments */}
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedToken.pitches.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onNudgeSelectedPitch(1)}
                    aria-label="Raise selected neume pitch"
                    className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2 py-1 text-xs font-medium text-[#1C1917] hover:border-[#9B2226]"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    <span>All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeSelectedPitch(-1)}
                    aria-label="Lower selected neume pitch"
                    className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2 py-1 text-xs font-medium text-[#1C1917] hover:border-[#9B2226]"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                    <span>All</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSelectedToken({ mora: !selectedToken.mora })}
                    aria-pressed={Boolean(selectedToken.mora)}
                    className={`rounded border px-2 py-1 text-xs font-medium transition-colors ${
                      selectedToken.mora
                        ? 'border-[#9B2226] bg-[#9B2226] text-white'
                        : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:border-[#9B2226]'
                    }`}
                  >
                    Mora
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSelectedToken({ episema: !selectedToken.episema })}
                    aria-pressed={Boolean(selectedToken.episema)}
                    className={`rounded border px-2 py-1 text-xs font-medium transition-colors ${
                      selectedToken.episema
                        ? 'border-[#9B2226] bg-[#9B2226] text-white'
                        : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:border-[#9B2226]'
                    }`}
                  >
                    Episema
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSelectedToken({ ictus: !selectedToken.ictus })}
                    aria-pressed={Boolean(selectedToken.ictus)}
                    className={`rounded border px-2 py-1 text-xs font-medium transition-colors ${
                      selectedToken.ictus
                        ? 'border-[#9B2226] bg-[#9B2226] text-white'
                        : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:border-[#9B2226]'
                    }`}
                  >
                    Ictus
                  </button>
                </>
              )}

              <label className="flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2 py-1 text-xs text-[#57534E]">
                <span>Gap</span>
                <select
                  aria-label="Trailing staff spacing"
                  value={String(selectedToken.trailingSpace ?? 1)}
                  onChange={(e) =>
                    onUpdateSelectedToken({
                      trailingSpace: clampPos(Number(e.target.value) * 4) / 4,
                    })
                  }
                  className="bg-transparent font-mono text-xs font-medium text-[#1C1917] focus:outline-none"
                >
                  <option value="0">0</option>
                  <option value="0.25">¼</option>
                  <option value="0.5">½</option>
                  <option value="1">1</option>
                  <option value="1.5">1½</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </label>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#78716C]">
            {cursorIndex === 0 && totalTokensInLine > 0
              ? 'Caret is at the start of the line — enter a pitch to prepend before the first neume, or press → to select a neume.'
              : 'Click any neume on the folio or use ← / → to inspect its pitches, syllable underlay, rhythmic marks, or erase typos.'}
          </div>
        )}
      </div>
    </section>
  );
}

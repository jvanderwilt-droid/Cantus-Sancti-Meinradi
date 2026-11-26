import { useRef, useState } from 'react';
import { Check, Copy, Eye, PenLine, Play, Square } from 'lucide-react';
import type { PsalmToneData } from '../types/chant';
import type { FontLoadState } from '../utils/fontLoader';
import {
  CLEF_CHARS,
  accidentalChar,
  encodeLineToMeinrad,
  encodeTokenToMeinrad,
  getBFlatStaffPos,
} from '../utils/meinradEngine';
import { PSALM_TONE_PRESETS, parsePsalmVerses } from '../data/psalmTones';

interface PsalmToneSectionProps {
  psalmTone: PsalmToneData;
  antiphonTitle: string;
  playingTokenId: string | null;
  isAuditioningTone: boolean;
  fontState: FontLoadState;
  zoomScale: number;
  onUpdatePsalmTone: (patch: Partial<PsalmToneData>) => void;
  onSelectPreset: (presetId: string) => void;
  onAuditionTone: () => void;
}

function renderPointedText(text: string) {
  const parts = text.split(/([*†])/g);
  return parts.map((part, idx) => {
    if (part === '*' || part === '†') {
      return (
        <span key={idx} className="font-semibold text-[#9B2226]">
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function PsalmToneSection({
  psalmTone,
  antiphonTitle,
  playingTokenId,
  isAuditioningTone,
  fontState,
  zoomScale,
  onUpdatePsalmTone,
  onSelectPreset,
  onAuditionTone,
}: PsalmToneSectionProps) {
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [copiedTone, setCopiedTone] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const toneLine = psalmTone.toneLine;
  const activePreset =
    PSALM_TONE_PRESETS.find((p) => p.id === psalmTone.tonePresetId) ?? PSALM_TONE_PRESETS[0];

  const meinradPx = Math.round(70 * zoomScale);
  const labelPx = Math.round(14 * Math.max(0.85, zoomScale));

  const clefPrefix = (() => {
    let s = CLEF_CHARS[toneLine.clef] + 'v';
    if (toneLine.bFlatKey) {
      const bPos = getBFlatStaffPos(toneLine.clef);
      if (bPos !== null) s += accidentalChar('flat', bPos) + 'v';
    } else {
      s += 'v';
    }
    return s;
  })();

  const handleCopyTone = async () => {
    const raw = encodeLineToMeinrad(toneLine);
    try {
      await navigator.clipboard.writeText(raw);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = raw;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedTone(true);
    window.setTimeout(() => setCopiedTone(false), 1800);
  };

  const insertAtCursor = (snippet: string) => {
    const ta = textareaRef.current;
    const current = psalmTone.psalmText;
    if (!ta) {
      onUpdatePsalmTone({ psalmText: `${current}${snippet}` });
      return;
    }
    const start = ta.selectionStart ?? current.length;
    const end = ta.selectionEnd ?? current.length;
    const next = current.slice(0, start) + snippet + current.slice(end);
    onUpdatePsalmTone({ psalmText: next });
    window.requestAnimationFrame(() => {
      ta.focus();
      const pos = start + snippet.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const appendGloriaPatri = () => {
    const trimmed = psalmTone.psalmText.trimEnd();
    const lines = trimmed ? trimmed.split(/\r?\n/) : [];
    const nextNum = lines.filter((l) => l.trim().length > 0).length + 1;
    const doxology = `${nextNum}. Gloria Patri, et Filio, * et Spiritui Sancto.\n${
      nextNum + 1
    }. Sicut erat in principio, et nunc, et semper, * et in sæcula sæculorum. Amen.`;
    onUpdatePsalmTone({
      psalmText: trimmed ? `${trimmed}\n${doxology}` : doxology,
    });
  };

  const parsedVerses = parsePsalmVerses(psalmTone.psalmText);

  return (
    <div
      data-testid="psalm-tone-section"
      className="mt-7 space-y-6 border-t border-[#E2DBD0] pt-6"
    >
      {/* 1. Psalm Tone Formula Staff (below the Antiphon, above the Psalm Text) */}
      <div className="rounded-md border border-[#E2DBD0] bg-[#FBF9F5]/60 px-4 py-4">
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-serif text-sm font-semibold tracking-wide text-[#9B2226]">
              Psalm Tone
            </span>
            <label className="flex items-center gap-1.5 text-xs text-[#57534E]">
              <span className="sr-only">Select psalm tone formula</span>
              <select
                aria-label="Select psalm tone formula"
                data-testid="psalm-tone-select"
                value={psalmTone.tonePresetId}
                onChange={(e) => onSelectPreset(e.target.value)}
                className="rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-xs font-medium text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
              >
                {PSALM_TONE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="font-mono text-[11px] text-[#78716C]">
              Clef {toneLine.clef} · Tenor {activePreset.tenorLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="audition-psalm-tone-btn"
              onClick={onAuditionTone}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isAuditioningTone
                  ? 'border-[#9B2226] bg-[#9B2226]/10 text-[#9B2226]'
                  : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7]'
              }`}
            >
              {isAuditioningTone ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop Tone</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  <span>Audition Tone</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCopyTone()}
              className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#F3EFE7] hover:text-[#1C1917] whitespace-nowrap"
              title="Copy raw Meinrad string for this psalm tone"
            >
              {copiedTone ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#14532D]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Tone</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Print-only Psalm Tone heading */}
        <div className="hidden print:mb-1 print:block font-serif text-sm italic text-[#9B2226]">
          {activePreset.label}
        </div>

        {/* Engraved 4-line Meinrad Psalm Tone Staff */}
        <div
          data-testid="psalm-tone-staff"
          className={`chant-scroll overflow-x-auto pb-1 pt-1 transition-opacity duration-200 ${
            fontState === 'loading' ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div className="inline-flex items-start whitespace-nowrap">
            <div className="inline-flex flex-col items-start select-none">
              <span
                className="font-meinrad block text-[#1C1917]"
                style={{ fontSize: `${meinradPx}px` }}
              >
                {clefPrefix}
              </span>
              <span
                className="mt-1.5 font-serif text-transparent select-none"
                style={{ fontSize: `${labelPx}px` }}
                aria-hidden="true"
              >
                ·
              </span>
            </div>

            {toneLine.tokens.map((token) => {
              const encoded = encodeTokenToMeinrad(token);
              const isPlayingTok = token.id === playingTokenId;
              const hasStaffUnderlay =
                !(token.kind === 'division' && token.division === 'finalis');
              const isAsterisk = token.syllable === '*';

              return (
                <div key={token.id} className="inline-flex flex-col items-start">
                  <span className="relative block w-full overflow-hidden">
                    {hasStaffUnderlay && (
                      <span
                        aria-hidden="true"
                        className="font-meinrad pointer-events-none select-none absolute inset-0 overflow-hidden whitespace-nowrap text-[#1C1917]"
                        style={{ fontSize: `${meinradPx}px` }}
                      >
                        {'cccccccccccccccc'}
                      </span>
                    )}
                    <span
                      className={`relative block font-meinrad ${
                        isPlayingTok ? 'text-[#9B2226]' : 'text-[#1C1917]'
                      }`}
                      style={{ fontSize: `${meinradPx}px` }}
                    >
                      {encoded}
                    </span>
                  </span>

                  <span
                    className={`mt-1.5 min-h-[1.3em] pr-2 font-serif italic leading-none ${
                      isAsterisk
                        ? 'font-semibold not-italic text-[#9B2226]'
                        : isPlayingTok
                        ? 'font-semibold text-[#9B2226]'
                        : 'text-[#57534E]'
                    }`}
                    style={{ fontSize: `${labelPx}px` }}
                  >
                    {token.syllable || '\u00A0'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Indented, Single-Spaced Lyric-Only Psalm Text Entry Mode */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <label htmlFor="psalm-heading-input" className="sr-only">
              Psalm heading
            </label>
            <input
              id="psalm-heading-input"
              type="text"
              value={psalmTone.psalmTitle}
              onChange={(e) => onUpdatePsalmTone({ psalmTitle: e.target.value })}
              placeholder="Psalm title (e.g. Psalm 24 · Ad te, Domine)"
              className="no-print w-full max-w-md border-b border-transparent bg-transparent font-serif text-xl font-semibold text-[#1C1917] hover:border-[#D6CEBE] focus:border-[#9B2226] focus:outline-none"
            />
            {psalmTone.psalmTitle.trim() && (
              <h2 className="hidden print:block font-serif text-xl font-semibold text-[#1C1917]">
                {psalmTone.psalmTitle}
              </h2>
            )}
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Psalm text display mode"
              className="inline-flex items-center rounded border border-[#D6CEBE] bg-[#F3EFE7] p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                aria-pressed={viewMode === 'edit'}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'edit'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <PenLine className="h-3 w-3" />
                <span>Lyric Entry</span>
              </button>
              <button
                type="button"
                data-testid="psalm-preview-toggle"
                onClick={() => setViewMode('preview')}
                aria-pressed={viewMode === 'preview'}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'preview'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Liturgical View</span>
              </button>
            </div>

            {viewMode === 'edit' && (
              <>
                <button
                  type="button"
                  onClick={() => insertAtCursor(' * ')}
                  className="rounded border border-[#D6CEBE] bg-white px-2 py-1 font-serif text-xs font-semibold text-[#9B2226] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
                  title="Insert mediant asterisk (*)"
                >
                  Insert *
                </button>
                <button
                  type="button"
                  onClick={() => insertAtCursor(' † ')}
                  className="rounded border border-[#D6CEBE] bg-white px-2 py-1 font-serif text-xs font-semibold text-[#9B2226] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
                  title="Insert flex dagger (†)"
                >
                  Insert †
                </button>
                <button
                  type="button"
                  onClick={appendGloriaPatri}
                  className="rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57534E] transition-colors hover:bg-[#F3EFE7] hover:text-[#1C1917] whitespace-nowrap"
                >
                  + Gloria Patri
                </button>
              </>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#57534E] select-none">
              <input
                type="checkbox"
                checked={psalmTone.repeatAntiphonRubric}
                onChange={(e) => onUpdatePsalmTone({ repeatAntiphonRubric: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#9B2226]"
              />
              <span>Repeat Ant. cue</span>
            </label>
          </div>
        </div>

        {/* Editable Indented, Single-Spaced Lyric-Only Textarea (hidden in preview & print) */}
        {viewMode === 'edit' && (
          <div className="no-print">
            <div className="mb-1.5 text-[11px] text-[#78716C]">
              Indented, single-spaced lyric-only entry — mark mediant pauses with{' '}
              <span className="font-semibold text-[#9B2226]">*</span> and flexes with{' '}
              <span className="font-semibold text-[#9B2226]">†</span>.
            </div>
            <label htmlFor="psalm-lyric-textarea" className="sr-only">
              Indented single-spaced psalm lyrics
            </label>
            <textarea
              ref={textareaRef}
              id="psalm-lyric-textarea"
              data-testid="psalm-lyric-textarea"
              rows={9}
              value={psalmTone.psalmText}
              onChange={(e) => onUpdatePsalmTone({ psalmText: e.target.value })}
              placeholder={`1. Enter psalm verse first half, * and second half.\n2. Next verse with flex † mediant * and ending.`}
              className="w-full rounded-md border border-[#E2DBD0] bg-[#FBF9F5]/60 py-3.5 pl-9 pr-4 sm:pl-14 font-serif text-[17px] leading-[1.35] text-[#1C1917] placeholder:font-sans placeholder:text-xs placeholder:text-[#A8A29E] focus:border-[#9B2226] focus:bg-white focus:outline-none"
            />
          </div>
        )}

        {/* Hanging-Indent, Single-Spaced Liturgical Verses (shown in Liturgical View & always on Print) */}
        <div
          data-testid="psalm-liturgical-preview"
          className={viewMode === 'preview' ? 'block' : 'hidden print:block'}
        >
          <div className="space-y-1 py-1 font-serif text-[17px] leading-[1.35] text-[#1C1917]">
            {parsedVerses.map((verse, idx) =>
              verse.isBlank ? (
                <div key={idx} className="h-2.5" aria-hidden="true" />
              ) : (
                <p key={idx} className="pl-11 -indent-5 sm:pl-14 sm:-indent-6">
                  {verse.verseNumber && (
                    <span className="mr-1.5 font-semibold text-[#9B2226]">
                      {verse.verseNumber}
                    </span>
                  )}
                  {renderPointedText(verse.text)}
                </p>
              )
            )}
          </div>
        </div>

        {/* Optional Repeat Antiphon Rubric */}
        {psalmTone.repeatAntiphonRubric && (
          <p className="pl-9 sm:pl-14 font-serif text-sm italic text-[#9B2226]">
            Ant. {antiphonTitle || 'Repeat Antiphon'}
          </p>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Copy,
  Play,
  Plus,
  Square,
  Trash2,
  Type,
  Zap,
} from 'lucide-react';
import type {
  ChantLine,
  ChantPiece,
  ClefType,
  EditorWorkflowMode,
  PsalmToneData,
} from '../types/chant';
import { createDefaultPsalmToneForPiece } from '../data/psalmTones';
import { PsalmToneSection } from './PsalmToneSection';
import {
  CLEF_CHARS,
  accidentalChar,
  encodeLineToMeinrad,
  encodePieceToPlainText,
  encodeTokenToMeinrad,
  formatCodepoints,
  getBFlatStaffPos,
  getFirstPitchOfLine,
  pua,
} from '../utils/meinradEngine';
import type { FontLoadState } from '../utils/fontLoader';
import {
  computeRhythmicGuides,
  splitAutoSyncInput,
  tokenAcceptsSyllable,
} from '../utils/midiSequenceEngine';

interface FolioCanvasProps {
  piece: ChantPiece;
  workflowMode: EditorWorkflowMode;
  activeLineIndex: number;
  cursorIndex: number;
  selectedTokenId: string | null;
  playingTokenId: string | null;
  isPlaying: boolean;
  showRhythmicGuides: boolean;
  autoSyncLyrics: boolean;
  autoSyncEmptyOnly: boolean;
  fontState: FontLoadState;
  zoomScale: number;
  onSelectLine: (lineIndex: number) => void;
  onSelectToken: (lineIndex: number, tokenId: string) => void;
  onPlaceCursor: (lineIndex: number, gapIndex: number) => void;
  onUpdateLineSettings: (lineIndex: number, patch: Partial<ChantLine>) => void;
  onAddLine: () => void;
  onDeleteLine: (lineIndex: number) => void;
  onPlayLine: (lineIndex: number) => void;
  onSaveLineSnippet: (lineIndex: number) => void;
  onApplyBulkLyrics: (lineIndex: number, rawText: string) => void;
  onToggleAutoSyncLyrics: (enabled: boolean) => void;
  onToggleAutoSyncEmptyOnly: (emptyOnly: boolean) => void;
  onAutoSyncType: (committed: string[], liveDraft: string | null) => void;
  onAutoSyncStep: (direction: 1 | -1) => void;
  onAppendRawToLine: (lineIndex: number, rawChars: string) => void;
  isAuditioningTone: boolean;
  onUpdatePsalmTone: (patch: Partial<PsalmToneData>) => void;
  onSelectPsalmTonePreset: (presetId: string) => void;
  onAuditionPsalmTone: () => void;
}

const CLEF_OPTIONS: ClefType[] = ['C4', 'C3', 'C2', 'C1', 'F3', 'F2'];

export function FolioCanvas({
  piece,
  workflowMode,
  activeLineIndex,
  cursorIndex,
  selectedTokenId,
  playingTokenId,
  isPlaying,
  showRhythmicGuides,
  autoSyncLyrics,
  autoSyncEmptyOnly,
  fontState,
  zoomScale,
  onSelectLine,
  onSelectToken,
  onPlaceCursor,
  onUpdateLineSettings,
  onAddLine,
  onDeleteLine,
  onPlayLine,
  onSaveLineSnippet,
  onApplyBulkLyrics,
  onToggleAutoSyncLyrics,
  onToggleAutoSyncEmptyOnly,
  onAutoSyncType,
  onAutoSyncStep,
  onAppendRawToLine,
  isAuditioningTone,
  onUpdatePsalmTone,
  onSelectPsalmTonePreset,
  onAuditionPsalmTone,
}: FolioCanvasProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pasteInput, setPasteInput] = useState('');
  const [bulkLyrics, setBulkLyrics] = useState('');
  const [autoSyncDraft, setAutoSyncDraft] = useState('');
  const autoSyncInputRef = useRef<HTMLInputElement | null>(null);

  // Sync bulk lyric editor draft when switching active piece or active line
  useEffect(() => {
    const line = piece.lines[activeLineIndex];
    if (!line) {
      setBulkLyrics('');
      return;
    }
    const existing = line.tokens
      .filter((t) => tokenAcceptsSyllable(t))
      .map((t) => t.syllable.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/-\s+/g, '-');
    setBulkLyrics(existing);
  }, [piece.id, activeLineIndex]);

  // Focus dedicated Auto-Sync syllable input whenever Auto-Sync mode is enabled or target changes
  useEffect(() => {
    if (autoSyncLyrics && workflowMode === 'score') {
      autoSyncInputRef.current?.focus();
    }
  }, [autoSyncLyrics, workflowMode, selectedTokenId, activeLineIndex]);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    }
  };

  const meinradPx = Math.round(76 * zoomScale);
  const lyricPx = Math.round(19 * Math.max(0.85, zoomScale));

  const fullMusicOnly = encodePieceToPlainText(piece, false);
  const fullMusicAndLyrics = encodePieceToPlainText(piece, true);

  return (
    <section
      aria-label="Chant engraving folio"
      data-testid="folio-canvas"
      className="print-folio rounded-lg border border-[#E2DBD0] bg-white px-5 py-6 sm:px-9 sm:py-7 shadow-[0_1px_3px_rgba(28,25,23,0.04)]"
    >
      {/* Editorial Liturgical Header */}
      <div className="mb-5 border-b border-[#E2DBD0] pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wide text-[#78716C]">
          <span className="text-[#9B2226]">{piece.liturgicalType || 'Chant'}</span>
          {piece.mode && (
            <>
              <span aria-hidden="true">·</span>
              <span>Mode {piece.mode}</span>
            </>
          )}
          {piece.sourceRef && (
            <>
              <span aria-hidden="true">·</span>
              <span>{piece.sourceRef}</span>
            </>
          )}
        </div>

        <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl [text-wrap:balance]">
          {piece.title || 'Untitled Chant'}
        </h1>

        {piece.rubricNote.trim() && (
          <p className="mt-1.5 font-serif text-base italic text-[#9B2226]">
            {piece.rubricNote}
          </p>
        )}
      </div>

      {/* Mode 1 & 2: Integrated Score OR Psalm Tone (Antiphon + Psalm Tone + Indented Lyric-Only Psalm) */}
      {workflowMode === 'score' || workflowMode === 'psalm-tone' ? (
        <div>
          {workflowMode === 'psalm-tone' && (
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="font-serif text-sm font-semibold tracking-wide text-[#9B2226]">
                Antiphon{piece.mode ? ` · Mode ${piece.mode}` : ''}
              </span>
              <span className="no-print text-[11px] text-[#78716C]">
                Edit antiphon neumes here or via the Neume Reference pop-up
              </span>
            </div>
          )}
          <div className="space-y-8">
          {piece.lines.map((line, lineIdx) => {
            const isActiveLine = lineIdx === activeLineIndex;
            const nextPitch =
              lineIdx < piece.lines.length - 1
                ? getFirstPitchOfLine(piece.lines[lineIdx + 1])
                : undefined;

            const guides = computeRhythmicGuides(line);
            const inspectedTokenId =
              line.tokens.find((t) => t.id === playingTokenId)?.id ??
              (isActiveLine ? line.tokens.find((t) => t.id === selectedTokenId)?.id : undefined);
            const inspectedGuide = inspectedTokenId ? guides[inspectedTokenId] : undefined;
            const isLinePlaying = Boolean(
              isPlaying && playingTokenId && line.tokens.some((t) => t.id === playingTokenId)
            );

            const clefPrefix = (() => {
              let s = CLEF_CHARS[line.clef] + 'v';
              if (line.bFlatKey) {
                const bPos = getBFlatStaffPos(line.clef);
                if (bPos !== null) s += accidentalChar('flat', bPos) + 'v';
              } else {
                s += 'v';
              }
              return s;
            })();

            return (
              <div
                key={line.id}
                data-testid={`chant-line-${lineIdx}`}
                onClick={() => onSelectLine(lineIdx)}
                className={`group relative rounded-md px-3 py-3 transition-colors ${
                  isActiveLine
                    ? 'bg-[#FBF9F5]/80 ring-1 ring-[#D6CEBE]'
                    : 'hover:bg-[#FBF9F5]/40'
                }`}
              >
                {/* Line Controls Ribbon (hidden on print) */}
                <div className="no-print mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78716C]">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono tabular-nums font-medium text-[#57534E]">
                      Line {lineIdx + 1}
                    </span>
                    <label className="flex items-center gap-1.5">
                      <span>Clef</span>
                      <select
                        aria-label={`Line ${lineIdx + 1} clef`}
                        value={line.clef}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateLineSettings(lineIdx, { clef: e.target.value as ClefType })
                        }
                        className="rounded border border-[#E2DBD0] bg-white px-1.5 py-0.5 text-xs font-medium text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
                      >
                        {CLEF_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label
                      className="flex cursor-pointer items-center gap-1.5 select-none"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(line.bFlatKey)}
                        onChange={(e) =>
                          onUpdateLineSettings(lineIdx, { bFlatKey: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-[#9B2226]"
                      />
                      <span>B♭ Signature</span>
                    </label>

                    {lineIdx < piece.lines.length - 1 && (
                      <label
                        className="flex cursor-pointer items-center gap-1.5 select-none"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(line.showCustos)}
                          onChange={(e) =>
                            onUpdateLineSettings(lineIdx, { showCustos: e.target.checked })
                          }
                          className="h-3.5 w-3.5 accent-[#9B2226]"
                        />
                        <span>Auto Custos</span>
                      </label>
                    )}

                    {/* Live Pitch & Interval Error-Check Readout */}
                    {inspectedGuide && inspectedGuide.pitchSummary !== '—' && (
                      <span
                        data-testid={`interval-readout-${lineIdx}`}
                        className="inline-flex items-center gap-1.5 border-l border-[#E2DBD0] pl-3 font-mono text-[11px] tabular-nums text-[#57534E]"
                      >
                        <span className="font-medium text-[#1C1917]">
                          {inspectedGuide.pitchSummary}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#9B2226]">{inspectedGuide.intervalFromPrev}</span>
                        <span aria-hidden="true">·</span>
                        <span>{inspectedGuide.groupLabel}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayLine(lineIdx);
                      }}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        isLinePlaying
                          ? 'bg-[#9B2226]/10 text-[#9B2226]'
                          : 'text-[#57534E] hover:bg-[#EBE6DF] hover:text-[#1C1917]'
                      }`}
                      title="Play this line aloud to verify pitches and intervals"
                    >
                      {isLinePlaying ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          <span>Stop Line</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3 fill-current" />
                          <span>Check Line</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSaveLineSnippet(lineIdx);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#57534E] transition-colors hover:bg-[#EBE6DF] hover:text-[#1C1917] whitespace-nowrap"
                      title="Save this line's neume sequence to Google Drive as a reusable snippet"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      <span>Save Snippet</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void copyText(encodeLineToMeinrad(line, nextPitch), line.id);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#57534E] transition-colors hover:bg-[#EBE6DF] hover:text-[#1C1917] whitespace-nowrap"
                      title="Copy raw Meinrad string for this line"
                    >
                      {copiedId === line.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#14532D]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Line</span>
                        </>
                      )}
                    </button>

                    {piece.lines.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLine(lineIdx);
                        }}
                        aria-label={`Delete Line ${lineIdx + 1}`}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#78716C] transition-colors hover:bg-[#9B2226]/10 hover:text-[#9B2226]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Engraved Gregorian Staff + Solesmes Rhythmic Guides + Synchronized Token Lyric Underlay */}
                <div
                  className={`chant-scroll overflow-x-auto pb-2 pt-2 transition-opacity duration-200 ${
                    fontState === 'loading' ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  <div className="inline-flex items-start whitespace-nowrap">
                    {/* Clef & Key Signature Column */}
                    <div className="inline-flex flex-col items-start select-none">
                      {showRhythmicGuides && (
                        <span
                          aria-hidden="true"
                          className="no-print mb-1 h-4 font-mono text-[10px] leading-4 text-[#A8A29E]"
                        >
                          Pulse
                        </span>
                      )}
                      <span
                        className="font-meinrad block text-[#1C1917]"
                        style={{ fontSize: `${meinradPx}px` }}
                      >
                        {clefPrefix}
                      </span>
                      <span
                        className="mt-2 font-serif text-transparent select-none"
                        style={{ fontSize: `${lyricPx}px` }}
                        aria-hidden="true"
                      >
                        ·
                      </span>
                    </div>

                    {/* Start-of-line clickable cursor slot (index 0: prepend before first neume) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlaceCursor(lineIdx, 0);
                      }}
                      aria-label={`Place cursor at start of Line ${lineIdx + 1}`}
                      title="Click to insert before the first neume"
                      className="no-print relative inline-flex w-2 shrink-0 flex-col items-center self-stretch hover:bg-[#9B2226]/10 focus-visible:outline-2 focus-visible:outline-[#9B2226]"
                    >
                      {isActiveLine && cursorIndex === 0 && (
                        <span
                          data-testid="staff-cursor-caret"
                          data-cursor-index="0"
                          aria-label="Insertion cursor at start of line"
                          className="pointer-events-none absolute inset-y-1 left-1/2 w-[2.5px] -translate-x-1/2 rounded-full bg-[#9B2226] shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
                        />
                      )}
                    </button>

                    {/* Tokens (each token renders its rhythmic guide + authentic Meinrad glyph + seamless staff continuation + syllable underneath) */}
                    {line.tokens.map((token, tokIdx) => {
                      const encoded = encodeTokenToMeinrad(token);
                      const isSelected = token.id === selectedTokenId;
                      const isCursorAfter = isActiveLine && cursorIndex === tokIdx + 1;
                      const isAutoSyncTarget =
                        autoSyncLyrics && isSelected && tokenAcceptsSyllable(token);
                      const isTokenPlaying = token.id === playingTokenId;
                      const syl = token.syllable;
                      const isDropCapSlot =
                        lineIdx === 0 && tokIdx === 0 && piece.dropCap && syl.trim().length > 0;
                      const hasStaffUnderlay =
                        token.kind !== 'liturgical' &&
                        !(token.kind === 'division' && token.division === 'finalis');
                      const guide = guides[token.id];

                      return (
                        <button
                          key={token.id}
                          type="button"
                          data-testid={`chant-token-${lineIdx}-${tokIdx}`}
                          data-token-kind={token.kind}
                          data-auto-sync-target={isAutoSyncTarget ? 'true' : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectToken(lineIdx, token.id);
                            if (autoSyncLyrics && tokenAcceptsSyllable(token)) {
                              setAutoSyncDraft('');
                              autoSyncInputRef.current?.focus();
                            }
                          }}
                          aria-label={`Line ${lineIdx + 1} token ${tokIdx + 1}: ${token.kind}${
                            syl ? `, syllable ${syl}` : ''
                          }`}
                          className={`group/tok relative inline-flex flex-col items-start text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B2226] ${
                            isTokenPlaying
                              ? 'bg-[#9B2226]/12'
                              : isAutoSyncTarget
                              ? 'rounded-xs bg-[#9B2226]/14 ring-2 ring-[#9B2226]/80'
                              : isSelected
                              ? 'bg-[#9B2226]/8'
                              : 'hover:bg-[#EBE6DF]/55'
                          }`}
                        >
                          {/* Solesmes Rhythmic Guide Strip (Ictus + Pulse Count) */}
                          {showRhythmicGuides && (
                            <span
                              data-testid="rhythmic-guide-cell"
                              className="no-print mb-1 flex h-4 items-center gap-0.5 pr-1.5 font-mono text-[10px] leading-4 tabular-nums select-none"
                            >
                              {guide?.hasIctus && (
                                <span
                                  aria-hidden="true"
                                  className="font-bold text-[#9B2226]"
                                  title="Solesmes rhythmic ictus"
                                >
                                  │
                                </span>
                              )}
                              <span
                                className={
                                  isTokenPlaying
                                    ? 'font-semibold text-[#9B2226]'
                                    : token.kind === 'division'
                                    ? 'text-[#A8A29E]'
                                    : 'text-[#78716C]'
                                }
                              >
                                {guide?.groupLabel || '\u00A0'}
                              </span>
                            </span>
                          )}

                          {/* Do NOT put overflow-hidden on the outer glyph span: negative-LSB Meinrad ledger lines & left sidebars must extend cleanly */}
                          <span className="relative block w-full">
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
                              className={`relative block font-meinrad whitespace-nowrap ${
                                isTokenPlaying ? 'text-[#9B2226]' : 'text-[#1C1917]'
                              }`}
                              style={{ fontSize: `${meinradPx}px` }}
                            >
                              {encoded}
                            </span>
                          </span>

                          {/* Syllable Underlay */}
                          <span
                            className={`mt-2 min-h-[1.35em] pr-2.5 font-serif leading-none ${
                              isSelected ? 'font-semibold text-[#9B2226]' : 'text-[#292524]'
                            }`}
                            style={{ fontSize: `${lyricPx}px` }}
                          >
                            {isDropCapSlot ? (
                              <>
                                <span className="font-semibold text-[#9B2226]">
                                  {syl.trim().charAt(0)}
                                </span>
                                <span>{syl.trim().slice(1)}</span>
                              </>
                            ) : (
                              syl || '\u00A0'
                            )}
                          </span>

                          {/* Subtle selection indicator bar */}
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="no-print absolute inset-x-0 bottom-0 h-[2px] bg-[#9B2226]"
                            />
                          )}

                          {/* Active Insertion Caret immediately after this token */}
                          {isCursorAfter && (
                            <span
                              data-testid="staff-cursor-caret"
                              data-cursor-index={String(tokIdx + 1)}
                              aria-label={`Insertion cursor after token ${tokIdx + 1}`}
                              className="no-print pointer-events-none absolute -right-[1.5px] top-1 bottom-1 z-10 w-[2.5px] rounded-full bg-[#9B2226] shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
                            />
                          )}
                        </button>
                      );
                    })}

                    {/* Automatic Custos at Line End */}
                    {line.showCustos && nextPitch !== undefined && (
                      <div className="inline-flex flex-col items-start select-none">
                        {showRhythmicGuides && (
                          <span aria-hidden="true" className="no-print mb-1 h-4 text-[10px]">
                            {'\u00A0'}
                          </span>
                        )}
                        <span
                          className="font-meinrad block text-[#1C1917]"
                          style={{ fontSize: `${meinradPx}px` }}
                        >
                          {'v' + pua(0xEAA, Math.min(nextPitch, 11))}
                        </span>
                        <span
                          className="mt-2 font-serif text-transparent"
                          style={{ fontSize: `${lyricPx}px` }}
                          aria-hidden="true"
                        >
                          ·
                        </span>
                      </div>
                    )}

                    {/* End-of-line clickable cursor slot */}
                    {line.tokens.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlaceCursor(lineIdx, line.tokens.length);
                        }}
                        aria-label={`Place cursor at end of Line ${lineIdx + 1}`}
                        title="Click to append at end of line"
                        className="no-print ml-0.5 inline-flex min-w-[20px] flex-1 self-stretch hover:bg-[#9B2226]/5 focus-visible:outline-none"
                      />
                    )}

                    {/* Empty line prompt */}
                    {line.tokens.length === 0 && (
                      <span className="no-print ml-3 self-center text-xs italic text-[#78716C]">
                        Click a pitch below or play your MIDI keyboard to engrave neumes
                      </span>
                    )}
                  </div>
                </div>

                {/* Lyric Underlay Bar: Auto-Sync Lyrics Mode OR Bulk Line Underlay (active line only, hidden on print) */}
                {isActiveLine && (() => {
                  const targetToken = line.tokens.find(
                    (t) => t.id === selectedTokenId && tokenAcceptsSyllable(t)
                  );
                  const targetNum = targetToken
                    ? line.tokens
                        .filter((t) => tokenAcceptsSyllable(t))
                        .findIndex((t) => t.id === targetToken.id) + 1
                    : 0;
                  const totalSyllableSlots = line.tokens.filter((t) =>
                    tokenAcceptsSyllable(t)
                  ).length;

                  return (
                    <div
                      className="no-print mt-3 space-y-2 border-t border-[#EBE6DF] pt-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            role="group"
                            aria-label="Lyric underlay entry mode"
                            className="inline-flex items-center rounded border border-[#D6CEBE] bg-[#F3EFE7] p-0.5 text-[11px]"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setAutoSyncDraft('');
                                onToggleAutoSyncLyrics(true);
                              }}
                              aria-pressed={autoSyncLyrics}
                              data-testid="underlay-autosync-tab"
                              className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 font-medium transition-colors whitespace-nowrap ${
                                autoSyncLyrics
                                  ? 'bg-[#9B2226] text-white'
                                  : 'text-[#57534E] hover:text-[#1C1917]'
                              }`}
                            >
                              <Zap className="h-3 w-3" />
                              <span>Auto-Sync Lyrics</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleAutoSyncLyrics(false)}
                              aria-pressed={!autoSyncLyrics}
                              className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 font-medium transition-colors whitespace-nowrap ${
                                !autoSyncLyrics
                                  ? 'bg-white text-[#1C1917] shadow-xs'
                                  : 'text-[#57534E] hover:text-[#1C1917]'
                              }`}
                            >
                              <Type className="h-3 w-3" />
                              <span>Bulk Line</span>
                            </button>
                          </div>

                          {autoSyncLyrics && (
                            <span
                              data-testid="autosync-target-indicator"
                              className="font-mono text-[11px] text-[#57534E]"
                            >
                              {targetToken
                                ? `Target: Line ${lineIdx + 1}, Neume ${targetNum}/${totalSyllableSlots} (${targetToken.kind})`
                                : 'Add a neume above to begin auto-syncing lyrics'}
                            </span>
                          )}
                        </div>

                        {autoSyncLyrics && (
                          <div className="flex items-center gap-3 text-[11px] text-[#78716C]">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                              <input
                                type="checkbox"
                                checked={autoSyncEmptyOnly}
                                onChange={(e) => onToggleAutoSyncEmptyOnly(e.target.checked)}
                                className="h-3 w-3 accent-[#9B2226]"
                              />
                              <span>Empty slots only</span>
                            </label>
                            <span className="hidden sm:inline">
                              Space, <code className="font-mono text-[#1C1917]">-</code>, or Enter
                              advances · Backspace steps back
                            </span>
                          </div>
                        )}
                      </div>

                      {autoSyncLyrics ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <label htmlFor="auto-sync-syllable-input" className="sr-only">
                            Auto-Sync syllable input
                          </label>
                          <input
                            ref={autoSyncInputRef}
                            id="auto-sync-syllable-input"
                            data-testid="auto-sync-syllable-input"
                            type="text"
                            value={autoSyncDraft}
                            disabled={totalSyllableSlots === 0}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const { committed, draft } = splitAutoSyncInput(raw);
                              if (committed.length > 0) {
                                setAutoSyncDraft(draft);
                                onAutoSyncType(committed, draft.length > 0 ? draft : null);
                              } else {
                                setAutoSyncDraft(draft);
                                onAutoSyncType([], draft);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Tab') {
                                e.preventDefault();
                                const trimmed = autoSyncDraft.trim();
                                setAutoSyncDraft('');
                                if (trimmed.length > 0) {
                                  onAutoSyncType([trimmed], null);
                                } else {
                                  onAutoSyncStep(1);
                                }
                              } else if (e.key === 'Backspace' && autoSyncDraft.length === 0) {
                                e.preventDefault();
                                onAutoSyncStep(-1);
                              }
                            }}
                            placeholder={
                              targetToken?.syllable
                                ? `Current: "${targetToken.syllable}" — type syllable + Space or - to advance...`
                                : 'Type syllables continuously (e.g. Ad te le-va-vi)...'
                            }
                            className="flex-1 rounded-md border border-[#9B2226]/55 bg-white px-3 py-1.5 font-serif text-base text-[#1C1917] placeholder:font-sans placeholder:text-xs placeholder:text-[#78716C] focus:border-[#9B2226] focus:outline-none disabled:bg-[#F3EFE7] disabled:opacity-60"
                          />
                          <div className="inline-flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setAutoSyncDraft('');
                                onAutoSyncStep(-1);
                                autoSyncInputRef.current?.focus();
                              }}
                              aria-label="Previous syllable token"
                              className="inline-flex items-center gap-0.5 rounded-md border border-[#D6CEBE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                              <span>Prev</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = autoSyncDraft.trim();
                                setAutoSyncDraft('');
                                if (trimmed.length > 0) {
                                  onAutoSyncType([trimmed], null);
                                } else {
                                  onAutoSyncStep(1);
                                }
                                autoSyncInputRef.current?.focus();
                              }}
                              aria-label="Next syllable token"
                              className="inline-flex items-center gap-0.5 rounded-md bg-[#9B2226] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#7D1B1E] whitespace-nowrap"
                            >
                              <span>Next</span>
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <label htmlFor="bulk-lyric-input" className="sr-only">
                            Bulk hyphenated lyric underlay
                          </label>
                          <input
                            id="bulk-lyric-input"
                            type="text"
                            value={bulkLyrics}
                            onChange={(e) => setBulkLyrics(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                onApplyBulkLyrics(lineIdx, bulkLyrics);
                              }
                            }}
                            placeholder="Enter hyphenated syllables (e.g. Ad te le-va-vi a-ni-mam me-am)"
                            className="flex-1 rounded-md border border-[#D6CEBE] bg-white px-2.5 py-1 font-serif text-sm text-[#1C1917] placeholder:font-sans placeholder:text-xs placeholder:text-[#A8A29E] focus:border-[#9B2226] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => onApplyBulkLyrics(lineIdx, bulkLyrics)}
                            className="rounded-md border border-[#D6CEBE] bg-white px-3 py-1 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#9B2226] hover:text-[#9B2226] whitespace-nowrap shrink-0"
                          >
                            Apply Underlay
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}

          <div className="no-print pt-1">
            <button
              type="button"
              onClick={onAddLine}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DBD0] bg-[#FBF9F5] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#C7BEB0] hover:bg-[#F3EFE7] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Staff Line</span>
            </button>
          </div>
          </div>

          {workflowMode === 'psalm-tone' && (
            <PsalmToneSection
              psalmTone={piece.psalmTone ?? createDefaultPsalmToneForPiece(piece)}
              antiphonTitle={piece.title}
              playingTokenId={playingTokenId}
              isAuditioningTone={isAuditioningTone}
              fontState={fontState}
              zoomScale={zoomScale}
              onUpdatePsalmTone={onUpdatePsalmTone}
              onSelectPreset={onSelectPsalmTonePreset}
              onAuditionTone={onAuditionPsalmTone}
            />
          )}
        </div>
      ) : (
        /* Mode 2: Doc Pasteboard Mode — Assemble music to copy/paste straight into Word/Docs */
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917]">
                Word Processor Pasteboard (Saint Meinrad Font)
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Copy pure Meinrad glyph lines to paste directly into Microsoft Word, LibreOffice, or
                InDesign with the Meinrad font selected for manual lyric underlay.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(fullMusicOnly, 'all-music')}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#9B2226] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#7D1B1E] whitespace-nowrap"
              >
                {copiedId === 'all-music' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied Music Lines</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Meinrad Music Only</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void copyText(fullMusicAndLyrics, 'all-both')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DBD0] bg-[#FBF9F5] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
              >
                {copiedId === 'all-both' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#14532D]" />
                    <span>Copied With Lyrics</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Music + Lyrics</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {piece.lines.map((line, idx) => {
              const nextPitch =
                idx < piece.lines.length - 1 ? getFirstPitchOfLine(piece.lines[idx + 1]) : undefined;
              const encoded = encodeLineToMeinrad(line, nextPitch);
              const lyrics = line.tokens
                .map((t) => t.syllable.trim())
                .filter(Boolean)
                .join('  ');

              return (
                <div
                  key={line.id}
                  className="rounded-md border border-[#E2DBD0] bg-[#FBF9F5]/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#78716C]">
                    <span className="font-mono tabular-nums font-medium text-[#57534E]">
                      Line {idx + 1} · {line.clef} Clef · {encoded.length} glyphs
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(encoded, `pb_${line.id}`)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#9B2226] hover:bg-[#9B2226]/10"
                    >
                      {copiedId === `pb_${line.id}` ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Line {idx + 1}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Visual engraving preview */}
                  <div className="chant-scroll mt-3 overflow-x-auto rounded bg-white px-4 py-4 border border-[#EBE6DF]">
                    <div
                      className="font-meinrad whitespace-nowrap text-[#1C1917]"
                      style={{ fontSize: `${meinradPx}px` }}
                    >
                      {encoded}
                    </div>
                    {lyrics && (
                      <div className="mt-2 font-serif text-base text-[#57534E]">{lyrics}</div>
                    )}
                  </div>

                  {/* Exact Meinrad string + Unicode breakdown */}
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] font-medium text-[#78716C]">
                        Raw Meinrad String (PUA glyphs render once Meinrad font is applied)
                      </div>
                      <pre className="chant-scroll mt-1 overflow-x-auto rounded border border-[#E2DBD0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1C1917]">
                        {encoded}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[#78716C]">
                        Unicode Codepoints (Alt+X in Word)
                      </div>
                      <pre className="chant-scroll mt-1 overflow-x-auto rounded border border-[#E2DBD0] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#57534E]">
                        {formatCodepoints(encoded)}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Direct Raw Meinrad String Appender */}
          <div className="rounded-md border border-[#E2DBD0] bg-[#F3EFE7]/60 p-4">
            <label
              htmlFor="raw-meinrad-paste"
              className="block text-xs font-semibold text-[#1C1917]"
            >
              Type or Paste Raw Meinrad Keystrokes into Line {activeLineIndex + 1}
            </label>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Enter standard Saint Meinrad PC characters (e.g.{' '}
              <code className="font-mono text-[#1C1917]">fvgvFTvyg&lt;v]</code>) to append them directly.
            </p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                id="raw-meinrad-paste"
                type="text"
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="e.g. fvgvFTvyg<v]"
                className="flex-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 font-mono text-sm text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!pasteInput.trim()) return;
                  onAppendRawToLine(activeLineIndex, pasteInput);
                  setPasteInput('');
                }}
                className="rounded-md bg-[#1C1917] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524] whitespace-nowrap"
              >
                Append to Line {activeLineIndex + 1}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

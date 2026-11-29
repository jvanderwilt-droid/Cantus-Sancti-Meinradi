import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Bluetooth,
  BookOpen,
  CloudUpload,
  Keyboard,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Undo2,
  Usb,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AccidentalType,
  AppSection,
  ChantLine,
  ChantPiece,
  ChantToken,
  ClefType,
  DivisionType,
  DriveChantSummary,
  DriveItemKind,
  EditorWorkflowMode,
  LiturgicalSignType,
  NeumeKind,
  PsalmToneData,
  SpacerSize,
  StaffPos,
} from './types/chant';
import {
  PSALM_TONE_PRESETS,
  createDefaultPsalmToneForPiece,
} from './data/psalmTones';
import {
  buildDefaultShapePitches,
  clampPos,
  createLineId,
  createTokenId,
  midiToStaffPos,
  normalizeMultiPitchNeume,
  staffPosToMidi,
} from './utils/meinradEngine';
import { chantAudio } from './utils/audioSynth';
import { useMeinradFontLoader } from './utils/fontLoader';
import {
  DEFAULT_MIDI_CONFIG,
  classifyMidiClusterToToken,
  detectBreathDivisionForGap,
  findAdjacentSyllableTarget,
  findFirstAvailableSyllableTarget,
  parseSyllableUnderlay,
  tokenAcceptsSyllable,
  type TimedMidiNote,
} from './utils/midiSequenceEngine';
import {
  connectBleMidi,
  connectMidiInputs,
  isBleMidiSupported,
  isWebMidiSupported,
  type MidiConnectionHandle,
  type MidiDeviceInfo,
  type MidiNoteEvent,
  type MidiStatus,
} from './utils/midiInput';
import {
  backspaceAtCursor,
  clampCursor,
  deleteAtCursor,
  insertTokenAtCursor,
  moveCursorHorizontal,
  moveCursorToLineEdge,
  placeCursorAtGap,
  selectTokenAt,
  type EditorCursor,
} from './utils/editorCursor';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from './utils/googleAuth';
import {
  DriveAuthError,
  buildDriveExcerptPayload,
  buildDriveSnippetPayload,
  cloneSnippetTokensWithFreshIds,
  convertSnippetToChantPiece,
  createDriveItem,
  createDriveTextItem,
  deleteDriveItem,
  downloadDriveItem,
  downloadDriveTextItem,
  listDriveChantItems,
  updateDriveItem,
  updateDriveTextItem,
} from './utils/googleDrive';
import {
  createBlankChant,
  duplicateChant,
  loadArchive,
  saveArchive,
  validateImportedChants,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { FolioCanvas } from './components/FolioCanvas';
import {
  ChantInputDeck,
  requiredNotesForNeume,
  type EntryModifiers,
} from './components/ChantInputDeck';
import { ArchiveView } from './components/ArchiveView';
import { GlyphChartView } from './components/GlyphChartView';
import { GuideView } from './components/GuideView';
import { ExportModal } from './components/ExportModal';
import { DriveSaveModal } from './components/DriveSaveModal';
import { DriveConfirmModal, type DriveConfirmRequest } from './components/DriveConfirmModal';
import { NeumeReferencePopup } from './components/NeumeReferencePopup';
import { OfflineIndicator } from './components/OfflineIndicator';

const STAFF_CLEFS: { id: ClefType; label: string }[] = [
  { id: 'C4', label: 'C4' },
  { id: 'C3', label: 'C3' },
  { id: 'C2', label: 'C2' },
  { id: 'C1', label: 'C1' },
  { id: 'F3', label: 'F3' },
  { id: 'F2', label: 'F2' },
];

const LITURGICAL_TYPES = [
  'Introit',
  'Antiphon',
  'Kyriale',
  'Hymn',
  'Responsory',
  'Psalm Tone',
  'Sequence',
  'Excerpt',
];

const MODES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'Tonus Peregrinus', 'Free'];

const QWERTY_PITCH_MAP: Record<string, StaffPos> = {
  '=': 0,
  a: 1,
  s: 2,
  d: 3,
  f: 4,
  g: 5,
  h: 6,
  j: 7,
  k: 8,
  l: 9,
  ';': 10,
};

export default function App() {
  const [pieces, setPieces] = useState<ChantPiece[]>(() => loadArchive());
  const [activePieceId, setActivePieceId] = useState<string>(() => loadArchive()[0]?.id ?? '');
  const [section, setSection] = useState<AppSection>('engraver');
  const [workflowMode, setWorkflowMode] = useState<EditorWorkflowMode>('score');
  const [showScoreDetails, setShowScoreDetails] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [refPopupOpen, setRefPopupOpen] = useState(false);

  // Font readiness via CSS Font Loading API
  const fontState = useMeinradFontLoader();

  // Selection, Insertion Caret & Engraving state
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [cursorIndex, setCursorIndex] = useState<number>(() => {
    const initial = loadArchive()[0];
    return initial?.lines[0]?.tokens.length ?? 0;
  });
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(() => {
    const initial = loadArchive()[0];
    const toks = initial?.lines[0]?.tokens ?? [];
    return toks[toks.length - 1]?.id ?? null;
  });
  const [activeNeume, setActiveNeume] = useState<NeumeKind>('punctum');
  const [entryStyle, setEntryStyle] = useState<'multi' | 'auto' | 'smart-midi'>('multi');
  const [pendingPitches, setPendingPitches] = useState<StaffPos[]>([]);
  const pendingBufferRef = useRef<
    Array<{ pos: StaffPos; timestampMs: number; accidental?: AccidentalType }>
  >([]);
  const [showRhythmicGuides, setShowRhythmicGuides] = useState(true);
  const [autoSyncLyrics, setAutoSyncLyrics] = useState(false);
  const [autoSyncEmptyOnly, setAutoSyncEmptyOnly] = useState(false);
  const [modifiers, setModifiers] = useState<EntryModifiers>({
    mora: false,
    episema: false,
    ictus: false,
    accidental: null,
  });
  const [qwertyPitchMode, setQwertyPitchMode] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  // Undo / Redo history for active piece
  const [undoStack, setUndoStack] = useState<ChantPiece[]>([]);
  const [redoStack, setRedoStack] = useState<ChantPiece[]>([]);

  // Audio playback
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAuditioningTone, setIsAuditioningTone] = useState(false);
  const [tempoBpm, setTempoBpm] = useState(108);
  const [playingTokenId, setPlayingTokenId] = useState<string | null>(null);

  // USB Web MIDI + Bluetooth LE MIDI & Smart MIDI Flow sequence state
  const [usbMidiStatus, setUsbMidiStatus] = useState<MidiStatus>('idle');
  const [usbMidiDevices, setUsbMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [selectedMidiDeviceId, setSelectedMidiDeviceId] = useState<string | 'all'>('all');
  const [bleMidiStatus, setBleMidiStatus] = useState<MidiStatus>('idle');
  const [bleMidiDevice, setBleMidiDevice] = useState<MidiDeviceInfo | null>(null);
  const [midiErrorNotice, setMidiErrorNotice] = useState<string | null>(null);
  const [midiTranspose, setMidiTranspose] = useState(0);
  const [lastMidiPitch, setLastMidiPitch] = useState<{
    pos: StaffPos;
    pitchName: string;
    midi: number;
    channel?: number;
  } | null>(null);
  const usbMidiHandleRef = useRef<MidiConnectionHandle | null>(null);
  const bleMidiCleanupRef = useRef<(() => void) | null>(null);
  const smartClusterRef = useRef<TimedMidiNote[]>([]);
  const smartFlushTimerRef = useRef<number | null>(null);
  const lastMidiTimeRef = useRef<number | null>(null);

  // Google Drive integration state (OAuth token lives in memory via googleAuth.ts)
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveSignedIn, setDriveSignedIn] = useState(false);
  const [driveSigningIn, setDriveSigningIn] = useState(false);
  const [driveItems, setDriveItems] = useState<DriveChantSummary[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveBusyId, setDriveBusyId] = useState<string | null>(null);
  const [driveSaveBusy, setDriveSaveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveNotice, setDriveNotice] = useState<string | null>(null);
  const [driveSaveModal, setDriveSaveModal] = useState<{
    open: boolean;
    kind: DriveItemKind;
  }>({ open: false, kind: 'excerpt' });
  const [driveConfirm, setDriveConfirm] = useState<DriveConfirmRequest | null>(null);
  const [driveConfirmBusy, setDriveConfirmBusy] = useState(false);

  const showDriveNotice = useCallback((message: string) => {
    setDriveNotice(message);
    window.setTimeout(() => {
      setDriveNotice((curr) => (curr === message ? null : curr));
    }, 4500);
  }, []);

  const refreshDriveLibrary = useCallback(async (explicitToken?: string) => {
    const token = explicitToken ?? (await getAccessToken());
    if (!token) {
      setDriveSignedIn(false);
      return;
    }
    setDriveLoading(true);
    setDriveError(null);
    try {
      const items = await listDriveChantItems(token);
      setDriveItems(items);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setDriveSignedIn(false);
        setDriveError(err.message);
      } else {
        setDriveError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
      }
    } finally {
      setDriveLoading(false);
    }
  }, []);

  useEffect(() => {
    return initGoogleAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveSignedIn(true);
        void refreshDriveLibrary(token);
      },
      () => {
        setDriveSignedIn(false);
      }
    );
  }, [refreshDriveLibrary]);

  const handleDriveSignIn = useCallback(async () => {
    setDriveSigningIn(true);
    setDriveError(null);
    try {
      const session = await googleSignIn();
      setDriveUser(session.user);
      setDriveSignedIn(true);
      await refreshDriveLibrary(session.accessToken);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setDriveSigningIn(false);
    }
  }, [refreshDriveLibrary]);

  const handleDriveSignOut = useCallback(async () => {
    await googleSignOut();
    setDriveUser(null);
    setDriveSignedIn(false);
    setDriveItems([]);
    setDriveError(null);
  }, []);

  // Persist archive to localStorage whenever pieces change
  useEffect(() => {
    saveArchive(pieces);
  }, [pieces]);

  const activePiece = pieces.find((p) => p.id === activePieceId) ?? pieces[0];
  const safeCursor = clampCursor(activePiece.lines, {
    lineIndex: activeLineIndex,
    cursorIndex,
    selectedTokenId,
  });
  const safeLineIdx = safeCursor.lineIndex;
  const safeCursorIdx = safeCursor.cursorIndex;
  const activeLine = activePiece.lines[safeLineIdx];

  const selectedTokenIndex = activeLine.tokens.findIndex(
    (t) => t.id === safeCursor.selectedTokenId
  );
  const selectedToken = selectedTokenIndex >= 0 ? activeLine.tokens[selectedTokenIndex] : null;

  // Synchronous ref mirror of cursor so rapid MIDI bursts / double-inserts never use stale closures
  const cursorRef = useRef<EditorCursor>(safeCursor);
  cursorRef.current = safeCursor;
  const activePieceRef = useRef<ChantPiece>(activePiece);
  activePieceRef.current = activePiece;

  const applyCursor = useCallback((next: EditorCursor) => {
    cursorRef.current = next;
    setActiveLineIndex(next.lineIndex);
    setCursorIndex(next.cursorIndex);
    setSelectedTokenId(next.selectedTokenId);
  }, []);

  // Update active piece with undo snapshot
  const commitPieceUpdate = useCallback(
    (updater: (current: ChantPiece) => ChantPiece, recordHistory = true) => {
      setPieces((prev) => {
        const idx = prev.findIndex((p) => p.id === activePiece.id);
        if (idx === -1) return prev;
        const current = prev[idx];
        const next = { ...updater(current), updatedAt: new Date().toISOString() };
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-39), current]);
          setRedoStack([]);
        }
        const copy = [...prev];
        copy[idx] = next;
        return copy;
      });
    },
    [activePiece.id]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const previous = prevUndo[prevUndo.length - 1];
      setRedoStack((r) => [...r, activePiece]);
      setPieces((all) => all.map((p) => (p.id === activePiece.id ? previous : p)));
      const clamped = clampCursor(previous.lines, cursorRef.current);
      applyCursor(clamped);
      return prevUndo.slice(0, -1);
    });
  }, [activePiece, applyCursor]);

  const handleRedo = useCallback(() => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const nextPiece = prevRedo[prevRedo.length - 1];
      setUndoStack((u) => [...u, activePiece]);
      setPieces((all) => all.map((p) => (p.id === activePiece.id ? nextPiece : p)));
      const clamped = clampCursor(nextPiece.lines, cursorRef.current);
      applyCursor(clamped);
      return prevRedo.slice(0, -1);
    });
  }, [activePiece, applyCursor]);

  const insertTokenIntoActiveLine = useCallback(
    (newToken: ChantToken) => {
      const currentCursor = cursorRef.current;
      // Compute next cursor position immediately and mirror into ref so consecutive calls in the same tick stay ordered
      const predictedNext: EditorCursor = {
        lineIndex: currentCursor.lineIndex,
        cursorIndex: currentCursor.cursorIndex + 1,
        selectedTokenId: newToken.id,
      };
      cursorRef.current = predictedNext;

      commitPieceUpdate((curr) => {
        const res = insertTokenAtCursor(curr.lines, currentCursor, newToken);
        return { ...curr, lines: res.lines };
      });
      setActiveLineIndex(predictedNext.lineIndex);
      setCursorIndex(predictedNext.cursorIndex);
      setSelectedTokenId(predictedNext.selectedTokenId);
    },
    [commitPieceUpdate]
  );

  const clearPendingBuffer = useCallback(() => {
    pendingBufferRef.current = [];
    setPendingPitches([]);
  }, []);

  // Flush buffered Smart MIDI notes into a single classified Solesmes neume token
  const flushSmartMidiCluster = useCallback(() => {
    if (smartFlushTimerRef.current !== null) {
      window.clearTimeout(smartFlushTimerRef.current);
      smartFlushTimerRef.current = null;
    }
    const batch = smartClusterRef.current;
    if (batch.length === 0) return;
    smartClusterRef.current = [];
    clearPendingBuffer();

    const line = activePieceRef.current.lines[cursorRef.current.lineIndex] ?? activePieceRef.current.lines[0];
    const token = classifyMidiClusterToToken(batch, line.clef, midiTranspose, activeNeume);
    if (!token) return;

    const decorated: ChantToken = {
      ...token,
      mora: modifiers.mora || undefined,
      episema: modifiers.episema || undefined,
      ictus: modifiers.ictus || undefined,
      accidental: modifiers.accidental ?? token.accidental,
    };
    insertTokenIntoActiveLine(decorated);
    setModifiers({ mora: false, episema: false, ictus: false, accidental: null });
  }, [activeNeume, clearPendingBuffer, insertTokenIntoActiveLine, midiTranspose, modifiers]);

  // Queue a timed MIDI pitch in Smart MIDI Flow mode (auto-detects breath pauses + neume shapes)
  const enqueueSmartMidiNote = useCallback(
    (midi: number) => {
      const now = performance.now();
      const line = activePieceRef.current.lines[cursorRef.current.lineIndex] ?? activePieceRef.current.lines[0];

      // If starting a fresh neume after a musical pause, insert a breathing mark automatically
      if (smartClusterRef.current.length === 0 && lastMidiTimeRef.current !== null) {
        const gapMs = now - lastMidiTimeRef.current;
        const autoDiv = detectBreathDivisionForGap(gapMs, DEFAULT_MIDI_CONFIG);
        const tokenBeforeCaret =
          cursorRef.current.cursorIndex > 0
            ? line.tokens[cursorRef.current.cursorIndex - 1]
            : undefined;
        if (autoDiv && tokenBeforeCaret && tokenBeforeCaret.kind !== 'division') {
          insertTokenIntoActiveLine({
            id: createTokenId(),
            kind: 'division',
            division: autoDiv,
            pitches: [],
            syllable: '',
            trailingSpace: 1,
          });
        }
      }

      lastMidiTimeRef.current = now;
      const mapped = midiToStaffPos(midi, line.clef, midiTranspose);
      smartClusterRef.current = [...smartClusterRef.current, { midi, timestampMs: now }];
      setPendingPitches(
        smartClusterRef.current.map((n) => midiToStaffPos(n.midi, line.clef, midiTranspose).pos)
      );

      if (smartFlushTimerRef.current !== null) {
        window.clearTimeout(smartFlushTimerRef.current);
      }

      if (smartClusterRef.current.length >= 4) {
        flushSmartMidiCluster();
      } else {
        smartFlushTimerRef.current = window.setTimeout(() => {
          flushSmartMidiCluster();
        }, DEFAULT_MIDI_CONFIG.neumeWindowMs);
      }

      return mapped;
    },
    [flushSmartMidiCluster, insertTokenIntoActiveLine, midiTranspose]
  );

  // Core pitch entry handler (used by click-on-staff rail, QWERTY mode, and USB/Bluetooth MIDI)
  const handlePitchInput = useCallback(
    (pos: StaffPos, explicitAccidental?: AccidentalType, rawMidiOverride?: number) => {
      const accToUse = explicitAccidental ?? modifiers.accidental ?? undefined;
      const line = activePieceRef.current.lines[cursorRef.current.lineIndex] ?? activePieceRef.current.lines[0];
      // Play soft monastic preview tone at the mapped (transposed) pitch
      const mappedMidi = staffPosToMidi(pos, line.clef, Boolean(line.bFlatKey), accToUse);
      chantAudio.playMidiNote(mappedMidi, 0.34);

      // Smart MIDI Flow mode groups legato notes by melodic interval & inserts breathing marks on pauses
      if (entryStyle === 'smart-midi') {
        enqueueSmartMidiNote(rawMidiOverride ?? mappedMidi);
        return;
      }

      const needed = entryStyle === 'multi' ? requiredNotesForNeume(activeNeume) : 1;

      if (needed === 1) {
        const pitches =
          entryStyle === 'auto' ? buildDefaultShapePitches(activeNeume, pos) : [pos];
        const token: ChantToken = {
          id: createTokenId(),
          kind: activeNeume,
          pitches,
          syllable: '',
          mora: modifiers.mora || undefined,
          episema: modifiers.episema || undefined,
          ictus: modifiers.ictus || undefined,
          accidental: accToUse,
          trailingSpace: 1,
        };
        insertTokenIntoActiveLine(token);
        setModifiers({ mora: false, episema: false, ictus: false, accidental: null });
        return;
      }

      // Multi-pitch buffer (synchronous ref) for simultaneous MIDI chords AND sequential pitch entry
      // across ALL intervals (Podatus, Clivis, Epiphonus, Cephalicus, Quilisma, Torculus, Porrectus, Climacus, Scandicus).
      const now = performance.now();
      const nextBuffer = [
        ...pendingBufferRef.current,
        { pos, timestampMs: now, accidental: accToUse },
      ];
      if (nextBuffer.length < needed) {
        pendingBufferRef.current = nextBuffer;
        setPendingPitches(nextBuffer.map((n) => n.pos));
        return;
      }

      const spanMs =
        nextBuffer.length >= 2
          ? nextBuffer[nextBuffer.length - 1].timestampMs - nextBuffer[0].timestampMs
          : Infinity;
      const isChord = nextBuffer.length >= 2 && spanMs <= DEFAULT_MIDI_CONFIG.chordWindowMs;
      const rawPitches = nextBuffer.map((n) => n.pos);
      const firstAcc = nextBuffer.find((n) => n.accidental)?.accidental ?? accToUse;

      pendingBufferRef.current = [];
      setPendingPitches([]);

      const normalized = normalizeMultiPitchNeume(activeNeume, rawPitches, { isChord });
      const token: ChantToken = {
        id: createTokenId(),
        kind: normalized.kind,
        pitches: normalized.pitches,
        syllable: '',
        mora: modifiers.mora || undefined,
        episema: modifiers.episema || undefined,
        ictus: modifiers.ictus || undefined,
        accidental: firstAcc,
        trailingSpace: 1,
      };
      insertTokenIntoActiveLine(token);
      setModifiers({ mora: false, episema: false, ictus: false, accidental: null });
    },
    [
      activeNeume,
      enqueueSmartMidiNote,
      entryStyle,
      insertTokenIntoActiveLine,
      modifiers,
    ]
  );

  // Stable refs for live USB & Bluetooth MIDI note callbacks
  const pitchInputRef = useRef(handlePitchInput);
  pitchInputRef.current = handlePitchInput;
  const clefRef = useRef(activeLine.clef);
  clefRef.current = activeLine.clef;
  const transposeRef = useRef(midiTranspose);
  transposeRef.current = midiTranspose;

  const handleIncomingMidiNote = useCallback((evt: MidiNoteEvent) => {
    const mapped = midiToStaffPos(evt.note, clefRef.current, transposeRef.current);
    setLastMidiPitch({
      pos: mapped.pos,
      pitchName: mapped.pitchName,
      midi: evt.note,
      channel: evt.channel,
    });
    pitchInputRef.current(mapped.pos, mapped.accidental, evt.note);
    window.setTimeout(() => {
      setLastMidiPitch((curr) => (curr?.midi === evt.note ? null : curr));
    }, 550);
  }, []);

  const handleToggleUsbMidi = async () => {
    if (usbMidiHandleRef.current) {
      usbMidiHandleRef.current.disconnect();
      usbMidiHandleRef.current = null;
      setUsbMidiStatus('idle');
      setUsbMidiDevices([]);
      setSelectedMidiDeviceId('all');
      setMidiErrorNotice(null);
      return;
    }

    setMidiErrorNotice(null);
    const handle = await connectMidiInputs(
      handleIncomingMidiNote,
      (devices, status, errorMessage) => {
        setUsbMidiDevices(devices);
        setUsbMidiStatus(status);
        setMidiErrorNotice(errorMessage ?? null);
      },
      { selectedDeviceId: selectedMidiDeviceId }
    );
    usbMidiHandleRef.current = handle;
  };

  const handleRescanUsbMidi = async () => {
    if (!usbMidiHandleRef.current) {
      await handleToggleUsbMidi();
      return;
    }
    setMidiErrorNotice(null);
    await usbMidiHandleRef.current.rescan();
  };

  const handleSelectUsbMidiDevice = (deviceId: string | 'all') => {
    setSelectedMidiDeviceId(deviceId);
    usbMidiHandleRef.current?.setSelectedDeviceId(deviceId);
  };

  const handleToggleBleMidi = async () => {
    if (bleMidiCleanupRef.current) {
      bleMidiCleanupRef.current();
      bleMidiCleanupRef.current = null;
      setBleMidiStatus('idle');
      setBleMidiDevice(null);
      setMidiErrorNotice(null);
      return;
    }

    setMidiErrorNotice(null);
    const cleanup = await connectBleMidi(
      handleIncomingMidiNote,
      (device, status, errorMessage) => {
        setBleMidiDevice(device);
        setBleMidiStatus(status);
        if (errorMessage) {
          setMidiErrorNotice(errorMessage);
        } else if (status === 'connected') {
          setMidiErrorNotice(null);
        }
      }
    );
    bleMidiCleanupRef.current = cleanup;
  };

  useEffect(() => {
    return () => {
      usbMidiHandleRef.current?.disconnect();
      bleMidiCleanupRef.current?.();
      if (smartFlushTimerRef.current !== null) window.clearTimeout(smartFlushTimerRef.current);
      chantAudio.stopAll();
    };
  }, []);

  // Cursor movement, Backspace, Forward Delete, and per-note / whole-neume pitch nudging
  const handleMoveCursor = useCallback(
    (direction: -1 | 1) => {
      clearPendingBuffer();
      const next = moveCursorHorizontal(activePieceRef.current.lines, cursorRef.current, direction);
      applyCursor(next);
    },
    [applyCursor, clearPendingBuffer]
  );

  const handleJumpCursorEdge = useCallback(
    (edge: 'start' | 'end') => {
      clearPendingBuffer();
      const next = moveCursorToLineEdge(activePieceRef.current.lines, cursorRef.current, edge);
      applyCursor(next);
    },
    [applyCursor, clearPendingBuffer]
  );

  const handlePlaceCursor = useCallback(
    (lineIdx: number, gapIndex: number) => {
      clearPendingBuffer();
      const next = placeCursorAtGap(activePieceRef.current.lines, lineIdx, gapIndex);
      applyCursor(next);
    },
    [applyCursor, clearPendingBuffer]
  );

  const handleBackspace = useCallback(() => {
    if (pendingBufferRef.current.length > 0) {
      pendingBufferRef.current = pendingBufferRef.current.slice(0, -1);
      setPendingPitches(pendingBufferRef.current.map((n) => n.pos));
      return;
    }
    const currentCursor = cursorRef.current;
    const res = backspaceAtCursor(activePieceRef.current.lines, currentCursor);
    if (!res.deleted) return;
    applyCursor(res.cursor);
    commitPieceUpdate((curr) => {
      const updated = backspaceAtCursor(curr.lines, currentCursor);
      return { ...curr, lines: updated.lines };
    });
  }, [applyCursor, commitPieceUpdate]);

  const handleDeleteForward = useCallback(() => {
    if (pendingBufferRef.current.length > 0) {
      clearPendingBuffer();
      return;
    }
    const currentCursor = cursorRef.current;
    const res = deleteAtCursor(activePieceRef.current.lines, currentCursor);
    if (!res.deleted) return;
    applyCursor(res.cursor);
    commitPieceUpdate((curr) => {
      const updated = deleteAtCursor(curr.lines, currentCursor);
      return { ...curr, lines: updated.lines };
    });
  }, [applyCursor, clearPendingBuffer, commitPieceUpdate]);

  const handleUpdateSelectedToken = useCallback(
    (patch: Partial<ChantToken>) => {
      const cur = cursorRef.current;
      if (!cur.selectedTokenId) return;
      const targetId = cur.selectedTokenId;
      const targetLine = cur.lineIndex;
      commitPieceUpdate((curr) => ({
        ...curr,
        lines: curr.lines.map((line, i) =>
          i !== targetLine
            ? line
            : {
                ...line,
                tokens: line.tokens.map((t) => (t.id === targetId ? { ...t, ...patch } : t)),
              }
        ),
      }));
    },
    [commitPieceUpdate]
  );

  const handleNudgeSelectedPitch = useCallback(
    (delta: number, noteIndex?: number) => {
      const cur = cursorRef.current;
      const line = activePieceRef.current.lines[cur.lineIndex];
      const tok = line?.tokens.find((t) => t.id === cur.selectedTokenId);
      if (!tok || tok.pitches.length === 0) return;

      const nudged =
        noteIndex !== undefined
          ? tok.pitches.map((p, idx) => (idx === noteIndex ? clampPos(p + delta) : p))
          : tok.pitches.map((p) => clampPos(p + delta));
      handleUpdateSelectedToken({ pitches: nudged });
      const auditionPitch = noteIndex !== undefined ? nudged[noteIndex] ?? nudged[0] : nudged[0];
      const previewMidi = staffPosToMidi(auditionPitch, line.clef, Boolean(line.bFlatKey), tok.accidental);
      chantAudio.playMidiNote(previewMidi, 0.25);
    },
    [handleUpdateSelectedToken]
  );

  // Global Engraver keyboard navigation & editing (ArrowLeft, ArrowRight, Backspace, Delete, Home, End, ArrowUp/Down, Undo/Redo, plus optional QWERTY Pitch Mode)
  useEffect(() => {
    if (section !== 'engraver') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTextInput) return;
      if (exportOpen || driveSaveModal.open || driveConfirm !== null) return;

      // Undo / Redo shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y)
      if (e.metaKey || e.ctrlKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            handleRedo();
          } else {
            handleUndo();
          }
          return;
        }
        if (lower === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        return;
      }

      if (e.altKey) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleMoveCursor(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleMoveCursor(1);
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        handleJumpCursorEdge('start');
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        handleJumpCursorEdge('end');
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        handleDeleteForward();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.shiftKey) {
          const prevLine = Math.max(0, cursorRef.current.lineIndex - 1);
          const toks = activePieceRef.current.lines[prevLine]?.tokens ?? [];
          applyCursor(placeCursorAtGap(activePieceRef.current.lines, prevLine, toks.length));
        } else {
          handleNudgeSelectedPitch(1);
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.shiftKey) {
          const nextLine = Math.min(
            activePieceRef.current.lines.length - 1,
            cursorRef.current.lineIndex + 1
          );
          const toks = activePieceRef.current.lines[nextLine]?.tokens ?? [];
          applyCursor(placeCursorAtGap(activePieceRef.current.lines, nextLine, toks.length));
        } else {
          handleNudgeSelectedPitch(-1);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (pendingBufferRef.current.length > 0) {
          e.preventDefault();
          clearPendingBuffer();
        } else if (refPopupOpen) {
          e.preventDefault();
          setRefPopupOpen(false);
        }
        return;
      }

      // Optional direct Meinrad QWERTY pitch & barline shortcuts
      if (!qwertyPitchMode) return;

      if (e.key in QWERTY_PITCH_MAP) {
        e.preventDefault();
        handlePitchInput(QWERTY_PITCH_MAP[e.key]);
      } else if (e.key === '[') {
        e.preventDefault();
        insertTokenIntoActiveLine({
          id: createTokenId(),
          kind: 'division',
          division: 'minima',
          pitches: [],
          syllable: '',
          trailingSpace: 1,
        });
      } else if (e.key === '{') {
        e.preventDefault();
        insertTokenIntoActiveLine({
          id: createTokenId(),
          kind: 'division',
          division: 'minor',
          pitches: [],
          syllable: '',
          trailingSpace: 1,
        });
      } else if (e.key === ']') {
        e.preventDefault();
        insertTokenIntoActiveLine({
          id: createTokenId(),
          kind: 'division',
          division: 'maior',
          pitches: [],
          syllable: '',
          trailingSpace: 1,
        });
      } else if (e.key === '}') {
        e.preventDefault();
        insertTokenIntoActiveLine({
          id: createTokenId(),
          kind: 'division',
          division: 'finalis',
          pitches: [],
          syllable: '',
          trailingSpace: 0,
        });
      } else if (e.key === '\\') {
        e.preventDefault();
        insertTokenIntoActiveLine({
          id: createTokenId(),
          kind: 'division',
          division: 'virgula',
          pitches: [],
          syllable: '',
          trailingSpace: 1,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    applyCursor,
    clearPendingBuffer,
    driveConfirm,
    driveSaveModal.open,
    exportOpen,
    handleBackspace,
    handleDeleteForward,
    handleJumpCursorEdge,
    handleMoveCursor,
    handleNudgeSelectedPitch,
    handlePitchInput,
    handleRedo,
    handleUndo,
    insertTokenIntoActiveLine,
    qwertyPitchMode,
    refPopupOpen,
    section,
  ]);

  // Playback controls (Full chant, single-line audio error checking, & Psalm Tone audition)
  const handleTogglePlay = () => {
    if (isPlaying || isAuditioningTone) {
      chantAudio.stopAll();
      setIsPlaying(false);
      setIsAuditioningTone(false);
      setPlayingTokenId(null);
      return;
    }
    setIsPlaying(true);
    chantAudio.playPiece(
      activePiece,
      tempoBpm,
      (_lineIdx, tokId) => setPlayingTokenId(tokId),
      () => {
        setIsPlaying(false);
        setPlayingTokenId(null);
      }
    );
  };

  const handlePlayLine = (lineIdx: number) => {
    const targetLine = activePiece.lines[lineIdx];
    const isThisLinePlaying = Boolean(
      isPlaying && playingTokenId && targetLine?.tokens.some((t) => t.id === playingTokenId)
    );
    if (isThisLinePlaying) {
      chantAudio.stopAll();
      setIsPlaying(false);
      setIsAuditioningTone(false);
      setPlayingTokenId(null);
      return;
    }
    setIsAuditioningTone(false);
    setActiveLineIndex(lineIdx);
    setIsPlaying(true);
    chantAudio.playLine(
      activePiece,
      lineIdx,
      tempoBpm,
      (_idx, tokId) => setPlayingTokenId(tokId),
      () => {
        setIsPlaying(false);
        setPlayingTokenId(null);
      }
    );
  };

  const handleSelectWorkflowMode = (mode: EditorWorkflowMode) => {
    setWorkflowMode(mode);
    if (mode === 'psalm-tone' && !activePiece.psalmTone) {
      commitPieceUpdate(
        (curr) => ({
          ...curr,
          psalmTone: curr.psalmTone ?? createDefaultPsalmToneForPiece(curr),
        }),
        false
      );
    }
  };

  const handleUpdatePsalmTone = useCallback(
    (patch: Partial<PsalmToneData>) => {
      commitPieceUpdate(
        (curr) => ({
          ...curr,
          psalmTone: {
            ...(curr.psalmTone ?? createDefaultPsalmToneForPiece(curr)),
            ...patch,
          },
        }),
        false
      );
    },
    [commitPieceUpdate]
  );

  const handleSelectPsalmTonePreset = useCallback(
    (presetId: string) => {
      const preset = PSALM_TONE_PRESETS.find((p) => p.id === presetId) ?? PSALM_TONE_PRESETS[0];
      commitPieceUpdate((curr) => ({
        ...curr,
        psalmTone: {
          ...(curr.psalmTone ?? createDefaultPsalmToneForPiece(curr)),
          tonePresetId: preset.id,
          toneLine: preset.buildLine(),
        },
      }));
    },
    [commitPieceUpdate]
  );

  const handleAuditionPsalmTone = () => {
    if (isAuditioningTone) {
      chantAudio.stopAll();
      setIsAuditioningTone(false);
      setIsPlaying(false);
      setPlayingTokenId(null);
      return;
    }
    chantAudio.stopAll();
    const toneData = activePiece.psalmTone ?? createDefaultPsalmToneForPiece(activePiece);
    setIsPlaying(false);
    setIsAuditioningTone(true);
    chantAudio.playPiece(
      { ...activePiece, lines: [toneData.toneLine] },
      tempoBpm,
      (_lineIdx, tokId) => setPlayingTokenId(tokId),
      () => {
        setIsAuditioningTone(false);
        setPlayingTokenId(null);
      }
    );
  };

  const handleApplyBulkLyrics = (lineIdx: number, rawText: string) => {
    const syllables = parseSyllableUnderlay(rawText);
    commitPieceUpdate((curr) => ({
      ...curr,
      lines: curr.lines.map((line, i) => {
        if (i !== lineIdx) return line;
        let sylCursor = 0;
        const tokens = line.tokens.map((tok) => {
          if (!tokenAcceptsSyllable(tok)) {
            return tok;
          }
          const nextSyl = syllables[sylCursor] ?? '';
          sylCursor += 1;
          return { ...tok, syllable: nextSyl };
        });
        return { ...line, tokens };
      }),
    }));
  };

  // Auto-Sync Lyrics mode: automatically highlights the next available syllable-accepting chant token
  const handleToggleAutoSyncLyrics = useCallback(
    (enabled: boolean) => {
      setAutoSyncLyrics(enabled);
      if (!enabled) return;

      const currentValid = activeLine.tokens.find(
        (t) => t.id === selectedTokenId && tokenAcceptsSyllable(t)
      );
      if (currentValid && (!autoSyncEmptyOnly || currentValid.syllable.trim().length === 0)) {
        return;
      }

      const target = findFirstAvailableSyllableTarget(activePiece.lines, safeLineIdx);
      if (target) {
        setActiveLineIndex(target.lineIdx);
        setSelectedTokenId(target.tokenId);
      }
    },
    [activeLine.tokens, activePiece.lines, autoSyncEmptyOnly, safeLineIdx, selectedTokenId]
  );

  const handleAutoSyncStep = useCallback(
    (direction: 1 | -1) => {
      const next = findAdjacentSyllableTarget(
        activePiece.lines,
        safeLineIdx,
        selectedTokenId,
        direction,
        direction === 1 ? autoSyncEmptyOnly : false
      );
      if (next) {
        setActiveLineIndex(next.lineIdx);
        setSelectedTokenId(next.tokenId);
      }
    },
    [activePiece.lines, autoSyncEmptyOnly, safeLineIdx, selectedTokenId]
  );

  const handleAutoSyncType = useCallback(
    (committed: string[], liveDraft: string | null) => {
      // Resolve the starting syllable-accepting token
      let currLineIdx = safeLineIdx;
      let currTokId = selectedTokenId;
      const isCurrentValid = Boolean(
        currTokId &&
          activePiece.lines[currLineIdx]?.tokens.some(
            (t) => t.id === currTokId && tokenAcceptsSyllable(t)
          )
      );
      if (!isCurrentValid) {
        const first = findFirstAvailableSyllableTarget(activePiece.lines, safeLineIdx);
        if (!first) return;
        currLineIdx = first.lineIdx;
        currTokId = first.tokenId;
      }

      if (committed.length === 0) {
        // Real-time character preview on the currently highlighted neume
        const draftVal = liveDraft ?? '';
        const targetLine = currLineIdx;
        const targetId = currTokId!;
        commitPieceUpdate(
          (curr) => ({
            ...curr,
            lines: curr.lines.map((line, lIdx) =>
              lIdx !== targetLine
                ? line
                : {
                    ...line,
                    tokens: line.tokens.map((tok) =>
                      tok.id === targetId ? { ...tok, syllable: draftVal } : tok
                    ),
                  }
            ),
          }),
          false
        );
        setActiveLineIndex(targetLine);
        setSelectedTokenId(targetId);
        return;
      }

      // Apply each committed syllable sequentially across syllable-accepting tokens and advance highlight
      const updatedLines = activePiece.lines.map((l) => ({
        ...l,
        tokens: l.tokens.map((t) => ({ ...t })),
      }));

      let cursorLine = currLineIdx;
      let cursorTokenId: string | null = currTokId;

      for (const syl of committed) {
        if (!cursorTokenId) break;
        const line = updatedLines[cursorLine];
        const tok = line?.tokens.find((t) => t.id === cursorTokenId);
        if (tok) {
          tok.syllable = syl;
        }
        const next = findAdjacentSyllableTarget(
          updatedLines,
          cursorLine,
          cursorTokenId,
          1,
          autoSyncEmptyOnly
        );
        if (next) {
          cursorLine = next.lineIdx;
          cursorTokenId = next.tokenId;
        } else {
          // Reached the final syllable-accepting token; keep it highlighted
          break;
        }
      }

      // If trailing characters remain (e.g. from pasting "Ad te le-va"), preview them on the new target
      if (liveDraft !== null && liveDraft.length > 0 && cursorTokenId) {
        const tok = updatedLines[cursorLine]?.tokens.find((t) => t.id === cursorTokenId);
        if (tok) {
          tok.syllable = liveDraft;
        }
      }

      commitPieceUpdate((curr) => ({ ...curr, lines: updatedLines }), true);
      setActiveLineIndex(cursorLine);
      setSelectedTokenId(cursorTokenId);
    },
    [activePiece.lines, autoSyncEmptyOnly, commitPieceUpdate, safeLineIdx, selectedTokenId]
  );

  // Line & token mutation helpers
  const handleUpdateLineSettings = (lineIdx: number, patch: Partial<ChantLine>) => {
    commitPieceUpdate((curr) => ({
      ...curr,
      lines: curr.lines.map((l, i) => (i === lineIdx ? { ...l, ...patch } : l)),
    }));
  };

  const handleAddLine = () => {
    const newLine: ChantLine = {
      id: createLineId(),
      clef: activeLine.clef,
      bFlatKey: activeLine.bFlatKey,
      showCustos: false,
      tokens: [],
    };
    commitPieceUpdate((curr) => ({
      ...curr,
      lines: [...curr.lines, newLine],
    }));
    applyCursor({
      lineIndex: activePiece.lines.length,
      cursorIndex: 0,
      selectedTokenId: null,
    });
  };

  const handleDeleteLine = (lineIdx: number) => {
    if (activePiece.lines.length <= 1) return;
    const remaining = activePiece.lines.filter((_, i) => i !== lineIdx);
    commitPieceUpdate((curr) => ({
      ...curr,
      lines: curr.lines.filter((_, i) => i !== lineIdx),
    }));
    const nextLineIdx = Math.max(0, lineIdx - 1);
    const toks = remaining[nextLineIdx]?.tokens ?? [];
    applyCursor({
      lineIndex: nextLineIdx,
      cursorIndex: toks.length,
      selectedTokenId: toks[toks.length - 1]?.id ?? null,
    });
  };

  // Archive handlers
  const handleCreateBlank = () => {
    const fresh = createBlankChant();
    setPieces((prev) => [fresh, ...prev]);
    setActivePieceId(fresh.id);
    const toks = fresh.lines[0].tokens;
    applyCursor({
      lineIndex: 0,
      cursorIndex: toks.length,
      selectedTokenId: toks[toks.length - 1]?.id ?? null,
    });
    setUndoStack([]);
    setRedoStack([]);
    setSection('engraver');
    setShowScoreDetails(true);
  };

  const handleOpenPiece = (id: string) => {
    chantAudio.stopAll();
    setIsPlaying(false);
    setPlayingTokenId(null);
    setActivePieceId(id);
    const target = pieces.find((p) => p.id === id);
    const toks = target?.lines[0]?.tokens ?? [];
    applyCursor({
      lineIndex: 0,
      cursorIndex: toks.length,
      selectedTokenId: toks[toks.length - 1]?.id ?? null,
    });
    setUndoStack([]);
    setRedoStack([]);
    setSection('engraver');
  };

  const handleDuplicatePiece = (id: string) => {
    const src = pieces.find((p) => p.id === id);
    if (!src) return;
    const copy = duplicateChant(src);
    setPieces((prev) => [copy, ...prev]);
  };

  const handleDeletePiece = (id: string) => {
    if (pieces.length <= 1) return;
    const remaining = pieces.filter((p) => p.id !== id);
    setPieces(remaining);
    if (activePieceId === id) {
      setActivePieceId(remaining[0].id);
      setActiveLineIndex(0);
      setSelectedTokenId(null);
    }
  };

  const handleImportJson = (raw: unknown): { count: number; error?: string } => {
    const imported = validateImportedChants(raw);
    if (imported.length === 0) {
      return { count: 0, error: 'No valid chant pieces found in the selected JSON file.' };
    }
    setPieces((prev) => [...imported, ...prev]);
    return { count: imported.length };
  };

  // Google Drive save, overwrite (confirmed), retrieve, snippet-insert, and delete handlers
  const handleDriveError = useCallback((err: unknown) => {
    if (err instanceof DriveAuthError) {
      clearAccessToken();
      setDriveSignedIn(false);
      setDriveError(err.message);
    } else {
      setDriveError(err instanceof Error ? err.message : 'Google Drive operation failed.');
    }
  }, []);

  const handleDriveSaveNew = useCallback(
    async ({ itemKind, title, notes }: { itemKind: DriveItemKind; title: string; notes: string }) => {
      const token = await getAccessToken();
      if (!token) {
        setDriveSignedIn(false);
        setDriveError('Please sign in with Google to save files to Google Drive.');
        return;
      }
      setDriveSaveBusy(true);
      setDriveError(null);
      try {
        const created =
          itemKind === 'text'
            ? await createDriveTextItem(token, activePiece, title, notes)
            : await createDriveItem(
                token,
                itemKind === 'snippet'
                  ? buildDriveSnippetPayload(title, activeLine, activePiece.mode, notes)
                  : buildDriveExcerptPayload({ ...activePiece, title }, notes)
              );
        setDriveItems((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
        setDriveSaveModal((prev) => ({ ...prev, open: false }));
        showDriveNotice(
          itemKind === 'snippet'
            ? `Saved neume snippet "${created.title}" to Google Drive.`
            : itemKind === 'text'
            ? `Saved completed text "${created.title}" to Google Drive.`
            : `Saved chant excerpt "${created.title}" to Google Drive.`
        );
      } catch (err) {
        handleDriveError(err);
      } finally {
        setDriveSaveBusy(false);
      }
    },
    [activeLine, activePiece, handleDriveError, showDriveNotice]
  );

  const handleDriveRequestOverwriteFromModal = useCallback(
    ({
      target,
      itemKind,
      title,
      notes,
    }: {
      target: DriveChantSummary;
      itemKind: DriveItemKind;
      title: string;
      notes: string;
    }) => {
      const itemDescription =
        itemKind === 'snippet'
          ? `Line ${safeLineIdx + 1} neume snippet`
          : itemKind === 'text'
          ? 'completed liturgical text (.txt)'
          : 'chant excerpt';
      setDriveConfirm({
        action: 'overwrite',
        title: 'Overwrite Google Drive File?',
        fileName: target.name,
        detail: `This will replace the saved contents of "${target.title}" in Google Drive with your current ${itemDescription}.`,
        confirmLabel: 'Overwrite in Drive',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setDriveSignedIn(false);
            throw new DriveAuthError();
          }
          const updated =
            itemKind === 'text'
              ? await updateDriveTextItem(token, target.id, activePiece, title, notes)
              : await updateDriveItem(
                  token,
                  target.id,
                  itemKind === 'snippet'
                    ? buildDriveSnippetPayload(title, activeLine, activePiece.mode, notes)
                    : buildDriveExcerptPayload({ ...activePiece, title }, notes)
                );
          setDriveItems((prev) => [updated, ...prev.filter((item) => item.id !== updated.id)]);
          setDriveSaveModal((prev) => ({ ...prev, open: false }));
          showDriveNotice(`Updated "${updated.title}" in Google Drive.`);
        },
      });
    },
    [activeLine, activePiece, safeLineIdx, showDriveNotice]
  );

  const handleDriveRequestOverwriteFromArchive = useCallback(
    (target: DriveChantSummary) => {
      handleDriveRequestOverwriteFromModal({
        target,
        itemKind: target.itemKind,
        title: target.title,
        notes: target.notes || activePiece.sourceRef || '',
      });
    },
    [activePiece.sourceRef, handleDriveRequestOverwriteFromModal]
  );

  const handleDriveRequestDelete = useCallback(
    (target: DriveChantSummary) => {
      setDriveConfirm({
        action: 'delete',
        title: 'Delete File from Google Drive?',
        fileName: target.name,
        detail: `Are you sure you want to permanently delete "${target.title}" from your Google Drive folder? This action cannot be undone.`,
        confirmLabel: 'Delete from Drive',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setDriveSignedIn(false);
            throw new DriveAuthError();
          }
          await deleteDriveItem(token, target.id);
          setDriveItems((prev) => prev.filter((item) => item.id !== target.id));
          showDriveNotice(`Deleted "${target.title}" from Google Drive.`);
        },
      });
    },
    [showDriveNotice]
  );

  const handleDriveConfirmProceed = useCallback(async () => {
    if (!driveConfirm) return;
    setDriveConfirmBusy(true);
    setDriveError(null);
    try {
      await driveConfirm.onConfirm();
      setDriveConfirm(null);
    } catch (err) {
      handleDriveError(err);
      setDriveConfirm(null);
    } finally {
      setDriveConfirmBusy(false);
    }
  }, [driveConfirm, handleDriveError]);

  const handleDriveRetrieveExcerpt = useCallback(
    async (item: DriveChantSummary) => {
      const token = await getAccessToken();
      if (!token) {
        setDriveSignedIn(false);
        setDriveError('Please sign in with Google to retrieve files.');
        return;
      }
      setDriveBusyId(item.id);
      setDriveError(null);
      try {
        const payload = await downloadDriveItem(token, item.id);
        const loadedPiece: ChantPiece =
          payload.itemKind === 'excerpt'
            ? {
                ...payload.piece,
                id: `chant_drive_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                updatedAt: new Date().toISOString(),
              }
            : convertSnippetToChantPiece(payload);

        setPieces((prev) => [loadedPiece, ...prev]);
        setActivePieceId(loadedPiece.id);
        setActiveLineIndex(0);
        setSelectedTokenId(loadedPiece.lines[0]?.tokens[0]?.id ?? null);
        setUndoStack([]);
        setRedoStack([]);
        setSection('engraver');
        showDriveNotice(`Retrieved "${loadedPiece.title}" from Google Drive.`);
      } catch (err) {
        handleDriveError(err);
      } finally {
        setDriveBusyId(null);
      }
    },
    [handleDriveError, showDriveNotice]
  );

  const handleDriveInsertSnippet = useCallback(
    async (item: DriveChantSummary) => {
      const token = await getAccessToken();
      if (!token) {
        setDriveSignedIn(false);
        setDriveError('Please sign in with Google to insert snippets.');
        return;
      }
      setDriveBusyId(item.id);
      setDriveError(null);
      try {
        const payload = await downloadDriveItem(token, item.id);
        const sourceTokens =
          payload.itemKind === 'snippet'
            ? payload.tokens
            : payload.piece.lines[0]?.tokens ?? [];
        const freshTokens = cloneSnippetTokensWithFreshIds(sourceTokens);
        if (freshTokens.length === 0) {
          setDriveError('This Drive snippet contains no neumes to insert.');
          return;
        }
        commitPieceUpdate((curr) => ({
          ...curr,
          lines: curr.lines.map((line, i) => {
            if (i !== safeLineIdx) return line;
            const selIdx = line.tokens.findIndex((t) => t.id === selectedTokenId);
            const nextTokens = [...line.tokens];
            if (selIdx >= 0) {
              nextTokens.splice(selIdx + 1, 0, ...freshTokens);
            } else {
              nextTokens.push(...freshTokens);
            }
            return { ...line, tokens: nextTokens };
          }),
        }));
        setSelectedTokenId(freshTokens[freshTokens.length - 1].id);
        setSection('engraver');
        showDriveNotice(
          `Inserted ${freshTokens.length} neumes from "${item.title}" into Line ${safeLineIdx + 1}.`
        );
      } catch (err) {
        handleDriveError(err);
      } finally {
        setDriveBusyId(null);
      }
    },
    [commitPieceUpdate, handleDriveError, safeLineIdx, selectedTokenId, showDriveNotice]
  );

  const handleDriveCopyText = useCallback(
    async (item: DriveChantSummary) => {
      const token = await getAccessToken();
      if (!token) {
        setDriveSignedIn(false);
        setDriveError('Please sign in with Google to read saved texts.');
        return;
      }
      setDriveBusyId(item.id);
      setDriveError(null);
      try {
        const textContent = await downloadDriveTextItem(token, item.id);
        await navigator.clipboard.writeText(textContent);
        showDriveNotice(`Copied completed text "${item.title}" to clipboard.`);
      } catch (err) {
        handleDriveError(err);
      } finally {
        setDriveBusyId(null);
      }
    },
    [handleDriveError, showDriveNotice]
  );

  const handleDriveDownloadText = useCallback(
    async (item: DriveChantSummary) => {
      const token = await getAccessToken();
      if (!token) {
        setDriveSignedIn(false);
        setDriveError('Please sign in with Google to download saved texts.');
        return;
      }
      setDriveBusyId(item.id);
      setDriveError(null);
      try {
        const textContent = await downloadDriveTextItem(token, item.id);
        const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = item.name.toLowerCase().endsWith('.txt') ? item.name : `${item.name}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showDriveNotice(`Downloaded "${item.title}" from Google Drive.`);
      } catch (err) {
        handleDriveError(err);
      } finally {
        setDriveBusyId(null);
      }
    },
    [handleDriveError, showDriveNotice]
  );

  const usbMidiLabel =
    usbMidiStatus === 'connected'
      ? `USB MIDI: ${usbMidiDevices[0]?.name.slice(0, 16) || 'Ready'}`
      : usbMidiStatus === 'connecting'
      ? 'Connecting USB...'
      : usbMidiStatus === 'no-devices'
      ? 'USB MIDI: No Device'
      : usbMidiStatus === 'unsupported'
      ? 'USB MIDI N/A'
      : usbMidiStatus === 'denied'
      ? 'USB MIDI Blocked'
      : 'USB MIDI';

  const bleMidiLabel =
    bleMidiStatus === 'connected'
      ? `BT: ${bleMidiDevice?.name.slice(0, 14) || 'Connected'}`
      : bleMidiStatus === 'connecting'
      ? 'Pairing BT...'
      : 'Bluetooth MIDI';

  const anyMidiConnected = usbMidiStatus === 'connected' || bleMidiStatus === 'connected';

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917]">
      <TopBar
        activeSection={section}
        onSelectSection={setSection}
        onOpenExport={() => setExportOpen(true)}
      />

      <main>
        {section === 'engraver' && (
          <div className="mx-auto max-w-[1360px] space-y-5 px-4 py-6 sm:px-8">
            {/* Workspace Control Strip (no-print) */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-4">
              {/* Left: Workflow Mode Switch + New Chant + Score Details */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Workflow mode"
                  className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-[#F3EFE7] p-0.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectWorkflowMode('score')}
                    className={`rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                      workflowMode === 'score'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Integrated Score
                  </button>
                  <button
                    type="button"
                    data-testid="mode-psalm-tone-btn"
                    onClick={() => handleSelectWorkflowMode('psalm-tone')}
                    className={`rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                      workflowMode === 'psalm-tone'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Psalm Tone
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectWorkflowMode('pasteboard')}
                    className={`rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                      workflowMode === 'pasteboard'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Doc Pasteboard
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowScoreDetails((v) => !v)}
                  aria-expanded={showScoreDetails}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    showScoreDetails
                      ? 'border-[#9B2226] bg-white text-[#9B2226]'
                      : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Score Details</span>
                </button>

                <button
                  type="button"
                  onClick={handleCreateBlank}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Chant</span>
                </button>

                <button
                  type="button"
                  data-testid="save-to-drive-btn"
                  onClick={() => {
                    setDriveError(null);
                    setDriveSaveModal({ open: true, kind: 'excerpt' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#9B2226] hover:text-[#9B2226] whitespace-nowrap"
                  title="Save full chant excerpt, neume snippet, or completed text (.txt) to Google Drive"
                >
                  <CloudUpload className="h-3.5 w-3.5 text-[#9B2226]" />
                  <span>Save to Drive</span>
                </button>

                <div className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-white">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    aria-label="Undo"
                    className="p-1.5 text-[#57534E] hover:text-[#1C1917] disabled:opacity-35"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    aria-label="Redo"
                    className="border-l border-[#E2DBD0] p-1.5 text-[#57534E] hover:text-[#1C1917] disabled:opacity-35"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Right: Playback, MIDI Input, QWERTY Pitch Mode, Zoom */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Chant Audio Playback */}
                <div className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-white">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isPlaying
                        ? 'text-[#9B2226]'
                        : 'text-[#1C1917] hover:bg-[#F3EFE7]'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Audition</span>
                      </>
                    )}
                  </button>
                  <label className="flex items-center gap-1 border-l border-[#E2DBD0] px-2 py-1 text-[11px] text-[#78716C]">
                    <span className="sr-only">Tempo BPM</span>
                    <select
                      aria-label="Playback tempo BPM"
                      value={tempoBpm}
                      onChange={(e) => setTempoBpm(Number(e.target.value))}
                      className="bg-transparent font-mono text-xs tabular-nums text-[#1C1917] focus:outline-none"
                    >
                      <option value={84}>84 BPM</option>
                      <option value={96}>96 BPM</option>
                      <option value={108}>108 BPM</option>
                      <option value={124}>124 BPM</option>
                      <option value={144}>144 BPM</option>
                    </select>
                  </label>
                </div>

                {/* USB / OS Web MIDI + Direct Bluetooth LE MIDI Controls */}
                <div className="inline-flex flex-wrap items-center rounded-md border border-[#D6CEBE] bg-white">
                  <button
                    type="button"
                    data-testid="usb-midi-btn"
                    onClick={() => void handleToggleUsbMidi()}
                    title="Connect wired USB MIDI or OS-paired MIDI keyboards via Web MIDI"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      usbMidiStatus === 'connected'
                        ? 'text-[#14532D]'
                        : usbMidiStatus === 'denied' || usbMidiStatus === 'unsupported'
                        ? 'text-[#9B2226]'
                        : 'text-[#1C1917] hover:bg-[#F3EFE7]'
                    }`}
                  >
                    <Usb className="h-3.5 w-3.5" />
                    <span>{usbMidiLabel}</span>
                  </button>

                  {(usbMidiStatus === 'no-devices' || usbMidiStatus === 'connected') && (
                    <button
                      type="button"
                      onClick={() => void handleRescanUsbMidi()}
                      aria-label="Rescan USB MIDI ports"
                      title="Rescan connected USB / OS MIDI devices"
                      className="border-l border-[#E2DBD0] p-1.5 text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {usbMidiStatus === 'connected' && usbMidiDevices.length > 1 && (
                    <label className="flex items-center border-l border-[#E2DBD0] px-2 py-1 text-[11px] text-[#78716C]">
                      <span className="sr-only">Select USB MIDI input device</span>
                      <select
                        aria-label="Select USB MIDI input device"
                        value={selectedMidiDeviceId}
                        onChange={(e) => handleSelectUsbMidiDevice(e.target.value)}
                        className="max-w-[130px] bg-transparent text-xs text-[#1C1917] focus:outline-none"
                      >
                        <option value="all">All ({usbMidiDevices.length})</option>
                        {usbMidiDevices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <button
                    type="button"
                    data-testid="ble-midi-btn"
                    onClick={() => void handleToggleBleMidi()}
                    title={
                      isBleMidiSupported()
                        ? 'Pair directly with a Bluetooth LE MIDI keyboard (BLE-MIDI 1.0)'
                        : 'Direct Bluetooth MIDI requires Web Bluetooth (Chrome on Android, macOS, Windows, ChromeOS)'
                    }
                    className={`inline-flex items-center gap-1.5 border-l border-[#E2DBD0] px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      bleMidiStatus === 'connected'
                        ? 'text-[#14532D]'
                        : bleMidiStatus === 'denied' || bleMidiStatus === 'unsupported'
                        ? 'text-[#78716C]'
                        : 'text-[#1C1917] hover:bg-[#F3EFE7]'
                    }`}
                  >
                    <Bluetooth className="h-3.5 w-3.5" />
                    <span>{bleMidiLabel}</span>
                  </button>

                  {anyMidiConnected && (
                    <label className="flex items-center border-l border-[#E2DBD0] px-2 py-1 text-[11px] text-[#78716C]">
                      <span className="sr-only">MIDI transposition</span>
                      <select
                        aria-label="MIDI transposition semitones"
                        value={midiTranspose}
                        onChange={(e) => setMidiTranspose(Number(e.target.value))}
                        className="bg-transparent font-mono text-xs tabular-nums text-[#1C1917] focus:outline-none"
                      >
                        <option value={-12}>-12 st</option>
                        <option value={-7}>-7 st</option>
                        <option value={-5}>-5 st</option>
                        <option value={0}>0 st</option>
                        <option value={5}>+5 st</option>
                        <option value={7}>+7 st</option>
                        <option value={12}>+12 st</option>
                      </select>
                    </label>
                  )}

                  {lastMidiPitch && (
                    <span
                      data-testid="midi-live-monitor"
                      className="border-l border-[#E2DBD0] bg-[#14532D]/10 px-2 py-1 font-mono text-[11px] font-semibold text-[#14532D] tabular-nums"
                    >
                      {lastMidiPitch.pitchName} #{lastMidiPitch.midi}
                    </span>
                  )}
                </div>

                {/* Solesmes Rhythmic Guides Toggle */}
                <button
                  type="button"
                  onClick={() => setShowRhythmicGuides((v) => !v)}
                  aria-pressed={showRhythmicGuides}
                  title="Show Solesmes rhythmic pulse counts, ictus guides, and melodic interval verification"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    showRhythmicGuides
                      ? 'border-[#9B2226] bg-[#9B2226]/8 text-[#9B2226]'
                      : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7]'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>Rhythmic Guides</span>
                </button>

                {/* Direct Meinrad QWERTY Pitch Toggle */}
                <button
                  type="button"
                  onClick={() => setQwertyPitchMode((v) => !v)}
                  aria-pressed={qwertyPitchMode}
                  title="Type Meinrad pitch keys (= a s d f g h j k l ;) and barlines ([ { ] } \) directly on your keyboard"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    qwertyPitchMode
                      ? 'border-[#9B2226] bg-[#9B2226] text-white'
                      : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7]'
                  }`}
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  <span>QWERTY Keys</span>
                </button>

                {/* Engraving Scale Zoom */}
                <div className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-white">
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
                    aria-label="Decrease engraving zoom"
                    className="p-1.5 text-[#57534E] hover:text-[#1C1917]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1.5 font-mono text-[11px] tabular-nums text-[#57534E]">
                    {Math.round(zoomScale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                    aria-label="Increase engraving zoom"
                    className="p-1.5 text-[#57534E] hover:text-[#1C1917]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {midiErrorNotice && (
              <div
                role="alert"
                data-testid="midi-error-banner"
                className="no-print flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#9B2226]/30 bg-[#9B2226]/8 px-3.5 py-2 text-xs text-[#7D1B1E]"
              >
                <span>{midiErrorNotice}</span>
                <div className="flex items-center gap-2">
                  {usbMidiStatus === 'no-devices' && (
                    <button
                      type="button"
                      onClick={() => void handleRescanUsbMidi()}
                      className="rounded border border-[#9B2226]/40 bg-white px-2 py-0.5 font-medium text-[#9B2226] hover:bg-[#FBF9F5]"
                    >
                      Rescan USB
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMidiErrorNotice(null)}
                    className="underline hover:text-[#1C1917]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Staff Selection Toolbar (targets the active line's clef, B-flat signature, and custos) */}
            <div
              role="toolbar"
              aria-label="Staff selection toolbar"
              data-testid="staff-selection-toolbar"
              className="no-print flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2DBD0] bg-[#F3EFE7]/75 px-3.5 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-medium text-[#57534E] whitespace-nowrap">
                  Staff · Line {safeLineIdx + 1}
                </span>
                <div
                  role="group"
                  aria-label="Select clef for active line"
                  className="inline-flex items-center rounded border border-[#D6CEBE] bg-white p-0.5"
                >
                  {STAFF_CLEFS.map((c) => {
                    const active = activeLine.clef === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleUpdateLineSettings(safeLineIdx, { clef: c.id })}
                        aria-pressed={active}
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#9B2226] text-white'
                            : 'text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleUpdateLineSettings(safeLineIdx, { bFlatKey: !activeLine.bFlatKey })
                  }
                  aria-pressed={Boolean(activeLine.bFlatKey)}
                  className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    activeLine.bFlatKey
                      ? 'border-[#9B2226] bg-white text-[#9B2226]'
                      : 'border-[#D6CEBE] bg-white text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  B♭ Key Signature
                </button>

                {safeLineIdx < activePiece.lines.length - 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateLineSettings(safeLineIdx, { showCustos: !activeLine.showCustos })
                    }
                    aria-pressed={Boolean(activeLine.showCustos)}
                    className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      activeLine.showCustos
                        ? 'border-[#9B2226] bg-white text-[#9B2226]'
                        : 'border-[#D6CEBE] bg-white text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Auto Custos
                  </button>
                )}

                <button
                  type="button"
                  data-testid="toolbar-autosync-btn"
                  onClick={() => handleToggleAutoSyncLyrics(!autoSyncLyrics)}
                  aria-pressed={autoSyncLyrics}
                  title="Automatically highlight the next available syllable-accepting chant token as you type lyrics"
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    autoSyncLyrics
                      ? 'border-[#9B2226] bg-[#9B2226] text-white'
                      : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:border-[#9B2226] hover:text-[#9B2226]'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  <span>Auto-Sync Lyrics</span>
                </button>

                <button
                  type="button"
                  data-testid="open-neume-ref-btn"
                  onClick={() => setRefPopupOpen((v) => !v)}
                  aria-pressed={refPopupOpen}
                  title="Open interactive reference pop-up for neumes, quilismas, special marks, and liturgical symbols"
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    refPopupOpen
                      ? 'border-[#9B2226] bg-[#9B2226] text-white'
                      : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:border-[#9B2226] hover:text-[#9B2226]'
                  }`}
                >
                  <BookOpen className="h-3 w-3" />
                  <span>Neume Reference</span>
                </button>
              </div>

              <span className="text-[11px] text-[#78716C]">
                {autoSyncLyrics
                  ? 'Auto-Sync active: type syllables in the underlay box; Space or - highlights the next neume.'
                  : entryStyle === 'smart-midi'
                  ? 'Smart MIDI Flow: legato notes group into Solesmes neumes; pauses insert breathing marks.'
                  : 'Click a line to switch active staff or audition individual lines for error checking.'}
              </span>
            </div>

            {/* Collapsible Score Metadata Editor */}
            {showScoreDetails && (
              <div className="no-print grid gap-4 rounded-lg border border-[#E2DBD0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label htmlFor="score-title" className="block text-xs font-medium text-[#57534E]">
                    Chant Title
                  </label>
                  <input
                    id="score-title"
                    type="text"
                    value={activePiece.title}
                    onChange={(e) =>
                      commitPieceUpdate((c) => ({ ...c, title: e.target.value }), false)
                    }
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-serif text-lg font-medium text-[#1C1917] focus:border-[#9B2226] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="score-type" className="block text-xs font-medium text-[#57534E]">
                    Liturgical Category
                  </label>
                  <select
                    id="score-type"
                    value={activePiece.liturgicalType}
                    onChange={(e) =>
                      commitPieceUpdate((c) => ({ ...c, liturgicalType: e.target.value }), false)
                    }
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917] focus:border-[#9B2226] focus:bg-white focus:outline-none"
                  >
                    {LITURGICAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="score-mode" className="block text-xs font-medium text-[#57534E]">
                    Ecclesiastical Mode
                  </label>
                  <select
                    id="score-mode"
                    value={activePiece.mode}
                    onChange={(e) =>
                      commitPieceUpdate((c) => ({ ...c, mode: e.target.value }), false)
                    }
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917] focus:border-[#9B2226] focus:bg-white focus:outline-none"
                  >
                    {MODES.map((m) => (
                      <option key={m} value={m}>
                        Mode {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="score-source" className="block text-xs font-medium text-[#57534E]">
                    Source / Liturgical Citation
                  </label>
                  <input
                    id="score-source"
                    type="text"
                    value={activePiece.sourceRef}
                    placeholder="e.g. Graduale Romanum, Vespers"
                    onChange={(e) =>
                      commitPieceUpdate((c) => ({ ...c, sourceRef: e.target.value }), false)
                    }
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs text-[#1C1917] focus:border-[#9B2226] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="score-rubric" className="block text-xs font-medium text-[#57534E]">
                    Rubric Note (Vermilion)
                  </label>
                  <input
                    id="score-rubric"
                    type="text"
                    value={activePiece.rubricNote}
                    placeholder="Optional performance rubric..."
                    onChange={(e) =>
                      commitPieceUpdate((c) => ({ ...c, rubricNote: e.target.value }), false)
                    }
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs text-[#1C1917] focus:border-[#9B2226] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1C1917] select-none">
                    <input
                      type="checkbox"
                      checked={activePiece.dropCap}
                      onChange={(e) =>
                        commitPieceUpdate((c) => ({ ...c, dropCap: e.target.checked }), false)
                      }
                      className="h-4 w-4 accent-[#9B2226]"
                    />
                    <span>Vermilion Rubric Initial</span>
                  </label>
                </div>
              </div>
            )}

            {/* Dominant Visual Focal Anchor: Archival Folio Canvas */}
            <FolioCanvas
              piece={activePiece}
              workflowMode={workflowMode}
              activeLineIndex={safeLineIdx}
              cursorIndex={safeCursorIdx}
              selectedTokenId={safeCursor.selectedTokenId}
              playingTokenId={playingTokenId}
              isPlaying={isPlaying}
              showRhythmicGuides={showRhythmicGuides}
              autoSyncLyrics={autoSyncLyrics}
              autoSyncEmptyOnly={autoSyncEmptyOnly}
              fontState={fontState}
              zoomScale={zoomScale}
              onSelectLine={(idx) => {
                clearPendingBuffer();
                const targetLine = activePiece.lines[idx];
                const toks = targetLine?.tokens ?? [];
                if (autoSyncLyrics) {
                  const target = findFirstAvailableSyllableTarget(activePiece.lines, idx);
                  if (target && target.lineIdx === idx) {
                    applyCursor(selectTokenAt(activePiece.lines, idx, target.tokenId));
                    return;
                  }
                }
                applyCursor({
                  lineIndex: idx,
                  cursorIndex: toks.length,
                  selectedTokenId: toks[toks.length - 1]?.id ?? null,
                });
              }}
              onSelectToken={(lineIdx, tokId) => {
                clearPendingBuffer();
                applyCursor(selectTokenAt(activePiece.lines, lineIdx, tokId));
              }}
              onPlaceCursor={handlePlaceCursor}
              onUpdateLineSettings={handleUpdateLineSettings}
              onAddLine={handleAddLine}
              onDeleteLine={handleDeleteLine}
              onPlayLine={handlePlayLine}
              onSaveLineSnippet={(lineIdx) => {
                setActiveLineIndex(lineIdx);
                setDriveError(null);
                setDriveSaveModal({ open: true, kind: 'snippet' });
              }}
              onApplyBulkLyrics={handleApplyBulkLyrics}
              onToggleAutoSyncLyrics={handleToggleAutoSyncLyrics}
              onToggleAutoSyncEmptyOnly={setAutoSyncEmptyOnly}
              onAutoSyncType={handleAutoSyncType}
              onAutoSyncStep={handleAutoSyncStep}
              onAppendRawToLine={(lineIdx, rawChars) => {
                const rawTok: ChantToken = {
                  id: createTokenId(),
                  kind: 'raw',
                  rawChars,
                  pitches: [],
                  syllable: '',
                  trailingSpace: 0,
                };
                const existingLen = activePiece.lines[lineIdx]?.tokens.length ?? 0;
                commitPieceUpdate((curr) => ({
                  ...curr,
                  lines: curr.lines.map((l, i) =>
                    i === lineIdx ? { ...l, tokens: [...l.tokens, rawTok] } : l
                  ),
                }));
                applyCursor({
                  lineIndex: lineIdx,
                  cursorIndex: existingLen + 1,
                  selectedTokenId: rawTok.id,
                });
              }}
              isAuditioningTone={isAuditioningTone}
              onUpdatePsalmTone={handleUpdatePsalmTone}
              onSelectPsalmTonePreset={handleSelectPsalmTonePreset}
              onAuditionPsalmTone={handleAuditionPsalmTone}
            />

            {/* Precision Solesmes Neume, Pitch Rail & Syllable Console */}
            <ChantInputDeck
              activeLine={activeLine}
              activeNeume={activeNeume}
              entryStyle={entryStyle}
              modifiers={modifiers}
              pendingPitches={pendingPitches}
              lastMidiPitch={lastMidiPitch}
              cursorIndex={safeCursorIdx}
              selectedToken={selectedToken}
              selectedTokenIndex={selectedTokenIndex}
              totalTokensInLine={activeLine.tokens.length}
              onSelectNeume={(kind) => {
                setActiveNeume(kind);
                clearPendingBuffer();
              }}
              onChangeEntryStyle={(style) => {
                if (smartFlushTimerRef.current !== null) {
                  window.clearTimeout(smartFlushTimerRef.current);
                  smartFlushTimerRef.current = null;
                }
                smartClusterRef.current = [];
                lastMidiTimeRef.current = null;
                setEntryStyle(style);
                clearPendingBuffer();
              }}
              onToggleModifier={(key, val) => {
                setModifiers((prev) => {
                  if (key === 'accidental') {
                    return { ...prev, accidental: val ?? null };
                  }
                  return { ...prev, [key]: !prev[key] };
                });
              }}
              onPitchInput={handlePitchInput}
              onClearPending={() => {
                if (smartFlushTimerRef.current !== null) {
                  window.clearTimeout(smartFlushTimerRef.current);
                  smartFlushTimerRef.current = null;
                }
                smartClusterRef.current = [];
                clearPendingBuffer();
              }}
              onInsertDivision={(division: DivisionType) => {
                insertTokenIntoActiveLine({
                  id: createTokenId(),
                  kind: 'division',
                  division,
                  pitches: [],
                  syllable: '',
                  trailingSpace: division === 'finalis' ? 0 : 1,
                });
              }}
              onInsertSpacer={(spacer: SpacerSize) => {
                insertTokenIntoActiveLine({
                  id: createTokenId(),
                  kind: 'spacer',
                  spacer,
                  pitches: [],
                  syllable: '',
                  trailingSpace: 0,
                });
              }}
              onInsertLiturgical={(sign: LiturgicalSignType) => {
                insertTokenIntoActiveLine({
                  id: createTokenId(),
                  kind: 'liturgical',
                  liturgical: sign,
                  pitches: [],
                  syllable: '',
                  trailingSpace: 0,
                });
              }}
              onUpdateSelectedToken={handleUpdateSelectedToken}
              onNudgeSelectedPitch={handleNudgeSelectedPitch}
              onBackspace={handleBackspace}
              onDeleteForward={handleDeleteForward}
              onMoveCursor={handleMoveCursor}
            />
          </div>
        )}

        {section === 'archive' && (
          <ArchiveView
            pieces={pieces}
            activePieceId={activePiece.id}
            activeLineIndex={safeLineIdx}
            onOpenPiece={handleOpenPiece}
            onCreateBlank={handleCreateBlank}
            onDuplicatePiece={handleDuplicatePiece}
            onDeletePiece={handleDeletePiece}
            onImportJson={handleImportJson}
            driveSignedIn={driveSignedIn}
            driveUserEmail={driveUser?.email ?? null}
            driveSigningIn={driveSigningIn}
            driveItems={driveItems}
            driveLoading={driveLoading}
            driveBusyId={driveBusyId}
            driveError={driveError}
            onDriveSignIn={() => void handleDriveSignIn()}
            onDriveSignOut={() => void handleDriveSignOut()}
            onDriveRefresh={() => void refreshDriveLibrary()}
            onDriveOpenSaveModal={(kind) => {
              setDriveError(null);
              setDriveSaveModal({ open: true, kind });
            }}
            onDriveRetrieveExcerpt={(item) => void handleDriveRetrieveExcerpt(item)}
            onDriveInsertSnippet={(item) => void handleDriveInsertSnippet(item)}
            onDriveCopyText={(item) => void handleDriveCopyText(item)}
            onDriveDownloadText={(item) => void handleDriveDownloadText(item)}
            onDriveRequestOverwrite={handleDriveRequestOverwriteFromArchive}
            onDriveRequestDelete={handleDriveRequestDelete}
          />
        )}

        {section === 'chart' && (
          <GlyphChartView
            onInsertToken={(tok) => {
              insertTokenIntoActiveLine(tok);
            }}
          />
        )}

        {section === 'guide' && <GuideView />}
      </main>

      {driveNotice && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-md border border-[#D6CEBE] bg-[#1C1917] px-4 py-2.5 text-xs font-medium text-[#FBF9F5] shadow-lg"
        >
          <span>{driveNotice}</span>
          <button
            type="button"
            onClick={() => setDriveNotice(null)}
            className="text-[#D6CEBE] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      <OfflineIndicator />

      <footer className="no-print mt-12 border-t border-[#E2DBD0] bg-[#FBF9F5] py-5">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#78716C] sm:px-8">
          <span>
            Cantus Sancti Meinradi (St. Meinrad&apos;s Chant) · Typeset using the Saint Meinrad
            Archabbey Gregorian Chant Font (2021-05-09)
          </span>
          <a
            href="https://www.saintmeinrad.org/the-monastery/liturgical-music/chant-fonts/"
            target="_blank"
            rel="noreferrer"
            className="text-[#57534E] underline decoration-[#D6CEBE] underline-offset-4 hover:text-[#9B2226]"
          >
            Saint Meinrad Chant Font Documentation
          </a>
        </div>
      </footer>

      <ExportModal
        isOpen={exportOpen}
        piece={activePiece}
        allPieces={pieces}
        onClose={() => setExportOpen(false)}
        onSaveToDrive={(kind) => {
          setDriveError(null);
          setDriveSaveModal({ open: true, kind });
        }}
      />

      <DriveSaveModal
        isOpen={driveSaveModal.open}
        initialKind={driveSaveModal.kind}
        piece={activePiece}
        activeLine={activeLine}
        activeLineIndex={safeLineIdx}
        isSignedIn={driveSignedIn}
        userEmail={driveUser?.email ?? null}
        isSigningIn={driveSigningIn}
        driveItems={driveItems}
        busy={driveSaveBusy}
        error={driveError}
        onSignIn={() => void handleDriveSignIn()}
        onClose={() => setDriveSaveModal((prev) => ({ ...prev, open: false }))}
        onSaveNew={handleDriveSaveNew}
        onRequestOverwrite={handleDriveRequestOverwriteFromModal}
      />

      <DriveConfirmModal
        request={driveConfirm}
        busy={driveConfirmBusy}
        onCancel={() => setDriveConfirm(null)}
        onProceed={() => void handleDriveConfirmProceed()}
      />

      {section === 'engraver' && (
        <NeumeReferencePopup
          isOpen={refPopupOpen}
          clef={activeLine.clef}
          bFlatKey={Boolean(activeLine.bFlatKey)}
          activeLineIndex={safeLineIdx}
          hasSelectedToken={Boolean(selectedToken && tokenAcceptsSyllable(selectedToken))}
          onClose={() => setRefPopupOpen(false)}
          onInsertToken={(tok) => {
            if (tok.pitches.length > 0) {
              const previewMidi = staffPosToMidi(
                tok.pitches[0],
                activeLine.clef,
                Boolean(activeLine.bFlatKey),
                tok.accidental
              );
              chantAudio.playMidiNote(previewMidi, 0.3);
            }
            insertTokenIntoActiveLine(tok);
          }}
          onApplyMark={(effect) => {
            if (selectedToken && tokenAcceptsSyllable(selectedToken)) {
              if (effect.kind === 'mora') {
                handleUpdateSelectedToken({ mora: !selectedToken.mora });
              } else if (effect.kind === 'episema') {
                handleUpdateSelectedToken({ episema: !selectedToken.episema });
              } else if (effect.kind === 'ictus') {
                handleUpdateSelectedToken({ ictus: !selectedToken.ictus });
              } else if (effect.kind === 'accidental') {
                handleUpdateSelectedToken({
                  accidental:
                    selectedToken.accidental === effect.accidental ? undefined : effect.accidental,
                });
              } else if (effect.kind === 'romanian') {
                handleUpdateSelectedToken({
                  romanian:
                    selectedToken.romanian === effect.romanian ? undefined : effect.romanian,
                });
              }
              return;
            }
            // No melodic token selected — arm modifier for the next inserted neume
            setModifiers((prev) => {
              if (effect.kind === 'mora') return { ...prev, mora: !prev.mora };
              if (effect.kind === 'episema') return { ...prev, episema: !prev.episema };
              if (effect.kind === 'ictus') return { ...prev, ictus: !prev.ictus };
              if (effect.kind === 'accidental') {
                return {
                  ...prev,
                  accidental: prev.accidental === effect.accidental ? null : effect.accidental ?? null,
                };
              }
              return prev;
            });
          }}
        />
      )}
    </div>
  );
}

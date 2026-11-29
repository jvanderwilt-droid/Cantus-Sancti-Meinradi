import { useEffect, useState } from 'react';
import { Cloud, CloudUpload, RefreshCw, X } from 'lucide-react';
import type {
  ChantLine,
  ChantPiece,
  DriveChantSummary,
  DriveItemKind,
} from '../types/chant';
import {
  CLEF_CHARS,
  encodeLineToMeinrad,
  encodeTokenToMeinrad,
  getFirstPitchOfLine,
} from '../utils/meinradEngine';
import {
  DRIVE_FOLDER_NAME,
  buildDriveCompletedTextContent,
  sanitizeDriveFileName,
} from '../utils/googleDrive';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DriveSaveModalProps {
  isOpen: boolean;
  initialKind: DriveItemKind;
  piece: ChantPiece;
  activeLine: ChantLine;
  activeLineIndex: number;
  isSignedIn: boolean;
  userEmail: string | null;
  isSigningIn: boolean;
  driveItems: DriveChantSummary[];
  busy: boolean;
  error: string | null;
  onSignIn: () => void;
  onClose: () => void;
  onSaveNew: (params: {
    itemKind: DriveItemKind;
    title: string;
    notes: string;
  }) => Promise<void>;
  onRequestOverwrite: (params: {
    target: DriveChantSummary;
    itemKind: DriveItemKind;
    title: string;
    notes: string;
  }) => void;
}

function defaultTitleForKind(
  kind: DriveItemKind,
  pieceTitle: string,
  activeLineIndex: number
): string {
  const base = pieceTitle.trim() || 'Untitled Chant';
  if (kind === 'snippet') {
    return `${pieceTitle.trim() || 'Chant'} — Line ${activeLineIndex + 1} Snippet`;
  }
  if (kind === 'text') {
    return `${base} — Text`;
  }
  return base;
}

export function DriveSaveModal({
  isOpen,
  initialKind,
  piece,
  activeLine,
  activeLineIndex,
  isSignedIn,
  userEmail,
  isSigningIn,
  driveItems,
  busy,
  error,
  onSignIn,
  onClose,
  onSaveNew,
  onRequestOverwrite,
}: DriveSaveModalProps) {
  const [itemKind, setItemKind] = useState<DriveItemKind>(initialKind);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [overwriteFileId, setOverwriteFileId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setItemKind(initialKind);
    setTitle(defaultTitleForKind(initialKind, piece.title, activeLineIndex));
    setNotes(piece.sourceRef || '');
    setOverwriteFileId('');
  }, [isOpen, initialKind, piece.title, piece.sourceRef, activeLineIndex]);

  if (!isOpen) return null;

  const matchingDriveFiles = driveItems.filter((item) => item.itemKind === itemKind);
  const selectedOverwrite = matchingDriveFiles.find((f) => f.id === overwriteFileId) ?? null;

  const previewMeinrad =
    itemKind === 'snippet'
      ? CLEF_CHARS[activeLine.clef] +
        'vv' +
        activeLine.tokens.map((t) => encodeTokenToMeinrad(t)).join('')
      : encodeLineToMeinrad(
          piece.lines[0],
          piece.lines.length > 1 ? getFirstPitchOfLine(piece.lines[1]) : undefined
        );

  const previewTextDocument =
    itemKind === 'text' ? buildDriveCompletedTextContent(piece, title, notes) : '';

  const handleKindChange = (nextKind: DriveItemKind) => {
    setItemKind(nextKind);
    setOverwriteFileId('');
    setTitle(defaultTitleForKind(nextKind, piece.title, activeLineIndex));
  };

  const handleSubmit = async () => {
    const cleanTitle =
      title.trim() ||
      (itemKind === 'snippet'
        ? 'Neume Snippet'
        : itemKind === 'text'
        ? 'Untitled Chant Text'
        : 'Untitled Chant');
    if (selectedOverwrite) {
      onRequestOverwrite({
        target: selectedOverwrite,
        itemKind,
        title: cleanTitle,
        notes,
      });
      return;
    }
    await onSaveNew({ itemKind, title: cleanTitle, notes });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-save-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-lg border border-[#E2DBD0] bg-[#FBF9F5] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#78716C]">
              <Cloud className="h-3.5 w-3.5 text-[#9B2226]" />
              <span>Google Drive · {DRIVE_FOLDER_NAME}</span>
            </div>
            <h2
              id="drive-save-title"
              className="mt-1 font-serif text-2xl font-semibold text-[#1C1917]"
            >
              Save to Google Drive
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save to Google Drive dialog"
            className="rounded p-1.5 text-[#78716C] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {!isSignedIn ? (
            <div className="rounded-lg border border-[#E2DBD0] bg-white p-6 text-center">
              <p className="font-serif text-xl font-medium text-[#1C1917]">
                Connect Google Drive to store excerpts, snippets &amp; completed texts
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#57534E]">
                Sign in with your Google account to save full chant scores, reusable melodic
                neume snippets, and completed liturgical text documents (.txt) into your dedicated{' '}
                <strong className="font-medium text-[#1C1917]">{DRIVE_FOLDER_NAME}</strong> folder
                and retrieve them on any device.
              </p>
              <div className="mt-5 flex justify-center">
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                />
              </div>
              {error && <p className="mt-3 text-xs text-[#9B2226]">{error}</p>}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
                <span>
                  Signed in as <strong className="font-medium text-[#1C1917]">{userEmail}</strong>
                </span>
                <span className="font-mono text-[11px] text-[#78716C]">
                  {sanitizeDriveFileName(title, itemKind)}
                </span>
              </div>

              {/* Save Scope Switcher: Full Chant Excerpt vs Active Line Neume Snippet vs Completed Text */}
              <div
                role="group"
                aria-label="Choose what to save to Google Drive"
                className="grid gap-2 rounded-md border border-[#E2DBD0] bg-[#F3EFE7] p-1 sm:grid-cols-3"
              >
                <button
                  type="button"
                  onClick={() => handleKindChange('excerpt')}
                  className={`rounded px-3 py-2 text-left transition-colors ${
                    itemKind === 'excerpt'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <div className="text-xs font-semibold">Full Chant Excerpt</div>
                  <div className="text-[11px] text-[#78716C]">
                    All {piece.lines.length} {piece.lines.length === 1 ? 'line' : 'lines'}, clefs &amp;
                    lyrics (.cantus.json)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleKindChange('snippet')}
                  className={`rounded px-3 py-2 text-left transition-colors ${
                    itemKind === 'snippet'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <div className="text-xs font-semibold">Line {activeLineIndex + 1} Neume Snippet</div>
                  <div className="text-[11px] text-[#78716C]">
                    {activeLine.tokens.length} neumes ({activeLine.clef} clef) for reuse
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleKindChange('text')}
                  className={`rounded px-3 py-2 text-left transition-colors ${
                    itemKind === 'text'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <div className="text-xs font-semibold">Completed Text (.txt)</div>
                  <div className="text-[11px] text-[#78716C]">
                    Lyrics, Meinrad lines &amp; psalm verses
                  </div>
                </button>
              </div>

              {/* Live Preview */}
              {itemKind === 'text' ? (
                <div className="max-h-40 overflow-y-auto rounded-md border border-[#E2DBD0] bg-white px-4 py-3">
                  <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#1C1917]">
                    {previewTextDocument}
                  </pre>
                </div>
              ) : (
                <div className="chant-scroll overflow-x-auto rounded-md border border-[#E2DBD0] bg-white px-4 py-3">
                  <div className="font-meinrad whitespace-nowrap text-[52px] text-[#1C1917]">
                    {previewMeinrad}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="drive-item-title" className="block text-xs font-medium text-[#57534E]">
                    {itemKind === 'snippet'
                      ? 'Snippet Name'
                      : itemKind === 'text'
                      ? 'Text Document Name'
                      : 'Excerpt Title'}
                  </label>
                  <input
                    id="drive-item-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-sm text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="drive-item-notes" className="block text-xs font-medium text-[#57534E]">
                    Notes / Liturgical Reference
                  </label>
                  <input
                    id="drive-item-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Mode VIII intonation, Advent Vespers"
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-sm text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Existing File Target (Overwrite requires explicit confirmation modal) */}
              {matchingDriveFiles.length > 0 && (
                <div>
                  <label
                    htmlFor="drive-overwrite-select"
                    className="block text-xs font-medium text-[#57534E]"
                  >
                    Destination in Google Drive
                  </label>
                  <select
                    id="drive-overwrite-select"
                    value={overwriteFileId}
                    onChange={(e) => setOverwriteFileId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
                  >
                    <option value="">Create new file in &ldquo;{DRIVE_FOLDER_NAME}&rdquo;</option>
                    {matchingDriveFiles.map((file) => (
                      <option key={file.id} value={file.id}>
                        Update existing: {file.title} ({file.name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-[#9B2226]">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        {isSignedIn && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[#E2DBD0] bg-[#F3EFE7]/70 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-md border border-[#D6CEBE] bg-white px-4 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={busy || (itemKind === 'snippet' && activeLine.tokens.length === 0)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#9B2226] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#7D1B1E] disabled:opacity-50 whitespace-nowrap"
            >
              {busy ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : selectedOverwrite ? (
                <>
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Update Existing File...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Save to Google Drive</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

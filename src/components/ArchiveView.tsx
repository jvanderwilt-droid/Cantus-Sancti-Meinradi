import { useRef, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  FileText,
  FileUp,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { ChantPiece, DriveChantSummary, DriveItemKind } from '../types/chant';
import { encodeLineToMeinrad, getFirstPitchOfLine } from '../utils/meinradEngine';
import { DRIVE_FOLDER_NAME } from '../utils/googleDrive';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ArchiveViewProps {
  pieces: ChantPiece[];
  activePieceId: string;
  activeLineIndex: number;
  onOpenPiece: (id: string) => void;
  onCreateBlank: () => void;
  onDuplicatePiece: (id: string) => void;
  onDeletePiece: (id: string) => void;
  onImportJson: (raw: unknown) => { count: number; error?: string };
  // Google Drive integration props
  driveSignedIn: boolean;
  driveUserEmail: string | null;
  driveSigningIn: boolean;
  driveItems: DriveChantSummary[];
  driveLoading: boolean;
  driveBusyId: string | null;
  driveError: string | null;
  onDriveSignIn: () => void;
  onDriveSignOut: () => void;
  onDriveRefresh: () => void;
  onDriveOpenSaveModal: (kind: DriveItemKind) => void;
  onDriveRetrieveExcerpt: (item: DriveChantSummary) => void;
  onDriveInsertSnippet: (item: DriveChantSummary) => void;
  onDriveCopyText: (item: DriveChantSummary) => void;
  onDriveDownloadText: (item: DriveChantSummary) => void;
  onDriveRequestOverwrite: (item: DriveChantSummary) => void;
  onDriveRequestDelete: (item: DriveChantSummary) => void;
}

const CATEGORIES = ['All', 'Introit', 'Antiphon', 'Kyriale', 'Hymn', 'Other'] as const;
const DRIVE_FILTERS: Array<{ id: 'all' | DriveItemKind; label: string }> = [
  { id: 'all', label: 'All Drive Items' },
  { id: 'excerpt', label: 'Full Excerpts' },
  { id: 'snippet', label: 'Neume Snippets' },
  { id: 'text', label: 'Completed Texts' },
];

export function ArchiveView({
  pieces,
  activePieceId,
  activeLineIndex,
  onOpenPiece,
  onCreateBlank,
  onDuplicatePiece,
  onDeletePiece,
  onImportJson,
  driveSignedIn,
  driveUserEmail,
  driveSigningIn,
  driveItems,
  driveLoading,
  driveBusyId,
  driveError,
  onDriveSignIn,
  onDriveSignOut,
  onDriveRefresh,
  onDriveOpenSaveModal,
  onDriveRetrieveExcerpt,
  onDriveInsertSnippet,
  onDriveCopyText,
  onDriveDownloadText,
  onDriveRequestOverwrite,
  onDriveRequestDelete,
}: ArchiveViewProps) {
  const [sourceTab, setSourceTab] = useState<'local' | 'drive'>('local');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [driveFilter, setDriveFilter] = useState<'all' | DriveItemKind>('all');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = pieces.filter((piece) => {
    const matchesSearch =
      !search.trim() ||
      piece.title.toLowerCase().includes(search.toLowerCase()) ||
      piece.sourceRef.toLowerCase().includes(search.toLowerCase()) ||
      piece.liturgicalType.toLowerCase().includes(search.toLowerCase()) ||
      piece.lines.some((l) =>
        l.tokens.some((t) => t.syllable.toLowerCase().includes(search.toLowerCase()))
      );

    if (!matchesSearch) return false;
    if (category === 'All') return true;
    if (category === 'Other') {
      return !['Introit', 'Antiphon', 'Kyriale', 'Hymn'].includes(piece.liturgicalType);
    }
    return piece.liturgicalType === category;
  });

  const filteredDriveItems = driveItems.filter((item) => {
    if (driveFilter !== 'all' && item.itemKind !== driveFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.lyricPreview.toLowerCase().includes(q) ||
      (item.notes || '').toLowerCase().includes(q) ||
      item.mode.toLowerCase().includes(q)
    );
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = onImportJson(parsed);
      if (res.error) {
        setImportFeedback(res.error);
      } else {
        setImportFeedback(`Imported ${res.count} chant${res.count === 1 ? '' : 's'} into archive.`);
      }
    } catch {
      setImportFeedback('Could not read JSON file. Please select a valid Cantus Sancti Meinradi archive.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-8">
      {/* Editorial Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DBD0] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#78716C]">
            {sourceTab === 'local'
              ? 'Personal Scriptorium · Stored Locally in Browser'
              : `Google Drive · ${DRIVE_FOLDER_NAME}`}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
            Chant Archive
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {sourceTab === 'local'
              ? `${pieces.length} saved ${pieces.length === 1 ? 'chant' : 'chants'} ready to edit, print, or export.`
              : 'Store full Gregorian excerpts, reusable neume snippets, and completed liturgical texts (.txt) in Google Drive.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Storage Source Switcher */}
          <div
            role="tablist"
            aria-label="Archive storage source"
            className="inline-flex items-center rounded-md border border-[#D6CEBE] bg-[#F3EFE7] p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === 'local'}
              onClick={() => setSourceTab('local')}
              className={`rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                sourceTab === 'local'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Local Scriptorium ({pieces.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === 'drive'}
              data-testid="archive-drive-tab"
              onClick={() => setSourceTab('drive')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                sourceTab === 'drive'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 text-[#9B2226]" />
              <span>Google Drive{driveSignedIn ? ` (${driveItems.length})` : ''}</span>
            </button>
          </div>

          {sourceTab === 'local' ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </button>
              <button
                type="button"
                onClick={onCreateBlank}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#9B2226] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#7D1B1E] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Chant</span>
              </button>
            </>
          ) : (
            driveSignedIn && (
              <>
                <button
                  type="button"
                  onClick={() => onDriveOpenSaveModal('text')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Save Completed Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDriveOpenSaveModal('snippet')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Save Active Line Snippet</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDriveOpenSaveModal('excerpt')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#9B2226] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#7D1B1E] whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Save Active Chant</span>
                </button>
              </>
            )
          )}
        </div>
      </div>

      {importFeedback && (
        <div
          role="status"
          className="flex items-center justify-between rounded-md border border-[#E2DBD0] bg-white px-4 py-2.5 text-xs text-[#1C1917]"
        >
          <span>{importFeedback}</span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="font-medium text-[#9B2226] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {sourceTab === 'local' ? (
        <>
          {/* Filter & Search Toolbar */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="Filter archive by liturgical category"
              className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[#E2DBD0] bg-[#F3EFE7] p-1"
            >
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search saved chants"
                placeholder="Search title, lyrics, or source..."
                className="w-full rounded-md border border-[#D6CEBE] bg-white py-2 pl-9 pr-3 text-xs text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
              />
            </div>
          </div>

          {/* Local Archive List */}
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-[#E2DBD0] bg-white px-6 py-12 text-center">
              <p className="font-serif text-xl font-medium text-[#1C1917]">
                No matching chants found
              </p>
              <p className="mt-1 text-sm text-[#57534E]">
                Try clearing your search filter or begin engraving a new liturgical piece.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                }}
                className="mt-4 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2DBD0] overflow-hidden rounded-lg border border-[#E2DBD0] bg-white">
              {filtered.map((piece) => {
                const isCurrent = piece.id === activePieceId;
                const firstLine = piece.lines[0];
                const nextPitch =
                  piece.lines.length > 1 ? getFirstPitchOfLine(piece.lines[1]) : undefined;
                const incipit = firstLine ? encodeLineToMeinrad(firstLine, nextPitch) : 'Bvv';
                const lyricIncipit = firstLine
                  ? firstLine.tokens
                      .map((t) => t.syllable.trim())
                      .filter(Boolean)
                      .slice(0, 12)
                      .join(' ')
                  : '';
                const tokenCount = piece.lines.reduce((acc, l) => acc + l.tokens.length, 0);

                return (
                  <article
                    key={piece.id}
                    className={`p-5 transition-colors ${
                      isCurrent ? 'bg-[#FBF9F5]' : 'hover:bg-[#FBF9F5]/60'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#9B2226]">{piece.liturgicalType}</span>
                          <span aria-hidden="true">·</span>
                          <span>Mode {piece.mode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {piece.lines.length} {piece.lines.length === 1 ? 'line' : 'lines'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{tokenCount} neumes</span>
                          {isCurrent && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#1C1917]">Currently Open</span>
                            </>
                          )}
                        </div>

                        <h2 className="mt-1 font-serif text-2xl font-semibold text-[#1C1917]">
                          {piece.title}
                        </h2>

                        {piece.sourceRef && (
                          <p className="mt-0.5 text-xs text-[#57534E]">{piece.sourceRef}</p>
                        )}

                        {/* Live Meinrad Incipit Strip */}
                        <div className="chant-scroll mt-3 overflow-x-auto pb-1">
                          <div className="font-meinrad whitespace-nowrap text-[54px] text-[#1C1917]">
                            {incipit}
                          </div>
                          {lyricIncipit && (
                            <div className="mt-1 font-serif text-sm italic text-[#57534E]">
                              {lyricIncipit}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPiece(piece.id)}
                          className="rounded-md bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524] whitespace-nowrap"
                        >
                          Open in Engraver
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicatePiece(piece.id)}
                          aria-label={`Duplicate '${piece.title}'`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] whitespace-nowrap"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Duplicate</span>
                        </button>
                        {pieces.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeletePiece(piece.id)}
                            aria-label={`Delete '${piece.title}'`}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E2DBD0] bg-white px-2.5 py-2 text-xs font-medium text-[#9B2226] hover:border-[#9B2226] hover:bg-[#9B2226]/5"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : !driveSignedIn ? (
        /* Google Drive Sign-in Gate */
        <div
          data-testid="drive-signin-panel"
          className="rounded-lg border border-[#E2DBD0] bg-white px-6 py-12 text-center"
        >
          <Cloud className="mx-auto h-9 w-9 text-[#9B2226]" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-2xl font-semibold text-[#1C1917]">
            Google Drive Excerpt, Snippet &amp; Text Library
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#57534E]">
            Sign in with Google to save complete chant scores, reusable Solesmes neume snippets,
            and finished liturgical texts (.txt) inside your personal{' '}
            <strong className="font-medium text-[#1C1917]">{DRIVE_FOLDER_NAME}</strong> folder.
            Retrieve full chants, insert melodic snippets into any active staff line, or copy and
            download completed text documents across devices.
          </p>
          <div className="mt-6 flex justify-center">
            <GoogleSignInButton
              onClick={onDriveSignIn}
              disabled={driveSigningIn}
              label={driveSigningIn ? 'Signing in...' : 'Sign in with Google'}
            />
          </div>
          {driveError && (
            <p role="alert" className="mt-4 text-xs font-medium text-[#9B2226]">
              {driveError}
            </p>
          )}
        </div>
      ) : (
        /* Signed-In Google Drive Library */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2DBD0] bg-[#F3EFE7]/75 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-[#57534E]">
              <Cloud className="h-3.5 w-3.5 text-[#14532D]" />
              <span>
                Connected to Google Drive as{' '}
                <strong className="font-medium text-[#1C1917]">{driveUserEmail}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDriveRefresh}
                disabled={driveLoading}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3 w-3 ${driveLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={onDriveSignOut}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-white px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#9B2226] whitespace-nowrap"
              >
                <LogOut className="h-3 w-3" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {driveError && (
            <div
              role="alert"
              className="rounded-md border border-[#9B2226]/30 bg-white px-4 py-2.5 text-xs text-[#9B2226]"
            >
              {driveError}
            </div>
          )}

          {/* Drive Filter & Search Bar */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="Filter Google Drive items by type"
              className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[#E2DBD0] bg-[#F3EFE7] p-1"
            >
              {DRIVE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDriveFilter(f.id)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    driveFilter === f.id
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search Google Drive chant files"
                placeholder="Search excerpts, snippets, notes..."
                className="w-full rounded-md border border-[#D6CEBE] bg-white py-2 pl-9 pr-3 text-xs text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
              />
            </div>
          </div>

          {driveLoading && driveItems.length === 0 ? (
            <div className="rounded-lg border border-[#E2DBD0] bg-white px-6 py-12 text-center text-sm text-[#57534E]">
              Loading saved chant excerpts and snippets from Google Drive...
            </div>
          ) : filteredDriveItems.length === 0 ? (
            <div className="rounded-lg border border-[#E2DBD0] bg-white px-6 py-12 text-center">
              <p className="font-serif text-xl font-medium text-[#1C1917]">
                No chant files in Google Drive yet
              </p>
              <p className="mt-1 text-sm text-[#57534E]">
                Save your current chant score, a reusable neume phrase from Line{' '}
                {activeLineIndex + 1}, or a completed liturgical text (.txt) to build your cloud
                library.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onDriveOpenSaveModal('excerpt')}
                  className="rounded-md bg-[#9B2226] px-4 py-2 text-xs font-medium text-white hover:bg-[#7D1B1E]"
                >
                  Save Active Chant
                </button>
                <button
                  type="button"
                  onClick={() => onDriveOpenSaveModal('snippet')}
                  className="rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7]"
                >
                  Save Line {activeLineIndex + 1} as Snippet
                </button>
                <button
                  type="button"
                  onClick={() => onDriveOpenSaveModal('text')}
                  className="rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7]"
                >
                  Save Completed Text (.txt)
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E2DBD0] overflow-hidden rounded-lg border border-[#E2DBD0] bg-white">
              {filteredDriveItems.map((item) => {
                const isBusy = driveBusyId === item.id;
                const formattedDate = new Date(item.modifiedTime).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });

                return (
                  <article key={item.id} className="p-5 transition-colors hover:bg-[#FBF9F5]/60">
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#9B2226]">
                            {item.itemKind === 'snippet'
                              ? 'Neume Snippet'
                              : item.itemKind === 'text'
                              ? 'Completed Text (.txt)'
                              : item.liturgicalType}
                          </span>
                          {item.mode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Mode {item.mode}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{item.clef} Clef</span>
                          {item.tokenCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{item.tokenCount} neumes</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>Updated {formattedDate}</span>
                        </div>

                        <h2 className="mt-1 font-serif text-2xl font-semibold text-[#1C1917]">
                          {item.title}
                        </h2>

                        {item.notes && <p className="mt-0.5 text-xs text-[#57534E]">{item.notes}</p>}

                        <div className="chant-scroll mt-3 overflow-x-auto pb-1">
                          <div className="font-meinrad whitespace-nowrap text-[52px] text-[#1C1917]">
                            {item.meinradPreview}
                          </div>
                          {item.lyricPreview && (
                            <div className="mt-1 font-serif text-sm italic text-[#57534E]">
                              {item.lyricPreview}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {item.itemKind === 'snippet' ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onDriveInsertSnippet(item)}
                              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524] disabled:opacity-50 whitespace-nowrap"
                            >
                              <CloudDownload className="h-3.5 w-3.5" />
                              <span>
                                {isBusy ? 'Loading...' : `Insert into Line ${activeLineIndex + 1}`}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onDriveRetrieveExcerpt(item)}
                              className="rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] disabled:opacity-50 whitespace-nowrap"
                            >
                              Open as Chant
                            </button>
                          </>
                        ) : item.itemKind === 'text' ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onDriveCopyText(item)}
                              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524] disabled:opacity-50 whitespace-nowrap"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>{isBusy ? 'Loading...' : 'Copy Text'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onDriveDownloadText(item)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] disabled:opacity-50 whitespace-nowrap"
                            >
                              <CloudDownload className="h-3.5 w-3.5" />
                              <span>Download .txt</span>
                            </button>
                            {item.webViewLink && (
                              <a
                                href={item.webViewLink}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917] whitespace-nowrap"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Drive</span>
                              </a>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onDriveRetrieveExcerpt(item)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524] disabled:opacity-50 whitespace-nowrap"
                          >
                            <CloudDownload className="h-3.5 w-3.5" />
                            <span>{isBusy ? 'Retrieving...' : 'Open in Engraver'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onDriveRequestOverwrite(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] disabled:opacity-50 whitespace-nowrap"
                          title={
                            item.itemKind === 'snippet'
                              ? `Overwrite this snippet with active Line ${activeLineIndex + 1}`
                              : item.itemKind === 'text'
                              ? 'Overwrite this completed text file with your current chant'
                              : 'Overwrite this Drive file with your current chant'
                          }
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          <span>Overwrite</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onDriveRequestDelete(item)}
                          aria-label={`Delete '${item.title}' from Google Drive`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E2DBD0] bg-white px-2.5 py-2 text-xs font-medium text-[#9B2226] hover:border-[#9B2226] hover:bg-[#9B2226]/5 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


import { useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FileJson,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import type { ChantPiece, DriveItemKind } from '../types/chant';
import {
  buildMeinradDocx,
  buildPieceSvg,
  renderPieceToPng,
} from '../utils/docxExporter';
import { encodePieceToPlainText } from '../utils/meinradEngine';

interface ExportModalProps {
  isOpen: boolean;
  piece: ChantPiece;
  allPieces: ChantPiece[];
  onClose: () => void;
  onSaveToDrive?: (kind: DriveItemKind) => void;
}

function slugify(title: string): string {
  return (title || 'gregorian-chant')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportModal({
  isOpen,
  piece,
  allPieces,
  onClose,
  onSaveToDrive,
}: ExportModalProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const baseName = slugify(piece.title);

  const handleEditableDocx = () => {
    setBusy('docx-font');
    try {
      const bytes = buildMeinradDocx(piece, { includeLyrics: true });
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      triggerDownload(blob, `${baseName}-meinrad.docx`);
      setStatusMsg('Downloaded editable Word (.docx) configured for the Meinrad font.');
    } finally {
      setBusy(null);
    }
  };

  const handleUniversalDocx = async () => {
    setBusy('docx-plate');
    try {
      const plate = await renderPieceToPng(piece, 3);
      const bytes = buildMeinradDocx(piece, {
        includeLyrics: true,
        embedPngPlate: plate.bytes,
        plateWidthPx: plate.width,
        plateHeightPx: plate.height,
      });
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      triggerDownload(blob, `${baseName}-universal.docx`);
      setStatusMsg('Downloaded Universal Word (.docx) with embedded 300-DPI plate (Android/iOS safe).');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to generate plate DOCX.');
    } finally {
      setBusy(null);
    }
  };

  const handlePng = async () => {
    setBusy('png');
    try {
      const plate = await renderPieceToPng(piece, 3);
      const blob = new Blob([plate.bytes.buffer as ArrayBuffer], { type: 'image/png' });
      triggerDownload(blob, `${baseName}-300dpi.png`);
      setStatusMsg(`Downloaded high-resolution PNG plate (${plate.width}×${plate.height} px).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to render PNG.');
    } finally {
      setBusy(null);
    }
  };

  const handleSvg = () => {
    const svg = buildPieceSvg(piece);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${baseName}.svg`);
    setStatusMsg('Downloaded vector SVG figure.');
  };

  const handleJsonSingle = () => {
    const blob = new Blob([JSON.stringify(piece, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerDownload(blob, `${baseName}.chant.json`);
    setStatusMsg('Downloaded chant JSON file for sharing or backup.');
  };

  const handleJsonArchive = () => {
    const blob = new Blob([JSON.stringify(allPieces, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerDownload(blob, `cantus-sancti-meinradi-archive-${allPieces.length}.json`);
    setStatusMsg(`Downloaded full archive backup (${allPieces.length} chants).`);
  };

  const handleCopyPlain = async () => {
    const txt = encodePieceToPlainText(piece, true);
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setStatusMsg('Copied Meinrad Unicode chant text to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMsg('Clipboard permission denied; copy from Doc Pasteboard view instead.');
    }
  };

  const handlePrint = () => {
    onClose();
    window.setTimeout(() => window.print(), 120);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-lg border border-[#E2DBD0] bg-[#FBF9F5] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2DBD0] px-6 py-4">
          <div>
            <p className="text-xs font-medium text-[#78716C]">Publication & Cross-Platform Output</p>
            <h2 id="export-modal-title" className="mt-0.5 font-serif text-2xl font-semibold text-[#1C1917]">
              Export “{piece.title || 'Untitled Chant'}”
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-md p-1.5 text-[#57534E] hover:bg-[#EBE6DF] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {/* Primary Word / Publication Formats */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleEditableDocx}
              disabled={busy !== null}
              className="flex flex-col items-start rounded-md border border-[#D6CEBE] bg-white p-4 text-left transition-colors hover:border-[#9B2226] disabled:opacity-60"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sm font-semibold text-[#1C1917]">Word .docx (Meinrad Font)</span>
                <FileText className="h-4 w-4 text-[#9B2226]" />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                Editable Word document with native Meinrad runs and lyric underlay paragraphs for
                Windows/Mac Word and LibreOffice.
              </p>
            </button>

            <button
              type="button"
              onClick={() => void handleUniversalDocx()}
              disabled={busy !== null}
              className="flex flex-col items-start rounded-md border border-[#D6CEBE] bg-white p-4 text-left transition-colors hover:border-[#9B2226] disabled:opacity-60"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sm font-semibold text-[#1C1917]">
                  Universal .docx (Android Safe)
                </span>
                <Download className="h-4 w-4 text-[#9B2226]" />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                Embeds a crisp 300-DPI engraved plate inside the Word file so it displays perfectly
                on Android, iOS, and Google Docs without Meinrad.ttf installed.
              </p>
            </button>

            <button
              type="button"
              onClick={() => void handlePng()}
              disabled={busy !== null}
              className="flex flex-col items-start rounded-md border border-[#D6CEBE] bg-white p-4 text-left transition-colors hover:border-[#9B2226] disabled:opacity-60"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sm font-semibold text-[#1C1917]">High-Res PNG Plate (300 DPI)</span>
                <FileImage className="h-4 w-4 text-[#57534E]" />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                Publication-ready raster figure for musicology journals, choir leaflets, slides, and
                mobile sharing.
              </p>
            </button>

            <button
              type="button"
              onClick={handleSvg}
              className="flex flex-col items-start rounded-md border border-[#D6CEBE] bg-white p-4 text-left transition-colors hover:border-[#9B2226]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sm font-semibold text-[#1C1917]">Vector SVG Figure</span>
                <FileCode2 className="h-4 w-4 text-[#57534E]" />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                Scalable XML vector plate suitable for InDesign, Affinity Publisher, and academic
                LaTeX workflows.
              </p>
            </button>
          </div>

          {/* Secondary Utility Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DBD0] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#292524] whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Plate</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPlain()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#14532D]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied Text' : 'Copy Meinrad Text'}</span>
              </button>
              {onSaveToDrive && (
                <button
                  type="button"
                  data-testid="export-save-to-drive-btn"
                  onClick={() => {
                    onClose();
                    onSaveToDrive('text');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#9B2226]/40 bg-white px-3.5 py-2 text-xs font-medium text-[#9B2226] hover:bg-[#9B2226]/5 whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Save to Google Drive</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleJsonSingle}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] whitespace-nowrap"
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>Chant .json</span>
              </button>
              <button
                type="button"
                onClick={handleJsonArchive}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] whitespace-nowrap"
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>Full Archive ({allPieces.length})</span>
              </button>
            </div>
          </div>

          {statusMsg && (
            <p role="status" className="text-xs font-medium text-[#14532D]">
              {statusMsg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

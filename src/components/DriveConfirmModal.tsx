import { AlertTriangle, X } from 'lucide-react';

export interface DriveConfirmRequest {
  action: 'overwrite' | 'delete';
  title: string;
  fileName: string;
  detail: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface DriveConfirmModalProps {
  request: DriveConfirmRequest | null;
  busy: boolean;
  onCancel: () => void;
  onProceed: () => void;
}

export function DriveConfirmModal({
  request,
  busy,
  onCancel,
  onProceed,
}: DriveConfirmModalProps) {
  if (!request) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-confirm-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C1917]/55 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-lg border border-[#E2DBD0] bg-[#FBF9F5] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2DBD0] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9B2226]" aria-hidden="true" />
            <div>
              <h2
                id="drive-confirm-title"
                className="font-serif text-xl font-semibold text-[#1C1917]"
              >
                {request.title}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-[#57534E]">{request.fileName}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded p-1 text-[#78716C] hover:bg-[#EBE6DF] hover:text-[#1C1917] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 text-sm text-[#44403C]">
          <p>{request.detail}</p>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#E2DBD0] bg-[#F3EFE7]/70 px-5 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-md border border-[#D6CEBE] bg-white px-4 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] disabled:opacity-50 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onProceed}
            className="rounded-md bg-[#9B2226] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#7D1B1E] disabled:opacity-50 whitespace-nowrap"
          >
            {busy ? 'Working...' : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

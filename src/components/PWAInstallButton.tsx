import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getOrderedInstallGuides } from '../utils/pwa';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, platform, isEmbedded, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  // Hide once already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const guides = getOrderedInstallGuides(platform);

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install app on your device"
        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm font-medium text-[#1C1917] transition-colors hover:border-[#9B2226] hover:text-[#9B2226] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B2226]"
      >
        {isInstallable ? (
          <Download className="h-4 w-4 text-[#9B2226]" aria-hidden="true" />
        ) : (
          <Smartphone className="h-4 w-4 text-[#9B2226]" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-dialog-title"
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/50 p-4 backdrop-blur-[1px]"
            onClick={() => setShowGuide(false)}
          >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#E2DBD0] bg-[#FBF9F5] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2DBD0] bg-white px-6 py-4">
              <div>
                <p className="text-xs font-medium text-[#78716C]">
                  Offline-Ready Android, iOS & Desktop App
                </p>
                <h2
                  id="pwa-install-dialog-title"
                  className="mt-0.5 font-serif text-2xl font-semibold text-[#1C1917]"
                >
                  Install Cantus Sancti Meinradi
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="rounded-md p-1.5 text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="flex items-start gap-3 rounded-md border border-[#E2DBD0] bg-white p-3.5 text-xs leading-relaxed text-[#57534E]">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2226]" aria-hidden="true" />
                <p>
                  Installing adds a dedicated home-screen icon, launches full-screen without browser
                  toolbars, and caches the bundled{' '}
                  <strong className="font-semibold text-[#1C1917]">Saint Meinrad font</strong> for
                  offline rehearsal and typesetting. The standard web version always remains
                  available in your browser as a fallback.
                </p>
              </div>

              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#9B2226] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#7D1B1E]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Install Now on This Device</span>
                </button>
              )}

              {isEmbedded && (
                <div className="rounded-md border border-[#9B2226]/25 bg-[#9B2226]/5 p-3.5 text-xs leading-relaxed text-[#1C1917]">
                  <p className="font-semibold text-[#9B2226]">
                    Open directly in your browser to enable 1-tap install
                  </p>
                  <p className="mt-1 text-[#57534E]">
                    Browsers hide native install prompts inside embedded preview panes. Copy the app
                    URL below and open it directly in Chrome on your Android phone or tablet.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7]"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#14532D]" />
                        <span>Copied App URL</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy App URL</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="space-y-3">
                {guides.map((guide, idx) => (
                  <div
                    key={guide.id}
                    className={`rounded-md border p-4 ${
                      idx === 0
                        ? 'border-[#9B2226]/35 bg-white'
                        : 'border-[#E2DBD0] bg-white/75'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#1C1917]">{guide.title}</h3>
                      <span className="text-[11px] font-medium text-[#78716C]">
                        {guide.browserLabel}
                      </span>
                    </div>
                    <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[#57534E]">
                      {guide.steps.map((step, stepIndex) => (
                        <li key={stepIndex}>{step}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E2DBD0] bg-[#F3EFE7]/70 px-6 py-3">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-md bg-[#1C1917] px-4 py-2 text-xs font-medium text-white hover:bg-[#292524]"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

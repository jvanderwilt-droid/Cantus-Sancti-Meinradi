import type { AppSection } from '../types/chant';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'engraver', label: 'Engraver' },
  { id: 'archive', label: 'Archive' },
  { id: 'chart', label: 'Glyph Chart' },
  { id: 'guide', label: 'Guide' },
];

export function TopBar({ activeSection, onSelectSection, onOpenExport }: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#FBF9F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 px-4 md:flex-nowrap md:gap-8 sm:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('engraver')}
          className="flex flex-col items-start py-2.5 text-left shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B2226]"
        >
          <span className="font-serif text-lg sm:text-2xl font-semibold leading-tight tracking-tight text-[#1C1917] whitespace-nowrap">
            Cantus Sancti Meinradi
          </span>
          <span className="text-[10px] sm:text-[11px] font-medium tracking-wide text-[#78716C] leading-none whitespace-nowrap">
            St. Meinrad&apos;s Chant
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="order-3 -mx-4 flex w-[calc(100%+2rem)] items-center gap-5 overflow-x-auto border-t border-[#E2DBD0]/70 px-4 md:order-none md:mx-0 md:w-auto md:self-stretch md:gap-7 md:border-t-0 md:px-0"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex items-center py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 md:h-full md:py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B2226] ${
                  isActive
                    ? 'text-[#9B2226]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#9B2226]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install & Primary Export Actions */}
        <div className="flex shrink-0 items-center gap-2 py-2.5">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenExport}
            className="rounded-md bg-[#9B2226] px-3.5 sm:px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#7D1B1E] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B2226]"
          >
            Export
          </button>
        </div>
      </div>
    </header>
  );
}

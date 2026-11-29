export function GuideView() {
  return (
    <div className="mx-auto max-w-[920px] space-y-10 px-4 py-8 sm:px-8">
      <header className="border-b border-[#E2DBD0] pb-6">
        <p className="text-xs font-medium tracking-wide text-[#78716C]">
          Cantus Sancti Meinradi · St. Meinrad&apos;s Chant · Practical Reference Manual
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl [text-wrap:balance]">
          Engraving Gregorian Chant with the Saint Meinrad Font
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#57534E]">
          Designed for choir directors, monks, composers, singers, and musicologists who need
          authentic Solesmes-style chant notation across desktop word processors, scholarly
          publications, and mobile platforms including Android.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
          01. How Saint Meinrad Font Logic Works
        </h2>
        <p className="text-sm leading-relaxed text-[#57534E]">
          Unlike traditional graphics notation programs, the Saint Meinrad TrueType font encodes
          both the four-line Gregorian staff and every neume shape inside each character glyph.
          Twelve vertical staff positions—indexed hexadecimally from{' '}
          <code className="font-mono text-[#1C1917]">0</code> (ledger line below the staff) to{' '}
          <code className="font-mono text-[#1C1917]">B</code> (space above the upper ledger line)—
          combine with zero-width overlays (podatus bottoms, punctum mora dots, horizontal and
          vertical episemata, connecting sidebars, and ledger lines) to form complete Solesmes
          neumes.
        </p>
        <div className="rounded-md border border-[#E2DBD0] bg-white p-5">
          <div className="font-meinrad overflow-x-auto whitespace-nowrap text-[46px] text-[#1C1917]">
            Bvv=vasvdvfvgvhvjvkvlv;v]
          </div>
          <p className="mt-2 font-mono text-xs text-[#78716C]">
            C4 Clef (B) · Positions 0 through A (= a s d f g h j k l ;) · Divisio Maior (])
          </p>
        </div>
      </section>

      <section className="space-y-3 border-t border-[#E2DBD0] pt-8">
        <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
          02. MIDI Keyboard & Staff Pitch Input
        </h2>
        <p className="text-sm leading-relaxed text-[#57534E]">
          Connect any USB or Bluetooth MIDI keyboard and click{' '}
          <strong className="font-semibold text-[#1C1917]">Connect MIDI</strong> in the Engraver
          toolbar (supported in Chrome, Edge, Opera, and desktop/Android Chromium browsers). Played
          pitches are mapped automatically to the active clef (C4, C3, C2, C1, F3, or F2), with
          automatic B-flat detection and optional concert-pitch transposition.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#57534E]">
          <li>
            <strong className="font-medium text-[#1C1917]">1-Click Shape mode:</strong> Select
            Podatus, Clivis, Torculus, Porrectus, or Climacus and play or click a single anchor
            pitch to engrave a standard neume shape immediately.
          </li>
          <li>
            <strong className="font-medium text-[#1C1917]">Exact Pitches / MIDI mode:</strong> Play
            or click every pitch of a compound neume in sequence; Cantus Sancti Meinradi
            automatically
            inserts connecting sidebars (U+EC7x / U+EC9x) for intervals of a third, fourth, or
            fifth.
          </li>
          <li>
            <strong className="font-medium text-[#1C1917]">Rapid Lyric Underlay:</strong> Click any
            neume on the folio, type its syllable, and press{' '}
            <code className="font-mono text-[#1C1917]">Enter</code> to advance directly to the next
            neume.
          </li>
        </ul>
      </section>

      <section className="space-y-3 border-t border-[#E2DBD0] pt-8">
        <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
          03. Word Processor Lyric Underlay (Doc Pasteboard)
        </h2>
        <p className="text-sm leading-relaxed text-[#57534E]">
          If you prefer to lay out lyrics, rubrics, and columns directly in Microsoft Word,
          LibreOffice Writer, or Adobe InDesign, switch the Engraver toolbar to{' '}
          <strong className="font-semibold text-[#1C1917]">Doc Pasteboard</strong>. Copy any
          individual line or the entire piece as raw Meinrad Unicode text, paste into your document,
          and set the paragraph font to <strong className="font-medium text-[#1C1917]">Meinrad</strong>{' '}
          at 36pt–48pt. Alternatively, use{' '}
          <strong className="font-semibold text-[#1C1917]">Export → Editable Word (.docx)</strong>{' '}
          to generate a pre-formatted Word file automatically.
        </p>
      </section>

      <section className="space-y-3 border-t border-[#E2DBD0] pt-8">
        <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
          04. Solving the Android & Cross-Platform TTF Obstacle
        </h2>
        <p className="text-sm leading-relaxed text-[#57534E]">
          Android does not allow installing custom system-wide{' '}
          <code className="font-mono text-[#1C1917]">.ttf</code> fonts for Google Docs or Microsoft
          Word mobile, which causes pasted Meinrad strings to appear as raw ASCII letters or empty
          boxes on Android tablets and phones. Cantus Sancti Meinradi solves this in three ways:
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-md border border-[#E2DBD0] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#1C1917]">Embedded Web Font</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              The official Meinrad TTF is bundled directly inside this web application, so Chrome on
              Android and Safari on iOS render every glyph natively with zero OS font installation.
            </p>
          </div>
          <div className="rounded-md border border-[#E2DBD0] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#1C1917]">Universal Image .docx</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Export a Microsoft Word file containing an embedded 300-DPI engraved chant plate that
              opens cleanly in Word Mobile, Google Docs, and Pages without requiring Meinrad.ttf.
            </p>
          </div>
          <div className="rounded-md border border-[#E2DBD0] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#1C1917]">300-DPI PNG & SVG</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Export high-resolution raster plates or vector SVG figures ready to drop straight into
              journal articles, choir leaflets, LaTeX papers, or tablet rehearsal folders.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3 border-t border-[#E2DBD0] pt-8">
        <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
          05. Installing on Android, iPhone, or Desktop (Offline App)
        </h2>
        <p className="text-sm leading-relaxed text-[#57534E]">
          Cantus Sancti Meinradi is a compliant Progressive Web App (PWA). Open the app&apos;s URL
          directly in <strong className="font-semibold text-[#1C1917]">Chrome on Android</strong>{' '}
          (or Safari on iOS / Chrome on desktop) and click{' '}
          <strong className="font-semibold text-[#1C1917]">Install App</strong> in the top bar—or
          use Chrome&apos;s <strong className="font-semibold text-[#1C1917]">⋮ → Install app</strong>{' '}
          menu—to place it on your home screen. Installed mode runs full-screen and caches the Saint
          Meinrad TrueType font offline, while the browser web version always remains available as a
          fallback.
        </p>
      </section>
    </div>
  );
}

import { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { GLYPH_CATALOG, type GlyphCatalogEntry } from '../data/glyphCatalog';
import type { ChantToken } from '../types/chant';

interface GlyphChartViewProps {
  onInsertToken: (token: ChantToken) => void;
}

const CHART_CATEGORIES: Array<'All' | GlyphCatalogEntry['category']> = [
  'All',
  'Clefs & Staff',
  'Single Neumes',
  'Compound Neumes',
  'Divisions & Breaths',
  'Rhythmic & Markings',
  'Liturgical & PUA',
];

export function GlyphChartView({ onInsertToken }: GlyphChartViewProps) {
  const [category, setCategory] = useState<'All' | GlyphCatalogEntry['category']>('All');
  const [query, setQuery] = useState('');
  const [insertedId, setInsertedId] = useState<string | null>(null);

  const filtered = GLYPH_CATALOG.filter((entry) => {
    if (category !== 'All' && entry.category !== category) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      entry.name.toLowerCase().includes(q) ||
      entry.description.toLowerCase().includes(q) ||
      entry.keyboardKeys.toLowerCase().includes(q) ||
      entry.unicodeRange.toLowerCase().includes(q)
    );
  });

  const handleInsert = (entry: GlyphCatalogEntry) => {
    onInsertToken(entry.buildToken());
    setInsertedId(entry.id);
    window.setTimeout(() => setInsertedId((c) => (c === entry.id ? null : c)), 1400);
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-8">
      <div className="border-b border-[#E2DBD0] pb-6">
        <p className="text-xs font-medium tracking-wide text-[#78716C]">
          Saint Meinrad Archabbey · Meinrad 2021-05-09 Specification
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
          Glyph & Unicode Reference Chart
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#57534E]">
          Every Solesmes neume, clef, breathing mark, and Private Use Area (PUA) codepoint rendered
          directly from the embedded Saint Meinrad TrueType font. Click Insert to add any symbol to
          your active staff line.
        </p>
      </div>

      {/* Category Filter & Search */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div
          role="group"
          aria-label="Filter glyph reference by category"
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[#E2DBD0] bg-[#F3EFE7] p-1"
        >
          {CHART_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search Meinrad glyphs"
            placeholder="Search neume or Unicode..."
            className="w-full rounded-md border border-[#D6CEBE] bg-white py-2 pl-9 pr-3 text-xs text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
          />
        </div>
      </div>

      {/* Reference Table */}
      <div className="overflow-x-auto rounded-lg border border-[#E2DBD0] bg-white">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E2DBD0] bg-[#FBF9F5] text-xs font-semibold text-[#57534E]">
              <th className="px-4 py-3">Engraved Glyph</th>
              <th className="px-4 py-3">Name & Usage</th>
              <th className="px-4 py-3">PC Keystrokes</th>
              <th className="px-4 py-3">Unicode Range</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2DBD0]">
            {filtered.map((entry) => (
              <tr key={entry.id} className="hover:bg-[#FBF9F5]/70">
                <td className="px-4 py-3.5 align-middle">
                  <div className="font-meinrad whitespace-nowrap text-[60px] text-[#1C1917]">
                    {entry.meinradSample}
                  </div>
                </td>
                <td className="px-4 py-3.5 align-middle">
                  <div className="text-xs font-medium text-[#9B2226]">{entry.category}</div>
                  <div className="font-serif text-lg font-semibold text-[#1C1917]">
                    {entry.name}
                  </div>
                  <p className="mt-0.5 max-w-md text-xs leading-relaxed text-[#57534E]">
                    {entry.description}
                  </p>
                </td>
                <td className="px-4 py-3.5 align-middle font-mono text-xs text-[#1C1917]">
                  {entry.keyboardKeys}
                </td>
                <td className="px-4 py-3.5 align-middle font-mono text-xs tabular-nums text-[#57534E]">
                  {entry.unicodeRange}
                </td>
                <td className="px-4 py-3.5 text-right align-middle">
                  <button
                    type="button"
                    onClick={() => handleInsert(entry)}
                    className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      insertedId === entry.id
                        ? 'bg-[#14532D] text-white'
                        : 'border border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:border-[#9B2226] hover:text-[#9B2226]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{insertedId === entry.id ? 'Inserted' : 'Insert'}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { BookOpen, Check, Search, X } from 'lucide-react';
import type {
  AccidentalType,
  ChantToken,
  ClefType,
  StaffPos,
} from '../types/chant';
import {
  clampPos,
  createTokenId,
  getStaffPitchLabel,
} from '../utils/meinradEngine';

type RefTab =
  | 'All'
  | 'Neumes'
  | 'Quilismas & Ornaments'
  | 'Special Marks'
  | 'Divisions & Symbols';

interface RefBoxItem {
  id: string;
  tab: Exclude<RefTab, 'All'>;
  name: string;
  latinSubtitle: string;
  sample: string;
  hint: string;
  actionType: 'insert' | 'mark';
  markEffect?: {
    kind: 'mora' | 'episema' | 'ictus' | 'accidental' | 'romanian';
    accidental?: AccidentalType;
    romanian?: 'tenete' | 'celeriter';
  };
  buildToken?: (anchor: StaffPos) => ChantToken;
}

const REFERENCE_ITEMS: RefBoxItem[] = [
  // Basic & Compound Neumes
  {
    id: 'ref_punctum',
    tab: 'Neumes',
    name: 'Punctum',
    latinSubtitle: 'Single square note',
    sample: 'vgv',
    hint: '= a–;',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'punctum', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_podatus_2',
    tab: 'Neumes',
    name: 'Podatus (2nd)',
    latinSubtitle: 'Ascending step',
    sample: 'vFTv',
    hint: 'A–: + Q–P',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'podatus', pitches: [a, clampPos(a + 1)], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_podatus_3',
    tab: 'Neumes',
    name: 'Podatus (3rd)',
    latinSubtitle: 'Ascending skip',
    sample: 'vFYv',
    hint: 'A–: + Q–P',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'podatus', pitches: [a, clampPos(a + 2)], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_podatus_4',
    tab: 'Neumes',
    name: 'Podatus (4th)',
    latinSubtitle: 'With connecting bar',
    sample: 'vFU\uEC95\uEC96v',
    hint: 'U+EC9x bar',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'podatus', pitches: [a, clampPos(a + 3)], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_clivis_2',
    tab: 'Neumes',
    name: 'Clivis (2nd)',
    latinSubtitle: 'Descending step',
    sample: 'vygv',
    hint: 'q–p + a–;',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'clivis', pitches: [a, clampPos(a - 1)], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_clivis_3',
    tab: 'Neumes',
    name: 'Clivis (3rd)',
    latinSubtitle: 'Descending skip + bar',
    sample: 'vy\uEC76fv',
    hint: 'U+EC7x bar',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'clivis', pitches: [a, clampPos(a - 2)], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_torculus',
    tab: 'Neumes',
    name: 'Torculus',
    latinSubtitle: 'Low–High–Low arch',
    sample: 'vfygv',
    hint: '3 notes',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'torculus',
      pitches: [a, clampPos(a + 1), a],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_porrectus',
    tab: 'Neumes',
    name: 'Porrectus',
    latinSubtitle: 'High–Low–High valley',
    sample: 'v\uEC76\uEAD6Yv',
    hint: 'U+EADx',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'porrectus',
      pitches: [a, clampPos(a - 1), a],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_climacus',
    tab: 'Neumes',
    name: 'Climacus',
    latinSubtitle: 'Virga + descending diamonds',
    sample: 'v6z%b$v',
    hint: '3 descending',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'climacus',
      pitches: [a, clampPos(a - 1), clampPos(a - 2)],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_scandicus',
    tab: 'Neumes',
    name: 'Scandicus',
    latinSubtitle: 'Three ascending notes',
    sample: 'vfGYv',
    hint: '3 ascending',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'scandicus',
      pitches: [a, clampPos(a + 1), clampPos(a + 2)],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_virga',
    tab: 'Neumes',
    name: 'Virga',
    latinSubtitle: 'Right-stemmed peak note',
    sample: 'v6v',
    hint: '1–0',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'virga', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_rhombus',
    tab: 'Neumes',
    name: 'Inclinatum',
    latinSubtitle: 'Diamond descending note',
    sample: 'v%v',
    hint: '!–)',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'rhombus', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_reciting',
    tab: 'Neumes',
    name: 'Reciting Tenor',
    latinSubtitle: 'Psalm tone reciting note',
    sample: 'v\uEAB6v',
    hint: 'U+EABx',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'reciting', pitches: [a], syllable: '', trailingSpace: 1 }),
  },

  // Quilismas & Ornamental Neumes
  {
    id: 'ref_quilisma_2',
    tab: 'Quilismas & Ornaments',
    name: 'Quilisma-Pes (2nd)',
    latinSubtitle: 'Serrated anticipatory rise',
    sample: 'v\uEA95vhv',
    hint: 'U+EA9x',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'quilisma',
      pitches: [Math.min(a, 10) as StaffPos, clampPos(Math.min(a, 10) + 1)],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_quilisma_3',
    tab: 'Quilismas & Ornaments',
    name: 'Quilisma-Pes (3rd)',
    latinSubtitle: 'Quilisma leaping a third',
    sample: 'v\uEA95vjv',
    hint: 'U+EA9x',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'quilisma',
      pitches: [Math.min(a, 9) as StaffPos, clampPos(Math.min(a, 9) + 2)],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_oriscus',
    tab: 'Quilismas & Ornaments',
    name: 'Oriscus',
    latinSubtitle: 'Pressus / salicus inflection',
    sample: 'v\uEB85v',
    hint: 'U+EB8x',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'oriscus', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_apostropha',
    tab: 'Quilismas & Ornaments',
    name: 'Apostropha',
    latinSubtitle: 'Light strophicus note',
    sample: 'v\uEB95v',
    hint: 'U+EB9x',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'apostropha', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_bistropha',
    tab: 'Quilismas & Ornaments',
    name: 'Bistropha',
    latinSubtitle: 'Doubled repercussive unison',
    sample: 'v\uEB96b\uEB96v',
    hint: '2× strophicus',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'bistropha', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_tristropha',
    tab: 'Quilismas & Ornaments',
    name: 'Tristropha',
    latinSubtitle: 'Tripled repercussive unison',
    sample: 'v\uEB96b\uEB96b\uEB96v',
    hint: '3× strophicus',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'tristropha', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_bivirga',
    tab: 'Quilismas & Ornaments',
    name: 'Bivirga',
    latinSubtitle: 'Doubled virga accent',
    sample: 'v6z6v',
    hint: '2× virga',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'bivirga', pitches: [a], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_epiphonus',
    tab: 'Quilismas & Ornaments',
    name: 'Epiphonus',
    latinSubtitle: 'Liquescent ascending pes',
    sample: 'v\uEB54\uEB45v',
    hint: 'U+EB5x/EB4x',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'epiphonus',
      pitches: [a, clampPos(a + 1)],
      syllable: '',
      trailingSpace: 1,
    }),
  },
  {
    id: 'ref_cephalicus',
    tab: 'Quilismas & Ornaments',
    name: 'Cephalicus',
    latinSubtitle: 'Liquescent descending clivis',
    sample: 'v\uEB65\uEB72vv',
    hint: 'U+EB6x/EB7x',
    actionType: 'insert',
    buildToken: (a) => ({
      id: createTokenId(),
      kind: 'cephalicus',
      pitches: [a, clampPos(a - 1)],
      syllable: '',
      trailingSpace: 1,
    }),
  },

  // Special Marks (apply directly to selected neume or arm for next note)
  {
    id: 'ref_mora',
    tab: 'Special Marks',
    name: 'Punctum Mora',
    latinSubtitle: 'Doubles note duration (dot)',
    sample: 'vg<v',
    hint: 'n–/ · N–?',
    actionType: 'mark',
    markEffect: { kind: 'mora' },
  },
  {
    id: 'ref_episema',
    tab: 'Special Marks',
    name: 'Horizontal Episema',
    latinSubtitle: 'Expressive lengthening bar',
    sample: 'v\uEC55gv',
    hint: 'U+EC5x/EC6x',
    actionType: 'mark',
    markEffect: { kind: 'episema' },
  },
  {
    id: 'ref_ictus',
    tab: 'Special Marks',
    name: 'Vertical Ictus',
    latinSubtitle: 'Solesmes rhythmic step mark',
    sample: 'v\uEC43gv',
    hint: 'U+EC4x',
    actionType: 'mark',
    markEffect: { kind: 'ictus' },
  },
  {
    id: 'ref_flat',
    tab: 'Special Marks',
    name: 'Flat (Molle ♭)',
    latinSubtitle: 'Lowers B to B-flat (te)',
    sample: 'v\uEC07jv',
    hint: 'U+EC0x',
    actionType: 'mark',
    markEffect: { kind: 'accidental', accidental: 'flat' },
  },
  {
    id: 'ref_natural',
    tab: 'Special Marks',
    name: 'Natural (Durum ♮)',
    latinSubtitle: 'Restores B-natural (ti)',
    sample: 'v\uEC17jv',
    hint: 'U+EC1x',
    actionType: 'mark',
    markEffect: { kind: 'accidental', accidental: 'natural' },
  },
  {
    id: 'ref_tenete',
    tab: 'Special Marks',
    name: 'Romanian "t" (Tenete)',
    latinSubtitle: 'St. Gall hold / broaden cue',
    sample: 'v\uECA7gv',
    hint: 'U+ECAx',
    actionType: 'mark',
    markEffect: { kind: 'romanian', romanian: 'tenete' },
  },
  {
    id: 'ref_celeriter',
    tab: 'Special Marks',
    name: 'Romanian "c" (Celeriter)',
    latinSubtitle: 'St. Gall light / flowing cue',
    sample: 'v\uECB5gv',
    hint: 'U+ECBx',
    actionType: 'mark',
    markEffect: { kind: 'romanian', romanian: 'celeriter' },
  },

  // Divisions & Liturgical Symbols
  {
    id: 'ref_virgula',
    tab: 'Divisions & Symbols',
    name: 'Virgula (Breath)',
    latinSubtitle: 'Quick breath tick above staff',
    sample: 'v\\v',
    hint: 'key \\',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'division', division: 'virgula', pitches: [], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_minima',
    tab: 'Divisions & Symbols',
    name: 'Divisio Minima',
    latinSubtitle: 'Quarter barline (incise)',
    sample: 'v[v',
    hint: 'key [',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'division', division: 'minima', pitches: [], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_minor',
    tab: 'Divisions & Symbols',
    name: 'Divisio Minor',
    latinSubtitle: 'Half barline (mediant)',
    sample: 'v{v',
    hint: 'key {',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'division', division: 'minor', pitches: [], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_maior',
    tab: 'Divisions & Symbols',
    name: 'Divisio Maior',
    latinSubtitle: 'Full barline (clause)',
    sample: 'v]v',
    hint: 'key ]',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'division', division: 'maior', pitches: [], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_finalis',
    tab: 'Divisions & Symbols',
    name: 'Divisio Finalis',
    latinSubtitle: 'Double concluding bar',
    sample: 'v}v',
    hint: 'key }',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'division', division: 'finalis', pitches: [], syllable: '', trailingSpace: 0 }),
  },
  {
    id: 'ref_comma',
    tab: 'Divisions & Symbols',
    name: 'Breath Comma',
    latinSubtitle: 'Soft phrasing comma',
    sample: 'v\uEBF5v',
    hint: 'U+EBF5',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'division', division: 'comma', pitches: [], syllable: '', trailingSpace: 1 }),
  },
  {
    id: 'ref_custos',
    tab: 'Divisions & Symbols',
    name: 'Custos (Guide)',
    latinSubtitle: 'Next-line pitch cue',
    sample: 'v\uEAA5v',
    hint: 'U+EAAx',
    actionType: 'insert',
    buildToken: (a) => ({ id: createTokenId(), kind: 'custos', pitches: [a], syllable: '', trailingSpace: 0 }),
  },
  {
    id: 'ref_versicle',
    tab: 'Divisions & Symbols',
    name: 'Versicle (℣)',
    latinSubtitle: 'Cantor office rubric',
    sample: '\uEBF0',
    hint: 'U+EBF0',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'liturgical', liturgical: 'versicle', pitches: [], syllable: '', trailingSpace: 0 }),
  },
  {
    id: 'ref_response',
    tab: 'Divisions & Symbols',
    name: 'Response (℟)',
    latinSubtitle: 'Choir response rubric',
    sample: '\uEBF1',
    hint: 'U+EBF1',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'liturgical', liturgical: 'response', pitches: [], syllable: '', trailingSpace: 0 }),
  },
  {
    id: 'ref_cross',
    tab: 'Divisions & Symbols',
    name: 'Liturgical Cross (✠)',
    latinSubtitle: 'Blessing / Gospel sign',
    sample: '\uEBF2',
    hint: 'U+EBF2',
    actionType: 'insert',
    buildToken: () => ({ id: createTokenId(), kind: 'liturgical', liturgical: 'cross', pitches: [], syllable: '', trailingSpace: 0 }),
  },
];

const TABS: RefTab[] = [
  'All',
  'Neumes',
  'Quilismas & Ornaments',
  'Special Marks',
  'Divisions & Symbols',
];

const PITCH_STEPS: StaffPos[] = [2, 3, 4, 5, 6, 7, 8, 9];

interface NeumeReferencePopupProps {
  isOpen: boolean;
  clef: ClefType;
  bFlatKey: boolean;
  activeLineIndex: number;
  hasSelectedToken: boolean;
  onClose: () => void;
  onInsertToken: (token: ChantToken) => void;
  onApplyMark: (effect: NonNullable<RefBoxItem['markEffect']>) => void;
}

export function NeumeReferencePopup({
  isOpen,
  clef,
  bFlatKey,
  activeLineIndex,
  hasSelectedToken,
  onClose,
  onInsertToken,
  onApplyMark,
}: NeumeReferencePopupProps) {
  const [activeTab, setActiveTab] = useState<RefTab>('All');
  const [search, setSearch] = useState('');
  const [anchorPos, setAnchorPos] = useState<StaffPos>(5);
  const [recentId, setRecentId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return REFERENCE_ITEMS.filter((item) => {
      if (activeTab !== 'All' && item.tab !== activeTab) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.latinSubtitle.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q)
      );
    });
  }, [activeTab, search]);

  if (!isOpen) return null;

  const handleBoxClick = (item: RefBoxItem) => {
    if (item.actionType === 'insert' && item.buildToken) {
      onInsertToken(item.buildToken(anchorPos));
    } else if (item.actionType === 'mark' && item.markEffect) {
      onApplyMark(item.markEffect);
    }
    setRecentId(item.id);
    window.setTimeout(() => {
      setRecentId((curr) => (curr === item.id ? null : curr));
    }, 650);
  };

  return (
    <aside
      role="dialog"
      aria-label="Interactive neume, quilisma, and special symbol reference"
      data-testid="neume-reference-popup"
      className="no-print fixed bottom-4 right-4 z-50 flex max-h-[78vh] w-[min(94vw,640px)] flex-col overflow-hidden rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] shadow-[0_14px_40px_rgba(28,25,23,0.22)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#E2DBD0] bg-white px-4 py-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9B2226]">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Interactive Reference · Inserts into Line {activeLineIndex + 1}</span>
          </div>
          <h2 className="mt-0.5 font-serif text-xl font-semibold text-[#1C1917]">
            Neumes, Quilismas, Special Marks &amp; Symbols
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close neume reference pop-up"
          className="rounded p-1 text-[#78716C] hover:bg-[#F3EFE7] hover:text-[#1C1917]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Pitch Anchor Selector + Search */}
      <div className="space-y-2.5 border-b border-[#E2DBD0] bg-[#F3EFE7]/70 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#57534E]">Anchor pitch ({clef}):</span>
            <div
              role="group"
              aria-label="Select anchor pitch for inserted neumes"
              className="inline-flex items-center rounded border border-[#D6CEBE] bg-white p-0.5"
            >
              {PITCH_STEPS.map((pos) => {
                const lbl = getStaffPitchLabel(pos, clef, bFlatKey);
                const active = anchorPos === pos;
                return (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setAnchorPos(pos)}
                    aria-pressed={active}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                      active
                        ? 'bg-[#9B2226] text-white'
                        : 'text-[#57534E] hover:bg-[#F3EFE7] hover:text-[#1C1917]'
                    }`}
                  >
                    {lbl.pitchName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full sm:w-44">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Filter reference symbols"
              placeholder="Search quilisma, mora..."
              className="w-full rounded border border-[#D6CEBE] bg-white py-1 pl-7 pr-2 text-xs text-[#1C1917] focus:border-[#9B2226] focus:outline-none"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Reference symbol categories"
          className="flex flex-wrap items-center gap-1"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1C1917] text-white'
                    : 'border border-[#E2DBD0] bg-white text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Clickable Neume / Symbol Boxes */}
      <div className="flex-1 overflow-y-auto p-3.5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {filtered.map((item) => {
            const justClicked = recentId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`ref-box-${item.id}`}
                onClick={() => handleBoxClick(item)}
                className={`group flex flex-col justify-between rounded-md border p-2.5 text-left transition-colors ${
                  justClicked
                    ? 'border-[#9B2226] bg-[#9B2226]/8'
                    : 'border-[#E2DBD0] bg-white hover:border-[#9B2226] hover:bg-[#FBF9F5]'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-xs font-semibold text-[#1C1917] group-hover:text-[#9B2226]">
                    {item.name}
                  </span>
                  {justClicked ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#14532D]" />
                  ) : (
                    <span className="font-mono text-[9px] text-[#78716C]">{item.hint}</span>
                  )}
                </div>

                <div className="my-1.5 flex h-12 items-center justify-center overflow-hidden rounded bg-[#FBF9F5] px-1">
                  <span
                    className="font-meinrad leading-none text-[#1C1917]"
                    style={{ fontSize: '44px' }}
                    aria-hidden="true"
                  >
                    {item.sample}
                  </span>
                </div>

                <div className="text-[11px] leading-snug text-[#57534E]">{item.latinSubtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer guidance */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DBD0] bg-white px-4 py-2 text-[11px] text-[#78716C]">
        <span>
          Click any neume, quilisma, or symbol box to type it directly into Line {activeLineIndex + 1}.
        </span>
        <span>
          {hasSelectedToken
            ? 'Special marks apply to the selected neume.'
            : 'Special marks arm for your next neume.'}
        </span>
      </div>
    </aside>
  );
}

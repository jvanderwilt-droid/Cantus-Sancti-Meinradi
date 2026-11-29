export type ClefType = 'C4' | 'C3' | 'C2' | 'C1' | 'F3' | 'F2';

/**
 * Saint Meinrad 12 diatonic vertical staff positions:
 * 0 = ledger line below staff ('=')
 * 1 = space below line 1 ('a')
 * 2 = line 1, bottom line ('s')
 * 3 = space 1 ('d')
 * 4 = line 2 ('f')
 * 5 = space 2 ('g')
 * 6 = line 3 ('h')
 * 7 = space 3 ('j')
 * 8 = line 4, top line ('k')
 * 9 = space above line 4 ('l')
 * 10 = ledger line above line 4 (';', hex A)
 * 11 = space above upper ledger line (hex B)
 */
export type StaffPos = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type DivisionType =
  | 'minima'
  | 'minor'
  | 'maior'
  | 'finalis'
  | 'virgula'
  | 'comma';

export type AccidentalType = 'flat' | 'natural' | 'sharp';

export type SpacerSize = '3' | '1' | '3/8' | '1/4' | '1/8';

export type LiturgicalSignType = 'versicle' | 'response' | 'cross';

export type NeumeKind =
  | 'punctum'
  | 'virga'
  | 'rhombus'
  | 'quilisma'
  | 'oriscus'
  | 'apostropha'
  | 'reciting'
  | 'podatus'
  | 'clivis'
  | 'epiphonus'
  | 'cephalicus'
  | 'bistropha'
  | 'bivirga'
  | 'torculus'
  | 'porrectus'
  | 'climacus'
  | 'scandicus'
  | 'tristropha'
  | 'division'
  | 'clef'
  | 'accidental'
  | 'custos'
  | 'spacer'
  | 'liturgical'
  | 'raw';

export interface ChantToken {
  id: string;
  kind: NeumeKind;
  pitches: StaffPos[];
  syllable: string;
  mora?: boolean;
  moraCount?: 1 | 2;
  episema?: boolean;
  ictus?: boolean;
  accidental?: AccidentalType;
  division?: DivisionType;
  clef?: ClefType;
  spacer?: SpacerSize;
  liturgical?: LiturgicalSignType;
  porrectusStyle?: 'curved' | 'straight';
  romanian?: 'tenete' | 'celeriter';
  rawChars?: string;
  /** Trailing staff units after this token (each unit = 'v' or finer 'b') */
  trailingSpace?: number;
}

export interface ChantLine {
  id: string;
  clef: ClefType;
  bFlatKey?: boolean;
  tokens: ChantToken[];
  showCustos?: boolean;
}

export interface PsalmToneData {
  tonePresetId: string;
  toneLine: ChantLine;
  psalmTitle: string;
  psalmText: string;
  repeatAntiphonRubric: boolean;
}

export interface ChantPiece {
  id: string;
  title: string;
  liturgicalType: string;
  mode: string;
  sourceRef: string;
  rubricNote: string;
  dropCap: boolean;
  lines: ChantLine[];
  psalmTone?: PsalmToneData;
  createdAt: string;
  updatedAt: string;
}

export type AppSection = 'engraver' | 'archive' | 'chart' | 'guide';

export type EditorWorkflowMode = 'score' | 'psalm-tone' | 'pasteboard';

export type DriveItemKind = 'excerpt' | 'snippet' | 'text';

export interface DriveChantSummary {
  id: string;
  name: string;
  modifiedTime: string;
  itemKind: DriveItemKind;
  mimeType?: string;
  webViewLink?: string;
  title: string;
  mode: string;
  liturgicalType: string;
  clef: ClefType;
  tokenCount: number;
  meinradPreview: string;
  lyricPreview: string;
  notes?: string;
}

export interface DriveExcerptPayload {
  schema: 'cantus-meinrad-drive-v1';
  itemKind: 'excerpt';
  savedAt: string;
  notes?: string;
  piece: ChantPiece;
}

export interface DriveSnippetPayload {
  schema: 'cantus-meinrad-drive-v1';
  itemKind: 'snippet';
  savedAt: string;
  title: string;
  clef: ClefType;
  bFlatKey?: boolean;
  mode?: string;
  notes?: string;
  tokens: ChantToken[];
}

export type DriveStoredPayload = DriveExcerptPayload | DriveSnippetPayload;


import type { ChantPiece } from '../types/chant';
import { SEED_CHANTS } from '../data/seedChants';
import { createLineId, createTokenId } from './meinradEngine';

const STORAGE_KEY = 'cantus_meinrad_archive_v1';

export function loadArchive(): ChantPiece[] {
  if (typeof window === 'undefined') return SEED_CHANTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_CHANTS));
      return SEED_CHANTS;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SEED_CHANTS;
    }
    return parsed as ChantPiece[];
  } catch {
    return SEED_CHANTS;
  }
}

export function saveArchive(pieces: ChantPiece[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pieces));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function createBlankChant(): ChantPiece {
  const now = new Date().toISOString();
  return {
    id: `chant_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'Untitled Chant',
    liturgicalType: 'Antiphon',
    mode: 'VIII',
    sourceRef: '',
    rubricNote: '',
    dropCap: true,
    createdAt: now,
    updatedAt: now,
    lines: [
      {
        id: createLineId(),
        clef: 'C4',
        bFlatKey: false,
        showCustos: false,
        tokens: [
          {
            id: createTokenId(),
            kind: 'punctum',
            pitches: [5],
            syllable: '',
            trailingSpace: 1,
          },
        ],
      },
    ],
  };
}

export function duplicateChant(source: ChantPiece): ChantPiece {
  const now = new Date().toISOString();
  return {
    ...JSON.parse(JSON.stringify(source)),
    id: `chant_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: `${source.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
}

export function validateImportedChants(raw: unknown): ChantPiece[] {
  const arr = Array.isArray(raw) ? raw : [raw];
  const valid: ChantPiece[] = [];
  for (const item of arr) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as ChantPiece).title === 'string' &&
      Array.isArray((item as ChantPiece).lines)
    ) {
      const p = item as ChantPiece;
      valid.push({
        ...p,
        id: `chant_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
        createdAt: p.createdAt || new Date().toISOString(),
      });
    }
  }
  return valid;
}

import type {
  ChantLine,
  ChantPiece,
  ChantToken,
  ClefType,
  DriveChantSummary,
  DriveExcerptPayload,
  DriveItemKind,
  DriveSnippetPayload,
  DriveStoredPayload,
} from '../types/chant';
import {
  CLEF_CHARS,
  createLineId,
  createTokenId,
  encodeLineToMeinrad,
  encodePieceToPlainText,
  encodeTokenToMeinrad,
  getFirstPitchOfLine,
} from './meinradEngine';

export const DRIVE_FOLDER_NAME = 'Cantus Sancti Meinradi';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session has expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function sanitizeDriveFileName(title: string, itemKind: DriveItemKind): string {
  const fallback =
    itemKind === 'snippet'
      ? 'Untitled Snippet'
      : itemKind === 'text'
      ? 'Untitled Chant Text'
      : 'Untitled Chant';
  const base =
    title
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, ' ')
      .slice(0, 64) || fallback;
  const ext =
    itemKind === 'snippet'
      ? '.snippet.json'
      : itemKind === 'text'
      ? '.txt'
      : '.cantus.json';
  return base.toLowerCase().endsWith(ext) ? base : `${base}${ext}`;
}

/**
 * Formats a completed chant piece (title, metadata, rubrics, lyric text, Meinrad Unicode staff lines,
 * and optional Psalm Tone verses) as a clean UTF-8 plain text document for Google Drive storage.
 */
export function buildDriveCompletedTextContent(
  piece: ChantPiece,
  titleOverride?: string,
  notes = ''
): string {
  const displayTitle = (titleOverride || piece.title || 'Untitled Chant').trim();
  const headerMeta = [
    piece.liturgicalType || 'Chant',
    piece.mode ? `Mode ${piece.mode}` : '',
    piece.sourceRef?.trim() || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const sections: string[] = [displayTitle];
  if (headerMeta) sections.push(headerMeta);
  if (notes.trim()) sections.push(`Notes: ${notes.trim()}`);
  if (piece.rubricNote?.trim()) sections.push(`Rubric: ${piece.rubricNote.trim()}`);

  const plainLyrics = piece.lines
    .map((line) =>
      line.tokens
        .map((t) => t.syllable.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/-\s+/g, '')
    )
    .filter(Boolean)
    .join('\n');

  if (plainLyrics) {
    sections.push('', '--- LITURGICAL TEXT ---', plainLyrics);
  }

  const meinradAndSyllables = encodePieceToPlainText(piece, true).trim();
  if (meinradAndSyllables) {
    sections.push('', '--- SAINT MEINRAD CHANT & UNDERLAY ---', meinradAndSyllables);
  }

  if (piece.psalmTone) {
    const toneLines: string[] = ['', '--- PSALM TONE & VERSES ---'];
    if (piece.psalmTone.psalmTitle?.trim()) {
      toneLines.push(piece.psalmTone.psalmTitle.trim());
    }
    const toneMeinrad = encodeLineToMeinrad(piece.psalmTone.toneLine);
    if (toneMeinrad) {
      toneLines.push(toneMeinrad);
    }
    if (piece.psalmTone.psalmText?.trim()) {
      toneLines.push('', piece.psalmTone.psalmText.trim());
    }
    sections.push(...toneLines);
  }

  return `${sections.join('\n')}\n`;
}

export function extractTextAppProperties(
  piece: ChantPiece,
  titleOverride?: string,
  notes = ''
): Record<string, string> {
  const base = extractAppProperties(
    buildDriveExcerptPayload({ ...piece, title: titleOverride || piece.title }, notes)
  );
  return {
    ...base,
    itemKind: 'text',
    liturgicalType: piece.liturgicalType || 'Completed Text',
  };
}

export function buildDriveExcerptPayload(
  piece: ChantPiece,
  notes = ''
): DriveExcerptPayload {
  return {
    schema: 'cantus-meinrad-drive-v1',
    itemKind: 'excerpt',
    savedAt: new Date().toISOString(),
    notes: notes.trim() || undefined,
    piece,
  };
}

export function buildDriveSnippetPayload(
  title: string,
  line: ChantLine,
  mode = '',
  notes = ''
): DriveSnippetPayload {
  return {
    schema: 'cantus-meinrad-drive-v1',
    itemKind: 'snippet',
    savedAt: new Date().toISOString(),
    title: title.trim() || 'Neume Snippet',
    clef: line.clef,
    bFlatKey: line.bFlatKey,
    mode: mode || undefined,
    notes: notes.trim() || undefined,
    tokens: line.tokens.map((t) => ({ ...t })),
  };
}

export function extractAppProperties(payload: DriveStoredPayload): Record<string, string> {
  if (payload.itemKind === 'excerpt') {
    const firstLine = payload.piece.lines[0];
    const nextPitch =
      payload.piece.lines.length > 1 ? getFirstPitchOfLine(payload.piece.lines[1]) : undefined;
    const meinradPreview = firstLine
      ? encodeLineToMeinrad(firstLine, nextPitch).slice(0, 90)
      : 'Bvv';
    const lyricPreview = firstLine
      ? firstLine.tokens
          .map((t) => t.syllable.trim())
          .filter(Boolean)
          .join(' ')
          .slice(0, 80)
      : '';
    const tokenCount = payload.piece.lines.reduce((acc, l) => acc + l.tokens.length, 0);

    return {
      cantusApp: 'cantus-meinrad',
      itemKind: 'excerpt',
      title: (payload.piece.title || 'Untitled Chant').slice(0, 90),
      mode: (payload.piece.mode || '').slice(0, 32),
      liturgicalType: (payload.piece.liturgicalType || 'Excerpt').slice(0, 32),
      clef: firstLine?.clef || 'C4',
      tokenCount: String(tokenCount),
      meinradPreview,
      lyricPreview,
      notes: (payload.notes || '').slice(0, 90),
    };
  }

  const meinradPreview = (
    CLEF_CHARS[payload.clef] +
    'vv' +
    payload.tokens.map((t) => encodeTokenToMeinrad(t)).join('')
  ).slice(0, 90);
  const lyricPreview = payload.tokens
    .map((t) => t.syllable.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 80);

  return {
    cantusApp: 'cantus-meinrad',
    itemKind: 'snippet',
    title: payload.title.slice(0, 90),
    mode: (payload.mode || '').slice(0, 32),
    liturgicalType: 'Neume Snippet',
    clef: payload.clef,
    tokenCount: String(payload.tokens.length),
    meinradPreview,
    lyricPreview,
    notes: (payload.notes || '').slice(0, 90),
  };
}

export function buildMultipartUploadBody(
  metadata: Record<string, unknown>,
  content: string,
  boundary = 'cantus_meinrad_boundary_9021',
  contentMimeType = 'application/json; charset=UTF-8'
): { body: string; contentType: string } {
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const body =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    `Content-Type: ${contentMimeType}\r\n\r\n` +
    content +
    closeDelimiter;

  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

export function parseDrivePayload(raw: unknown): DriveStoredPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (obj.itemKind === 'excerpt' && obj.piece && typeof obj.piece === 'object') {
    const piece = obj.piece as ChantPiece;
    if (Array.isArray(piece.lines)) {
      return {
        schema: 'cantus-meinrad-drive-v1',
        itemKind: 'excerpt',
        savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
        notes: typeof obj.notes === 'string' ? obj.notes : undefined,
        piece,
      };
    }
  }

  if (obj.itemKind === 'snippet' && Array.isArray(obj.tokens)) {
    return {
      schema: 'cantus-meinrad-drive-v1',
      itemKind: 'snippet',
      savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
      title: typeof obj.title === 'string' ? obj.title : 'Neume Snippet',
      clef: (typeof obj.clef === 'string' ? obj.clef : 'C4') as ClefType,
      bFlatKey: Boolean(obj.bFlatKey),
      mode: typeof obj.mode === 'string' ? obj.mode : undefined,
      notes: typeof obj.notes === 'string' ? obj.notes : undefined,
      tokens: obj.tokens as ChantToken[],
    };
  }

  // Fallback for raw ChantPiece JSON uploaded earlier
  if (typeof obj.title === 'string' && Array.isArray(obj.lines)) {
    return {
      schema: 'cantus-meinrad-drive-v1',
      itemKind: 'excerpt',
      savedAt: new Date().toISOString(),
      piece: obj as unknown as ChantPiece,
    };
  }

  return null;
}

export function cloneSnippetTokensWithFreshIds(tokens: ChantToken[]): ChantToken[] {
  return tokens.map((tok) => ({
    ...tok,
    id: createTokenId(),
    pitches: [...tok.pitches],
  }));
}

export function convertSnippetToChantPiece(snippet: DriveSnippetPayload): ChantPiece {
  const now = new Date().toISOString();
  return {
    id: `chant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: snippet.title,
    liturgicalType: 'Excerpt',
    mode: snippet.mode || 'Free',
    sourceRef: snippet.notes || 'Retrieved from Google Drive Snippet',
    rubricNote: '',
    dropCap: false,
    lines: [
      {
        id: createLineId(),
        clef: snippet.clef,
        bFlatKey: snippet.bFlatKey,
        showCustos: false,
        tokens: cloneSnippetTokensWithFreshIds(snippet.tokens),
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

async function driveFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) detail = errJson.error.message;
    } catch {
      // keep status message
    }
    throw new Error(detail);
  }
  return res;
}

export async function ensureCantusFolder(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `${DRIVE_API_BASE}/files?q=${q}&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_API_BASE}/files?fields=id,name`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType?: string;
  webViewLink?: string;
  modifiedTime?: string;
  appProperties?: Record<string, string>;
}

function mapRawFileToSummary(file: RawDriveFile): DriveChantSummary {
  const props = file.appProperties || {};
  const inferredKind: DriveItemKind =
    props.itemKind === 'text' ||
    file.mimeType === 'text/plain' ||
    file.name.toLowerCase().endsWith('.txt')
      ? 'text'
      : props.itemKind === 'snippet' || file.name.toLowerCase().endsWith('.snippet.json')
      ? 'snippet'
      : 'excerpt';
  const fallbackTitle = file.name
    .replace(/\.(cantus|snippet)\.json$/i, '')
    .replace(/\.(json|txt)$/i, '');

  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    webViewLink: file.webViewLink,
    modifiedTime: file.modifiedTime || new Date().toISOString(),
    itemKind: inferredKind,
    title: props.title || fallbackTitle,
    mode: props.mode || '',
    liturgicalType:
      props.liturgicalType ||
      (inferredKind === 'snippet'
        ? 'Neume Snippet'
        : inferredKind === 'text'
        ? 'Completed Text'
        : 'Excerpt'),
    clef: (props.clef as ClefType) || 'C4',
    tokenCount: Number(props.tokenCount || 0) || 0,
    meinradPreview: props.meinradPreview || 'Bvv',
    lyricPreview: props.lyricPreview || '',
    notes: props.notes || undefined,
  };
}

const DRIVE_FILE_FIELDS = 'id,name,mimeType,webViewLink,modifiedTime,appProperties';

export async function listDriveChantItems(accessToken: string): Promise<DriveChantSummary[]> {
  const q = encodeURIComponent(
    `trashed = false and (mimeType = 'application/json' or mimeType = 'text/plain') and (appProperties has { key='cantusApp' and value='cantus-meinrad' } or name contains '.cantus.json' or name contains '.snippet.json')`
  );
  const fields = encodeURIComponent(`files(${DRIVE_FILE_FIELDS})`);
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?q=${q}&orderBy=modifiedTime desc&pageSize=100&fields=${fields}`,
    accessToken
  );
  const data = (await res.json()) as { files?: RawDriveFile[] };
  return (data.files || []).map(mapRawFileToSummary);
}

export async function createDriveItem(
  accessToken: string,
  payload: DriveStoredPayload
): Promise<DriveChantSummary> {
  const folderId = await ensureCantusFolder(accessToken);
  const title = payload.itemKind === 'excerpt' ? payload.piece.title : payload.title;
  const fileName = sanitizeDriveFileName(title, payload.itemKind);
  const appProperties = extractAppProperties(payload);

  const { body, contentType } = buildMultipartUploadBody(
    {
      name: fileName,
      mimeType: 'application/json',
      parents: [folderId],
      appProperties,
    },
    JSON.stringify(payload, null, 2)
  );

  const fields = encodeURIComponent(DRIVE_FILE_FIELDS);
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${fields}`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    }
  );
  const raw = (await res.json()) as RawDriveFile;
  return mapRawFileToSummary(raw);
}

export async function createDriveTextItem(
  accessToken: string,
  piece: ChantPiece,
  title: string,
  notes = ''
): Promise<DriveChantSummary> {
  const folderId = await ensureCantusFolder(accessToken);
  const fileName = sanitizeDriveFileName(title, 'text');
  const appProperties = extractTextAppProperties(piece, title, notes);
  const textContent = buildDriveCompletedTextContent(piece, title, notes);

  const { body, contentType } = buildMultipartUploadBody(
    {
      name: fileName,
      mimeType: 'text/plain',
      parents: [folderId],
      appProperties,
    },
    textContent,
    undefined,
    'text/plain; charset=UTF-8'
  );

  const fields = encodeURIComponent(DRIVE_FILE_FIELDS);
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${fields}`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    }
  );
  const raw = (await res.json()) as RawDriveFile;
  return mapRawFileToSummary(raw);
}

export async function updateDriveItem(
  accessToken: string,
  fileId: string,
  payload: DriveStoredPayload
): Promise<DriveChantSummary> {
  const title = payload.itemKind === 'excerpt' ? payload.piece.title : payload.title;
  const fileName = sanitizeDriveFileName(title, payload.itemKind);
  const appProperties = extractAppProperties(payload);

  const { body, contentType } = buildMultipartUploadBody(
    {
      name: fileName,
      mimeType: 'application/json',
      appProperties,
    },
    JSON.stringify(payload, null, 2)
  );

  const fields = encodeURIComponent(DRIVE_FILE_FIELDS);
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=${fields}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': contentType },
      body,
    }
  );
  const raw = (await res.json()) as RawDriveFile;
  return mapRawFileToSummary(raw);
}

export async function updateDriveTextItem(
  accessToken: string,
  fileId: string,
  piece: ChantPiece,
  title: string,
  notes = ''
): Promise<DriveChantSummary> {
  const fileName = sanitizeDriveFileName(title, 'text');
  const appProperties = extractTextAppProperties(piece, title, notes);
  const textContent = buildDriveCompletedTextContent(piece, title, notes);

  const { body, contentType } = buildMultipartUploadBody(
    {
      name: fileName,
      mimeType: 'text/plain',
      appProperties,
    },
    textContent,
    undefined,
    'text/plain; charset=UTF-8'
  );

  const fields = encodeURIComponent(DRIVE_FILE_FIELDS);
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=${fields}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': contentType },
      body,
    }
  );
  const raw = (await res.json()) as RawDriveFile;
  return mapRawFileToSummary(raw);
}

export async function downloadDriveItem(
  accessToken: string,
  fileId: string
): Promise<DriveStoredPayload> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const json: unknown = await res.json();
  const parsed = parseDrivePayload(json);
  if (!parsed) {
    throw new Error('Selected Google Drive file is not a valid Cantus Sancti Meinradi excerpt or snippet.');
  }
  return parsed;
}

export async function downloadDriveTextItem(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  return res.text();
}

export async function deleteDriveItem(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}

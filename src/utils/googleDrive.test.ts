import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveCompletedTextContent,
  buildDriveExcerptPayload,
  buildDriveSnippetPayload,
  buildMultipartUploadBody,
  cloneSnippetTokensWithFreshIds,
  convertSnippetToChantPiece,
  extractAppProperties,
  extractTextAppProperties,
  parseDrivePayload,
  sanitizeDriveFileName,
} from './googleDrive';
import type { ChantLine, ChantPiece } from '../types/chant';

const SAMPLE_LINE: ChantLine = {
  id: 'line_test_1',
  clef: 'C4',
  bFlatKey: false,
  showCustos: false,
  tokens: [
    { id: 'tok_a', kind: 'podatus', pitches: [4, 5], syllable: 'Al-' },
    { id: 'tok_b', kind: 'torculus', pitches: [5, 6, 5], syllable: 'le-', mora: true },
    { id: 'tok_c', kind: 'punctum', pitches: [4], syllable: 'lu-ia' },
  ],
};

const SAMPLE_PIECE: ChantPiece = {
  id: 'piece_test_1',
  title: 'Alleluia: Mode VIII',
  liturgicalType: 'Antiphon',
  mode: 'VIII',
  sourceRef: 'Graduale Romanum',
  rubricNote: 'Paschal Time',
  dropCap: true,
  lines: [SAMPLE_LINE],
  psalmTone: {
    tonePresetId: 'tone-8g',
    psalmTitle: 'Psalm 116',
    toneLine: SAMPLE_LINE,
    psalmText: 'Laudáte Dóminum omnes gentes: * laudáte eum omnes pópuli.',
    repeatAntiphonRubric: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('sanitizes filenames cleanly for excerpts, neume snippets, and completed texts', () => {
  assert.equal(sanitizeDriveFileName('Ad te: levavi / Advent*', 'excerpt'), 'Ad te levavi Advent.cantus.json');
  assert.equal(sanitizeDriveFileName('Mode VIII Cadence', 'snippet'), 'Mode VIII Cadence.snippet.json');
  assert.equal(sanitizeDriveFileName('   ', 'snippet'), 'Untitled Snippet.snippet.json');
  assert.equal(sanitizeDriveFileName('Vespers Psalm 116: Text', 'text'), 'Vespers Psalm 116 Text.txt');
  assert.equal(sanitizeDriveFileName('Already.txt', 'text'), 'Already.txt');
  assert.equal(sanitizeDriveFileName('   ', 'text'), 'Untitled Chant Text.txt');
});

test('builds and round-trips Google Drive excerpt and snippet payloads with Meinrad appProperties', () => {
  const excerpt = buildDriveExcerptPayload(SAMPLE_PIECE, 'Choir rehearsal draft');
  const excerptProps = extractAppProperties(excerpt);
  assert.equal(excerptProps.cantusApp, 'cantus-meinrad');
  assert.equal(excerptProps.itemKind, 'excerpt');
  assert.equal(excerptProps.clef, 'C4');
  assert.equal(excerptProps.tokenCount, '3');
  assert.ok(excerptProps.meinradPreview.startsWith('Bvv'));
  assert.equal(excerptProps.lyricPreview, 'Al- le- lu-ia');

  const reparsedExcerpt = parseDrivePayload(JSON.parse(JSON.stringify(excerpt)));
  assert.ok(reparsedExcerpt && reparsedExcerpt.itemKind === 'excerpt');
  assert.equal(reparsedExcerpt.piece.title, 'Alleluia: Mode VIII');

  const snippet = buildDriveSnippetPayload('Alleluia Cadence', SAMPLE_LINE, 'VIII', 'Reusable melisma');
  const snippetProps = extractAppProperties(snippet);
  assert.equal(snippetProps.itemKind, 'snippet');
  assert.equal(snippetProps.title, 'Alleluia Cadence');
  assert.equal(snippetProps.tokenCount, '3');

  const reparsedSnippet = parseDrivePayload(JSON.parse(JSON.stringify(snippet)));
  assert.ok(reparsedSnippet && reparsedSnippet.itemKind === 'snippet');
  assert.equal(reparsedSnippet.tokens.length, 3);

  const cloned = cloneSnippetTokensWithFreshIds(reparsedSnippet.tokens);
  assert.notEqual(cloned[0].id, SAMPLE_LINE.tokens[0].id);
  assert.deepEqual(cloned[0].pitches, [4, 5]);

  const asPiece = convertSnippetToChantPiece(reparsedSnippet);
  assert.equal(asPiece.title, 'Alleluia Cadence');
  assert.equal(asPiece.lines[0].tokens.length, 3);
});

test('builds completed text documents with lyrics, Meinrad underlay, psalm tone verses, and appProperties', () => {
  const txt = buildDriveCompletedTextContent(SAMPLE_PIECE, 'Alleluia Text', 'Easter Vigil');
  assert.ok(txt.startsWith('Alleluia Text\n'));
  assert.ok(txt.includes('Antiphon · Mode VIII · Graduale Romanum'));
  assert.ok(txt.includes('Notes: Easter Vigil'));
  assert.ok(txt.includes('Rubric: Paschal Time'));
  assert.ok(txt.includes('--- LITURGICAL TEXT ---'));
  assert.ok(txt.includes('Allelu-ia'));
  assert.ok(txt.includes('--- SAINT MEINRAD CHANT & UNDERLAY ---'));
  assert.ok(txt.includes('--- PSALM TONE & VERSES ---'));
  assert.ok(txt.includes('Psalm 116'));
  assert.ok(txt.includes('Laudáte Dóminum omnes gentes'));

  const props = extractTextAppProperties(SAMPLE_PIECE, 'Alleluia Text', 'Easter Vigil');
  assert.equal(props.cantusApp, 'cantus-meinrad');
  assert.equal(props.itemKind, 'text');
  assert.equal(props.title, 'Alleluia Text');
  assert.equal(props.clef, 'C4');
  assert.equal(props.tokenCount, '3');
});

test('constructs valid multipart/related Drive upload payloads for JSON and plain text', () => {
  const { body, contentType } = buildMultipartUploadBody(
    { name: 'Test.cantus.json', mimeType: 'application/json' },
    '{"hello":"chant"}',
    'test_boundary'
  );
  assert.equal(contentType, 'multipart/related; boundary=test_boundary');
  assert.ok(body.includes('--test_boundary'));
  assert.ok(body.includes('"name":"Test.cantus.json"'));
  assert.ok(body.includes('Content-Type: application/json; charset=UTF-8'));
  assert.ok(body.includes('{"hello":"chant"}'));
  assert.ok(body.endsWith('--test_boundary--'));

  const textUpload = buildMultipartUploadBody(
    { name: 'Alleluia.txt', mimeType: 'text/plain' },
    'Alleluia\n',
    'text_boundary',
    'text/plain; charset=UTF-8'
  );
  assert.equal(textUpload.contentType, 'multipart/related; boundary=text_boundary');
  assert.ok(textUpload.body.includes('Content-Type: text/plain; charset=UTF-8'));
  assert.ok(textUpload.body.includes('Alleluia\n'));
  assert.ok(textUpload.body.endsWith('--text_boundary--'));
});

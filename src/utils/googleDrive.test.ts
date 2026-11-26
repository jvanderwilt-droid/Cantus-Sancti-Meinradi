import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveExcerptPayload,
  buildDriveSnippetPayload,
  buildMultipartUploadBody,
  cloneSnippetTokensWithFreshIds,
  convertSnippetToChantPiece,
  extractAppProperties,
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
  rubricNote: '',
  dropCap: true,
  lines: [SAMPLE_LINE],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('sanitizes filenames cleanly for both full excerpts and neume snippets', () => {
  assert.equal(sanitizeDriveFileName('Ad te: levavi / Advent*', 'excerpt'), 'Ad te levavi Advent.cantus.json');
  assert.equal(sanitizeDriveFileName('Mode VIII Cadence', 'snippet'), 'Mode VIII Cadence.snippet.json');
  assert.equal(sanitizeDriveFileName('   ', 'snippet'), 'Untitled Snippet.snippet.json');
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

test('constructs valid multipart/related Drive upload payloads', () => {
  const { body, contentType } = buildMultipartUploadBody(
    { name: 'Test.cantus.json', mimeType: 'application/json' },
    '{"hello":"chant"}',
    'test_boundary'
  );
  assert.equal(contentType, 'multipart/related; boundary=test_boundary');
  assert.ok(body.includes('--test_boundary'));
  assert.ok(body.includes('"name":"Test.cantus.json"'));
  assert.ok(body.includes('{"hello":"chant"}'));
  assert.ok(body.endsWith('--test_boundary--'));
});

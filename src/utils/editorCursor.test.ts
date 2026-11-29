import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChantLine, ChantToken } from '../types/chant';
import {
  backspaceAtCursor,
  deleteAtCursor,
  insertTokenAtCursor,
  moveCursorHorizontal,
  moveCursorToLineEdge,
  placeCursorAtGap,
  selectTokenAt,
} from './editorCursor';

function tok(id: string): ChantToken {
  return { id, kind: 'punctum', pitches: [5], syllable: id, trailingSpace: 1 };
}

function makeLines(): ChantLine[] {
  return [
    { id: 'l1', clef: 'C4', tokens: [tok('a'), tok('b'), tok('c')] },
    { id: 'l2', clef: 'C4', tokens: [tok('d'), tok('e')] },
  ];
}

test('moves cursor with ArrowLeft and ArrowRight across tokens and staff lines', () => {
  const lines = makeLines();
  // Start at end of line 0 (after 'c')
  let cur = selectTokenAt(lines, 0, 'c');
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 3, selectedTokenId: 'c' });

  // ArrowLeft steps: after b -> after a -> before a (index 0)
  cur = moveCursorHorizontal(lines, cur, -1);
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 2, selectedTokenId: 'b' });

  cur = moveCursorHorizontal(lines, cur, -1);
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 1, selectedTokenId: 'a' });

  cur = moveCursorHorizontal(lines, cur, -1);
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 0, selectedTokenId: null });

  // ArrowLeft at start of line 0 stays clamped
  cur = moveCursorHorizontal(lines, cur, -1);
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 0, selectedTokenId: null });

  // ArrowRight crosses from end of line 0 to start of line 1
  cur = moveCursorToLineEdge(lines, cur, 'end');
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 3, selectedTokenId: 'c' });

  cur = moveCursorHorizontal(lines, cur, 1);
  assert.deepEqual(cur, { lineIndex: 1, cursorIndex: 0, selectedTokenId: null });

  // ArrowRight selects 'd'
  cur = moveCursorHorizontal(lines, cur, 1);
  assert.deepEqual(cur, { lineIndex: 1, cursorIndex: 1, selectedTokenId: 'd' });

  // ArrowLeft from start of line 1 jumps back to end of line 0
  cur = moveCursorHorizontal(lines, cur, -1);
  cur = moveCursorHorizontal(lines, cur, -1);
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 3, selectedTokenId: 'c' });
});

test('inserts neumes at beginning, middle, and end of line via cursorIndex', () => {
  let lines = makeLines();

  // Prepend before first token (gap 0)
  let cur = placeCursorAtGap(lines, 0, 0);
  let res = insertTokenAtCursor(lines, cur, tok('start'));
  lines = res.lines;
  cur = res.cursor;
  assert.deepEqual(
    lines[0].tokens.map((t) => t.id),
    ['start', 'a', 'b', 'c']
  );
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 1, selectedTokenId: 'start' });

  // Move right once (after 'a') and insert mid-line
  cur = moveCursorHorizontal(lines, cur, 1);
  res = insertTokenAtCursor(lines, cur, tok('mid'));
  lines = res.lines;
  cur = res.cursor;
  assert.deepEqual(
    lines[0].tokens.map((t) => t.id),
    ['start', 'a', 'mid', 'b', 'c']
  );
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 3, selectedTokenId: 'mid' });
});

test('supports Backspace (left of caret) and Delete (right of caret or end-selected)', () => {
  let lines = makeLines(); // [a, b, c]

  // Place caret between 'a' and 'b' (cursorIndex = 1, 'a' selected)
  let cur = placeCursorAtGap(lines, 0, 1);

  // Backspace deletes 'a', moves caret to 0
  let bs = backspaceAtCursor(lines, cur);
  assert.equal(bs.deleted, true);
  assert.equal(bs.deletedToken?.id, 'a');
  lines = bs.lines;
  cur = bs.cursor;
  assert.deepEqual(
    lines[0].tokens.map((t) => t.id),
    ['b', 'c']
  );
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 0, selectedTokenId: null });

  // Backspace at index 0 is a no-op
  const noop = backspaceAtCursor(lines, cur);
  assert.equal(noop.deleted, false);

  // Forward Delete at index 0 deletes 'b' (token to the right of caret)
  let del = deleteAtCursor(lines, cur);
  assert.equal(del.deleted, true);
  assert.equal(del.deletedToken?.id, 'b');
  lines = del.lines;
  cur = del.cursor;
  assert.deepEqual(
    lines[0].tokens.map((t) => t.id),
    ['c']
  );
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 0, selectedTokenId: null });

  // Move to end (after 'c', 'c' selected) and press Delete -> deletes selected 'c'
  cur = moveCursorHorizontal(lines, cur, 1);
  assert.deepEqual(cur, { lineIndex: 0, cursorIndex: 1, selectedTokenId: 'c' });
  del = deleteAtCursor(lines, cur);
  assert.equal(del.deleted, true);
  assert.equal(del.deletedToken?.id, 'c');
  assert.deepEqual(del.lines[0].tokens, []);
  assert.deepEqual(del.cursor, { lineIndex: 0, cursorIndex: 0, selectedTokenId: null });
});

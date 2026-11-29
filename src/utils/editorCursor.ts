import type { ChantLine, ChantToken } from '../types/chant';

export interface EditorCursor {
  lineIndex: number;
  /** Insertion caret position in [0 .. activeLine.tokens.length]. 0 = before first token. */
  cursorIndex: number;
  /** Token currently highlighted for inspection/editing (typically token at cursorIndex - 1). */
  selectedTokenId: string | null;
}

export function clampCursor(lines: ChantLine[], cursor: EditorCursor): EditorCursor {
  if (lines.length === 0) {
    return { lineIndex: 0, cursorIndex: 0, selectedTokenId: null };
  }
  const lineIndex = Math.max(0, Math.min(lines.length - 1, cursor.lineIndex));
  const tokens = lines[lineIndex].tokens;
  const cursorIndex = Math.max(0, Math.min(tokens.length, cursor.cursorIndex));

  // Keep selectedTokenId if it still exists on the active line; otherwise point to token before caret
  const hasSelected =
    cursor.selectedTokenId !== null && tokens.some((t) => t.id === cursor.selectedTokenId);
  const selectedTokenId = hasSelected
    ? cursor.selectedTokenId
    : cursorIndex > 0
    ? tokens[cursorIndex - 1].id
    : null;

  return { lineIndex, cursorIndex, selectedTokenId };
}

/**
 * Selects a specific token on a line and places the insertion caret immediately after it.
 */
export function selectTokenAt(
  lines: ChantLine[],
  lineIndex: number,
  tokenId: string | null
): EditorCursor {
  const safeLine = Math.max(0, Math.min(Math.max(0, lines.length - 1), lineIndex));
  const tokens = lines[safeLine]?.tokens ?? [];
  if (!tokenId) {
    return {
      lineIndex: safeLine,
      cursorIndex: tokens.length,
      selectedTokenId: tokens[tokens.length - 1]?.id ?? null,
    };
  }
  const idx = tokens.findIndex((t) => t.id === tokenId);
  if (idx === -1) {
    return {
      lineIndex: safeLine,
      cursorIndex: tokens.length,
      selectedTokenId: tokens[tokens.length - 1]?.id ?? null,
    };
  }
  return {
    lineIndex: safeLine,
    cursorIndex: idx + 1,
    selectedTokenId: tokenId,
  };
}

/**
 * Places the insertion caret directly at a specific gap index [0 .. tokens.length].
 */
export function placeCursorAtGap(
  lines: ChantLine[],
  lineIndex: number,
  gapIndex: number
): EditorCursor {
  const safeLine = Math.max(0, Math.min(Math.max(0, lines.length - 1), lineIndex));
  const tokens = lines[safeLine]?.tokens ?? [];
  const safeGap = Math.max(0, Math.min(tokens.length, gapIndex));
  return {
    lineIndex: safeLine,
    cursorIndex: safeGap,
    selectedTokenId: safeGap > 0 ? tokens[safeGap - 1].id : null,
  };
}

/**
 * Inserts a token at the current cursorIndex and advances the caret right after the new token.
 */
export function insertTokenAtCursor(
  lines: ChantLine[],
  cursor: EditorCursor,
  newToken: ChantToken
): { lines: ChantLine[]; cursor: EditorCursor } {
  const safe = clampCursor(lines, cursor);
  const nextLines = lines.map((line, i) => {
    if (i !== safe.lineIndex) return line;
    const nextTokens = [...line.tokens];
    nextTokens.splice(safe.cursorIndex, 0, newToken);
    return { ...line, tokens: nextTokens };
  });

  return {
    lines: nextLines,
    cursor: {
      lineIndex: safe.lineIndex,
      cursorIndex: safe.cursorIndex + 1,
      selectedTokenId: newToken.id,
    },
  };
}

/**
 * Standard keyboard ArrowLeft / ArrowRight cursor movement across tokens and across staff lines.
 */
export function moveCursorHorizontal(
  lines: ChantLine[],
  cursor: EditorCursor,
  direction: -1 | 1
): EditorCursor {
  const safe = clampCursor(lines, cursor);
  const tokens = lines[safe.lineIndex]?.tokens ?? [];

  if (direction === -1) {
    if (safe.cursorIndex > 0) {
      const nextIdx = safe.cursorIndex - 1;
      return {
        lineIndex: safe.lineIndex,
        cursorIndex: nextIdx,
        selectedTokenId: nextIdx > 0 ? tokens[nextIdx - 1].id : null,
      };
    }
    // Step across line boundary to the end of the previous line
    if (safe.lineIndex > 0) {
      const prevLineIdx = safe.lineIndex - 1;
      const prevTokens = lines[prevLineIdx].tokens;
      return {
        lineIndex: prevLineIdx,
        cursorIndex: prevTokens.length,
        selectedTokenId: prevTokens[prevTokens.length - 1]?.id ?? null,
      };
    }
    return safe;
  }

  // direction === 1 (ArrowRight)
  if (safe.cursorIndex < tokens.length) {
    const nextIdx = safe.cursorIndex + 1;
    return {
      lineIndex: safe.lineIndex,
      cursorIndex: nextIdx,
      selectedTokenId: tokens[nextIdx - 1].id,
    };
  }
  // Step across line boundary to the start of the next line
  if (safe.lineIndex < lines.length - 1) {
    const nextLineIdx = safe.lineIndex + 1;
    return {
      lineIndex: nextLineIdx,
      cursorIndex: 0,
      selectedTokenId: null,
    };
  }
  return safe;
}

/**
 * Jumps cursor to the start (Home: 0) or end (End: tokens.length) of the active line.
 */
export function moveCursorToLineEdge(
  lines: ChantLine[],
  cursor: EditorCursor,
  edge: 'start' | 'end'
): EditorCursor {
  const safe = clampCursor(lines, cursor);
  const tokens = lines[safe.lineIndex]?.tokens ?? [];
  if (edge === 'start') {
    return { lineIndex: safe.lineIndex, cursorIndex: 0, selectedTokenId: null };
  }
  return {
    lineIndex: safe.lineIndex,
    cursorIndex: tokens.length,
    selectedTokenId: tokens[tokens.length - 1]?.id ?? null,
  };
}

/**
 * Standard Backspace: deletes the token immediately before the caret (index cursorIndex - 1).
 * Returns `deleted: false` if cursor is already at index 0.
 */
export function backspaceAtCursor(
  lines: ChantLine[],
  cursor: EditorCursor
): { lines: ChantLine[]; cursor: EditorCursor; deleted: boolean; deletedToken?: ChantToken } {
  const safe = clampCursor(lines, cursor);
  const tokens = lines[safe.lineIndex]?.tokens ?? [];

  if (safe.cursorIndex <= 0 || tokens.length === 0) {
    return { lines, cursor: safe, deleted: false };
  }

  const removeIdx = safe.cursorIndex - 1;
  const deletedToken = tokens[removeIdx];
  const nextTokens = tokens.filter((_, idx) => idx !== removeIdx);
  const nextCursorIdx = removeIdx;

  const nextLines = lines.map((line, i) =>
    i === safe.lineIndex ? { ...line, tokens: nextTokens } : line
  );

  return {
    lines: nextLines,
    cursor: {
      lineIndex: safe.lineIndex,
      cursorIndex: nextCursorIdx,
      selectedTokenId: nextCursorIdx > 0 ? nextTokens[nextCursorIdx - 1].id : null,
    },
    deleted: true,
    deletedToken,
  };
}

/**
 * Standard Forward Delete: deletes the token immediately after the caret (index cursorIndex).
 * If the caret is at the very end of the line and the last token is selected, deletes that selected token.
 */
export function deleteAtCursor(
  lines: ChantLine[],
  cursor: EditorCursor
): { lines: ChantLine[]; cursor: EditorCursor; deleted: boolean; deletedToken?: ChantToken } {
  const safe = clampCursor(lines, cursor);
  const tokens = lines[safe.lineIndex]?.tokens ?? [];

  if (tokens.length === 0) {
    return { lines, cursor: safe, deleted: false };
  }

  let removeIdx = -1;
  if (safe.cursorIndex < tokens.length) {
    // Forward delete token to the right of the caret
    removeIdx = safe.cursorIndex;
  } else if (safe.selectedTokenId) {
    // Caret at end of line with last token selected -> delete selected token
    removeIdx = tokens.findIndex((t) => t.id === safe.selectedTokenId);
  }

  if (removeIdx < 0) {
    return { lines, cursor: safe, deleted: false };
  }

  const deletedToken = tokens[removeIdx];
  const nextTokens = tokens.filter((_, idx) => idx !== removeIdx);
  const nextCursorIdx = Math.min(safe.cursorIndex, nextTokens.length);

  const nextLines = lines.map((line, i) =>
    i === safe.lineIndex ? { ...line, tokens: nextTokens } : line
  );

  return {
    lines: nextLines,
    cursor: {
      lineIndex: safe.lineIndex,
      cursorIndex: nextCursorIdx,
      selectedTokenId: nextCursorIdx > 0 ? nextTokens[nextCursorIdx - 1].id : null,
    },
    deleted: true,
    deletedToken,
  };
}

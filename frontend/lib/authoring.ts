/**
 * Markdown authoring helpers for the plain TextArea.
 *
 * Pure string-in/string-out so they are testable and keep the textarea the
 * source of truth. No rich-text library, per the v1 non-goal.
 *
 * Each helper returns the next value plus the caret position it should land on.
 */

export type Edit = { value: string; caret: number };

const LINE_START = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const INDENT = "  ";

/** Caret index for a (line, column) pair in a text value. */
function caretAt(value: string, line: number, column: number): number {
  const lines = value.split("\n");
  let at = 0;
  for (let i = 0; i < line; i += 1) at += lines[i].length + 1;
  return at + column;
}

function lineBounds(value: string, caret: number): { start: number; end: number; text: string } {
  const start = value.lastIndexOf("\n", Math.max(0, caret - 1)) + 1;
  const nextBreak = value.indexOf("\n", caret);
  const end = nextBreak === -1 ? value.length : nextBreak;
  return { start, end, text: value.slice(start, end) };
}

/**
 * Enter inside a list item continues the list. On an empty item, Enter instead
 * ends the list, which is how a Markdown list is normally left.
 */
export function continueList(value: string, caret: number): Edit {
  const { start, end, text } = lineBounds(value, caret);
  const match = LINE_START.exec(text);
  if (!match) return { value, caret };

  const [indent, marker, content] = [match[1], match[2], match[3]];

  if (content.trim() === "") {
    // Empty item: strip the marker and leave a blank line.
    const next = value.slice(0, start) + value.slice(end);
    return { value: next, caret: start };
  }

  const isOrdered = /\d/.test(marker);
  const nextMarker = isOrdered ? `${parseInt(marker, 10) + 1}${marker.slice(-1)}` : marker;
  const insertion = `\n${indent}${nextMarker} `;
  const next = value.slice(0, caret) + insertion + value.slice(caret);
  return { value: next, caret: caret + insertion.length };
}

/** Tab indents the current line; Shift+Tab outdents it. */
export function indentLine(value: string, caret: number, outdent = false): Edit {
  const { start, text } = lineBounds(value, caret);
  if (outdent) {
    const strip = text.startsWith(INDENT) ? INDENT.length : text.startsWith(" ") ? 1 : 0;
    if (strip === 0) return { value, caret };
    return {
      value: value.slice(0, start) + text.slice(strip) + value.slice(start + text.length),
      caret: Math.max(start, caret - strip),
    };
  }
  return {
    value: value.slice(0, start) + INDENT + value.slice(start),
    caret: caret + INDENT.length,
  };
}

/** Ctrl/Cmd+B would need selection access the TextArea does not expose. */
export { caretAt, lineBounds };
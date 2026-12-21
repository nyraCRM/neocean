/**
 * Block-level markdown parser.
 *
 * Pure, DOM-free, so `markdown-blocks.check.mjs` can test it directly.
 * Handles the structures the thin Neocean reader actually renders:
 * headings, fenced code, blockquotes, nested lists, and paragraphs.
 *
 * ponytail: this is not a CommonMark parser. It covers the block forms an
 * agent writes into a page body. No HTML passthrough, no tables, no reference
 * links. Upgrade path is a real parser (markdown-it) if agents start emitting
 * structures this loses.
 */

export type InlineLink = { text: string; href: string };

export type ListItem = {
  /** Raw text of the item, with nested children already stripped. */
  text: string;
  /** Indentation level, 0-based. */
  depth: number;
  /** Order of this item within its own list. */
  children: ListItem[];
};

export type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "code"; language: string; code: string }
  | { kind: "quote"; text: string }
  | { kind: "rule" }
  | { kind: "list"; ordered: boolean; items: ListItem[] }
  | { kind: "paragraph"; text: string };

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const UL_ITEM = /^(\s*)([-*+])\s+(.*)$/;
const OL_ITEM = /^(\s*)(\d+)[.)]\s+(.*)$/;

/** Spaces per nesting level when a tab is used in a list item's indent. */
const TAB_WIDTH = 4;

function indentWidth(raw: string): number {
  let width = 0;
  for (const ch of raw) {
    if (ch === " ") width += 1;
    else if (ch === "\t") width += TAB_WIDTH;
    else break;
  }
  return width;
}

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[2][0];
      const language = fence[3] || "plaintext";
      const body: string[] = [];
      i += 1;
      let closed = false;
      while (i < lines.length) {
        const closing = lines[i].trimStart();
        if (closing.startsWith(marker.repeat(3))) {
          closed = true;
          break;
        }
        body.push(lines[i]);
        i += 1;
      }
      if (closed) i += 1; // consume the closing fence
      // An unclosed fence keeps its body but drops the trailing newline that
      // split() left behind, so the code block has no phantom blank last line.
      while (body.length && body[body.length - 1] === "") body.pop();
      blocks.push({ kind: "code", language, code: body.join("\n") });
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ kind: "rule" });
      i += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({
        kind: "heading",
        level: heading[1].length,
        text: heading[2],
      });
      i += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length) {
        const m = QUOTE.exec(lines[i]);
        if (!m) break;
        quoted.push(m[1]);
        i += 1;
      }
      blocks.push({ kind: "quote", text: quoted.join("\n").trim() });
      continue;
    }

    const listItem = UL_ITEM.exec(line) ?? OL_ITEM.exec(line);
    if (listItem) {
      const ordered = OL_ITEM.test(line) && !UL_ITEM.test(line);
      const items: ListItem[] = [];
      while (i < lines.length) {
        const raw = lines[i];
        if (raw.trim() === "") {
          // A blank line followed by more list content continues the list;
          // otherwise the list is done.
          const next = lines[i + 1];
          if (next && (UL_ITEM.test(next) || OL_ITEM.test(next) || indentWidth(next) > 0)) {
            i += 1;
            continue;
          }
          break;
        }
        const m = UL_ITEM.exec(raw) ?? OL_ITEM.exec(raw);
        if (!m) {
          // A wrapped continuation line belongs to the previous item.
          if (items.length && indentWidth(raw) > 0) {
            items[items.length - 1].text += ` ${raw.trim()}`;
            i += 1;
            continue;
          }
          break;
        }
        const depth = Math.floor(indentWidth(m[1]) / 2);
        const text = m[3].trim();
        if (items.length === 0) {
          items.push({ text, depth: 0, children: [] });
        } else if (depth > items[items.length - 1].depth) {
          // Nest under the most recent item at the shallower level.
          let parent = items[items.length - 1];
          while (parent.children.length) {
            parent = parent.children[parent.children.length - 1];
          }
          parent.children.push({ text, depth: parent.depth + 1, children: [] });
        } else {
          items.push({ text, depth: 0, children: [] });
        }
        i += 1;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }

    // Paragraph: consume until a blank line or the start of another block.
    const para: string[] = [];
    while (i < lines.length) {
      const raw = lines[i];
      if (
        raw.trim() === "" ||
        FENCE.test(raw) ||
        RULE.test(raw) ||
        HEADING.test(raw) ||
        QUOTE.test(raw) ||
        UL_ITEM.test(raw) ||
        OL_ITEM.test(raw)
      ) {
        break;
      }
      para.push(raw.trim());
      i += 1;
    }
    blocks.push({ kind: "paragraph", text: para.join(" ") });
  }

  return blocks;
}

/** Inline split: `**bold**`, `*italic*`, `` `code` `` and `[label](href)`. */
export type InlinePiece =
  | { kind: "text"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "code"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "em"; text: string };

export function parseInline(text: string): InlinePiece[] {
  const pieces: InlinePiece[] = [];
  // Order matters: bold before italic, so `**x**` is not read as two italics.
  const pattern = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      pieces.push({ kind: "text", text: text.slice(last, match.index) });
    }
    const token = match[0];
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
    const code = /^`([^`]+)`$/.exec(token);
    const strong = /^\*\*([^*]+)\*\*$/.exec(token);
    const em = /^\*([^*]+)\*$/.exec(token);
    if (link) pieces.push({ kind: "link", text: link[1], href: link[2] });
    else if (code) pieces.push({ kind: "code", text: code[1] });
    else if (strong) pieces.push({ kind: "strong", text: strong[1] });
    else if (em) pieces.push({ kind: "em", text: em[1] });
    last = match.index + token.length;
  }
  if (last < text.length) pieces.push({ kind: "text", text: text.slice(last) });
  return pieces;
}

/** Stable heading anchor, matching the backend's `markdown::slug`. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

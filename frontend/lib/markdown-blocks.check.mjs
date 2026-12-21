/**
 * Runnable check for the markdown block parser.
 *
 * Run: node --experimental-strip-types frontend/lib/markdown-blocks.check.mjs
 * (or from frontend/: node lib/markdown-blocks.check.mjs)
 *
 * No framework, no fixtures directory. Fails loudly if the parser regresses on
 * the block forms a page body actually uses.
 */
import assert from "node:assert/strict";
import { parseBlocks, parseInline } from "./markdown-blocks.ts";

let checks = 0;
function check(name, fn) {
  fn();
  checks += 1;
  console.log(`ok ${checks} - ${name}`);
}

check("nested list items indent under their parent", () => {
  const blocks = parseBlocks("- a\n  - b\n    - c\n- d\n");
  assert.equal(blocks.length, 1);
  const [list] = blocks;
  assert.equal(list.kind, "list");
  assert.equal(list.ordered, false);
  assert.equal(list.items.length, 2, "top level has two items");
  assert.equal(list.items[0].text, "a");
  assert.equal(list.items[0].children.length, 1);
  assert.equal(list.items[0].children[0].text, "b");
  assert.equal(list.items[0].children[0].children[0].text, "c");
  assert.equal(list.items[1].text, "d");
});

check("ordered lists are detected and marked ordered", () => {
  const [list] = parseBlocks("1. one\n2. two\n");
  assert.equal(list.kind, "list");
  assert.equal(list.ordered, true);
  assert.deepEqual(
    list.items.map((i) => i.text),
    ["one", "two"],
  );
});

check("a hash inside a fence is code, not a heading", () => {
  const blocks = parseBlocks("# Title\n```sh\n# not a heading\n```\n## Real\n");
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ["heading", "code", "heading"],
  );
  assert.equal(blocks[1].code, "# not a heading");
  assert.equal(blocks[1].language, "sh");
  assert.equal(blocks[2].text, "Real");
});

check("tilde fences close on tildes, not backticks", () => {
  const blocks = parseBlocks("~~~\ncode\n~~~\n");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].kind, "code");
  assert.equal(blocks[0].code, "code");
});

check("an unclosed fence still yields its body", () => {
  const blocks = parseBlocks("text\n```\nunterminated\n");
  assert.equal(blocks[1].kind, "code");
  assert.equal(blocks[1].code, "unterminated");
});

check("blockquote groups consecutive > lines", () => {
  const [quote] = parseBlocks("> one\n> two\n");
  assert.equal(quote.kind, "quote");
  assert.equal(quote.text, "one\ntwo");
});

check("wrapped paragraph lines join with a space", () => {
  const blocks = parseBlocks("one line\ncontinues here\n");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].kind, "paragraph");
  assert.equal(blocks[0].text, "one line continues here");
});

check("a rule between paragraphs splits them", () => {
  const blocks = parseBlocks("above\n\n---\n\nbelow\n");
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ["paragraph", "rule", "paragraph"],
  );
});

check("inline links and code are separated from text", () => {
  const pieces = parseInline("see [Doc](page:abc) and `code` now");
  assert.deepEqual(
    pieces.map((p) => p.kind),
    ["text", "link", "text", "code", "text"],
  );
  assert.equal(pieces[1].href, "page:abc");
  assert.equal(pieces[3].text, "code");
});

check("bold is parsed before italic so ** is not two italics", () => {
  const pieces = parseInline("a **bold** and *italic* end");
  assert.deepEqual(
    pieces.map((p) => p.kind),
    ["text", "strong", "text", "em", "text"],
  );
  assert.equal(pieces[1].text, "bold");
  assert.equal(pieces[3].text, "italic");
});

check("empty input yields no blocks", () => {
  assert.deepEqual(parseBlocks(""), []);
  assert.deepEqual(parseBlocks("\n\n  \n"), []);
});

console.log(`\n${checks} checks passed`);

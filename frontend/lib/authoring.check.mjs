/**
 * Runnable check for the markdown authoring helpers.
 *
 * Run: node --experimental-strip-types lib/authoring.check.mjs
 */
import assert from "node:assert/strict";
import { continueList, indentLine } from "./authoring.ts";

let checks = 0;
function check(name, fn) {
  fn();
  checks += 1;
  console.log(`ok ${checks} - ${name}`);
}

check("Enter after a bullet continues the bullet", () => {
  const value = "- first";
  const next = continueList(value, value.length);
  assert.equal(next.value, "- first\n- ");
  assert.equal(next.caret, next.value.length);
});

check("Enter after an ordered item increments the number", () => {
  const value = "1. one";
  const next = continueList(value, value.length);
  assert.equal(next.value, "1. one\n2. ");
});

check("an ordered list keeps its delimiter style", () => {
  const value = "3) three";
  assert.equal(continueList(value, value.length).value, "3) three\n4) ");
});

check("continuation preserves the item's indent", () => {
  const value = "  - nested";
  assert.equal(continueList(value, value.length).value, "  - nested\n  - ");
});

check("Enter on an empty bullet ends the list", () => {
  const value = "- one\n- ";
  const next = continueList(value, value.length);
  assert.equal(next.value, "- one\n");
  assert.equal(next.caret, 6);
});

check("Enter on a non-list line is left alone", () => {
  const value = "plain text";
  const next = continueList(value, value.length);
  assert.equal(next.value, value);
  assert.equal(next.caret, value.length);
});

check("Tab indents the current line", () => {
  const value = "line one\nline two";
  const caret = value.indexOf("two") + 1;
  const next = indentLine(value, caret);
  assert.equal(next.value, "line one\n  line two");
  assert.equal(next.caret, caret + 2);
});

check("outdent removes one indent level", () => {
  const value = "  line";
  const next = indentLine(value, value.length, true);
  assert.equal(next.value, "line");
});

check("outdent on an unindented line changes nothing", () => {
  const value = "line";
  const next = indentLine(value, value.length, true);
  assert.equal(next.value, "line");
  assert.equal(next.caret, value.length);
});

check("Enter continues a list mid-document without touching later lines", () => {
  const value = "- a\n\nafter";
  const next = continueList(value, 3);
  assert.equal(next.value, "- a\n- \n\nafter");
});

console.log(`\n${checks} checks passed`);

import assert from "node:assert/strict";
import {
  filterAndSortRecords,
  formatOptions,
  moveProperty,
  parseOptions,
  slugifyPropertyId,
} from "./table-schema.ts";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

check("slugifyPropertyId produces clean unique snake_case ids", () => {
  assert.equal(slugifyPropertyId("Due Date", []), "due_date");
  assert.equal(slugifyPropertyId("Due Date", ["due_date"]), "due_date_2");
  assert.equal(slugifyPropertyId("Due Date", ["due_date", "due_date_2"]), "due_date_3");
  assert.equal(slugifyPropertyId("   ", []), "property");
});

check("parseOptions trims, drops blanks, and deduplicates", () => {
  assert.deepEqual(parseOptions(" Todo, In Progress , , Todo, Done "), ["Todo", "In Progress", "Done"]);
  assert.equal(formatOptions(["Todo", "Done"]), "Todo, Done");
});

check("moveProperty reorders non-title columns and keeps title pinned", () => {
  const cols = [
    { id: "title", name: "Title", type: "title" },
    { id: "status", name: "Status", type: "select" },
    { id: "owner", name: "Owner", type: "text" },
  ];
  assert.deepEqual(moveProperty(cols, 0, 1).map((c) => c.id), ["title", "status", "owner"]);
  assert.deepEqual(moveProperty(cols, 1, -1).map((c) => c.id), ["title", "status", "owner"]);
  assert.deepEqual(moveProperty(cols, 1, 1).map((c) => c.id), ["title", "owner", "status"]);
  assert.deepEqual(moveProperty(cols, 2, -1).map((c) => c.id), ["title", "owner", "status"]);
});

check("filterAndSortRecords filters across properties and sorts empty values last", () => {
  const rows = [
    { id: "1", title: "Alpha", properties: { title: "Alpha", score: 10, status: "Done" } },
    { id: "2", title: "Beta", properties: { title: "Beta", score: 2, status: "Open" } },
    { id: "3", title: "Gamma", properties: { title: "Gamma", score: null, status: "Open" } },
  ];
  assert.deepEqual(
    filterAndSortRecords(rows, "open", "score", "asc").map((r) => r.id),
    ["2", "3"],
  );
  assert.deepEqual(
    filterAndSortRecords(rows, "", "score", "desc").map((r) => r.id),
    ["1", "2", "3"],
  );
});

console.log(`\n${passed} checks passed`);

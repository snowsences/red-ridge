import test from "node:test";
import assert from "node:assert/strict";
import { conflictKeys, mergeVersions, reconcileRecord, validateRecordLimits } from "../core.mjs";
const base = { id: "n", title: "Gifts", body: "a", category: "General", updatedAt: "1" },
  mine = { ...base, body: "phone", category: "Home", updatedAt: "2" },
  theirs = { ...base, body: "laptop", title: "Gift ideas", updatedAt: "3" };
test("only fields changed on both devices conflict", () => {
  assert.deepEqual(conflictKeys(base, mine, theirs), ["body"]);
});
test("either choice keeps the changes that do not conflict, and then saves cleanly", () => {
  for (const [keep, body] of [
    ["mine", "phone"],
    ["theirs", "laptop"],
  ]) {
    const value = mergeVersions(base, mine, theirs, keep);
    assert.equal(value.body, body);
    assert.equal(value.category, "Home");
    assert.equal(value.title, "Gift ideas");
    assert.equal(reconcileRecord(theirs, value, theirs).body, body);
  }
});
test("a rejection carries the saved copy", () => {
  assert.throws(
    () => reconcileRecord(base, mine, theirs),
    (err) => err.conflict && err.remote === theirs,
  );
  assert.throws(
    () => reconcileRecord(base, mine, null),
    (err) => err.conflict && err.remote === null,
  );
});
test("text over the limit says how long it is and what the limit is", () => {
  assert.throws(
    () => validateRecordLimits({ title: "x".repeat(412), createdAt: "", updatedAt: "" }),
    /Title is too long: 412 characters, and the limit is 300/,
  );
});
test("the chosen text keeps its own formatting flag", () => {
  const plain = { ...theirs, richText: false },
    rich = { ...mine, body: "<p>phone</p>", richText: true };
  const old = { ...base, richText: false };
  assert.equal(mergeVersions(old, rich, plain, "theirs").richText, false);
  assert.equal(mergeVersions(old, rich, plain, "mine").richText, true);
});

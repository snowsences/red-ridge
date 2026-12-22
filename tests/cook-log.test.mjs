import test from "node:test";
import assert from "node:assert/strict";
import { cookLog, lastMade, sinceLabel, validateRecordLimits } from "../core.mjs";
const recipe = {
  title: "Soup",
  date: "2026-01-02",
  createdAt: "",
  updatedAt: "",
  cookLog: [
    { id: "a", date: "2026-03-01", note: "" },
    { id: "b", date: "2026-12-20", note: "More salt" },
  ],
};
test("the log is newest first and does not reorder the saved record", () => {
  assert.deepEqual(
    cookLog(recipe).map((x) => x.id),
    ["b", "a"],
  );
  assert.equal(recipe.cookLog[0].id, "a");
  assert.deepEqual(cookLog({}), []);
});
test("last made is the latest entry, or the recipe's date before anything is logged", () => {
  assert.equal(lastMade(recipe), "2026-12-20");
  assert.equal(lastMade({ date: "2026-01-02" }), "2026-01-02");
});
test("time since is written in plain words", () => {
  const since = (date) => sinceLabel(date, "2026-12-22");
  assert.equal(since("2026-12-22"), "today");
  assert.equal(since("2026-12-21"), "yesterday");
  assert.equal(since("2026-12-10"), "12 days ago");
  assert.equal(since("2026-11-20"), "4 weeks ago");
  assert.equal(since("2026-06-01"), "6 months ago");
  assert.equal(since("2020-06-01"), "6 years ago");
  assert.equal(since(""), "");
});
test("the log is kept within a sane size", () => {
  assert.throws(() => validateRecordLimits({ ...recipe, cookLog: Array(1001).fill({}) }), /cookLog/);
});

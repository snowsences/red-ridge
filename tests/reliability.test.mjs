import test from "node:test";
import assert from "node:assert/strict";
import {
  reconcileRecord,
  splitOperations,
  completeReminderRecords,
  validateBackup,
  stablePackingId,
  recurringTodos,
  legacyPhotoIds,
} from "../core.mjs";
const stamp = "2026-11-26T00:00:00Z";
test("merge unrelated fields and reject competing edits", () => {
  assert.deepEqual(
    reconcileRecord({ title: "a", body: "x" }, { title: "b", body: "x" }, { title: "a", body: "y" }),
    { title: "b", body: "y" },
  );
  assert.throws(() => reconcileRecord({ title: "a" }, { title: "b" }, { title: "c" }));
  assert.deepEqual(reconcileRecord(null, { title: "a" }, { title: "a" }), { title: "a" });
});
test("bounded writes and immutable reminder types", () => {
  assert.deepEqual(
    splitOperations(Array.from({ length: 401 }, (_, i) => ({ id: String(i), value: {} }))).map(
      (c) => c.length,
    ),
    [200, 200, 1],
  );
  const ops = completeReminderRecords({ id: "r", type: "reminder" }, stamp, "2026-11-26");
  assert.equal(ops[0].value.type, "maintenance");
  assert.equal(ops[1].value.type, "reminder");
  assert.equal(ops[1].value.deleted, true);
});
test("modern packing and nested photos survive validation", () => {
  const packing = {
    id: "note_hub_packing",
    type: "note",
    noteKind: "packing",
    title: "Packing",
    createdAt: stamp,
    updatedAt: stamp,
    packingItems: [{ id: "a", title: "camera", done: false }],
  };
  assert.equal(
    validateBackup({ app: "red-ridge", version: 1, records: [packing], photos: [] }).records.length,
    1,
  );
  assert.equal(stablePackingId("a", 1), stablePackingId("a", 1));
  assert.deepEqual(legacyPhotoIds({ homeItems: [{ photos: ["p"] }] }), ["p"]);
});
test("recurring deletion tombstones suppress regenerated occurrences", () => {
  const schedule = {
    id: "s",
    type: "todoSchedule",
    title: "Task",
    startDate: "2026-11-26",
    intervalMonths: 1,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const tombstone = {
    id: "repeat_s_2026-11-26",
    type: "todo",
    scheduleId: "s",
    scheduledDate: "2026-11-26",
    deleted: true,
    title: "Task",
    createdAt: stamp,
    updatedAt: stamp,
  };
  assert.equal(recurringTodos([schedule, tombstone], "2026-11-26").length, 0);
  assert.equal(
    validateBackup({ app: "red-ridge", version: 1, records: [schedule, tombstone], photos: [] }).records
      .length,
    2,
  );
});

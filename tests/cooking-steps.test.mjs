import test from "node:test";
import assert from "node:assert/strict";
import {
  splitPlainSteps,
  mentionsIngredient,
  stepIngredientNames,
  findDurations,
  formatClock,
} from "../cooking-steps.mjs";

test("blank lines separate steps", () => {
  assert.deepEqual(splitPlainSteps("Boil water.\n\nAdd pasta.\nStir well.\n\n\nDrain."), [
    "Boil water.",
    "Add pasta.\nStir well.",
    "Drain.",
  ]);
});
test("single lines are steps when there are no blank lines, and numbering is removed", () => {
  assert.deepEqual(splitPlainSteps("1. Mix.\n2) Rest 12 hours.\nStep 3: Bake."), [
    "Mix.",
    "Rest 12 hours.",
    "Bake.",
  ]);
});
test("a numbered paragraph inside blank-line steps splits per line", () => {
  assert.deepEqual(splitPlainSteps("Prep:\n\n1. Chop.\n2. Fry.\n\nServe."), [
    "Prep:",
    "Chop.",
    "Fry.",
    "Serve.",
  ]);
});
test("numbers that are quantities are kept", () => {
  assert.deepEqual(splitPlainSteps("2 eggs go in first.\n\n350°F oven."), [
    "2 eggs go in first.",
    "350°F oven.",
  ]);
});
test("ingredient mentions use the name or its trailing words", () => {
  const step = "Slowly whisk in the strained lemon juice, then add the heavy cream and a pinch of salt.";
  assert.equal(mentionsIngredient(step, "Meyer lemon juice"), true);
  assert.equal(mentionsIngredient(step, "Heavy whipping cream"), true);
  assert.equal(mentionsIngredient(step, "Kosher salt"), true);
  assert.equal(mentionsIngredient(step, "Granulated sugar"), false);
  assert.equal(mentionsIngredient("Add the tomatoes.", "Crushed tomato"), true);
  assert.equal(mentionsIngredient("Add the eggs.", "Egg"), true);
});
test("generic words alone do not match multi-word ingredients", () => {
  assert.equal(mentionsIngredient("Add the lime juice.", "Meyer lemon juice"), false);
  assert.equal(mentionsIngredient("Stir in the paste.", "Tomato paste"), false);
  assert.equal(mentionsIngredient("Warm the oil.", "Oil"), true);
});
test("a generic word finds the one ingredient that ends with it", () => {
  assert.equal(mentionsIngredient("Warm the oil.", "Olive oil", ["Olive oil", "Onion"]), true);
  assert.equal(mentionsIngredient("Warm the oil.", "Olive oil", ["Olive oil", "Sesame oil"]), false);
});
test("durations become timers, ranges start low, overnight is skipped", () => {
  assert.deepEqual(
    findDurations("Cook for 3 to 4 minutes, rest 10 min, then chill 5 hours.").map((d) => [
      d.seconds,
      d.label,
    ]),
    [
      [180, "3–4 min"],
      [600, "10 min"],
    ],
  );
  assert.deepEqual(
    findDurations("Bake 1 hour, or about 90 seconds under the broiler.").map((d) => d.seconds),
    [3600, 90],
  );
  assert.deepEqual(findDurations("Rest 12–18 hours."), []);
  assert.deepEqual(findDurations("Simmer for a minute."), [
    { seconds: 60, label: "1 min", text: "a minute" },
  ]);
});
test("clock format", () => {
  assert.equal(formatClock(65), "1:05");
  assert.equal(formatClock(3661), "1:01:01");
  assert.equal(formatClock(-3), "0:00");
});
test("a shorter match inside a longer ingredient name is ignored", () => {
  const names = ["Olive oil", "Tomato paste", "Whole milk", "Crushed tomatoes"];
  assert.deepEqual(stepIngredientNames("Stir in the tomato paste, then add the milk.", names), [
    "Tomato paste",
    "Whole milk",
  ]);
  assert.deepEqual(stepIngredientNames("Add the tomatoes and the tomato paste.", names), [
    "Tomato paste",
    "Crushed tomatoes",
  ]);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  amountMismatches,
  amountSegments,
  updateStepAmounts,
  splitPlainSteps,
  mentionsIngredient,
  stepIngredientNames,
  ingredientsForStep,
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

test("step metadata overrides inference, including prepared items and empty lists", () => {
  const items = [{ name: "Chocolate (dark)", amount: "7.5 oz" }];
  const step = "Add chopped chocolate.";
  const explicit = [
    {
      text: step,
      items: [
        { name: "Dark chocolate", amount: "213 g" },
        { name: "Prepared custard", amount: "926 g" },
      ],
    },
  ];
  assert.deepEqual(
    ingredientsForStep(step, items, explicit).map((i) => i.amount),
    ["213 g", "926 g"],
  );
  assert.deepEqual(ingredientsForStep(step, items, [{ text: step, items: [] }]), []);
  assert.deepEqual(
    ingredientsForStep("Add the chopped chocolate.", items, explicit).map((i) => i.name),
    ["Chocolate (dark)"],
  );
});
test("fallback matches aliases and finds split quantities", () => {
  const items = [
    { name: "Heavy whipping cream", amount: "3 cups" },
    { name: "Chocolate (dark)", amount: "7.5 oz" },
    { name: "Cacao powder", aliases: ["Cocoa powder"], amount: "24 g" },
    { name: "Granulated sugar", amount: "335 g" },
  ];
  assert.deepEqual(
    ingredientsForStep(
      "Warm 1 cup cream with cocoa powder. Add chopped chocolate. Stir in another 1/2 cup cream.",
      items,
    ).map((i) => [i.name, i.stepAmounts]),
    [
      ["Heavy whipping cream", ["1 cup", "1/2 cup"]],
      ["Chocolate (dark)", []],
      ["Cacao powder", []],
    ],
  );
  assert.deepEqual(
    ingredientsForStep("Add 35 g additional sugar and 1 1/2 cups cream.", items).map((i) => i.stepAmounts),
    [["1 1/2 cups"], ["35 g"]],
  );
});

const pantry = [
  { id: "a", ingredientId: "milk", name: "Whole milk", amount: "500 g" },
  { id: "b", ingredientId: "sugar", name: "Sugar", amount: "1 1/4 to 1 1/3 cups" },
  { id: "c", ingredientId: "yolk", name: "Egg yolks", amount: "12" },
];
const amountsIn = (text) =>
  amountSegments(text, pantry)
    .filter((part) => part.amount)
    .map((part) => part.text);
test("finds amounts beside ingredients, but not temperatures, times or pan sizes", () => {
  assert.deepEqual(amountsIn("Warm 500 g milk, add 1 1/4 to 1 1/3 cups sugar and whisk 12 egg yolks."), [
    "500 g",
    "1 1/4 to 1 1/3 cups",
    "12",
  ]);
  assert.deepEqual(amountsIn("Bake at 350°F for 20 minutes in a 9-inch pan. Use a 3 quart pot."), []);
  assert.deepEqual(amountsIn("Add 1-1/2 cups sugar."), []);
  assert.equal(
    amountSegments("Warm 500 g milk.", pantry)
      .map((part) => part.text)
      .join(""),
    "Warm 500 g milk.",
  );
});
test("flags a step that disagrees with the ingredient list, but not divided ingredients", () => {
  const edited = [{ ...pantry[0], amount: "750 g" }];
  assert.deepEqual(amountMismatches(["Warm 500 g milk.", "Chill."], edited), [
    [{ name: "Whole milk", step: "500 g", list: "750 g" }],
    [],
  ]);
  assert.deepEqual(amountMismatches(["Warm 500 g milk."], pantry), [[]]);
  assert.deepEqual(amountMismatches(["Warm 500 g milk.", "Add 250 g milk."], edited), [[], []]);
});
test("editing the ingredient list updates saved step amounts", () => {
  const steps = [
    {
      text: "x",
      items: [
        { name: "Whole milk", amount: "500 g" },
        { name: "Prepared base", amount: "1 batch" },
      ],
    },
    { text: "y", items: [{ name: "Whole milk", amount: "100 g" }] },
    { text: "z", items: [{ name: "Egg yolks", amount: "12" }] },
  ];
  const next = updateStepAmounts(steps, pantry, [
    { ...pantry[0], amount: "750 g" },
    { ...pantry[1], amount: "2 cups" },
  ]);
  assert.deepEqual(next[0].items, [
    { name: "Whole milk", amount: "750 g" },
    { name: "Prepared base", amount: "1 batch" },
  ]);
  assert.deepEqual(next[1].items, [{ name: "Whole milk", amount: "100 g", listAmount: "750 g" }]);
  assert.deepEqual(next[2].items, []);
});

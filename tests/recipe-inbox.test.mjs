import test from "node:test";
import assert from "node:assert/strict";
import {
  planRecipe,
  planCookingIngredients,
  stepsRecipeId,
  recipeId,
  photoRecipeId,
  canAttachPhoto,
  parsePhotoManifest,
  planCoverPhoto,
  validatePhotoUrl,
} from "../recipe-inbox.mjs";
const filename = "12345678-1234-1234-1234-123456789abc.json";
function context(existing = [], records = new Map()) {
  let n = 0;
  return {
    ingredients: existing,
    get: (id) => records.get(id),
    date: "2026-12-15",
    stamp: "2026-12-15T00:00:00.000Z",
    uuid: () => "test_" + ++n,
  };
}
const recipe = {
  version: 1,
  title: "Pasta",
  ingredients: [{ name: "Scallion", amount: "2" }, { name: "Lemon" }, { name: "lemon", notes: "zest" }],
  method: ["Cook pasta.", "Add lemon."],
  notes: "No extra salt.",
};
test("aliases, new ingredient reuse, unknown amounts and structured method", () => {
  const ops = planRecipe(
    recipe,
    filename,
    context([{ id: "onion", title: "Green onion", aliases: ["Scallion"] }]),
  );
  assert.equal(ops.length, 2);
  const r = ops[1].value;
  assert.equal(r.recipeIngredients[0].ingredientId, "onion");
  assert.equal(r.recipeIngredients[1].ingredientId, ops[0].id);
  assert.equal(r.recipeIngredients[2].ingredientId, ops[0].id);
  assert.equal(r.recipeIngredients[1].amount, "");
  assert.equal(r.method, "Cook pasta.\n\nAdd lemon.");
  assert.equal(r.richText, false);
  assert.equal(r.servings, undefined);
});
test("existing or deleted recipe is never recreated or overwritten", () => {
  assert.deepEqual(
    planRecipe(recipe, filename, context([], new Map([[recipeId(filename), { deleted: true }]]))),
    [],
  );
});
test("invalid format, category, date and ambiguous aliases rejected", () => {
  assert.throws(() => planRecipe({ ...recipe, category: "Other" }, filename, context()));
  assert.throws(() => planRecipe({ ...recipe, date: "2026-02-30" }, filename, context()));
  assert.throws(() => planRecipe({ ...recipe, version: 2 }, filename, context()));
  assert.throws(() =>
    planRecipe(
      recipe,
      filename,
      context([
        { id: "a", title: "Scallion" },
        { id: "b", title: "Green onion", aliases: ["Scallion"] },
      ]),
    ),
  );
});

test("cover companion targets the same recipe ID and old clients ignore it", () => {
  const name = filename.replace(".json", ".photo.json");
  assert.equal(photoRecipeId(name), recipeId(filename));
  assert.equal(recipeId(name), null);
  assert.equal(photoRecipeId(filename), null);
});
test("cover URL accepts public HTTPS, rejects unsafe URL forms", () => {
  assert.equal(validatePhotoUrl("https://food.example.org/p.jpg"), "https://food.example.org/p.jpg");
  for (const url of [
    "http://food.example.org/p.jpg",
    "https://127.0.0.1/p.jpg",
    "https://localhost/p.jpg",
    "https://foo.internal/p.jpg",
    "https://user:pass@food.example.org/p.jpg",
    "https://food.example.org:8443/p.jpg",
    "file:///tmp/a.jpg",
  ])
    assert.throws(() => validatePhotoUrl(url));
});
test("cover update preserves recipe fields and is idempotent even after photo removal", () => {
  const record = planRecipe(recipe, filename, context()).at(-1).value;
  const manifest = parsePhotoManifest({
    version: 1,
    url: "https://food.example.org/p.jpg",
    credit: "Test credit",
  });
  const photo = {
    id: "cover",
    publicId: "rr_test",
    url: "https://res.cloudinary.com/test/image/upload/p.jpg",
  };
  const ops = planCoverPhoto(record, photo, manifest, "2026-12-16T00:00:00Z");
  const updated = ops[0].value;
  assert.equal(ops[0].base, record);
  assert.equal(updated.id, record.id);
  assert.equal(updated.method, record.method);
  assert.deepEqual(updated.recipeIngredients, record.recipeIngredients);
  assert.equal(updated.coverPhotoId, "cover");
  assert.equal(updated.photos[0].credit, "Test credit");
  assert.equal(updated.photos[0].sourceUrl, manifest.url);
  assert.equal(updated.inboxPhotoImported, true);
  for (const r of [
    updated,
    { ...updated, photos: [] },
    { ...record, deleted: true },
    { ...record, photos: [photo] },
    undefined,
  ]) {
    assert.equal(canAttachPhoto(r), false);
    assert.deepEqual(planCoverPhoto(r, photo, manifest, "x"), []);
  }
});

test("explicit step metadata persists on import and companions preserve user edits", () => {
  const input = { ...recipe, stepIngredients: [[{ name: "Prepared pasta", amount: "200 g" }], []] };
  const record = planRecipe(input, filename, context()).at(-1).value;
  assert.deepEqual(record.cookingIngredients, [
    { text: "Cook pasta.", items: [{ name: "Prepared pasta", amount: "200 g" }] },
    { text: "Add lemon.", items: [] },
  ]);
  const old = { ...record, method: "My edited method", cookingIngredients: undefined };
  const ops = planCookingIngredients(old, input, "now");
  assert.equal(ops[0].value.method, "My edited method");
  assert.equal(ops[0].base, old);
  assert.deepEqual(planCookingIngredients(ops[0].value, input, "later"), []);
  assert.deepEqual(planCookingIngredients({ ...old, deleted: true }, input, "later"), []);
  assert.equal(stepsRecipeId(filename.replace(".json", ".steps.json")), recipeId(filename));
  assert.throws(() => planRecipe({ ...input, stepIngredients: [[]] }, filename, context()));
});

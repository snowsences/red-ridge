import test from "node:test";
import assert from "node:assert/strict";
import { planIngredient, ingredientCommandId, recipeId } from "../recipe-inbox.mjs";

const file = "12345678-1234-1234-1234-123456789abc.ingredient.json";
const id = "ingredient-1";
const ingredient = {
  id,
  type: "ingredient",
  title: "Cumin",
  aliases: [],
  body: "My note",
  photos: [],
  substitutes: "",
  createdAt: "2026-12-20",
  updatedAt: "2026-12-20",
};
const recipe = { id: "recipe-1", type: "recipe", title: "Chili", recipeIngredients: [] };
const ctx = (ingredients = [ingredient], recipes = [recipe]) => ({
  ingredients,
  recipes,
  get: (id) => ingredients.find((r) => r.id === id),
  stamp: "2026-12-20",
});
const input = {
  version: 1,
  title: "Cumin",
  aliases: ["Jeera"],
  description: "A spice",
  substitutes: "Ground coriander",
  recipes: [{ title: "Chili", amount: "1 tsp" }],
};

test("ingredient manifests do not look like recipe manifests", () => {
  assert.ok(ingredientCommandId(file));
  assert.equal(recipeId(file), null);
});
test("enriches existing ingredients without overwriting notes and links recipes once", () => {
  const { ops } = planIngredient(input, file, ctx());
  assert.equal(ops[0].value.id, id);
  assert.equal(ops[0].value.body, "My note");
  assert.deepEqual(ops[0].value.aliases, ["Jeera"]);
  assert.equal(ops[1].value.recipeIngredients[0].ingredientId, id);
  assert.equal(ops[1].value.recipeIngredients[0].amount, "1 tsp");
  assert.equal(planIngredient(input, file, ctx([ops[0].value])), null);
});
test("creates new ingredients, rejects ambiguity and refuses to overwrite an existing recipe row", () => {
  const created = planIngredient({ version: 1, title: "Coriander" }, file, ctx()).ops[0].value;
  assert.equal(created.title, "Coriander");
  assert.throws(() => planIngredient(input, file, ctx([ingredient, { ...ingredient, id: "other" }])));
  assert.throws(() => planIngredient(input, file, ctx([ingredient], [recipe, { ...recipe, id: "other" }])));
  const linked = { ...recipe, recipeIngredients: [{ id: "existing", ingredientId: id, amount: "2 tsp" }] };
  assert.equal(planIngredient(input, file, ctx([ingredient], [linked])).ops.length, 1);
});
test("uploads only missing photos and preserves attribution", () => {
  const data = { ...input, photo: { url: "https://food.example.org/cumin.jpg", credit: "Test credit" } };
  const first = planIngredient(data, file, ctx());
  assert.equal(first.ops.length, 0);
  assert.equal(first.photo.url, data.photo.url);
  const photo = {
    id: "cover",
    publicId: "rr_test",
    url: "https://res.cloudinary.com/test/image/upload/cumin.jpg",
  };
  const saved = planIngredient(data, file, ctx(), photo).ops[0].value;
  assert.equal(saved.photos[0].credit, "Test credit");
  assert.equal(saved.inboxPhotoImported, true);
  const manual = { ...ingredient, photos: [photo] };
  assert.equal(planIngredient(data, file, ctx([manual])).ops[0].value.photos[0], photo);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRecipeInbox } from "../recipe-inbox.mjs";

const name = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
function setup(t, files, have = new Set(), bodies = {}) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const listeners = { addEventListener() {} };
  const set = (key, value) => Object.defineProperty(globalThis, key, { value, configurable: true });
  set("localStorage", { getItem: () => "", setItem() {}, removeItem() {} });
  set("document", { ...listeners, hidden: false, querySelector: () => null });
  set("window", listeners);
  set("navigator", { onLine: true });
  const calls = { peek: 0, acquire: 0, renew: 0, release: 0, downloads: 0 },
    records = new Map([...have].map((i) => ["inbox_recipe_" + name(i), { type: "recipe", photos: [1] }]));
  set("fetch", async (url) => {
    const file = /inbox\/(.+)$/.exec(url)?.[1];
    if (file) calls.downloads++;
    return {
      ok: true,
      text: async () => bodies[file],
      json: async () =>
        url.endsWith("/inbox") ? files : { private: true, full_name: "snowsences/red-ridge-recipes" },
    };
  });
  const inbox = createRecipeInbox({
    ready: () => true,
    ingredients: () => [],
    get: (id) => records.get(id),
    persist: async (ops) => ops.forEach((op) => records.set(op.id, op.value)),
    date: () => "2026-12-22",
    notify() {},
    account: {
      peek: async () => (calls.peek++, { token: "t" }),
      acquire: async () => (calls.acquire++, { state: "acquired", token: "t" }),
      renew: async () => (calls.renew++, true),
      release: async () => void calls.release++,
    },
  });
  return { inbox, calls, records };
}
const file = (i, sha = "a") => ({ type: "file", size: 10, sha, name: name(i) + ".json" });

test("checking an inbox with nothing new writes nothing", async (t) => {
  const all = Array.from({ length: 50 }, (_, i) => i);
  const { inbox, calls } = setup(
    t,
    all.map((i) => file(i)),
    new Set(all),
  );
  await inbox.sync();
  assert.deepEqual(calls, { peek: 1, acquire: 0, renew: 0, release: 0, downloads: 0 });
});
test("one new recipe among many is imported with a single claim", async (t) => {
  const all = Array.from({ length: 50 }, (_, i) => i);
  const body = JSON.stringify({ version: 1, title: "Soup", ingredients: [], method: ["Simmer."] });
  const { inbox, calls, records } = setup(
    t,
    all.map((i) => file(i)),
    new Set(all.slice(1)),
    { [name(0) + ".json"]: body },
  );
  await inbox.sync();
  assert.equal(records.get("inbox_recipe_" + name(0)).title, "Soup");
  assert.deepEqual(calls, { peek: 1, acquire: 1, renew: 0, release: 1, downloads: 1 });
});
test("a broken file is not fetched every minute, but is when fixed or on Sync now", async (t) => {
  const files = [file(0)];
  const { inbox, calls } = setup(t, files, new Set(), { [name(0) + ".json"]: "{" });
  await inbox.sync();
  await inbox.sync();
  assert.equal(calls.downloads, 1);
  assert.equal(calls.acquire, 1);
  await inbox.sync({ retry: true });
  assert.equal(calls.downloads, 2);
  files[0] = file(0, "b");
  await inbox.sync();
  assert.equal(calls.downloads, 3);
});
test("the app passes every account method the inbox calls", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8"),
    inbox = readFileSync(new URL("../recipe-inbox.mjs", import.meta.url), "utf8");
  for (const [, method] of inbox.matchAll(/\baccount\.(\w+)\(/g))
    assert.match(
      app,
      new RegExp(`${method}: \\([^)]*\\) => cloud\\.recipeInboxAccount\\.${method}\\(`),
      method,
    );
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
const root = new URL("../", import.meta.url);
const appFiles = readdirSync(root).filter((name) => /^(app\.js|[a-z-]+\.mjs)$/.test(name));
const source = readFileSync(new URL("settings.mjs", root), "utf8");
test("collection event bindings do not use the single-element selector", () => {
  for (const name of appFiles)
    assert.doesNotMatch(
      readFileSync(new URL(name, root), "utf8"),
      /(?<!\$)\$\((['"])[^'"]+\1\)\.forEach\(/,
      name,
    );
});
test("settings mounts recipe inbox with zero recurring or deleted entries, and binds multiple entries", () => {
  const renderer = source.slice(
    source.indexOf("function renderSettings()"),
    source.indexOf("function downloadBlob("),
  );
  for (const count of [0, 2]) {
    const nodes = new Map();
    const node = (id) => {
      if (!nodes.has(id)) nodes.set(id, { addEventListener() {} });
      return nodes.get(id);
    };
    const groups = new Map(
      ["[data-cancel-schedule]", "[data-restore-entry]"].map((key) => [
        key,
        Array.from({ length: count }, () => ({})),
      ]),
    );
    let mounted = false;
    const context = {
      $: (id) => (groups.has(id) ? groups.get(id)[0] || null : node(id)),
      $$: (id) => groups.get(id) || [],
      user: { email: "test@example.invalid" },
      e: String,
      lastSyncError: "",
      failedOps: [],
      trusted: false,
      APP_BUILD: "test",
      todoSettingsCard: () => "",
      deletedCard: () => "",
      exportBackup() {},
      exportCompleteBackup() {},
      importBackup() {},
      install() {},
      openConflicts() {},
      syncStatus() {},
      navigator: {},
      recipeInbox: {
        mount(host) {
          assert.equal(host, node("#recipeInboxSettings"));
          mounted = true;
        },
      },
    };
    vm.runInNewContext(renderer + "\nrenderSettings();", context);
    assert.equal(mounted, true);
    for (const group of groups.values())
      for (const button of group) assert.equal(typeof button.onclick, "function");
  }
});

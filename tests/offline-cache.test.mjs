import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

// Red Ridge must start with no connection. Every file it loads has to be in the service
// worker's precache list under the exact URL it is requested with (including ?v=), or the
// browser asks the network for it and an offline launch fails.
const root = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, root), "utf8");
const sw = read("sw.js");
const assets = JSON.parse(
  sw
    .slice(sw.indexOf("const ASSETS = [") + "const ASSETS = ".length, sw.indexOf("];") + 1)
    .replace(/,\s*]$/, "]"),
);
const modules = readdirSync(root).filter((name) => /\.(m?js)$/.test(name) && name !== "sw.js");
const html = read("index.html");

function requested() {
  const urls = [];
  for (const name of modules) {
    const text = read(name);
    for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)["'](\.\/[^"']+)["']/g))
      urls.push([name, m[1]]);
  }
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\.\/[^"]+)"/g))
    urls.push(["index.html", m[1]]);
  return urls;
}

test("every file the app loads is precached under the same URL", () => {
  for (const [from, url] of requested())
    assert.ok(assets.includes(url), `${from} loads ${url}, which sw.js does not cache`);
});

test("every precached file exists", () => {
  for (const url of assets) {
    const path = url.replace(/^\.\//, "").replace(/\?.*$/, "") || "index.html";
    assert.ok(existsSync(new URL(path, root)), `${url} is missing`);
  }
});

test("all app files share one build tag", () => {
  const tags = new Set(
    [...modules.map(read), html, sw].flatMap((text) => [...text.matchAll(/\?v=([\w.-]+)/g)].map((m) => m[1])),
  );
  assert.equal(tags.size, 1, `found ${[...tags].join(", ")}`);
  const [tag] = tags;
  assert.match(sw, new RegExp(`const CACHE = "red-ridge-shell-${tag.replace(/[.]/g, "\\.")}"`));
});

test("app.js is loaded under exactly one URL", () => {
  const urls = new Set(
    requested()
      .filter(([, url]) => /^\.\/app\.js/.test(url))
      .map(([, url]) => url),
  );
  assert.equal(urls.size, 1, `app.js is requested as ${[...urls].join(" and ")}, which would run it twice`);
});

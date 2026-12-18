// Stamps one build version into every cache-busting URL and the service worker cache name.
// Usage: npm run stamp -- 105-cooking-mode
// Every app file must share one version: the same file loaded under two different ?v= tags
// runs twice, and any tag the service worker did not cache fails to load offline.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const version = process.argv[2];
if (!/^[A-Za-z0-9._-]{1,60}$/.test(version || "")) {
  console.error("Usage: npm run stamp -- <version>   (letters, digits, dot, dash, underscore)");
  process.exit(1);
}
const files = [
  "index.html",
  "sw.js",
  ...readdirSync(root).filter((name) => /\.(m?js)$/.test(name) && name !== "sw.js"),
];
let changed = 0;
for (const name of files) {
  const path = root + name;
  const before = readFileSync(path, "utf8");
  let after = before.replace(/\?v=[A-Za-z0-9._-]+/g, `?v=${version}`);
  if (name === "sw.js")
    after = after.replace(/red-ridge-shell-[A-Za-z0-9._-]+/, `red-ridge-shell-${version}`);
  if (name === "app.js") after = after.replace(/(const APP_BUILD = )"[^"]*"/, `$1"${version}"`);
  if (after !== before) {
    writeFileSync(path, after);
    changed++;
  }
}
console.log(`Stamped ${version} into ${changed} files.`);

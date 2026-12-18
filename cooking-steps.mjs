// Pure helpers for Cooking Mode: splitting a method into steps, spotting the ingredients a
// step mentions, and finding times that can become timers. No DOM, so they run in tests.

const ENUMERATOR = /^\s*(?:(?:step\s*)?\d{1,2}\s*[.):\-–]\s+|step\s+\d{1,2}\s*[:.\-–]?\s+|[-•*·]\s+)/i;

export function stripEnumerator(text) {
  return String(text || "").replace(ENUMERATOR, "");
}

// Plain-text methods: blank lines separate steps when present, otherwise each line is a step.
// "1." / "Step 2:" / bullet prefixes are removed because Cooking Mode numbers steps itself.
export function splitPlainSteps(method) {
  const text = String(method || "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!text) return [];
  const blocks = /\n\s*\n/.test(text) ? text.split(/\n\s*\n+/) : text.split("\n");
  const steps = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((line) => line.trim());
    // A paragraph that is itself a numbered or bulleted list becomes one step per line.
    const listLines = lines.filter((line) => ENUMERATOR.test(line)).length;
    const parts = lines.length > 1 && listLines >= 2 ? lines : [lines.join("\n")];
    for (const part of parts) {
      const step = stripEnumerator(part).trim();
      if (step) steps.push(step);
    }
  }
  return steps;
}

const normalize = (value) =>
  ` ${String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
// Words too generic to identify an ingredient on their own ("juice" could be any juice).
const GENERIC = new Set([
  "juice",
  "zest",
  "paste",
  "powder",
  "sauce",
  "extract",
  "leaves",
  "leaf",
  "seeds",
  "seed",
  "stock",
  "broth",
  "oil",
  "vinegar",
  "cheese",
  "fresh",
  "dried",
  "ground",
  "large",
  "small",
  "whole",
]);
const stem = (word) => word.replace(/(?:es|s)$/, "");
const phrasePattern = (words) =>
  new RegExp(
    ` ${words
      .slice(0, -1)
      .map((word) => `${stem(word)}(?:es|s)?`)
      .concat(`${stem(words.at(-1))}(?:es|s)?`)
      .join(" ")} `,
  );

const lastWord = (name) => stem(normalize(name).trim().split(" ").at(-1) || "");

// Where the step mentions one ingredient: its full name or a trailing part of it ("lemon
// juice" for "Meyer lemon juice", "salt" for "Kosher salt"). A single generic word such as
// "oil" counts only when no other ingredient in the recipe (allNames) ends with it, so "the
// oil" finds "Olive oil" unless the recipe also has "Sesame oil".
function mentionSpans(text, name, allNames) {
  const words = normalize(name).trim().split(" ").filter(Boolean);
  if (!words.length) return [];
  const shared = allNames.some((other) => other !== name && lastWord(other) === lastWord(name));
  for (let size = words.length; size >= 1; size--) {
    const tail = words.slice(-size);
    if (
      size === 1 &&
      words.length > 1 &&
      (tail[0].length < 3 || (GENERIC.has(tail[0]) && (shared || !allNames.length)))
    )
      break;
    const pattern = new RegExp(phrasePattern(tail).source, "g");
    const spans = [];
    // Phrases are padded with spaces, so step back one character to allow adjacent matches.
    for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
      spans.push([m.index, m.index + m[0].length]);
      pattern.lastIndex = m.index + m[0].length - 1;
    }
    if (spans.length) return spans;
  }
  return [];
}

export function mentionsIngredient(stepText, name, allNames = []) {
  return mentionSpans(normalize(stepText), name, allNames).length > 0;
}

// The ingredient names a step mentions, in recipe order. A match that sits inside a longer
// match for another ingredient is ignored: "tomato paste" is not also "Crushed tomatoes".
export function stepIngredientNames(stepText, names) {
  const text = normalize(stepText);
  const found = names.map((name) => mentionSpans(text, name, names));
  return names.filter((name, i) =>
    found[i].some(
      ([start, end]) =>
        !found.some(
          (spans, j) => j !== i && spans.some(([s, e]) => s <= start && e >= end && e - s > end - start),
        ),
    ),
  );
}

const NUMBER_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
};
const NUM = String.raw`(\d+(?:\.\d+)?|${Object.keys(NUMBER_WORDS).join("|")})`;
const DURATION = new RegExp(
  String.raw`\b${NUM}(?:\s*(?:-|–|—|to)\s*${NUM})?\s*(sec(?:ond)?s?|min(?:ute)?s?|h(?:ou)?rs?)\b`,
  "gi",
);
const toNumber = (value) => NUMBER_WORDS[String(value).toLowerCase()] ?? Number(value);
const unitSeconds = (unit) => {
  const u = unit.toLowerCase();
  if (u.startsWith("s")) return 1;
  if (u.startsWith("m")) return 60;
  return 3600;
};

// Times written in a step ("3 to 4 minutes", "10 min", "1 hour"). A range starts its timer at
// the low end so you check early. Anything over four hours (rising overnight) is left out.
export function findDurations(stepText) {
  const found = [],
    seen = new Set();
  for (const match of String(stepText || "").matchAll(DURATION)) {
    const low = toNumber(match[1]),
      high = match[2] ? toNumber(match[2]) : null,
      unit = unitSeconds(match[3]),
      seconds = Math.round(low * unit);
    if (!Number.isFinite(seconds) || seconds < 10 || seconds > 4 * 3600 || seen.has(match[0])) continue;
    seen.add(match[0]);
    const short = unit === 1 ? "sec" : unit === 60 ? "min" : "hr";
    found.push({ seconds, label: `${low}${high !== null ? `–${high}` : ""} ${short}`, text: match[0] });
  }
  return found;
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60;
  return h
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

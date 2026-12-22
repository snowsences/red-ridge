// Pure helpers for Cooking Mode: splitting a method into steps, spotting the ingredients a
// step mentions, and finding times that can become timers. No DOM, so they run in tests.

import { readQuantity } from "./core.mjs?v=112-cooking-log-recipe-layout";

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

function ingredientVariants(item) {
  const name = String(item.name || "").trim();
  return [
    ...new Set(
      [
        name,
        ...(item.aliases || []),
        name.replace(/\s*\([^)]*\)/g, "").trim(),
        name.split(",")[0].trim(),
      ].filter(Boolean),
    ),
  ];
}
const STEP_QUANTITY =
  "(?:\\d+\\s+\\d+\\s*/\\s*\\d+|\\d+\\s*/\\s*\\d+|\\d+(?:\\.\\d+)?\\s*[¼½¾⅓⅔⅛⅜⅝⅞]|[¼½¾⅓⅔⅛⅜⅝⅞]|\\d+(?:\\.\\d+)?|\\.\\d+)";
const STEP_UNIT =
  "(?:tablespoons?|teaspoons?|tbsp\\.?|tsp\\.?|cups?|ounces?|oz\\.?|pounds?|lbs?\\.?|kilograms?|kg|grams?|g|milliliters?|ml|liters?|litres?|l|pinches?|cloves?|packets?|sticks?)";
const PREP_WORD =
  "(?:additional|extra|remaining|more|chopped|finely|roughly|fresh|softened|melted|cold|warm|hot|divided|of)";
// Finds "500 g milk", "1 1/4 to 1 1/3 cups sugar" or "12 egg yolks"; group 1 is the amount.
function amountPattern(variants) {
  const phrases = new Set();
  for (const variant of variants) {
    const words = normalize(variant).trim().split(" ").filter(Boolean);
    for (let size = words.length; size >= 1; size--) {
      const tail = words.slice(-size);
      if (size === 1 && words.length > 1 && (GENERIC.has(tail[0]) || tail[0].length < 3)) continue;
      phrases.add(tail.map((word) => stem(word) + "(?:es|s)?").join("[\\s-]+"));
    }
  }
  if (!phrases.size) return null;
  const alternatives = [...phrases].sort((a, b) => b.length - a.length).join("|");
  return new RegExp(
    "(?<![\\w/.-])(" +
      STEP_QUANTITY +
      "(?:\\s*(?:[-–—]|to\\b)\\s*" +
      STEP_QUANTITY +
      ")?(?:\\s*" +
      STEP_UNIT +
      "(?![a-z]))?)\\s*" +
      "(?:" +
      PREP_WORD +
      "\\s+)*(?:" +
      alternatives +
      ")\\b",
    "gi",
  );
}
function stepQuantities(text, variants) {
  const pattern = amountPattern(variants);
  return pattern ? [...text.matchAll(pattern)].map((match) => match[1].replace(/\s+/g, " ").trim()) : [];
}

// Splits step text into [{ text, amount }] so amounts written next to an ingredient's name can be
// scaled. Oven temperatures, times and pan sizes never match, because no ingredient follows them.
export function amountSegments(text, items) {
  const pattern = amountPattern(items.flatMap(ingredientVariants)),
    out = [];
  let last = 0;
  for (const match of pattern ? text.matchAll(pattern) : []) {
    const amount = match[1].trimEnd();
    // "1-1/2 cups" means one and a half, not a range, so it is left as written.
    if (/^\d+-\d+\s*\//.test(amount)) continue;
    if (match.index > last) out.push({ text: text.slice(last, match.index), amount: false });
    out.push({ text: amount, amount: true });
    last = match.index + amount.length;
  }
  if (last < text.length) out.push({ text: text.slice(last), amount: false });
  return out;
}
export const hasMeasuredAmount = (text) =>
  new RegExp("(?<![\\w/.-])" + STEP_QUANTITY + "\\s*" + STEP_UNIT + "(?![a-z])", "i").test(text);

const UNIT_NAMES = [
  [/^(tbsp|tablespoon)/, "tbsp"],
  [/^(tsp|teaspoon)/, "tsp"],
  [/^cup/, "cup"],
  [/^(oz|ounce)/, "oz"],
  [/^(lb|pound)/, "lb"],
  [/^(kg|kilogram)/, "kg"],
  [/^(ml|milliliter)/, "ml"],
  [/^(l$|liter|litre)/, "l"],
  [/^g(ram|$)/, "g"],
];
function parseAmount(value) {
  const match = new RegExp("^\\s*(" + STEP_QUANTITY + ")\\s*([a-z]*)", "i").exec(String(value || ""));
  if (!match) return null;
  const word = match[2].toLowerCase();
  return {
    number: readQuantity(match[1]),
    unit: UNIT_NAMES.find(([pattern]) => pattern.test(word))?.[1] || stem(word),
  };
}
const sameNumber = (a, b) => Math.abs(a - b) < 1e-6;
function sameAmount(a, b) {
  if (String(a || "").trim() === String(b || "").trim()) return true;
  const x = parseAmount(a),
    y = parseAmount(b);
  return !!x && !!y && x.unit === y.unit && sameNumber(x.number, y.number);
}
const isIngredient = (row, name) => ingredientVariants(row).some((v) => normalize(v) === normalize(name));

// Where a step's text and the ingredient list disagree. Only checked for an ingredient that one
// step uses once, in the same unit; divided ingredients are expected to differ from the total.
export function amountMismatches(stepTexts, items) {
  const uses = stepTexts.map((text) => new Set(stepIngredientItems(text, items).map((item) => item.id)));
  return stepTexts.map((text, i) =>
    items.flatMap((item) => {
      if (!uses[i].has(item.id) || uses.filter((set) => set.has(item.id)).length !== 1) return [];
      const amounts = stepQuantities(text, ingredientVariants(item)),
        step = parseAmount(amounts[0]),
        list = parseAmount(item.amount);
      if (amounts.length !== 1 || !step || !list || step.unit !== list.unit) return [];
      return sameNumber(step.number, list.number)
        ? []
        : [{ name: item.name, step: amounts[0], list: item.amount }];
    }),
  );
}

// Called when a recipe's ingredient list is edited. A step that used the whole old amount gets the
// new one; a step that used part of it keeps its amount, marked with the new total to check.
export function updateStepAmounts(steps, before, after) {
  return steps.map((step) => ({
    ...step,
    items: (step.items || []).flatMap((item) => {
      const rows = before.filter((row) => isIngredient(row, item.name)),
        row = rows.find((r) => sameAmount(r.amount, item.amount)) || (rows.length === 1 ? rows[0] : null);
      if (!row) return [item];
      const now = after.find((r) => r.id === row.id);
      if (!now) return [];
      const name = now.ingredientId === row.ingredientId ? item.name : now.name;
      if (now.amount === row.amount) return [{ ...item, name }];
      if (sameAmount(row.amount, item.amount)) return [{ name, amount: now.amount }];
      return [{ ...item, name, listAmount: now.amount }];
    }),
  }));
}

// Best-effort fallback for older recipes. Prefer explicit lists for new recipes.
export function stepIngredientItems(stepText, items) {
  const text = String(stepText || "").replace(/^\s*[A-Z][A-Z &-]+:\s*/, "");
  const variants = items.map(ingredientVariants);
  const names = [...new Set(variants.flat())];
  const hits = new Set(stepIngredientNames(text, names));
  return items.flatMap((item, i) => {
    if (!variants[i].some((name) => hits.has(name))) return [];
    return [{ ...item, stepAmounts: stepQuantities(text, variants[i]) }];
  });
}

const stepKey = (text) =>
  stripEnumerator(String(text || ""))
    .replace(/\s+/g, " ")
    .trim();

// Match by text rather than index: inserting or editing a step cannot silently
// move its quantities to a different step. An explicit empty list is intentional.
export function ingredientsForStep(stepText, items, explicit = []) {
  const matches = Array.isArray(explicit)
    ? explicit.filter((step) => stepKey(step.text) === stepKey(stepText))
    : [];
  if (matches.length === 1 && Array.isArray(matches[0].items))
    return matches[0].items.map((item) => ({ ...item, explicit: true, stepAmounts: [] }));
  return stepIngredientItems(stepText, items);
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

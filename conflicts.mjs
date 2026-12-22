// Review screen for changes that could not be saved, usually because another device changed the
// same entry first. Shows both versions side by side and saves whichever one is chosen.
import {
  dateLabel,
  discardFailedOps,
  failedOps,
  ingredientName,
  persist,
  photos,
  records,
  serverRecords,
  toast,
} from "./app.js?v=112-cooking-log-recipe-layout";
import {
  conflictKeys,
  equalValue,
  escapeHTML as e,
  localDate,
  mergeVersions,
} from "./core.mjs?v=112-cooking-log-recipe-layout";
import { plainRichText } from "./rich-text.mjs?v=112-cooking-log-recipe-layout";
import { downloadBlob } from "./settings.mjs?v=112-cooking-log-recipe-layout";

const TYPE_LABELS = {
  recipe: "Recipe",
  ingredient: "Ingredient",
  ingredientTag: "Ingredient tag",
  note: "Note",
  car: "Car",
  maintenance: "Maintenance",
  reminder: "Car reminder",
  todo: "To-Do",
  todoSchedule: "Recurring To-Do",
};
const FIELD_LABELS = {
  body: "Notes",
  cookLog: "Cooking log",
  recipeIngredients: "Ingredients",
  cookingIngredients: "Cooking Mode amounts",
  ingredients: "Legacy ingredients",
  coverPhotoId: "Cover photo",
  tagIds: "Tags",
  ownedFrom: "Owned from",
  ownedTo: "Owned until",
  odometerReadings: "Odometer readings",
  homeItems: "Home items",
  homeHistory: "Home history",
  homeContacts: "Home contacts",
  packingItems: "Packing items",
  photoGuides: "Photo guides",
  scheduledDate: "Scheduled date",
  richText: "Formatting",
  vin: "VIN",
};
const fieldLabel = (key, type) =>
  key === "body" && type === "note"
    ? "Note"
    : FIELD_LABELS[key] ||
      key
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (c) => c.toUpperCase())
        .replace(/ [A-Z]/g, (c) => c.toLowerCase());

function displayValue(key, record, other) {
  const value = record?.[key];
  if (value === undefined || value === "" || value === null) return "(empty)";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return dateLabel(value);
    if (!record.richText) return value;
    return plainRichText(value.replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, "\n$&"), true).trim();
  }
  if (!Array.isArray(value)) return String(value);
  if (!value.length) return "(none)";
  if (key === "recipeIngredients")
    return value
      .map((row) => [row.amount, ingredientName(row.ingredientId), row.notes].filter(Boolean).join(" "))
      .join("\n");
  if (key === "photos") return `${value.length} photo${value.length === 1 ? "" : "s"}`;
  // Long lists show only the items that differ from the other version.
  const theirs = Array.isArray(other?.[key]) ? other[key] : [];
  const names = value
    .filter((item) => !theirs.some((x) => equalValue(x, item)))
    .map((item) =>
      typeof item === "string"
        ? item
        : item?.title ||
          item?.name ||
          item?.text ||
          [item?.date && dateLabel(item.date), item?.note].filter(Boolean).join(" · "),
    )
    .filter(Boolean);
  return `${value.length} item${value.length === 1 ? "" : "s"}${names.length ? `, different here:\n${names.join("\n")}` : ""}`;
}
// Marks the part that differs, and trims long identical text around it.
function differenceMarkup(text, other) {
  let start = 0,
    end = 0;
  const max = Math.min(text.length, other.length);
  while (start < max && text[start] === other[start]) start++;
  while (end < max - start && text.at(-1 - end) === other.at(-1 - end)) end++;
  while (start > 0 && /\S/.test(text[start - 1])) start--;
  while (end > 0 && /\S/.test(text[text.length - end])) end--;
  const before = text.slice(0, start),
    after = text.slice(text.length - end),
    changed = text.slice(start, text.length - end);
  return `${e(before.length > 80 ? "…" + before.slice(-60) : before)}${changed ? `<mark>${e(changed)}</mark>` : ""}${e(after.length > 80 ? after.slice(0, 60) + "…" : after)}`;
}

const isPhoto = (op) => op.collection === "photos";
// The newest saved copy we know of: the live list, or the one that came back with the rejection.
function savedCopy(op) {
  if (isPhoto(op)) return photos.get(op.id) || null;
  const live = serverRecords.find((r) => r.id === op.id) || null,
    seen = op.remote || null;
  return live && seen ? (String(seen.updatedAt) > String(live.updatedAt) ? seen : live) : live || seen;
}
function describe(op) {
  const remote = savedCopy(op),
    keys = isPhoto(op) || op.remove ? [] : conflictKeys(op.base, op.value, remote),
    kind = keys.length ? "conflict" : op.base && !remote && !op.remove && !isPhoto(op) ? "removed" : "failed";
  return { op, remote, keys, kind };
}
const savedAt = (record) => {
  const date = new Date(record?.updatedAt || "");
  return isNaN(date)
    ? ""
    : date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};
function option(index, value, heading, stamp, body, checked = false) {
  return `<label class="version"><span class="version-head"><input type="radio" name="choice${index}" value="${value}" ${checked ? "checked" : ""}><span><strong>${heading}</strong>${stamp ? `<small>${e(stamp)}</small>` : ""}</span></span>${body}</label>`;
}
function entryMarkup({ op, remote, keys, kind }, index) {
  const record = op.value || op.base || remote || {},
    title = remote?.title || record.title || (isPhoto(op) ? "Photo" : "Entry");
  const values = (mine, theirs) =>
    `<dl>${keys.map((key) => `<dt>${e(fieldLabel(key, record.type))}</dt><dd>${differenceMarkup(displayValue(key, mine, theirs), displayValue(key, theirs, mine))}</dd>`).join("")}</dl>`;
  const options =
    kind === "conflict"
      ? option(index, "mine", "This device", savedAt(op.value), values(op.value, remote)) +
        option(index, "theirs", "Other device", savedAt(remote), values(remote, op.value))
      : kind === "removed"
        ? option(index, "mine", "Keep it", "", "<p>Bring the entry back with your changes.</p>") +
          option(index, "theirs", "Leave it removed", "", "<p>Your changes are discarded.</p>")
        : option(index, "mine", "Try again", "", "<p>Send this change once more.</p>", true) +
          option(index, "theirs", "Discard my change", "", "<p>Keep the entry as it was last saved.</p>");
  const reason =
    kind === "conflict"
      ? "Changed on two devices"
      : kind === "removed"
        ? "Removed on another device"
        : "Could not be saved";
  return `<fieldset class="conflict"><legend>${e(title)}</legend><p class="small">${e([TYPE_LABELS[record.type], reason].filter(Boolean).join(" · "))}</p><div class="versions">${options}</div></fieldset>`;
}

// Turns the choices into writes. Exported for tests.
export function planChoices(entries, choices, allRecords, stamp) {
  const ops = [],
    discard = [];
  entries.forEach(({ op, remote, kind }, index) => {
    const mine = choices[index] === "mine";
    if (kind === "failed") return void (mine ? ops.push(op) : discard.push(op));
    if (kind === "removed")
      return void (mine
        ? ops.push({ id: op.id, value: { ...op.value, updatedAt: stamp }, base: null })
        : discard.push(op));
    const value = mergeVersions(op.base, op.value, remote, choices[index]);
    if (equalValue(value, remote)) discard.push(op);
    else ops.push({ id: op.id, value: { ...value, updatedAt: stamp }, base: remote });
  });
  // Never remove an ingredient that a recipe still uses once the choices are applied.
  const planned = new Map(ops.map((op) => [op.id, op.value]));
  const used = new Set(
    [...allRecords.filter((r) => !planned.has(r.id)), ...planned.values()]
      .filter((r) => r?.type === "recipe" && !r.deleted)
      .flatMap((r) => (r.recipeIngredients || []).map((row) => row.ingredientId)),
  );
  const orphaning = (op) => op.value?.type === "ingredient" && op.value.deleted && used.has(op.id);
  return { ops: ops.filter((op) => !orphaning(op)), discard: [...discard, ...ops.filter(orphaning)] };
}

export function openConflicts() {
  document.querySelector("#conflicts")?.remove();
  if (!failedOps.length) return;
  const entries = failedOps.map(describe),
    d = document.createElement("dialog"),
    both = entries.some((item) => item.kind === "conflict");
  d.id = "conflicts";
  d.className = "editor conflicts";
  d.setAttribute("aria-labelledby", "conflictsTitle");
  d.innerHTML = `<form><div class="modal-head"><h2 id="conflictsTitle">${both ? "Which version do you want?" : "Changes not saved"}</h2><button type="button" class="text-button" data-close aria-label="Close">×</button></div><div class="form-body">${both ? '<p class="small">Only the parts that disagree are shown. Everything else you changed is kept.</p>' : ""}${entries.map(entryMarkup).join("")}<p class="form-error" role="alert"></p></div><div class="form-actions"><button type="button" class="ghost" data-export>Export a copy</button><button class="primary" type="submit">Save</button></div></form>`;
  document.querySelector("#confirm").before(d);
  const form = d.querySelector("form"),
    submit = form.querySelector("[type=submit]"),
    choices = () => entries.map((_, i) => form.elements["choice" + i].value),
    ready = () => (submit.disabled = choices().some((value) => !value)),
    close = () => {
      if (d.open) d.close();
      d.remove();
    };
  form.onchange = ready;
  ready();
  d.querySelector("[data-close]").onclick = close;
  d.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  d.querySelector("[data-export]").onclick = () =>
    downloadBlob(
      new Blob([JSON.stringify({ app: "red-ridge-recovery", operations: failedOps }, null, 2)], {
        type: "application/json",
      }),
      "red-ridge-not-saved-" + localDate() + ".json",
    );
  form.onsubmit = async (event) => {
    event.preventDefault();
    const error = form.querySelector(".form-error");
    if (!navigator.onLine) {
      error.textContent = "Connect to the internet, then save your choice.";
      return;
    }
    submit.disabled = true;
    const { ops, discard } = planChoices(entries, choices(), records, new Date().toISOString());
    try {
      if (ops.length) await persist(ops, { waitForServer: true });
      discardFailedOps(discard);
      close();
      toast("Saved. Nothing left to review.");
    } catch (err) {
      // The entry changed again meanwhile, or the save failed: show the current state.
      close();
      openConflicts();
      const message = document.querySelector("#conflicts .form-error");
      if (message) message.textContent = "That did not save. " + err.message;
    }
  };
  d.showModal();
}

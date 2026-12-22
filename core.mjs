export const OWNER = "SRoia3s1D1gDnKvlCLlY4lBNMri1";
export const DEFAULT_CONFIG = {
  apiKey: "AIzaSyDWmZ9j59AtwlDwDs3h4Cnicpwr9GzUTIc",
  authDomain: "red-ridge-d47fa.firebaseapp.com",
  projectId: "red-ridge-d47fa",
  storageBucket: "red-ridge-d47fa.firebasestorage.app",
  messagingSenderId: "205683869190",
  appId: "1:205683869190:web:103bd8950553767dc02587",
};
export const PALETTES = {
  recipes: ["#b95443", "#bd5e46", "#ba6845", "#b57448", "#af7b4b", "#a78051"],
  notes: ["#735295", "#785792", "#7e5c90", "#83608b", "#886586"],
  cars: ["#365f90", "#3a6b99", "#3b759c", "#3f7d9e", "#46849e"],
  todos: ["#05a58c", "#00a7b5", "#168ee8", "#4f72e5", "#7659dc", "#a34bce", "#d54aa8", "#ed5d91"],
};
export const escapeHTML = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export function linkify(text) {
  const regex = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>]+)/g;
  let out = "",
    last = 0;
  for (const m of String(text || "").matchAll(regex)) {
    out += escapeHTML(text.slice(last, m.index));
    let url = m[2] || m[3];
    let suffix = "";
    if (!m[2]) {
      const trim = url.match(/[.,!?;]+$/);
      if (trim) {
        suffix = trim[0];
        url = url.slice(0, -suffix.length);
      }
    }
    out += `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(m[1] || url)}</a>${suffix}`;
    last = m.index + m[0].length;
  }
  return out + escapeHTML(String(text || "").slice(last));
}
const types = [
  "recipe",
  "ingredient",
  "ingredientTag",
  "note",
  "car",
  "maintenance",
  "reminder",
  "todo",
  "todoSchedule",
];
const noteHubIds = {
  homeManual: "note_hub_home_manual",
  packing: "note_hub_packing",
  photography: "note_hub_photography",
};
const validCloudinaryPhoto = (photo) =>
  typeof photo === "string" ||
  (!!photo &&
    typeof photo.id === "string" &&
    /^[-\w]{1,100}$/.test(photo.id) &&
    typeof photo.url === "string" &&
    /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//.test(photo.url) &&
    typeof photo.publicId === "string" &&
    photo.publicId.length <= 500);
function validHubRecord(r) {
  if (!r.noteKind) return true;
  if (!noteHubIds[r.noteKind] || r.id !== noteHubIds[r.noteKind]) return false;
  const arrays =
    r.noteKind === "homeManual"
      ? ["homeItems", "homeHistory", "homeContacts"]
      : r.noteKind === "packing"
        ? Array.isArray(r.packingItems)
          ? ["packingItems"]
          : Array.isArray(r.packingTemplate)
            ? ["packingTemplate"]
            : ["packingPacks", "packingTrips"]
        : ["photoGuides"];
  if (arrays.some((key) => !Array.isArray(r[key]) || r[key].length > 1000)) return false;
  const nested = [...(r.homeItems || []), ...(r.photoGuides || [])];
  return nested.every(
    (item) =>
      item &&
      typeof item.id === "string" &&
      /^[-\w]{1,100}$/.test(item.id) &&
      typeof item.title === "string" &&
      item.title.length <= 1000 &&
      (!item.photos ||
        (Array.isArray(item.photos) && item.photos.length <= 100 && item.photos.every(validCloudinaryPhoto))),
  );
}
export function validateBackup(data) {
  if (
    !["red-ridge", "daily"].includes(data?.app) ||
    data.version !== 1 ||
    !Array.isArray(data.records) ||
    !Array.isArray(data.photos)
  )
    throw Error("Choose a Red Ridge backup (.json).");
  if (data.records.length > 20000 || data.photos.length > 2000) throw Error("This backup is too large.");
  const ids = new Set();
  for (const r of data.records) {
    if (
      !r ||
      typeof r.id !== "string" ||
      !/^[-\w]{1,100}$/.test(r.id) ||
      ids.has(r.id) ||
      !types.includes(r.type)
    )
      throw Error("Invalid or duplicate entry in backup.");
    ids.add(r.id);
    validateRecordLimits(r);
    if (r.type === "todoSchedule" && !validSchedule(r)) throw Error("Invalid recurring reminder.");
    if (
      r.type === "recipe" &&
      r.recipeIngredients &&
      (!Array.isArray(r.recipeIngredients) ||
        r.recipeIngredients.length > 200 ||
        r.recipeIngredients.some(
          (item) =>
            !item ||
            typeof item.id !== "string" ||
            !/^[-\w]{1,100}$/.test(item.id) ||
            typeof item.ingredientId !== "string" ||
            !/^[-\w]{1,100}$/.test(item.ingredientId) ||
            typeof item.amount !== "string" ||
            item.amount.length > 100 ||
            typeof item.notes !== "string" ||
            item.notes.length > 300,
        ))
    )
      throw Error("Invalid recipe ingredients.");
    if (
      r.type === "ingredient" &&
      ((r.tagIds && !Array.isArray(r.tagIds)) ||
        (r.aliases && !Array.isArray(r.aliases)) ||
        r.tagIds?.some((id) => typeof id !== "string" || !/^[-\w]{1,100}$/.test(id)) ||
        r.aliases?.some((alias) => typeof alias !== "string" || alias.length > 200) ||
        (typeof r.hidden !== "undefined" && typeof r.hidden !== "boolean") ||
        (typeof r.substitutes !== "undefined" && typeof r.substitutes !== "string"))
    )
      throw Error("Invalid ingredient.");
    if (
      r.scheduleId &&
      (r.type !== "todo" ||
        typeof r.scheduleId !== "string" ||
        !/^[-\w]{1,70}$/.test(r.scheduleId) ||
        !validTodoDate(r.scheduledDate) ||
        r.id !== `repeat_${r.scheduleId}_${r.scheduledDate}`)
    )
      throw Error("Invalid recurring To-Do.");
    if (
      JSON.stringify(r).length > (r.type === "note" && r.noteKind ? 900000 : 100000) ||
      typeof r.title !== "string" ||
      (r.type === "note" && !validHubRecord(r))
    )
      throw Error("Invalid entry content.");
    if (r.photos && !Array.isArray(r.photos)) throw Error("Invalid photos.");
    for (const photo of photoContainers(r).flatMap((x) => x.photos)) {
      if (typeof photo === "string") continue;
      if (!validCloudinaryPhoto(photo)) throw Error("Invalid Cloudinary photo reference.");
    }
  }
  const pids = new Set();
  for (const p of data.photos) {
    if (
      !p ||
      !/^[-\w]{1,100}$/.test(p.id) ||
      pids.has(p.id) ||
      typeof p.data !== "string" ||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.data) ||
      p.data.length > 600000
    )
      throw Error("Invalid legacy photo in backup.");
    pids.add(p.id);
  }
  // Ids are unique by now, so one lookup table keeps the reference checks linear.
  const typeById = new Map(data.records.map((r) => [r.id, r.type])),
    is = (id, type) => typeById.get(id) === type;
  for (const r of data.records) {
    if (r.deleted) continue;
    if (r.scheduleId && !is(r.scheduleId, "todoSchedule"))
      throw Error("A recurring reminder is missing from this backup.");
    if (legacyPhotoIds(r).some((photo) => !pids.has(photo)))
      throw Error("A legacy photo is missing from this backup.");
    if (["maintenance", "reminder"].includes(r.type) && !is(r.carId, "car"))
      throw Error("A vehicle is missing from this backup.");
    if (r.type === "recipe" && r.recipeIngredients?.some((item) => !is(item.ingredientId, "ingredient")))
      throw Error("A recipe ingredient is missing from this backup.");
    if (r.type === "ingredient" && r.tagIds?.some((tagId) => !is(tagId, "ingredientTag")))
      throw Error("An ingredient tag is missing from this backup.");
  }
  return data;
}
export function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Move only the first HTTP(S) link into a card action; keep stored text untouched.
export function firstTodoLink(value) {
  const text = String(value || "");
  const match = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>]+)/.exec(text);
  if (!match) return { text, url: "" };
  let url = match[2] || match[3],
    tail = "";
  if (!match[2]) {
    while (/[.,!?;:]$/.test(url)) {
      tail = url.slice(-1) + tail;
      url = url.slice(0, -1);
    }
    for (const [open, close] of [
      ["(", ")"],
      ["[", "]"],
      ["{", "}"],
    ])
      while (url.endsWith(close) && url.split(close).length > url.split(open).length) {
        tail = close + tail;
        url = url.slice(0, -1);
      }
  }
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return { text, url: "" };
  } catch {
    return { text, url: "" };
  }
  return {
    text: (
      text.slice(0, match.index) +
      (match[1] || "") +
      tail +
      text.slice(match.index + match[0].length)
    ).trim(),
    url,
  };
}
export function validTodoDate(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T12:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === value;
}
export function shiftDate(value, days) {
  const d = new Date(value + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function monthlyDate(start, months) {
  const [year, month, day] = start.split("-").map(Number),
    total = year * 12 + month - 1 + months,
    y = Math.floor(total / 12),
    m = total % 12;
  if (y > 2099) return null;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}
export function validSchedule(r) {
  return (
    r?.type === "todoSchedule" &&
    typeof r.id === "string" &&
    /^[-\w]{1,70}$/.test(r.id) &&
    typeof r.title === "string" &&
    r.title.trim().length > 0 &&
    r.title.length <= 300 &&
    validTodoDate(r.startDate) &&
    Number.isInteger(r.intervalMonths) &&
    r.intervalMonths >= 1 &&
    r.intervalMonths <= 12 &&
    (!r.cancelledOn || validTodoDate(r.cancelledOn))
  );
}
// Schedules deterministically provide due occurrences on every device, including
// offline. Saved edits/completions/deletion tombstones override those defaults.
// There are no background writes that could overwrite an existing occurrence.
export function recurringTodos(records, asOf = localDate()) {
  const existing = new Set(records.map((r) => r.id)),
    result = [];
  for (const schedule of records) {
    if (!validSchedule(schedule) || schedule.deleted) continue;
    const cutoff = shiftDate(
      schedule.cancelledOn && schedule.cancelledOn < asOf ? schedule.cancelledOn : asOf,
      7,
    );
    for (let index = 0; index < 1200; index++) {
      const date = monthlyDate(schedule.startDate, index * schedule.intervalMonths);
      if (!date || date > cutoff) break;
      const id = `repeat_${schedule.id}_${date}`;
      if (existing.has(id)) continue;
      const stamp = shiftDate(date, -7) + "T12:00:00.000Z";
      result.push({
        id,
        type: "todo",
        title: schedule.title,
        date,
        done: false,
        scheduleId: schedule.id,
        scheduledDate: date,
        sourceHubId: schedule.sourceHubId || "",
        sourceItemId: schedule.sourceItemId || "",
        sourceLabel: schedule.sourceLabel || "",
        createdAt: stamp,
        updatedAt: stamp,
        order: (Number(schedule.order) || 0) + index / 10000,
      });
    }
  }
  return result;
}

export function equalValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b))
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && equalValue(a[k], b[k]))
  );
}
// A save rejected because another device got there first. The saved copy travels with the
// error so the person can compare both versions (see conflicts.mjs).
function conflictError(message, remote) {
  return Object.assign(Error(message), { conflict: true, remote: remote || null });
}
export function reconcileRecord(base, next, remote) {
  if (!base) {
    if (!remote || equalValue(next, remote)) return next;
    throw conflictError("This entry already exists on another device.", remote);
  }
  if (!remote) throw conflictError("This entry was removed on another device.", null);
  const result = { ...remote };
  for (const key of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (equalValue(base[key], next[key])) continue;
    if (key === "updatedAt") {
      result[key] = String(remote[key] || "") > String(next[key] || "") ? remote[key] : next[key];
      continue;
    }
    if (!equalValue(remote[key], base[key]) && !equalValue(remote[key], next[key]))
      throw conflictError("Another device changed this entry too.", remote);
    if (Object.hasOwn(next, key)) result[key] = next[key];
    else delete result[key];
  }
  return result;
}
// Fields that both this device (base -> next) and another device (base -> remote) changed.
export function conflictKeys(base, next, remote) {
  if (!next || !remote) return [];
  const from = base || {};
  return [...new Set([...Object.keys(from), ...Object.keys(next)])].filter(
    (key) =>
      !["createdAt", "updatedAt"].includes(key) &&
      !equalValue(from[key], next[key]) &&
      !equalValue(remote[key], from[key]) &&
      !equalValue(remote[key], next[key]),
  );
}
// The saved copy plus this device's changes. For fields changed on both sides, `keep` decides:
// "mine" uses this device's value, "theirs" the saved one. Other changes are kept either way.
export function mergeVersions(base, next, remote, keep) {
  if (!remote) return next;
  const from = base || {},
    conflicts = new Set(conflictKeys(base, next, remote)),
    result = { ...remote };
  // Text and its formatting flag travel together, so plain text is never read as formatted text.
  const text = ["body", "method", "ingredients"];
  if (!!next.richText !== !!remote.richText && text.some((key) => conflicts.has(key))) {
    if (keep !== "mine") for (const key of [...text, "richText"]) conflicts.add(key);
    else for (const key of text) if (Object.hasOwn(next, key)) result[key] = next[key];
  }
  for (const key of new Set([...Object.keys(from), ...Object.keys(next)])) {
    if (["createdAt", "updatedAt"].includes(key) || equalValue(from[key], next[key])) continue;
    if (conflicts.has(key) && keep !== "mine") continue;
    if (Object.hasOwn(next, key)) result[key] = next[key];
    else delete result[key];
  }
  return result;
}
export function splitOperations(ops, maxCount = 200, maxBytes = 4000000) {
  const chunks = [];
  let chunk = [],
    size = 0;
  for (const op of ops) {
    const n = JSON.stringify(op.value || {}).length * 3 + 512;
    if (n > maxBytes) throw Error("An entry exceeds the supported write size.");
    if (chunk.length && (chunk.length >= maxCount || size + n > maxBytes)) {
      chunks.push(chunk);
      chunk = [];
      size = 0;
    }
    chunk.push(op);
    size += n;
  }
  if (chunk.length) chunks.push(chunk);
  return chunks;
}
export function photoContainers(record) {
  return [record, ...(record.homeItems || []), ...(record.photoGuides || [])].filter((x) =>
    Array.isArray(x?.photos),
  );
}
export function legacyPhotoIds(record) {
  return photoContainers(record).flatMap((x) => x.photos.filter((p) => typeof p === "string"));
}
export function stablePackingId(noteId, index) {
  return "packing_" + noteId + "_" + index;
}
export function completeReminderRecords(reminder, stamp, date) {
  const id = "maintenance_" + reminder.id;
  return [
    {
      id,
      value: {
        ...reminder,
        id,
        type: "maintenance",
        date,
        scheduledDate: reminder.scheduledDate || reminder.date || "",
        completedDate: date,
        done: true,
        completedAt: stamp,
        updatedAt: stamp,
        sourceReminderId: reminder.id,
      },
    },
    {
      id: reminder.id,
      value: { ...reminder, done: true, deleted: true, deletedAt: stamp, updatedAt: stamp },
    },
  ];
}
// Longest text each field may hold; firestore.rules enforces the same numbers.
export const FIELD_LIMITS = {
  title: 300,
  body: 20000,
  ingredients: 20000,
  method: 20000,
  substitutes: 10000,
  category: 100,
  year: 10,
  make: 100,
  model: 200,
  owner: 200,
  status: 20,
  odometer: 30,
  unit: 10,
  vin: 100,
  mileage: 30,
  cost: 30,
  provider: 200,
  carId: 128,
  scheduleId: 128,
  coverPhotoId: 500,
  date: 10,
  ownedFrom: 10,
  ownedTo: 10,
  startDate: 10,
  scheduledDate: 10,
  cancelledOn: 10,
  createdAt: 40,
  updatedAt: 40,
};
export function validateRecordLimits(r) {
  if (
    typeof r.title !== "string" ||
    !r.title.trim() ||
    typeof r.createdAt !== "string" ||
    typeof r.updatedAt !== "string" ||
    Object.keys(r).length > 40
  )
    throw Error("Invalid entry: " + (r.title || r.id));
  for (const [key, max] of Object.entries(FIELD_LIMITS)) {
    if (!(key in r)) continue;
    if (typeof r[key] !== "string") throw Error("Invalid " + key + " in " + r.title);
    if (r[key].length > max)
      throw Error(
        `${key[0].toUpperCase() + key.slice(1)} is too long: ${r[key].length.toLocaleString("en-US")} characters, and the limit is ${max.toLocaleString("en-US")}.`,
      );
  }
  for (const [key, max] of Object.entries({
    photos: 100,
    recipeIngredients: 200,
    aliases: 100,
    tagIds: 100,
    cookLog: 1000,
  }))
    if (key in r && (!Array.isArray(r[key]) || r[key].length > max))
      throw Error("Too many or invalid " + key + " in " + r.title);
  for (const key of ["deleted", "richText", "pinned", "hidden", "done"])
    if (key in r && typeof r[key] !== "boolean") throw Error("Invalid " + key + " in " + r.title);
  for (const [key, min, max] of [
    ["order", -1000000, 1000000],
    ["intervalMonths", 1, 12],
  ])
    if (key in r && (!Number.isFinite(r[key]) || r[key] < min || r[key] > max))
      throw Error("Invalid " + key + " in " + r.title);
  return r;
}

// Cooking log: each time a recipe was made, newest first. An entry's photo is stored with the
// recipe's other photos and linked by id, so galleries and backups need no special handling.
export const cookLog = (recipe) =>
  (Array.isArray(recipe?.cookLog) ? recipe.cookLog : [])
    .filter((entry) => entry && typeof entry.date === "string")
    .sort((a, b) => b.date.localeCompare(a.date));
// The latest logged date, or the recipe's own date until something is logged.
export const lastMade = (recipe) => cookLog(recipe)[0]?.date || recipe?.date || "";
export function sinceLabel(date, today = localDate()) {
  const days = Math.round((Date.parse(today) - Date.parse(date)) / 86400000);
  if (!Number.isFinite(days) || days < 0) return "";
  if (days < 2) return days ? "yesterday" : "today";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 730) return `${Math.floor(days / 30.44)} months ago`;
  return `${Math.floor(days / 365.25)} years ago`;
}

const fractionChars = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
  "⅕": 0.2,
  "⅖": 0.4,
  "⅗": 0.6,
  "⅘": 0.8,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
};
const quantityPattern = String.raw`(?:\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?\s*[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]|[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]|\d+(?:\.\d+)?|\.\d+)`;
export function readQuantity(s) {
  s = s.trim();
  const ch = s.at(-1);
  if (ch in fractionChars) return (Number(s.slice(0, -1).trim()) || 0) + fractionChars[ch];
  if (s.includes("/")) {
    const m = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(s);
    return m && Number(m[3]) ? Number(m[1] || 0) + Number(m[2]) / Number(m[3]) : NaN;
  }
  return Number(s);
}
function formatQuantity(n) {
  const whole = Math.floor(n + 1e-9),
    rest = n - whole;
  for (const den of [2, 3, 4, 8, 5, 6, 16]) {
    const top = Math.round(rest * den);
    if (top > 0 && top < den && Math.abs(rest - top / den) < 1e-7)
      return (whole ? whole + " " : "") + top + "/" + den;
  }
  // Not an exact fraction (scaling 9 servings to 10, say): round to a kitchen-friendly amount,
  // whole numbers for big quantities and halves, quarters, thirds or eighths below 10.
  if (n >= 20) return String(Math.round(n));
  for (const den of n >= 10 ? [1, 2] : [1, 2, 4, 3, 8]) {
    const near = Math.round(n * den) / den,
      err = Math.abs(n - near);
    if (near > 0 && (err / n <= 0.03 || err <= 1 / 32)) {
      const whole = Math.floor(near + 1e-9),
        top = Math.round((near - whole) * den);
      if (!top) return String(whole);
      const g = (x, y) => (y ? g(y, x % y) : x),
        d = g(top, den);
      return (whole ? whole + " " : "") + top / d + "/" + den / d;
    }
  }
  return String(Math.round(n * 100) / 100);
}
export function scaleIngredientAmount(value, factor) {
  const original = String(value ?? "");
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return original;
  const re = new RegExp(
      "^(\\s*)(" + quantityPattern + ")(?:([ \\t]*(?:[-–—]|to)[ \\t]*)(" + quantityPattern + "))?(.*)$",
      "i",
    ),
    m = re.exec(original);
  if (!m || /^\s*\//.test(m[5]) || /^\s*\d/.test(m[5])) return original;
  const a = readQuantity(m[2]),
    b = m[4] ? readQuantity(m[4]) : null;
  if (!Number.isFinite(a) || (b !== null && !Number.isFinite(b))) return original;
  return m[1] + formatQuantity(a * factor) + (b !== null ? m[3] + formatQuantity(b * factor) : "") + m[5];
}
export function odometerHistory(car, logs = []) {
  const unit = car.unit === "km" ? "km" : "mi",
    convert = (n, u) => (u && u !== unit ? (unit === "km" ? n * 1.609344 : n / 1.609344) : n);
  const rows = [
    ...(Array.isArray(car.odometerReadings) ? car.odometerReadings : []).map((r) => ({
      ...r,
      source: "manual",
    })),
    ...logs
      .filter(
        (r) =>
          r.type === "maintenance" &&
          !r.deleted &&
          r.carId === car.id &&
          r.mileage !== "" &&
          r.mileage != null,
      )
      .map((r) => ({
        id: r.id,
        date: r.date,
        value: r.mileage,
        unit: r.mileageUnit || unit,
        source: "maintenance",
        title: r.title,
      })),
  ];
  return rows
    .filter(
      (r) =>
        typeof r.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
        Number.isFinite(Date.parse(r.date)) &&
        String(r.value ?? "").trim() &&
        Number.isFinite(Number(r.value)) &&
        Number(r.value) >= 0,
    )
    .map((r) => ({ ...r, normalized: convert(Number(r.value), r.unit), unit: r.unit || unit }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.normalized - b.normalized ||
        String(a.id).localeCompare(String(b.id)),
    );
}
export function snoozedTodoDate(choice, today = localDate()) {
  if (choice === "tomorrow") return shiftDate(today, 1);
  if (choice === "week") return shiftDate(today, 7);
  if (validTodoDate(choice) && choice > today) return choice;
  throw Error("Choose a future date.");
}

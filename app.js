import { createNoteClipper } from "./note-clipper.mjs?v=112-cooking-log-recipe-layout";
import {
  cookLog,
  lastMade,
  sinceLabel,
  DEFAULT_CONFIG,
  FIELD_LIMITS,
  PALETTES,
  escapeHTML as e,
  linkify,
  validateBackup,
  localDate,
  firstTodoLink,
  recurringTodos,
  monthlyDate,
  equalValue,
  splitOperations,
  photoContainers,
  legacyPhotoIds,
  stablePackingId,
  completeReminderRecords,
  validateRecordLimits,
  scaleIngredientAmount,
  odometerHistory,
  snoozedTodoDate,
  shiftDate,
} from "./core.mjs?v=112-cooking-log-recipe-layout";
import { createRecipeInbox, validatePhotoUrl } from "./recipe-inbox.mjs?v=112-cooking-log-recipe-layout";
import {
  carCover,
  carGallery,
  carHero,
  carOwnership,
  editOdometer,
  maintenanceHistoryLabel,
  odometerMarkup,
} from "./cars.mjs?v=112-cooking-log-recipe-layout";
import { noteCardColor, recipeCardColor } from "./colors.mjs?v=112-cooking-log-recipe-layout";
import { NAV_ICONS, icon, navIcon, pinIcon } from "./icons.mjs?v=112-cooking-log-recipe-layout";
import {
  packingItems,
  bindNoteHubActions,
  hubArray,
  hubState,
  hubViewState,
  openNoteCreator,
  renderNoteHub,
} from "./note-hubs.mjs?v=112-cooking-log-recipe-layout";
import { cookLogMarkup, openCookLog } from "./cook-log.mjs?v=112-cooking-log-recipe-layout";
import { openConflicts } from "./conflicts.mjs?v=112-cooking-log-recipe-layout";
import { updateStepAmounts } from "./cooking-steps.mjs?v=112-cooking-log-recipe-layout";
import { openCookingMode, recipeSteps } from "./cooking-mode.mjs?v=112-cooking-log-recipe-layout";
import { showPhoto } from "./photo-viewer.mjs?v=112-cooking-log-recipe-layout";
import { shareRecipeCard } from "./recipe-share.mjs?v=112-cooking-log-recipe-layout";
import {
  firstLine,
  bindRichEditors,
  linkifyRichHTML,
  plainRichText,
  sanitizeRichHTML,
} from "./rich-text.mjs?v=112-cooking-log-recipe-layout";
import { renderSettings } from "./settings.mjs?v=112-cooking-log-recipe-layout";
import {
  bindTodoPullClear,
  cancelSchedule,
  completeCarReminder,
  formatTodoDateInput,
  parseTodoDate,
  removeTodo,
  renderTodos,
  setTodoDone,
  shortTodoDate,
  updateTodoBadge,
} from "./todos.mjs?v=112-cooking-log-recipe-layout";
const APP_BUILD = "112-cooking-log-recipe-layout";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
function settleCachedPhotos(root) {
  requestAnimationFrame(() =>
    root.querySelectorAll("img").forEach((image) => {
      if (image.complete && image.naturalWidth && !image.classList.contains("photo-load-settled"))
        settlePhotoLoad({ target: image, type: "load" });
    }),
  );
}
function photoErrorAction(image) {
  const parent = image.parentElement;
  if (!parent || parent.querySelector(":scope > .photo-error-retry")) return;
  parent.classList.add("photo-error-host");
  const retry = document.createElement("span");
  retry.className = "photo-error-retry";
  retry.tabIndex = 0;
  retry.setAttribute("role", "button");
  retry.textContent = "Photo failed · Retry";
  const reload = (event) => {
    event.preventDefault();
    event.stopPropagation();
    retry.remove();
    image.classList.remove("photo-load-settled", "photo-load-error");
    const source = image.currentSrc || image.src;
    image.removeAttribute("src");
    requestAnimationFrame(() => {
      image.src = source;
    });
  };
  retry.addEventListener("click", reload);
  retry.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      reload(event);
    }
  });
  parent.append(retry);
}
function settlePhotoLoad(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  if (
    event instanceof Event &&
    event.type === "load" &&
    !image.classList.contains("photo-load-settled") &&
    !reducedMotion() &&
    !inViewTransition()
  )
    image.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  image.classList.add("photo-load-settled");
  image.classList.toggle("photo-load-error", event.type === "error");
  if (event.type === "error") photoErrorAction(image);
  else {
    image.parentElement?.querySelector(":scope > .photo-error-retry")?.remove();
    image.parentElement?.classList.remove("photo-error-host");
  }
}
for (const eventName of ["load", "error"]) document.addEventListener(eventName, settlePhotoLoad, true);
queueMicrotask(() =>
  document.querySelectorAll("img").forEach((image) => {
    if (image.complete) settlePhotoLoad({ target: image, type: image.naturalWidth ? "load" : "error" });
  }),
);
// Nav-bar tabs use their own filled/outline SVG pair, shown or hidden purely by CSS off
// the button's existing .active class, so switching tabs never needs to touch this markup.
NAV_ICONS.tools = {
  viewBox: "0 0 24 24",
  outline:
    '<path d="M14 4h6v6m0-6-6 6m-4 10H4v-6m0 6 6-6M4 9V6a2 2 0 0 1 2-2h3m6 16h3a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  filled:
    '<path d="M14 3h7v7h-2V6.4l-5 5L12.6 10l5-5H14V3ZM3 14h2v3.6l5-5 1.4 1.4-5 5H10v2H3v-7ZM3 9V6a3 3 0 0 1 3-3h3v2H6a1 1 0 0 0-1 1v3H3Zm16 6h2v3a3 3 0 0 1-3 3h-3v-2h3a1 1 0 0 0 1-1v-3Z"/>',
};
const titles = {
  recipes: "Food",
  notes: "Notes",
  cars: "Cars",
  todos: "To-Dos",
  tools: "Tools",
  settings: "Settings",
};
const RECIPE_CATEGORIES = ["Meals", "Baked Goods", "Desserts", "Sides", "Sauces"];
const recipeCategory = (recipe) => (RECIPE_CATEGORIES.includes(recipe?.category) ? recipe.category : "Meals");
const noteCategory = (note) => String(note?.category || "General").trim() || "General";
const noteUpdatedAt = (note) => String(note?.updatedAt || note?.createdAt || note?.date || "");
const noteUpdatedLabel = (note) => {
  const stamp = noteUpdatedAt(note),
    date = /^\d{4}-\d{2}-\d{2}/.exec(stamp)?.[0];
  return date ? `Last updated ${dateLabel(date)}` : "Last updated date unavailable";
};
// What a note's list row shows under its title: the first line, or progress for reference notes.
const noteSummaries = new WeakMap();
function noteSummary(note) {
  if (noteSummaries.has(note)) return noteSummaries.get(note);
  const count = (key, one, many = one + "s") => {
    const n = Array.isArray(note[key]) ? note[key].length : 0;
    return `${n} ${n === 1 ? one : many}`;
  };
  let text = "";
  const kind = noteKind(note);
  if (kind === "packing") {
    const items = packingItems(note);
    text = items.length
      ? `${items.filter((item) => item.done).length} of ${items.length} packed`
      : "Nothing on the list yet";
  } else if (kind === "homeManual")
    text = `${count("homeItems", "item")}, ${count("homeHistory", "maintenance record")}`;
  else if (kind === "photography") text = count("photoGuides", "guide");
  else text = firstLine(note.body, note.richText);
  noteSummaries.set(note, text);
  return text;
}
const NOTE_HUBS = {
  homeManual: {
    id: "note_hub_home_manual",
    title: "Home Owner's Manual",
    category: "Home",
    description: "Rooms, appliances, systems, contacts, warranties, and maintenance.",
  },
  packing: {
    id: "note_hub_packing",
    title: "Packing List",
    category: "Travel",
    description: "One packing list you can check off and reset between trips.",
  },
  photography: {
    id: "note_hub_photography",
    title: "Photography Reference",
    category: "Photography",
    description: "Camera setups, quick settings, field notes, and example photos.",
  },
};
const NOTE_HUB_KINDS = new Set(Object.keys(NOTE_HUBS));
const noteKind = (note) => (NOTE_HUB_KINDS.has(note?.noteKind) ? note.noteKind : "standard");
const noteHubDefinition = (note) => NOTE_HUBS[noteKind(note)] || null;
const isNoteHub = (note) => note?.type === "note" && noteKind(note) !== "standard";
const noteTypeLabel = (note) =>
  noteKind(note) === "standard"
    ? "Note"
    : { homeManual: "Home Owner's Manual", packing: "Packing Lists", photography: "Photography Reference" }[
        noteKind(note)
      ];
function flattenHubText(value, output = []) {
  if (typeof value === "string") output.push(plainRichText(value, /<[a-z][\s\S]*>/i.test(value)));
  else if (Array.isArray(value)) value.forEach((item) => flattenHubText(item, output));
  else if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value))
      if (!["photos", "publicId", "url"].includes(key)) flattenHubText(item, output);
  return output;
}
function noteSearchText(note) {
  return isNoteHub(note)
    ? [note.title, note.category, noteTypeLabel(note), ...flattenHubText(note)].join("\n")
    : [note.title, plainRichText(note.body, note.richText)].join("\n");
}
function missingNoteHubs() {
  return Object.entries(NOTE_HUBS).filter(
    ([kind, definition]) =>
      !records.some(
        (record) =>
          record.id === definition.id &&
          record.type === "note" &&
          !record.deleted &&
          noteKind(record) === kind,
      ),
  );
}
function noteCategories() {
  const categories = new Map();
  for (const note of listType("note")) {
    const category = noteCategory(note),
      key = category.toLocaleLowerCase();
    if (!categories.has(key)) categories.set(key, category);
  }
  return [...categories.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
const categoryFilter = (type, value) => `${type}:${encodeURIComponent(value)}`;
const filteredCategory = (value) => {
  try {
    return decodeURIComponent(value.slice(value.indexOf(":") + 1));
  } catch {
    return "";
  }
};
const UPLOAD_SIGNER = "https://red-ridge-upload-signer.allenkevinc.workers.dev/sign";
let clipperAuthResolved = false;
let tab = "recipes",
  foodView = "recipes",
  filter = "all",
  query = "",
  selected = null,
  user = null,
  records = [],
  photos = new Map(),
  cloud = null,
  cloudPromise = null,
  loaded = false,
  photoLoaded = false,
  toastTimer,
  pending = 0,
  failedOps = [],
  lastSyncError = "",
  installPrompt = null,
  listMarkup = "",
  searchTimer = 0,
  photoWatch = false;
let mediaToolsPromise = null;
let renderFrame = 0,
  renderFlags = { list: false, detail: false, status: false };
const HISTORY_KEY = "red-ridge-view",
  HISTORY_TABS = new Set(Object.keys(titles)),
  HISTORY_FOOD_VIEWS = new Set(["recipes", "ingredients"]);
let currentViewState = null,
  restoringView = false;
const listScrollPositions = new Map();
const scrollKey = (v) => JSON.stringify([v?.tab, v?.foodView, v?.filter, v?.query]);
function rememberListScroll(v) {
  if (v && !v.selected && !["tools", "settings"].includes(v.tab))
    listScrollPositions.set(scrollKey(v), { page: window.scrollY, list: $("#list").scrollTop });
}
let scrollRestoreToken = 0;
function restoreListScroll() {
  if (selected || !loaded) return;
  const v = viewState(),
    position = listScrollPositions.get(scrollKey(v)) || { page: 0, list: 0 },
    token = ++scrollRestoreToken;
  requestAnimationFrame(() => {
    if (token !== scrollRestoreToken || selected || scrollKey(viewState()) !== scrollKey(v)) return;
    $("#list").scrollTop = position.list;
    window.scrollTo({ top: position.page, behavior: "instant" });
  });
}
function viewState() {
  return { [HISTORY_KEY]: true, tab, foodView, filter, query, selected };
}
function sameView(a, b) {
  return (
    !!a &&
    !!b &&
    a[HISTORY_KEY] &&
    b[HISTORY_KEY] &&
    a.tab === b.tab &&
    a.foodView === b.foodView &&
    a.filter === b.filter &&
    a.query === b.query &&
    a.selected === b.selected
  );
}
function restoreView(state) {
  if (!state?.[HISTORY_KEY]) return false;
  tab = HISTORY_TABS.has(state.tab) ? state.tab : "recipes";
  foodView = HISTORY_FOOD_VIEWS.has(state.foodView) ? state.foodView : "recipes";
  filter = typeof state.filter === "string" ? state.filter : "all";
  query = typeof state.query === "string" ? state.query : "";
  selected = typeof state.selected === "string" ? state.selected : null;
  return true;
}
function writeViewHistory(replace = false) {
  if (restoringView) return;
  const next = viewState();
  if (sameView(currentViewState, next)) return;
  rememberListScroll(currentViewState);
  history[replace ? "replaceState" : "pushState"](next, "");
  currentViewState = next;
}
function dismissTopDialog() {
  const dialog = $$("dialog[open]").at(-1);
  if (!dialog) return false;
  const close = dialog.querySelector("#no,[data-close],#closeCloudinary,#closePhoto");
  if (close) close.click();
  else dialog.close();
  return true;
}
function appBack() {
  history.back();
}
function initializeViewHistory() {
  const initial = history.state?.[HISTORY_KEY] ? history.state : viewState();
  restoreView(initial);
  currentViewState = viewState();
  history.replaceState(currentViewState, "");
  history.pushState(currentViewState, "");
}
window.addEventListener("popstate", (event) => {
  const leaving = currentViewState;
  rememberListScroll(leaving);
  if (dismissTopDialog()) {
    history.pushState(leaving || viewState(), "");
    currentViewState = leaving || viewState();
    return;
  }
  if (!event.state?.[HISTORY_KEY]) return;
  if (sameView(leaving, event.state)) {
    history.back();
    return;
  }
  const from = leaving?.selected,
    fromTab = leaving?.tab,
    fromFood = leaving?.foodView;
  restoreView(event.state);
  currentViewState = viewState();
  const update = () => {
      restoringView = true;
      render();
      restoringView = false;
    },
    direction =
      fromTab && (fromTab !== tab || fromFood !== foodView)
        ? tabDirection(fromTab, tab, fromFood, foodView)
        : from && !selected
          ? "back"
          : !from && selected
            ? "forward"
            : "";
  if (direction) withViewTransition(direction, update);
  else update();
});
let trusted = (localStorage.getItem("red-ridge-trusted") ?? localStorage.getItem("daily-trusted")) === "true";
const dateLabel = (s) => {
  if (!s) return "";
  const d = new Date(s + "T12:00:00");
  return isNaN(d) ? s : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};
// Lookup tables are rebuilt lazily when records change (replaced or passed through applyOps) or the day rolls over.
let recordIndex = null;
const markRecordsChanged = () => {
  recordIndex = null;
};
function recordTables() {
  const date = localDate();
  if (recordIndex?.source === records && recordIndex.date === date) return recordIndex;
  const byId = new Map(),
    byType = new Map();
  for (const r of records) {
    if (!byId.has(r.id)) byId.set(r.id, r);
    if (r.deleted) continue;
    if (!byType.has(r.type)) byType.set(r.type, []);
    byType.get(r.type).push(r);
  }
  const recurring = recurringTodos(records, date);
  return (recordIndex = {
    source: records,
    date,
    byId,
    byType,
    recurring,
    recurringById: new Map(recurring.map((r) => [r.id, r])),
  });
}
const get = (id) => {
  const tables = recordTables();
  return tables.byId.get(id) || tables.recurringById.get(id);
};
const listType = (t) => {
  const tables = recordTables(),
    saved = tables.byType.get(t) || [];
  return t === "todo" ? saved.concat(tables.recurring) : saved.slice();
};
const alpha = (a, b) =>
  String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
const ingredients = () => listType("ingredient").sort(alpha),
  ingredientTags = () => listType("ingredientTag").sort(alpha);
const ingredientName = (id) => get(id)?.title || "Missing ingredient";
const ingredientTagNames = (item) =>
  (item.tagIds || [])
    .map((id) => get(id)?.title)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
const recipesUsing = (id) =>
  listType("recipe")
    .filter((recipe) => recipe.recipeIngredients?.some((item) => item.ingredientId === id))
    .sort(alpha);
const readable = (r) => r;
const title = (r) => r.title;
const byDate = (a, b) => String(b.date || b.updatedAt).localeCompare(String(a.date || a.updatedAt));
const carOwnershipDate = (car) => car.ownedFrom || car.ownedTo || car.createdAt || car.updatedAt || "";
const undoActions = [];
let undoRunning = false;
function updateUndoControl() {
  const b = $("#undoRecent");
  if (b) b.hidden = !undoActions.length;
}
async function runUndo() {
  if (undoRunning || !undoActions.length) return;
  undoRunning = true;
  const item = undoActions.at(-1);
  try {
    await item.action();
    const index = undoActions.indexOf(item);
    if (index >= 0) undoActions.splice(index, 1);
    toast("Undone · " + item.message);
  } catch (err) {
    toast(err.message || "Could not undo this change.");
  } finally {
    undoRunning = false;
    updateUndoControl();
  }
}
function toast(message, action, label = "Undo") {
  if (action && label === "Undo") {
    undoActions.push({ message, action });
    if (undoActions.length > 10) undoActions.shift();
    action = runUndo;
    updateUndoControl();
  }
  clearTimeout(toastTimer);
  const node = $("#toast");
  node.replaceChildren();
  const s = document.createElement("span");
  s.textContent = message;
  node.append(s);
  if (action) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => {
      node.classList.remove("show");
      Promise.resolve(action()).catch((err) => toast(err.message));
    };
    node.append(b);
  }
  node.classList.add("show");
  toastTimer = setTimeout(() => node.classList.remove("show"), 6500);
}
function syncStatus() {
  updateTodoBadge();
  let s =
    (failedOps.length
      ? `${failedOps.length} change${failedOps.length === 1 ? "" : "s"} not saved · needs your review`
      : "") ||
    lastSyncError ||
    (pending
      ? "Saving changes…"
      : !navigator.onLine
        ? trusted
          ? "Offline · changes will sync when connected"
          : "Offline · this session only"
        : loaded
          ? "All changes saved"
          : "Loading your journal…");
  $("#syncStatus").textContent = recoveryStorageError
    ? "Local recovery storage full · keep Red Ridge open"
    : s;
  const attention =
    failedOps.length ||
    recoveryStorageError ||
    (!!lastSyncError && !/queued|saved copy|connecting/i.test(lastSyncError));
  $("#syncFooter").hidden = !attention;
  $("#syncFooter").classList.toggle("needs-attention", !!attention);
  $("#reviewChanges").hidden = !failedOps.length;
  const card = $("#syncSummary");
  if (card) {
    card.textContent = $("#syncStatus").textContent;
    card.className =
      "sync-summary " + (attention ? "attention" : pending || lastSyncError || !loaded ? "waiting" : "ok");
    $("#settingsReview").hidden = !failedOps.length;
  }
}
function authGate(message) {
  $("#app").hidden = true;
  $("#gate").hidden = false;
  if (message) $("#gateStatus").textContent = message;
}
function cancelScheduledRender() {
  if (!renderFrame) return;
  cancelAnimationFrame(renderFrame);
  renderFrame = 0;
  renderFlags = { list: false, detail: false, status: false };
}
function scheduleRender({ list = false, detail = false, status = false } = {}) {
  renderFlags.list ||= list;
  renderFlags.detail ||= detail;
  renderFlags.status ||= status;
  if (renderFrame) return;
  renderFrame = requestAnimationFrame(() => {
    renderFrame = 0;
    const next = renderFlags;
    renderFlags = { list: false, detail: false, status: false };
    if (next.list) renderList();
    if (
      next.detail &&
      !$("#detail .packing-trip-wrap.editing") &&
      !$("#detail .inline-edit-form") &&
      !$("#detail").contains(document.activeElement)
    )
      renderDetail();
    if (next.status) syncStatus();
  });
}
function syncSelectedListRow() {
  const list = $("#list");
  list.querySelectorAll("[data-open].selected").forEach((item) => item.classList.remove("selected"));
  if (selected) list.querySelector(`[data-open="${CSS.escape(selected)}"]`)?.classList.add("selected");
}
function listNodeKey(node) {
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  return node.dataset.open
    ? `open:${node.dataset.open}`
    : node.dataset.id
      ? `id:${node.dataset.id}`
      : node.id
        ? `dom:${node.id}`
        : "";
}
function patchListNode(current, next) {
  if (current.nodeType !== next.nodeType || current.nodeName !== next.nodeName) {
    current.replaceWith(next.cloneNode(true));
    return;
  }
  if (current.nodeType === Node.TEXT_NODE) {
    if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
    return;
  }
  for (const attribute of [...current.attributes])
    if (!next.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
  for (const attribute of [...next.attributes])
    if (current.getAttribute(attribute.name) !== attribute.value)
      current.setAttribute(attribute.name, attribute.value);
  patchListChildren(current, next);
}
function patchListChildren(current, next) {
  const keyed = new Map(
    [...current.children].map((child) => [listNodeKey(child), child]).filter(([key]) => key),
  );
  let cursor = current.firstChild;
  for (const wanted of [...next.childNodes]) {
    let candidate = null,
      key = listNodeKey(wanted);
    if (key) candidate = keyed.get(key) || null;
    if (
      !candidate &&
      cursor &&
      cursor.nodeType === wanted.nodeType &&
      cursor.nodeName === wanted.nodeName &&
      !listNodeKey(cursor)
    )
      candidate = cursor;
    if (candidate) {
      patchListNode(candidate, wanted);
      if (candidate !== cursor) current.insertBefore(candidate, cursor);
      cursor = candidate.nextSibling;
      if (key) keyed.delete(key);
    } else {
      const inserted = wanted.cloneNode(true);
      current.insertBefore(inserted, cursor);
    }
  }
  while (cursor) {
    const nextSibling = cursor.nextSibling;
    cursor.remove();
    cursor = nextSibling;
  }
  for (const leftover of keyed.values()) leftover.remove();
}
function usesCategoryPages() {
  return categoryTabs().length > 1;
}
function categoryPageRoot(list = $("#list")) {
  return list.querySelector(":scope > .category-page-current") || list;
}
let freshCategoryPage = false;
function commitList(markup) {
  const list = $("#list"),
    fresh = freshCategoryPage;
  freshCategoryPage = false;
  if (!categorySwipe || !list.hasPointerCapture?.(categorySwipe.pointerId)) {
    const activePage = categoryPageRoot(list),
      adjacentPage = list.querySelector(":scope > .category-page-adjacent"),
      settling =
        (activePage !== list && activePage.getAnimations?.().length) ||
        adjacentPage?.getAnimations?.().length;
    if (!settling) {
      if (activePage !== list) {
        activePage.style.transform = "";
        activePage.style.willChange = "";
      }
      adjacentPage?.remove();
      list.classList.remove("category-paging");
      categorySwipe = null;
    }
  }
  const output = usesCategoryPages() ? `<div class="category-page-current">${markup}</div>` : markup,
    changed = output !== listMarkup;
  if (changed) {
    const oldRoot = categoryPageRoot(list),
      animate =
        tab !== "todos" &&
        !!list.animate &&
        !document.hidden &&
        !reducedMotion() &&
        !inViewTransition() &&
        !!list.offsetParent &&
        oldRoot.children.length <= 300,
      before = animate
        ? fresh
          ? new Map()
          : new Map([...oldRoot.children].map((node) => [node, node.getBoundingClientRect().top]))
        : null;
    const template = document.createElement("template");
    template.innerHTML = output;
    patchListChildren(list, template.content);
    listMarkup = output;
    if (before && loaded) animateListChanges(categoryPageRoot(list), before);
  }
  syncSelectedListRow();
  if (changed) settleCachedPhotos(list);
  return changed;
}
// Legacy photos are ids into dailyPhotos, on the record itself or on reference items (home items, photo guides).
const usesLegacyPhoto = (r) =>
  [r, ...Object.values(r).flatMap((v) => (Array.isArray(v) ? v : []))].some(
    (item) => Array.isArray(item?.photos) && item.photos.some((photo) => typeof photo === "string"),
  );
async function initCloud() {
  if (cloud) return cloud;
  if (cloudPromise) return cloudPromise;
  cloudPromise = (async () => {
    try {
      const { connect } = await import("./cloud.js?v=112-cooking-log-recipe-layout");
      const config = DEFAULT_CONFIG;
      cloud = await connect(config, trusted, {
        auth(u) {
          clipperAuthResolved = true;
          user = u;
          photoWatch = false;
          if (!u) {
            records = [];
            photos.clear();
            failedOps = [];
            pendingOps.clear();
            authGate();
            return;
          }
          loadRecovery();
          $("#gate").hidden = true;
          $("#app").hidden = false;
          loaded = false;
          photoLoaded = false;
          render();
        },
        snapshot(name, data, metadata) {
          if (name === "records") lastSyncError = "";
          if (name === "records") {
            serverRecords = data.slice();
            records = data.slice();
            markRecordsChanged();
            applyOps([...pendingOps.values()].filter((op) => op.collection !== "photos"));
            loaded = true;
            if (pendingShortcut) openShortcut();
            if (!photoWatch && records.some(usesLegacyPhoto)) {
              photoWatch = cloud ? (cloud.watchPhotos ? cloud.watchPhotos() : true) : false;
              if (photoWatch) photoLoaded = false;
            }
            if (!photoWatch) photoLoaded = true;
            if (!metadata.fromCache && !metadata.hasPendingWrites)
              queueMicrotask(() => recipeInboxInitialSync());
            if (metadata.hasPendingWrites)
              lastSyncError = navigator.onLine
                ? "Changes queued · waiting for Firebase"
                : "Offline · changes queued";
            else if (metadata.fromCache)
              lastSyncError = navigator.onLine ? "Showing saved copy · connecting…" : "Offline · saved copy";
          } else {
            serverPhotos = new Map(data.map((p) => [p.id, p]));
            photos = new Map(serverPhotos);
            applyOps([...pendingOps.values()].filter((op) => op.collection === "photos"));
            photoLoaded = true;
          }
          scheduleRender({ list: true, detail: true, status: true });
        },
        error(message) {
          lastSyncError = message;
          $("#gateStatus").textContent = message;
          scheduleRender({ status: true });
          if (user) toast(message);
        },
      });
      return cloud;
    } catch (err) {
      cloudPromise = null;
      $("#gateStatus").textContent = "Could not connect to Red Ridge. Check your connection and try again.";
      throw err;
    }
  })();
  return cloudPromise;
}
async function signIn() {
  $("#signIn").disabled = true;
  try {
    const c = await initCloud();
    await c.signIn();
  } catch (err) {
    $("#gateStatus").textContent =
      err.code === "auth/unauthorized-domain"
        ? "Add snowsences.github.io to Firebase Authentication → Authorized domains."
        : `Sign-in did not finish. ${err.code || "Check your connection and try again."}`;
  } finally {
    $("#signIn").disabled = false;
  }
}
$("#signIn").onclick = signIn;
const opKey = (op) => `${op.collection || "records"}:${op.id}`;
const recoveryKey = "red-ridge-recovery-v1",
  pendingOps = new Map(),
  latestOps = new Map();
let writeTail = Promise.resolve(),
  queuedGroups = [],
  recoveryStorageError = false,
  serverRecords = [],
  serverPhotos = new Map();
function storeRecovery() {
  if (!trusted) return;
  try {
    localStorage.setItem(recoveryKey, JSON.stringify({ failed: failedOps, queued: queuedGroups }));
    recoveryStorageError = false;
  } catch {
    recoveryStorageError = true;
    toast("Recovery storage is full. Keep Red Ridge open and export rejected changes.");
  }
}
function loadRecovery() {
  if (!trusted) return;
  try {
    const saved = JSON.parse(localStorage.getItem(recoveryKey) || "[]");
    const valid = (op) => op && typeof op.id === "string" && op.token && (op.remove || op.value);
    if (Array.isArray(saved)) failedOps = saved.filter(valid);
    else {
      failedOps = (saved.failed || []).filter(valid);
      queuedGroups = (saved.queued || []).filter((group) => Array.isArray(group) && group.every(valid));
      for (const group of queuedGroups)
        for (const op of group) {
          latestOps.set(opKey(op), op.token);
          pendingOps.set(opKey(op), op);
        }
      if (queuedGroups.length) resumeRecoveredWrites();
    }
  } catch {
    toast("Could not read the local recovery queue. Export a backup before editing.");
  }
}
function waitForNetwork() {
  return navigator.onLine
    ? Promise.resolve()
    : new Promise((resolve) => window.addEventListener("online", resolve, { once: true }));
}
function resumeRecoveredWrites() {
  const groups = queuedGroups.slice();
  pending++;
  const task = async () => {
    try {
      for (const group of groups) {
        try {
          await waitForNetwork();
          await cloud.write(group);
          clearFailedOps(group);
        } catch (err) {
          replaceFailedOps(withRemote(group, err));
          lastSyncError = err.message || "Recovered changes could not sync";
        } finally {
          queuedGroups = queuedGroups.filter((g) => g !== group);
          for (const op of group) if (latest(op)) pendingOps.delete(opKey(op));
          storeRecovery();
        }
      }
    } finally {
      pending--;
      scheduleRender({ list: true, detail: true, status: true });
    }
  };
  const ready = async () => {
    while (!cloud || !loaded || !user) await new Promise((resolve) => setTimeout(resolve, 200));
    await task();
  };
  writeTail = writeTail.then(ready).catch(() => {});
}
function latest(op) {
  return latestOps.get(opKey(op)) === op.token;
}
function replaceFailedOps(ops) {
  const current = ops.filter(latest),
    keys = new Set(current.map(opKey));
  failedOps = failedOps.filter((op) => !keys.has(opKey(op))).concat(current);
  storeRecovery();
}
// Gives up on rejected changes; the saved copy is already what the app shows.
function discardFailedOps(ops) {
  const keys = new Set(ops.map(opKey));
  failedOps = failedOps.filter((op) => !keys.has(opKey(op)));
  if (!failedOps.length) lastSyncError = "";
  storeRecovery();
  scheduleRender({ list: true, detail: true, status: true });
}
// Keeps the other device's copy with a rejected change, so both can be compared later.
const withRemote = (ops, err) =>
  err?.conflict ? ops.map((op) => (op.id === err.recordId ? { ...op, remote: err.remote } : op)) : ops;
function clearFailedOps(ops) {
  const keys = new Set(ops.filter(latest).map(opKey));
  failedOps = failedOps.filter((op) => !keys.has(opKey(op)));
  storeRecovery();
}
async function persist(ops, { waitForServer = false } = {}) {
  if (!user || !cloud) throw Error("Sign in to save.");
  const byId = recordTables().byId,
    stamp = new Date().toISOString();
  const prepared = ops.map((op) => {
    const old = op.collection === "photos" ? photos.get(op.id) : byId.get(op.id),
      base = Object.hasOwn(op, "base") ? op.base : old || null;
    let value = op.value;
    if (!op.remove && op.collection !== "photos") {
      if (value.deleted && !base?.deleted && !value.deletedAt)
        value = { ...value, deletedAt: stamp, updatedAt: stamp };
      validateRecordLimits(value);
    }
    return { ...op, base, value, token: crypto.randomUUID() };
  });
  const chunks = splitOperations(prepared);
  queuedGroups.push(...chunks);
  for (const op of prepared) {
    latestOps.set(opKey(op), op.token);
    pendingOps.set(opKey(op), op);
  }
  failedOps = failedOps.filter((op) => !prepared.some((next) => opKey(next) === opKey(op)));
  storeRecovery();
  pending++;
  lastSyncError = "";
  applyOps(prepared);
  scheduleRender({ list: true, detail: true, status: true });
  const task = async () => {
    let completed = 0;
    try {
      for (const chunk of chunks) {
        await waitForNetwork();
        await cloud.write(chunk);
        completed++;
        queuedGroups = queuedGroups.filter((group) => group !== chunk);
        for (const op of chunk) if (latest(op)) pendingOps.delete(opKey(op));
        clearFailedOps(chunk);
      }
      return true;
    } catch (err) {
      const remainingGroups = chunks.slice(completed),
        remaining = remainingGroups.flat();
      queuedGroups = queuedGroups.filter((group) => !remainingGroups.includes(group));
      for (const op of remaining) if (latest(op)) pendingOps.delete(opKey(op));
      replaceFailedOps(withRemote(remaining, err));
      records = serverRecords.slice();
      photos = new Map(serverPhotos);
      markRecordsChanged();
      applyOps([...pendingOps.values()]);
      lastSyncError = "Changes could not sync. " + (err.message || err.code || "Unknown error");
      toast(lastSyncError, openConflicts, "Review");
      throw err;
    } finally {
      pending--;
      storeRecovery();
      scheduleRender({ list: true, detail: true, status: true });
    }
  };
  const settled = writeTail.then(task);
  writeTail = settled.catch(() => {});
  if (waitForServer) return settled;
  settled.catch(() => {});
  return { queued: true };
}
function applyOps(ops) {
  let positions = null;
  const removed = new Set();
  for (const op of ops) {
    if (op.collection === "photos") {
      if (op.remove) photos.delete(op.id);
      else photos.set(op.id, op.value);
      continue;
    }
    if (!positions) {
      positions = new Map();
      records.forEach((r, i) => positions.has(r.id) || positions.set(r.id, i));
    }
    const idx = positions.get(op.id);
    if (op.remove) {
      if (idx !== undefined) removed.add(op.id);
    } else {
      removed.delete(op.id);
      if (idx !== undefined) records[idx] = op.value;
      else positions.set(op.id, records.push(op.value) - 1);
    }
  }
  if (removed.size) records = records.filter((r) => !removed.has(r.id));
  if (positions) markRecordsChanged();
}
const save = (r, options = {}) =>
  persist(
    [
      {
        id: r.id,
        value: { ...r, updatedAt: new Date().toISOString() },
        ...(Object.hasOwn(options, "base") ? { base: options.base } : {}),
      },
    ],
    options,
  );
function nav() {
  const buttons = $$("#nav [data-tab]");
  if (buttons.length) {
    markActiveTab();
    placeNavIndicator();
    updateTodoBadge();
    return;
  }
  $("#nav").innerHTML =
    Object.keys(titles)
      .map(
        (t) =>
          `<button class="nav-tab ${t === tab ? "active" : ""}" data-tab="${t}" ${t === tab ? 'aria-current="page"' : ""} style="--tab:${{ recipes: "#ff9277", notes: "#c4a0eb", cars: "#85b9f2", todos: "#85c8d8", tools: "#a8d5a2", settings: "#ffd064" }[t]}">${navIcon(t)}<span>${titles[t]}</span>${t === "todos" ? '<span class="nav-badge" hidden aria-hidden="true"></span>' : ""}</button>`,
      )
      .join("") + '<span class="nav-indicator" aria-hidden="true"></span>';
  placeNavIndicator();
  document.fonts?.ready.then(placeNavIndicator);
  updateTodoBadge();
  $$("#nav [data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        if (tab === b.dataset.tab && !selected) return;
        const direction = tabDirection(tab, b.dataset.tab) || "back";
        tab = b.dataset.tab;
        filter = "all";
        query = "";
        selected = null;
        writeViewHistory();
        markActiveTab();
        withViewTransition(direction, render);
      }),
  );
}
function render() {
  cancelCategoryPaging();
  nav();
  const imageTools = tab === "tools",
    settings = tab === "settings",
    isUtility = imageTools || settings;
  document.documentElement.style.setProperty(
    "--tab",
    {
      recipes: "#ff9277",
      notes: "#c4a0eb",
      cars: "#85b9f2",
      todos: "#85c8d8",
      tools: "#a8d5a2",
      settings: "#ffd064",
    }[tab],
  );
  $("#add").hidden = isUtility;
  if (!isUtility)
    $("#add").setAttribute(
      "aria-label",
      "Add " +
        (tab === "recipes"
          ? foodView === "ingredients"
            ? "ingredient"
            : "recipe entry"
          : { notes: "note", cars: "car", todos: "to-do" }[tab]),
    );
  $("main").classList.toggle("todo-main", tab === "todos");
  $("main").dataset.tab = tab;
  $("main").dataset.foodView = foodView;
  $("#workspace").hidden = isUtility;
  $("#settings").hidden = !settings;
  $("#media-tools").hidden = !imageTools;
  if (imageTools) loadMediaTools().catch(() => {});
  $("#tools").hidden = isUtility || tab === "todos" || tab === "cars";
  $("#workspace").classList.toggle("single", tab === "todos");
  if (settings) renderSettings();
  else if (!imageTools) {
    renderTools();
    renderList();
  }
  renderDetail();
  syncStatus();
  restoreListScroll();
}
function categoryTabs() {
  if (tab === "notes")
    return [
      ["all", "All notes"],
      ["pinned", "Pinned"],
      ...noteCategories().map((category) => [categoryFilter("note", category), category]),
    ];
  if (tab === "recipes" && foodView === "recipes")
    return [
      ["all", "All"],
      ...RECIPE_CATEGORIES.map((category) => [categoryFilter("recipe", category), category]),
    ];
  return [];
}
function setCategoryFilter(value) {
  if (filter === value) return;
  cancelCategoryPaging();
  filter = value;
  writeViewHistory();
  renderTools();
  freshCategoryPage = true;
  renderList();
  restoreListScroll();
}
function centerActiveCategory(behavior = "smooth") {
  const active = $(".category-tabs .chip.active"),
    tabsEl = active?.closest(".category-tabs");
  if (!active || !tabsEl) return;
  const left = Math.max(0, active.offsetLeft - (tabsEl.clientWidth - active.offsetWidth) / 2);
  tabsEl.scrollTo({ left, behavior });
}
function renderTools() {
  const previousTabsScroll = $(".category-tabs")?.scrollLeft;
  const chips = categoryTabs(),
    foodTabs =
      tab === "recipes"
        ? `<div class="food-tabs" role="tablist" aria-label="Food"><button class="chip ${foodView === "recipes" ? "active" : ""}" data-food-view="recipes" role="tab" aria-selected="${foodView === "recipes"}">Recipes</button><button class="chip ${foodView === "ingredients" ? "active" : ""}" data-food-view="ingredients" role="tab" aria-selected="${foodView === "ingredients"}">Ingredients</button></div>`
        : "";
  const searchLabel =
    tab === "recipes" ? (foodView === "ingredients" ? "ingredients" : "recipes") : titles[tab].toLowerCase();
  $("#tools").innerHTML =
    tab === "todos" || tab === "cars"
      ? ""
      : `${foodTabs}<input class="search" type="search" placeholder="Search ${searchLabel}" aria-label="Search ${searchLabel}" value="${e(query)}">${tab === "recipes" && foodView === "recipes" ? `<button type="button" class="sort-button ${recipeSort === "oldest" ? "active" : ""}" id="recipeSort" aria-label="Sort recipes" title="Sort recipes">${SMALL_ICONS.sort}</button>` : ""}${chips.length ? `<div class="chips category-tabs" role="tablist" aria-label="${tab === "notes" ? "Note" : "Recipe"} categories">${chips.map(([v, l]) => `<button class="chip ${filter === v ? "active" : ""}" data-filter="${e(v)}" role="tab" aria-selected="${filter === v}">${e(l)}</button>`).join("")}</div>` : ""}${tab === "recipes" && foodView === "ingredients" ? '<button class="secondary manage-tags" id="manageTags">Manage tags</button>' : ""}`;
  const search = $(".search");
  if (search)
    search.oninput = (ev) => {
      query = ev.target.value;
      writeViewHistory(true);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(renderList, 120);
    };
  $$("#tools button[data-food-view]").forEach(
    (button) =>
      (button.onclick = () => {
        if (foodView === button.dataset.foodView && !selected) return;
        const direction = tabDirection(tab, tab, foodView, button.dataset.foodView) || "back";
        foodView = button.dataset.foodView;
        filter = "all";
        query = "";
        selected = null;
        writeViewHistory();
        withViewTransition(direction, render);
      }),
  );
  $$("[data-filter]").forEach((button) => (button.onclick = () => setCategoryFilter(button.dataset.filter)));
  const tabsEl = $(".category-tabs");
  if (tabsEl && previousTabsScroll) tabsEl.scrollLeft = previousTabsScroll;
  if (tabsEl) requestAnimationFrame(() => centerActiveCategory());
  $("#manageTags")?.addEventListener("click", manageIngredientTags);
  $("#recipeSort")?.addEventListener("click", (event) => openRecipeSort(event.currentTarget));
}
// Recipes list order: newest first, or longest since made first.
const RECIPE_SORT_KEY = "red-ridge-recipe-sort";
let recipeSort = "newest";
try {
  if (localStorage.getItem(RECIPE_SORT_KEY) === "oldest") recipeSort = "oldest";
} catch {}
function recipeListMeta(recipe) {
  const date = lastMade(recipe),
    since = recipeSort === "oldest" ? sinceLabel(date) : "";
  return [
    recipeCategory(recipe),
    since && cookLog(recipe).length ? `Made ${since}` : dateLabel(date),
    since && !cookLog(recipe).length ? since : "",
  ]
    .filter(Boolean)
    .join(" • ");
}
function openRecipeSort(anchor) {
  const choose = (value) => () => {
    recipeSort = value;
    try {
      localStorage.setItem(RECIPE_SORT_KEY, value);
    } catch {}
    renderTools();
    renderList();
    window.scrollTo({ top: 0 });
  };
  openMenu(anchor, "Sort recipes", [
    { label: "Newest first", checked: recipeSort === "newest", action: choose("newest") },
    { label: "Longest since made", checked: recipeSort === "oldest", action: choose("oldest") },
  ]);
}
function standardListMarkup(activeFilter = filter) {
  let rows = listType({ recipes: "recipe", notes: "note", cars: "car" }[tab]);
  if (tab === "notes")
    rows = rows
      .filter(
        (r) =>
          activeFilter === "all" ||
          (activeFilter === "pinned" && r.pinned) ||
          (activeFilter.startsWith("note:") && noteCategory(r) === filteredCategory(activeFilter)),
      )
      .sort(
        (a, b) =>
          Number(!!b.pinned) - Number(!!a.pinned) ||
          noteUpdatedAt(b).localeCompare(noteUpdatedAt(a)) ||
          alpha(a, b),
      );
  else if (tab === "cars")
    rows.sort(
      (a, b) =>
        Number(a.status === "past") - Number(b.status === "past") ||
        String(carOwnershipDate(b)).localeCompare(String(carOwnershipDate(a))) ||
        alpha(a, b),
    );
  else {
    if (activeFilter.startsWith("recipe:"))
      rows = rows.filter((r) => recipeCategory(r) === filteredCategory(activeFilter));
    rows.sort((a, b) => lastMade(b).localeCompare(lastMade(a)) || alpha(a, b));
    if (recipeSort === "oldest") rows.reverse();
  }
  if (query) {
    const q = query.toLowerCase();
    rows = rows.filter((r) =>
      tab === "notes"
        ? noteSearchText(r).toLowerCase().includes(q)
        : tab === "recipes"
          ? [r.title, ...(r.recipeIngredients || []).map((item) => ingredientName(item.ingredientId))]
              .join("\n")
              .toLowerCase()
              .includes(q)
          : [r.title, r.year, r.make, r.model, r.owner, r.vin].join("\n").toLowerCase().includes(q),
    );
  }
  if (!rows.length)
    return {
      empty: true,
      markup: `<div class="empty"><h2>${query ? "No matches" : { recipes: "What did you cook?", notes: "Make a little space.", cars: "Your garage starts here." }[tab]}</h2><p>${query ? "Try a different search." : { recipes: "Keep the ingredients, the good bits, and what you’d change next time.", notes: "Keep something useful.", cars: "Add a current car or a car you used to own." }[tab]}</p>${query ? "" : '<button class="primary" id="emptyAdd">Add your first entry</button>'}</div>`,
    };
  return {
    empty: false,
    markup: rows
      .map((r, i) => {
        const divider =
          tab === "cars" && r.status === "past" && (i === 0 || rows[i - 1].status !== "past")
            ? '<h2 class="section-label">Previously owned</h2>'
            : "";
        let meta =
          tab === "recipes"
            ? recipeListMeta(r)
            : tab === "notes"
              ? [noteCategory(r), noteSummary(r)].filter(Boolean).join(" • ")
              : [r.year, r.make, r.model].filter(Boolean).join(" ");
        const thumb =
            tab === "recipes"
              ? photoSource(recipeCover(r), "tiny")
              : r.photos?.map((photo) => photoSource(photo, "tiny")).find(Boolean),
          bandColor =
            tab === "recipes"
              ? recipeCardColor(i, rows.length)
              : tab === "notes"
                ? noteCardColor(i, rows.length)
                : PALETTES[tab][Math.min(i, PALETTES[tab].length - 1)];
        if (tab === "cars") {
          const cover = carCover(r),
            coverUrl = photoSource(cover, "thumb");
          return `${divider}<button class="car-card" data-open="${e(r.id)}"><span class="car-card-photo">${coverUrl ? `<img src="${e(coverUrl)}" alt="${e(title(r))}" loading="lazy" decoding="async">` : `<span class="car-photo-placeholder">${icon("cars")}<span>Add a cover photo</span></span>`}${r.photos?.length ? `<span class="photo-count">${r.photos.length} photo${r.photos.length === 1 ? "" : "s"}</span>` : ""}</span><span class="car-card-copy"><strong>${e(title(r))}</strong><span>${e(meta)}</span>${r.owner ? `<span class="small">${e(r.owner)}</span>` : ""}</span></button>`;
        }
        return `${divider}<button class="band ${isNoteHub(r) ? "note-hub-band" : ""}" data-open="${e(r.id)}" style="${typeof bandColor == "string" ? `--band:${bandColor}` : `--band-top:${bandColor.top};--band-bottom:${bandColor.bottom}`}"><span class="copy"><strong>${r.pinned ? pinIcon : ""}${e(title(r))}</strong><span class="meta ${tab === "notes" ? "one-line" : ""}">${e(meta)}</span></span>${thumb ? `<img class="thumb" src="${e(thumb)}" alt="" loading="lazy" decoding="async" draggable="false">` : ""}</button>`;
      })
      .join(""),
  };
}
function renderList() {
  if (tab === "settings" || tab === "tools" || $("#app").hidden) return;
  if (!loaded) {
    const shape =
      tab === "cars"
        ? "cars"
        : tab === "recipes" && foodView === "ingredients"
          ? "ingredients"
          : tab === "todos"
            ? "todos"
            : tab === "recipes"
              ? "recipes"
              : "notes";
    commitList(
      `<div class="list-skeleton skeleton-${shape}" role="status" aria-label="Loading your journal">${"<span><i></i><b></b><em></em></span>".repeat(6)}</div>`,
    );
    return;
  }
  if (tab === "todos") {
    renderTodos();
    return;
  }
  if (tab === "recipes" && foodView === "ingredients") {
    renderIngredientList();
    return;
  }
  const result = standardListMarkup();
  const changed = commitList(result.markup);
  if (result.empty && changed)
    $("#emptyAdd")?.addEventListener("click", () => (tab === "notes" ? openNoteCreator() : openEditor()));
}
function renderIngredientList() {
  let rows = ingredients().filter((item) => !item.hidden);
  if (query) {
    const q = query.toLowerCase();
    rows = rows.filter((item) =>
      [
        item.title,
        ...(item.aliases || []),
        ...ingredientTagNames(item),
        plainRichText(item.body, item.richText),
        item.substitutes || "",
      ]
        .join("\n")
        .toLowerCase()
        .includes(q),
    );
  }
  if (!rows.length) {
    const changed = commitList(
      `<div class="empty"><h2>${query ? "No matches" : "Build your ingredient library."}</h2><p>${query ? "Try a different search." : "Add ingredients once, then reuse them across recipes."}</p>${query ? "" : '<button class="primary" id="emptyAdd">Add your first ingredient</button>'}</div>`,
    );
    if (changed) $("#emptyAdd")?.addEventListener("click", () => openEditor(null, "ingredient"));
    return;
  }
  const withPhoto = rows.filter((item) => photoSource(ingredientCover(item), "thumb")),
    without = rows.filter((item) => !withPhoto.includes(item)),
    tagLine = (item) => {
      const tags = ingredientTagNames(item);
      return tags.length ? `<span>${e(tags.join(" · "))}</span>` : "";
    };
  commitList(
    (withPhoto.length
      ? `<div class="ingredient-grid">${withPhoto
          .map(
            (item) =>
              `<button class="ingredient-card" data-open="${e(item.id)}"><span class="ingredient-card-photo"><img src="${e(photoSource(ingredientCover(item), "thumb"))}" alt="${e(item.title)}" loading="lazy" decoding="async"></span><span class="ingredient-card-copy"><strong>${e(item.title)}</strong>${tagLine(item)}</span></button>`,
          )
          .join("")}</div>`
      : "") +
      (withPhoto.length && without.length ? '<h2 class="section-label">No photo yet</h2>' : "") +
      (without.length
        ? `<div class="ingredient-rows">${without
            .map(
              (item) =>
                `<button class="ingredient-line" data-open="${e(item.id)}" data-ingredient-photo-drop="${e(item.id)}" ${ingredientTile(item)}><span class="ingredient-line-copy"><strong>${e(item.title)}</strong>${tagLine(item)}</span><span class="ingredient-line-drop"></span></button>`,
            )
            .join("")}</div>`
        : ""),
  );
}
let suppressListClickUntil = 0,
  categorySwipe = null,
  categoryPagingToken = 0;
function hubSearchTab(note, value) {
  const q = String(value || "").toLowerCase();
  if (!q) return "";
  if (noteKind(note) === "homeManual") {
    if (flattenHubText(note.homeHistory).join(" ").toLowerCase().includes(q)) return "maintenance";
    if (flattenHubText(note.homeContacts).join(" ").toLowerCase().includes(q)) return "contacts";
    return "items";
  }
  if (noteKind(note) === "packing") return "";
  const guide = hubArray(note, "photoGuides").find((item) =>
    flattenHubText(item).join(" ").toLowerCase().includes(q),
  );
  return guide ? `guide:${guide.id}` : "";
}
function handleListOpen(event) {
  if (performance.now() < suppressListClickUntil) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const list = $("#list"),
    button = event.target.closest?.("[data-open]");
  if (!button || !list.contains(button)) return;
  event.preventDefault();
  event.stopPropagation();
  const closing = selected === button.dataset.open;
  selected = closing ? null : button.dataset.open;
  if (!closing) {
    const opened = get(selected);
    if (isNoteHub(opened) && query) hubState(opened).tab = hubSearchTab(opened, query);
  }
  writeViewHistory();
  list.querySelectorAll("[data-open].selected").forEach((item) => item.classList.remove("selected"));
  if (!closing) button.classList.add("selected");
  withViewTransition(closing ? "back" : "forward", () => {
    try {
      renderDetail();
    } catch (error) {
      console.error(error);
      toast("This entry could not be opened. Reload the app and try again.");
    }
    if (!closing && matchMedia("(max-width:680px)").matches) scrollTo(0, 0);
    if (closing) restoreListScroll();
  });
}
// Slides list <-> detail where the View Transitions API exists; elsewhere, or with reduced motion, it just updates.
// Motion tokens mirror the CSS custom properties (--ease-out, --motion-*).
const EASE_OUT = "cubic-bezier(.2,.8,.2,1)",
  EASE_IN = "cubic-bezier(.4,0,1,1)";
let transitionToken = 0,
  activeViewTransition = null;
function reducedMotion() {
  return matchMedia("(prefers-reduced-motion:reduce)").matches;
}
function inViewTransition() {
  return !!document.documentElement.dataset.transition;
}
// data-transition picks the CSS for each kind: forward/back (detail), tab-next/tab-prev, photo-open/photo-close.
function withViewTransition(direction, update) {
  const root = document.documentElement;
  if (activeViewTransition) {
    transitionToken++;
    activeViewTransition.skipTransition?.();
    activeViewTransition = null;
    delete root.dataset.transition;
    update();
    return Promise.resolve();
  }
  if (
    !document.startViewTransition ||
    document.hidden ||
    reducedMotion() ||
    document.getElementsByTagName("*").length > 4000
  )
    return Promise.resolve(update());
  const token = ++transitionToken;
  root.dataset.transition = direction;
  const transition = document.startViewTransition(update);
  activeViewTransition = transition;
  const clean = () => {
    if (activeViewTransition === transition) activeViewTransition = null;
    if (transitionToken === token) delete root.dataset.transition;
  };
  transition.finished.then(clean, clean);
  return transition.finished.catch(() => {});
}
const TAB_ORDER = () => Object.keys(titles);
function tabDirection(fromTab, toTab, fromFood = foodView, toFood = foodView) {
  if (fromTab !== toTab) {
    const order = TAB_ORDER();
    return order.indexOf(toTab) > order.indexOf(fromTab) ? "tab-next" : "tab-prev";
  }
  if (fromFood !== toFood) return toFood === "ingredients" ? "tab-next" : "tab-prev";
  return "";
}
function markActiveTab() {
  for (const b of $$("#nav [data-tab]")) {
    const active = b.dataset.tab === tab;
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
}
function placeNavIndicator() {
  const bar = $("#nav .nav-indicator"),
    active = $("#nav .nav-tab.active");
  if (!bar) return;
  if (!active || !active.offsetWidth) {
    bar.style.opacity = "0";
    return;
  }
  bar.style.opacity = "";
  bar.style.width = `${Math.max(0, active.offsetWidth - 36)}px`;
  bar.style.transform = `translateX(${active.offsetLeft + 18}px)`;
  if (!bar.classList.contains("ready")) requestAnimationFrame(() => bar.classList.add("ready"));
}
// Rows that stay slide to their new place; new rows fade up with a short stagger.
function animateListChanges(list, before) {
  let entering = 0;
  const viewport = innerHeight;
  for (const node of list.children) {
    const rect = node.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > viewport) continue;
    const oldTop = before.get(node);
    if (oldTop === undefined)
      node.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 200,
        delay: Math.min(entering++, 9) * 14,
        easing: EASE_OUT,
        fill: "backwards",
      });
    else if (Math.abs(oldTop - rect.top) > 0.5)
      node.animate([{ transform: `translateY(${oldTop - rect.top}px)` }, { transform: "none" }], {
        duration: 260,
        easing: EASE_OUT,
      });
  }
}
function categoryCards(page = categoryPageRoot()) {
  return [...page.querySelectorAll(":scope > .band")].filter((card) => {
    const rect = card.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < innerHeight;
  });
}
function stageCategoryCards(page) {
  if (reducedMotion()) return;
  for (const card of categoryCards(page)) card.style.opacity = ".97";
}
function animateCategoryCards(page = categoryPageRoot()) {
  if (reducedMotion() || !page?.animate) return;
  const cards = categoryCards(page);
  cards.forEach((card, index) => {
    const animation = card.animate([{ opacity: 0.97 }, { opacity: 1 }], {
        duration: 200,
        delay: Math.min(index, 9) * 14,
        easing: EASE_OUT,
        fill: "both",
      }),
      clean = () => {
        card.style.opacity = "";
        animation.cancel();
      };
    animation.finished.then(clean, clean);
  });
}
function collapseThen(element, action) {
  if (!element?.animate || reducedMotion()) {
    action();
    return;
  }
  const height = element.offsetHeight;
  element.style.overflow = "hidden";
  element.style.pointerEvents = "none";
  element
    .animate(
      [
        { height: `${height}px`, opacity: 1 },
        {
          height: "0px",
          opacity: 0,
          paddingTop: "0px",
          paddingBottom: "0px",
          marginTop: "0px",
          marginBottom: "0px",
        },
      ],
      { duration: 200, easing: EASE_IN, fill: "forwards" },
    )
    .finished.then(action, action);
}
function categorySwipeEligible(event) {
  return (
    matchMedia("(max-width:680px)").matches &&
    !selected &&
    categoryTabs().length > 1 &&
    event.button === 0 &&
    event.isPrimary !== false
  );
}
function clearCategoryPaging() {
  categoryPagingToken++;
  const list = $("#list"),
    current = categoryPageRoot(list);
  if (categorySwipe?.paintFrame) cancelAnimationFrame(categorySwipe.paintFrame);
  current.getAnimations?.().forEach((animation) => animation.cancel());
  current.style.transform = "";
  current.style.willChange = "";
  list.querySelector(":scope > .category-page-adjacent")?.remove();
  list.classList.remove("category-paging");
  categorySwipe = null;
}
function cancelCategoryPaging() {
  clearCategoryPaging();
}
function adjacentCategoryPage(state, direction) {
  const tabs = categoryTabs(),
    index = tabs.findIndex(([value]) => value === state.filter),
    next = index + direction;
  if (next < 0 || next >= tabs.length) return null;
  if (state.adjacent?.dataset.direction === String(direction)) return state.adjacent;
  state.adjacent?.remove();
  const page = document.createElement("div"),
    result = standardListMarkup(tabs[next][0]);
  page.className = "category-page-adjacent";
  page.dataset.direction = String(direction);
  page.dataset.filter = tabs[next][0];
  page.innerHTML = result.markup;
  page.style.transform = `translate3d(${direction * 100}%,0,0)`;
  $("#list").append(page);
  stageCategoryCards(page);
  state.adjacent = page;
  state.adjacentMarkup = result.markup;
  return page;
}
function paintCategorySwipe(state) {
  state.paintFrame = 0;
  if (categorySwipe !== state || state.axis !== "x") return;
  const list = $("#list"),
    current = categoryPageRoot(list),
    width = Math.max(1, list.clientWidth),
    direction = state.rawDx < 0 ? 1 : -1,
    adjacent = adjacentCategoryPage(state, direction),
    atEdge = !adjacent;
  const x = atEdge
    ? Math.sign(state.rawDx) * Math.min(28, Math.abs(state.rawDx) * 0.2)
    : Math.max(-width, Math.min(width, state.rawDx));
  current.style.transform = `translate3d(${x}px,0,0)`;
  if (adjacent) adjacent.style.transform = `translate3d(${x + direction * width}px,0,0)`;
}
function animateCategoryPage(page, from, to) {
  if (!page) return Promise.resolve();
  if (reducedMotion()) {
    page.style.transform = `translate3d(${to}px,0,0)`;
    return Promise.resolve();
  }
  return page
    .animate([{ transform: `translate3d(${from}px,0,0)` }, { transform: `translate3d(${to}px,0,0)` }], {
      duration: 300,
      easing: "cubic-bezier(.37,0,.63,1)",
      fill: "forwards",
    })
    .finished.catch(() => {});
}
function categoryPageX(page) {
  const transform = getComputedStyle(page).transform;
  return !transform || transform === "none" ? 0 : new DOMMatrix(transform).m41 || 0;
}
async function finishCategorySwipe(event, allowCommit = true) {
  const state = categorySwipe;
  if (!state || event.pointerId !== state.pointerId) return;
  if (state.paintFrame) {
    cancelAnimationFrame(state.paintFrame);
    paintCategorySwipe(state);
  }
  const list = $("#list"),
    current = categoryPageRoot(list);
  if (list.hasPointerCapture?.(event.pointerId)) list.releasePointerCapture(event.pointerId);
  if (state.axis !== "x") {
    clearCategoryPaging();
    return;
  }
  event.preventDefault();
  suppressListClickUntil = performance.now() + 450;
  const width = Math.max(1, list.clientWidth),
    direction = state.rawDx < 0 ? 1 : -1,
    adjacent = adjacentCategoryPage(state, direction),
    elapsed = Math.max(1, event.timeStamp - state.startedAt),
    distance = Math.abs(state.rawDx),
    fastFlick = distance >= 28 && distance / elapsed >= 0.55,
    commit = allowCommit && !!adjacent && (distance >= width * 0.22 || fastFlick),
    currentX = categoryPageX(current),
    adjacentX = adjacent ? categoryPageX(adjacent) : 0,
    token = ++categoryPagingToken;
  categorySwipe = null;
  if (commit) animateCategoryCards(adjacent);
  await Promise.all([
    animateCategoryPage(current, currentX, commit ? -direction * width : 0),
    animateCategoryPage(adjacent, adjacentX, commit ? 0 : direction * width),
  ]);
  if (token !== categoryPagingToken) return;
  if (commit) {
    const targetFilter = adjacent.dataset.filter,
      targetMarkup = state.adjacentMarkup;
    current.remove();
    adjacent.getAnimations?.().forEach((animation) => animation.cancel());
    adjacent.className = "category-page-current";
    adjacent.style.transform = "";
    delete adjacent.dataset.direction;
    delete adjacent.dataset.filter;
    filter = targetFilter;
    listMarkup = `<div class="category-page-current">${targetMarkup}</div>`;
    writeViewHistory();
    renderTools();
    syncSelectedListRow();
    adjacent
      .querySelector("#emptyAdd")
      ?.addEventListener("click", () => (tab === "notes" ? openNoteCreator() : openEditor()));
    requestAnimationFrame(() => centerActiveCategory());
  }
  clearCategoryPaging();
}
function bindCategoryPaging() {
  const list = $("#list");
  list.addEventListener("pointerdown", (event) => {
    if (!categorySwipeEligible(event)) return;
    clearCategoryPaging();
    categorySwipe = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startedAt: event.timeStamp,
      rawDx: 0,
      axis: "",
      filter,
      adjacent: null,
      paintFrame: 0,
    };
  });
  list.addEventListener(
    "pointermove",
    (event) => {
      const state = categorySwipe;
      if (!state || event.pointerId !== state.pointerId || state.axis === "y") return;
      const dx = event.clientX - state.startX,
        dy = event.clientY - state.startY,
        absX = Math.abs(dx),
        absY = Math.abs(dy);
      state.rawDx = dx;
      if (!state.axis) {
        if (absX < 8 && absY < 8) return;
        if (absY > absX * 1.15) {
          state.axis = "y";
          return;
        }
        if (absX <= absY * 1.15 && Math.max(absX, absY) < 18) return;
        state.axis = "x";
        list.classList.add("category-paging");
        categoryPageRoot(list).style.willChange = "transform";
        try {
          list.setPointerCapture(event.pointerId);
        } catch {}
        (function armWatchdog() {
          state.watchdog = setTimeout(() => {
            if (categorySwipe !== state) return;
            if (list.hasPointerCapture?.(state.pointerId)) armWatchdog();
            else cancelCategoryPaging();
          }, 4000);
        })();
      }
      if (state.axis !== "x") return;
      event.preventDefault();
      suppressListClickUntil = performance.now() + 450;
      if (!state.paintFrame) state.paintFrame = requestAnimationFrame(() => paintCategorySwipe(state));
    },
    { passive: false },
  );
  list.addEventListener("pointerup", (event) => finishCategorySwipe(event, true));
  list.addEventListener("pointercancel", (event) => finishCategorySwipe(event, false));
}
// `skip` holds ids shown elsewhere on the page (cooking log photos); the cover always stays.
function photoMarkup(items = [], coverPhotoId = "", skip = new Set()) {
  const cover = items.some((item) => photoKey(item) === coverPhotoId) ? coverPhotoId : photoKey(items[0]);
  const ordered = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => photoKey(item) === cover || !skip.has(photoKey(item)));
  if (coverPhotoId)
    ordered.sort(
      (a, b) => Number(photoKey(b.item) === coverPhotoId) - Number(photoKey(a.item) === coverPhotoId),
    );
  return ordered.length
    ? `<div class="photos" ${ordered.length > 1 ? `data-more="+${ordered.length - 1}"` : ""}>${ordered
        .map(({ item, index }, position) => {
          const url = photoSource(item, "detail");
          return url
            ? `<button class="photo-open" data-photo-index="${index}" style="padding:0;background:none" aria-label="View photo"><img src="${e(url)}" alt="Journal photo" loading="${position ? "lazy" : "eager"}" decoding="async"></button>`
            : '<p class="small">Photo is not available offline yet.</p>';
        })
        .join("")}</div>`
    : "";
}
function reading(label, text, formatted = false) {
  return text
    ? `<h3>${label}</h3><div class="reading ${formatted ? "rich-reading" : ""}">${formatted ? linkifyRichHTML(text) : linkify(text)}</div>`
    : "";
}
const recipeScales = new Map();
// Android has a system Back gesture and button, so the on-screen Back link is left out there.
const HAS_SYSTEM_BACK = /Android/i.test(navigator.userAgent);
const smallIcon = (path) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const SMALL_ICONS = {
  minus: smallIcon('<path d="M6 12h12"/>'),
  plus: smallIcon('<path d="M12 6v12M6 12h12"/>'),
  back: smallIcon('<path d="m15 5-7 7 7 7"/>'),
  more: smallIcon(
    '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  ),
  sort: smallIcon('<path d="M7 5v14M3.5 15.5 7 19l3.5-3.5M17 19V5M13.5 8.5 17 5l3.5 3.5"/>'),
  tick: smallIcon('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  pencil: smallIcon('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>'),
  trash: smallIcon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  cook: smallIcon(
    '<path d="M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7v-2z"/><path d="M8 4c0 1.5 1 1.5 1 3M12 4c0 1.5 1 1.5 1 3M16 4c0 1.5 1 1.5 1 3"/>',
  ),
};
// Small menu anchored under a button. Items: { label, icon, danger, checked, action }.
function openMenu(anchor, label, items) {
  $("#popupMenu")?.remove();
  const menu = document.createElement("dialog"),
    choices = items.some((item) => "checked" in item);
  menu.id = "popupMenu";
  menu.className = "recipe-menu";
  menu.innerHTML = `<div role="menu" aria-label="${e(label)}">${items.map((item, i) => `<button type="button" role="${choices ? "menuitemradio" : "menuitem"}" ${choices ? `aria-checked="${!!item.checked}"` : ""} class="${item.danger ? "danger-item" : ""}" data-menu="${i}">${choices ? `<span class="menu-tick">${item.checked ? SMALL_ICONS.tick : ""}</span>` : item.icon || ""}<span>${e(item.label)}</span></button>`).join("")}<button type="button" hidden data-close>Close</button></div>`;
  $("#confirm").before(menu);
  const box = anchor.getBoundingClientRect();
  menu.style.top = `${Math.round(box.bottom + 6)}px`;
  menu.style.right = `${Math.max(8, Math.round(window.innerWidth - box.right))}px`;
  const close = () => {
    if (menu.open) menu.close();
    menu.remove();
    if (anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  menu.querySelector("[data-close]").onclick = close;
  menu.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  menu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-menu]");
    if (!item) {
      if (event.target === menu) close();
      return;
    }
    close();
    items[Number(item.dataset.menu)].action();
  });
  menu.showModal();
  menu.querySelector("[data-menu]").focus();
}
const openRecipeMenu = (recipe, anchor) =>
  openMenu(anchor, "Recipe actions", [
    { label: "Rename", icon: SMALL_ICONS.pencil, action: () => inlineTitle(recipe) },
    { label: "Delete recipe", icon: SMALL_ICONS.trash, danger: true, action: () => removeRecord(recipe) },
  ]);
// The method as a numbered list, matching the step numbers Cooking Mode shows.
function methodMarkup(recipe) {
  const steps = recipeSteps(recipe);
  if (steps.length < 2) return reading("Method", recipe.method, recipe.richText);
  return `<div class="method-head"><h3>Method</h3><button type="button" class="cook-launch" data-start-cooking>${SMALL_ICONS.cook}<span>Cooking mode</span></button></div><ol class="reading method-steps ${recipe.richText ? "rich-reading" : ""}">${steps.map((step) => `<li>${recipe.richText ? linkifyRichHTML(step.html) : step.html}</li>`).join("")}</ol>`;
}
const RECIPE_MULTIPLIERS = [0.5, 1, 2, 3];
const multiplierLabel = (factor) => `${factor === 0.5 ? "½" : Math.round(factor * 100) / 100}×`;
function recipeIngredientsMarkup(recipe) {
  const rows = recipe.recipeIngredients || [];
  if (!rows.length) return "";
  const base = Number(recipe.servings) || 0,
    scale = recipeScales.get(recipe.id) || 1;
  // Recipes with a serving count get a − / + stepper; the rest get fixed multipliers.
  const control = base
    ? `<div class="scale-stepper" role="group" aria-label="Servings"><button type="button" data-scale-step="-1" aria-label="Fewer servings">${SMALL_ICONS.minus}</button><label><input id="recipeScale" inputmode="decimal" autocomplete="off" aria-label="Servings" value="${e(Math.round(base * scale * 100) / 100)}"><span>servings</span></label><button type="button" data-scale-step="1" aria-label="More servings">${SMALL_ICONS.plus}</button></div>`
    : `<div class="scale-segments" role="group" aria-label="Recipe amount">${RECIPE_MULTIPLIERS.map((m) => `<button type="button" data-scale="${m}" aria-pressed="${m === scale}">${multiplierLabel(m)}</button>`).join("")}</div>`;
  return `<section class="recipe-ingredients" aria-labelledby="recipeIngredientsTitle"><div class="recipe-scale-head"><h3 id="recipeIngredientsTitle">Ingredients</h3>${control}</div><p class="scale-status" aria-live="polite" hidden></p><ul class="recipe-ingredients-reading">${rows.map((item) => `<li class="recipe-ingredient-reading"><button type="button" class="ingredient-link" data-ingredient-link="${e(item.ingredientId)}">${e(ingredientName(item.ingredientId))}</button> <span class="ingredient-amount" data-original-amount="${e(item.amount || "")}">${e(scaleIngredientAmount(item.amount, scale))}</span>${item.notes ? `<span class="ingredient-notes">${e(item.notes)}</span>` : ""}</li>`).join("")}</ul></section>`;
}
function ingredientDetailMarkup(item) {
  const tags = ingredientTagNames(item),
    linked = recipesUsing(item.id),
    aliases = (item.aliases || []).filter(Boolean);
  return `<p class="sub ingredient-tags">${tags.length ? tags.map((tag) => `<span>${e(tag)}</span>`).join("") : "Untagged"}${item.hidden ? "<span>Hidden from Ingredients</span>" : ""}</p>${reading("Cooking notes", item.body, item.richText)}${reading("Substitutes", item.substitutes)}${aliases.length ? `<h3>Also known as</h3><p>${e(aliases.join(" · "))}</p>` : ""}<h3>Recipes</h3>${
    linked.length
      ? `<div class="ingredient-recipes">${linked
          .map((recipe) => {
            const cover = photoSource(recipeCover(recipe), "tiny");
            return `<button type="button" data-recipe-link="${e(recipe.id)}" aria-label="Open ${e(recipe.title)}">${cover ? `<img src="${e(cover)}" alt="" loading="lazy" decoding="async">` : `<span class="ingredient-recipe-placeholder">${icon("recipes")}</span>`}<strong>${e(recipe.title)}</strong></button>`;
          })
          .join("")}</div>`
      : '<p class="small">No recipes use this ingredient yet.</p>'
  }`;
}
function handleDetailFoodNav(event) {
  const ingredient = event.target.closest("[data-ingredient-link]"),
    recipe = event.target.closest("[data-recipe-link]");
  if (!ingredient && !recipe) return;
  event.preventDefault();
  event.stopPropagation();
  foodView = ingredient ? "ingredients" : "recipes";
  selected = (ingredient || recipe).dataset[ingredient ? "ingredientLink" : "recipeLink"];
  query = "";
  writeViewHistory();
  render();
}
function handleDetailPhoto(event) {
  const button = event.target.closest("[data-photo-index]");
  if (!button) return;
  event.preventDefault();
  event.stopPropagation();
  showPhoto(selected, Number(button.dataset.photoIndex), null, button.querySelector("img"));
}
function sizeDetailTray() {
  const detail = $("#detail");
  if (!detail || detail.hidden || !matchMedia("(min-width:681px)").matches) {
    detail?.style.removeProperty("--detail-max-height");
    return;
  }
  const viewportHeight = window.visualViewport?.height || window.innerHeight,
    top = Math.max(120, detail.getBoundingClientRect().top),
    available = Math.max(120, Math.floor(viewportHeight - top - 24));
  detail.style.setProperty("--detail-max-height", `${available}px`);
}
function bindRecipeScaling(recipe) {
  const section = $("#detail .recipe-ingredients");
  if (!section) return;
  const input = $("#recipeScale"),
    status = section.querySelector(".scale-status"),
    base = Number(recipe.servings) || 0;
  const update = (factor) => {
    if (!Number.isFinite(factor) || factor <= 0 || factor > 1000) return;
    recipeScales.set(recipe.id, factor);
    const scaled = factor !== 1;
    if (input) input.value = Math.round(base * factor * 100) / 100;
    section.classList.toggle("scaled", scaled);
    $$("#detail [data-original-amount]").forEach(
      (el) => (el.textContent = scaleIngredientAmount(el.dataset.originalAmount, factor)),
    );
    section
      .querySelectorAll("[data-scale]")
      .forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.scale) === factor)));
    status.hidden = !scaled;
    status.innerHTML = scaled
      ? `${base ? `Scaled from ${e(base)} servings` : `Showing ${e(multiplierLabel(factor))} amounts`}. Amounts written in the method stay as they are. <button type="button" class="text-button" data-scale-reset>Reset</button>`
      : "";
  };
  section.addEventListener("click", (event) => {
    const button = event.target.closest("[data-scale],[data-scale-step],[data-scale-reset]");
    if (!button) return;
    if (button.dataset.scaleReset !== undefined) return update(1);
    if (button.dataset.scale) return update(Number(button.dataset.scale));
    const current = Math.round(base * (recipeScales.get(recipe.id) || 1));
    update(Math.max(1, current + Number(button.dataset.scaleStep)) / base);
  });
  if (input) {
    const commit = () => {
      const value = Number(String(input.value).replace(",", "."));
      if (value > 0) update(value / base);
      else update(recipeScales.get(recipe.id) || 1);
    };
    input.onchange = commit;
    input.onkeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      }
    };
    input.onfocus = () => input.select();
  }
  update(recipeScales.get(recipe.id) || 1);
}
function inlineTitle(record) {
  const head = $("#detail .detail-head"),
    h = head?.querySelector("h2");
  if (!h || head.querySelector("form")) return;
  const form = document.createElement("form");
  form.className = "inline-edit-form";
  form.innerHTML =
    '<input name="title" maxlength="300" required value="' +
    e(record.title) +
    '"><button class="primary">Save</button><button type="button" class="ghost">Cancel</button><p class="form-error"></p>';
  h.hidden = true;
  head.prepend(form);
  form.elements.title.focus();
  form.querySelector(".ghost").onclick = () => {
    form.remove();
    h.hidden = false;
  };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const title = form.elements.title.value.trim();
    if (!title) return;
    const button = form.querySelector(".primary");
    button.disabled = true;
    try {
      await save({ ...record, title }, { base: record, waitForServer: false });
      form.remove();
      renderDetail();
      renderList();
      toast("Title updated", async () => {
        const current = get(record.id);
        if (!current || current.title !== title) throw Error("Title changed since editing.");
        await save({ ...current, title: record.title }, { base: current });
        renderDetail();
      });
    } catch (err) {
      form.querySelector(".form-error").textContent = err.message;
      button.disabled = false;
    }
  };
}
function renderDetail() {
  const detail = $("#detail"),
    workspace = $("#workspace");
  const previous = get(selected);
  if (isNoteHub(previous) && !detail.hidden) hubState(previous).scrollTop = detail.scrollTop;
  const r = !["settings", "tools", "todos"].includes(tab) ? get(selected) : null;
  const hasDetail = !!r && !r.deleted;
  workspace.classList.toggle("show-detail", hasDetail);
  $("#app").classList.toggle("detail-open", hasDetail);
  workspace.classList.toggle("browsing", !hasDetail);
  $("main").classList.toggle("recipe-detail", hasDetail && r.type === "recipe");
  $("main").classList.toggle("note-hub-open", hasDetail && isNoteHub(r));
  detail.classList.toggle("car-detail", hasDetail && r.type === "car");
  detail.classList.toggle("ingredient-detail", hasDetail && r.type === "ingredient");
  detail.classList.toggle("note-hub-detail", hasDetail && isNoteHub(r));
  detail.classList.remove("blank");
  detail.hidden = !hasDetail;
  if (!hasDetail) {
    detail.replaceChildren();
    return;
  }
  const sourceRow = $("#list").querySelector(`[data-open="${CSS.escape(r.id)}"]`);
  detail.style.setProperty(
    "--detail-accent",
    sourceRow?.style.getPropertyValue("--band-top") ||
      sourceRow?.style.getPropertyValue("--band") ||
      "var(--tab)",
  );
  let body = "";
  if (r.type === "recipe") {
    const servings = Number(r.servings) || 0,
      log = cookLog(r),
      side = `${recipeIngredientsMarkup(r)}${reading(r.recipeIngredients?.length ? "Legacy ingredients" : "Ingredients", r.ingredients, r.richText)}`;
    body = `${photoMarkup(r.photos, r.coverPhotoId, new Set(log.map((entry) => entry.photoId).filter(Boolean)))}<div class="detail-head"><h2>${e(title(r))}</h2></div><p class="sub recipe-meta">${[
      recipeCategory(r),
      servings ? `${servings} ${servings === 1 ? "serving" : "servings"}` : "",
      log.length > 1 ? `Made ${log.length} times` : "",
      `${log.length ? "Last made " : ""}${dateLabel(lastMade(r))}`,
    ]
      .filter(Boolean)
      .map((part) => `<span>${e(part)}</span>`)
      .join(
        "",
      )}</p><div class="recipe-columns ${side ? "two" : ""}">${side ? `<div class="recipe-side">${side}</div>` : ""}<div class="recipe-main">${methodMarkup(r)}${reading("Notes", r.body, r.richText)}${cookLogMarkup(r)}</div></div>`;
  } else if (r.type === "ingredient") {
    body = ingredientDetailMarkup(r);
  } else if (r.type === "note") {
    body = isNoteHub(r)
      ? renderNoteHub(r)
      : `<p class="sub">${e(noteCategory(r))} · ${e(noteUpdatedLabel(r))}</p><div class="reading ${r.richText ? "rich-reading" : ""}">${r.richText ? linkifyRichHTML(r.body) : linkify(r.body)}</div>`;
  } else if (r.type === "car") {
    const logs = listType("maintenance")
        .filter((l) => l.carId === r.id)
        .sort(byDate),
      reminders = listType("reminder")
        .filter((l) => l.carId === r.id && !l.done)
        .sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
    body = `<p class="sub">${e([r.year, r.make, r.model].filter(Boolean).join(" "))}${r.owner ? " · " + e(r.owner) : ""}</p><p class="small car-ownership">${e(carOwnership(r))}</p>${carGallery(r)}${reading("Details", r.body, r.richText)}${odometerMarkup(r, logs)}${r.vin ? `<p>VIN · ${e(r.vin)}</p>` : ""}<h3>Upcoming maintenance</h3>${reminders.length ? reminders.map((l) => `<div class="reminder"><button data-child="${e(l.id)}"><b>${e(l.title)}</b><small>${e(dateLabel(l.date) || "No date")}${l.mileage ? " · " + Number(l.mileage).toLocaleString() + " " + e(r.unit || "mi") : ""}${l.date && l.date < localDate() ? " · Overdue" : ""}</small></button><button class="reminder-done" data-reminder-done="${e(l.id)}" aria-label="Mark ${e(l.title)} done">${icon("check")}<span>Mark done</span></button></div>`).join("") : '<p class="small">No upcoming maintenance.</p>'}<button class="secondary" id="addReminder">Add reminder</button><h3>Maintenance history</h3>${logs.length ? logs.map((l) => `<div class="reminder"><button data-child="${e(l.id)}"><b>${e(l.title)}</b><small>${e(maintenanceHistoryLabel(l))}${l.mileage ? " · " + Number(l.mileage).toLocaleString() + " " + e(r.unit || "mi") : ""}${l.cost ? " · $" + Number(l.cost).toFixed(2) : ""}</small></button></div>`).join("") : '<p class="small">No maintenance logged yet.</p>'}<button class="secondary" id="addMaintenance">Log maintenance</button>`;
  }
  const hero = r.type === "car" ? carHero(r) : r.type === "ingredient" ? ingredientHero(r) : "";
  const detailHeadAction =
    noteKind(r) === "photography"
      ? '<button class="primary hub-head-action" data-hub-action="add-photo-guide">Add Guide</button>'
      : r.type === "recipe"
        ? `<button class="icon-button" id="shareRecipe" aria-label="Share recipe">${icon("share")}</button>`
        : "";
  const hub = isNoteHub(r),
    detailActions = hub
      ? ""
      : r.type === "recipe"
        ? `<div class="detail-actions recipe-actions">${r.method ? `<button class="primary cook-start" data-start-cooking>${SMALL_ICONS.cook}<span>Start cooking</span></button>` : ""}<button class="secondary" id="editEntry">Edit recipe</button></div>`
        : `<div class="detail-actions"><button class="secondary" id="editEntry">Edit</button>${r.type === "ingredient" ? '<button class="ghost" id="mergeIngredient">Merge</button>' : ""}${r.type === "note" ? `<button class="ghost" id="pinNote">${r.pinned ? "Unpin" : "Pin note"}</button>` : ""}<button class="danger" id="deleteEntry">Delete</button></div>`;
  $("#detail").innerHTML =
    r.type === "recipe"
      ? `<div class="entry-content recipe-page ${recipeCover(r) ? "has-photo" : "no-photo"}"><div class="recipe-toolbar">${HAS_SYSTEM_BACK ? "" : `<button type="button" class="recipe-tool mobile-back" id="back" aria-label="Back">${SMALL_ICONS.back}</button>`}<span class="recipe-toolbar-space"></span><button type="button" class="recipe-tool" id="shareRecipe" aria-label="Share recipe">${icon("share")}</button><button type="button" class="recipe-tool" id="recipeMore" aria-label="More recipe actions" aria-haspopup="menu">${SMALL_ICONS.more}</button></div>${body}${detailActions}</div>`
      : `${hero}<div class="${r.type === "car" ? "car-content" : r.type === "ingredient" ? "ingredient-content" : "entry-content"}">${HAS_SYSTEM_BACK ? "" : '<button class="text-button mobile-back" id="back">‹ Back</button>'}<div class="detail-head"><h2>${e(title(r))}</h2>${!hub && r.type !== "ingredient" ? '<button class="ghost inline-title-button" id="inlineTitle" title="Edit title">Edit name</button>' : ""}${detailHeadAction}</div>${body}${detailActions}</div>`;
  $("#inlineTitle")?.addEventListener("click", () => inlineTitle(r));
  settleCachedPhotos($("#detail"));
  if (r.type === "recipe") bindRecipeScaling(r);
  $("#addOdometer")?.addEventListener("click", () => editOdometer(r));
  $$("[data-odo-edit]").forEach((b) => (b.onclick = () => editOdometer(r, b.dataset.odoEdit)));
  $("#addCarPhotos")?.addEventListener("click", () => {
    openEditor(r);
    $("#photoInput")?.click();
  });
  $("#back")?.addEventListener("click", appBack);
  $("#recipeMore")?.addEventListener("click", (event) => openRecipeMenu(r, event.currentTarget));
  $("#editEntry")?.addEventListener("click", () => openEditor(r));
  $("#shareRecipe")?.addEventListener("click", () => shareRecipeCard(r));
  $$("#detail [data-start-cooking]").forEach((button) => (button.onclick = () => openCookingMode(r)));
  $("#logCook")?.addEventListener("click", () => openCookLog(r.id));
  $$("#detail [data-cook-entry]").forEach(
    (button) => (button.onclick = () => openCookLog(r.id, button.dataset.cookEntry)),
  );
  $("#deleteEntry")?.addEventListener("click", () => removeRecord(r));
  $("#mergeIngredient")?.addEventListener("click", () => mergeIngredient(r));
  $("#pinNote")?.addEventListener("click", () => save({ ...r, pinned: !r.pinned }));
  $("#addReminder")?.addEventListener("click", () => openEditor(null, "reminder", r.id));
  $("#addMaintenance")?.addEventListener("click", () => openEditor(null, "maintenance", r.id));
  $$("[data-child]").forEach((b) => (b.onclick = () => openEditor(get(b.dataset.child))));
  $$("[data-reminder-done]").forEach(
    (b) =>
      (b.onclick = () =>
        collapseThen(b.closest(".reminder"), () => completeCarReminder(get(b.dataset.reminderDone), r.id))),
  );
  if (hub) {
    bindNoteHubActions(r);
    requestAnimationFrame(() => {
      detail.scrollTop = hubState(r).scrollTop;
    });
  }
  requestAnimationFrame(sizeDetailTray);
}
async function ask(title, message, action = "Continue", danger = false, cancelLabel = "Cancel") {
  const d = $("#confirm");
  d.innerHTML = `<div class="modal-head"><h2>${e(title)}</h2></div><div class="form-body"><p>${e(message)}</p></div><div class="form-actions"><button id="no" class="ghost">${e(cancelLabel)}</button><button id="yes" class="${danger ? "danger" : "primary"}">${e(action)}</button></div>`;
  d.showModal();
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      d.close();
      resolve(v);
    };
    $("#no").onclick = () => finish(false);
    $("#yes").onclick = () => finish(true);
    d.oncancel = (ev) => {
      ev.preventDefault();
      finish(false);
    };
  });
}
async function removeRecord(r) {
  if (r.type === "ingredient" && recipesUsing(r.id).length) {
    toast("This ingredient is used by recipes. Hide or merge it instead.");
    return;
  }
  const hub = isNoteHub(r),
    name = hub
      ? `“${r.title}”`
      : r.type === "car"
        ? "this car"
        : r.type === "note"
          ? "this note"
          : r.type === "ingredient"
            ? "this ingredient"
            : "this entry",
    message = hub
      ? "This permanently removes every section inside this rich reference. You can recreate an empty one later."
      : r.type === "car"
        ? "This also removes its maintenance logs and reminders."
        : "You can undo this immediately after deleting.";
  if (!(await ask(`Delete ${name}?`, message, "Delete", true))) return;
  let related = records.filter((x) => x.id === r.id || (r.type === "car" && x.carId === r.id));
  if (hub) {
    const linked = records.filter((item) => item.sourceHubId === r.id && !item.deleted);
    if (
      linked.length &&
      (await ask(
        "Delete linked To-Dos too?",
        `${linked.length} linked To-Do${linked.length === 1 ? "" : "s"} can be deleted with this reference, or kept as ordinary To-Dos.`,
        "Delete linked To-Dos",
        true,
        "Keep To-Dos",
      ))
    )
      related = related.concat(linked);
  }
  await persist(related.map((x) => ({ id: x.id, value: { ...x, deleted: true } })));
  selected = null;
  hubViewState.delete(r.id);
  writeViewHistory(true);
  renderList();
  renderDetail();
  toast("Deleted", () =>
    persist(
      related.map((x) => {
        const current = get(x.id);
        if (!current?.deleted || current.title !== x.title)
          throw Error("An entry has changed since deletion.");
        return { id: x.id, value: { ...x, updatedAt: new Date().toISOString() }, base: current };
      }),
    ),
  );
}
const draftStoragePrefix = "red-ridge-editor-draft-v1:";
function draftStore() {
  return trusted ? localStorage : sessionStorage;
}
function readDraft(key) {
  try {
    return JSON.parse(draftStore().getItem(draftStoragePrefix + key) || "null");
  } catch {
    return null;
  }
}
function clearDraft(key) {
  try {
    draftStore().removeItem(draftStoragePrefix + key);
  } catch {}
}
function clearAllDrafts() {
  for (const storage of [localStorage, sessionStorage])
    try {
      for (const key of Object.keys(storage)) if (key.startsWith(draftStoragePrefix)) storage.removeItem(key);
    } catch {}
}
function captureDraft(form, extra = {}) {
  const values = {};
  for (const el of form.elements) {
    if (!el.name || ["file", "submit", "button"].includes(el.type) || el.name.startsWith("ingredient"))
      continue;
    if (el.type === "checkbox") {
      values[el.name] ||= [];
      if (el.checked) values[el.name].push(el.value);
    } else values[el.name] = el.value;
  }
  for (const editor of form.querySelectorAll(".rich-editor"))
    values[editor.dataset.name] = sanitizeRichHTML(editor.innerHTML);
  const rows = [...form.querySelectorAll(".recipe-ingredient-row")].map((row) => ({
    id: row.dataset.rowId,
    name: row.querySelector("[name=ingredientName]").value,
    ingredientId: row.querySelector("[name=ingredientName]").dataset.ingredientId,
    amount: row.querySelector("[name=ingredientAmount]").value,
    notes: row.querySelector("[name=ingredientNotes]").value,
  }));
  return { values, rows, ...extra };
}
function restoreDraft(form, saved) {
  if (!saved?.values) return;
  for (const el of form.elements) {
    if (!el.name || !(el.name in saved.values) || el.type === "file") continue;
    const value = saved.values[el.name];
    if (el.type === "checkbox") el.checked = Array.isArray(value) && value.includes(el.value);
    else if (typeof value === "string") el.value = value;
  }
  for (const editor of form.querySelectorAll(".rich-editor"))
    if (typeof saved.values[editor.dataset.name] === "string")
      editor.innerHTML = sanitizeRichHTML(saved.values[editor.dataset.name]);
  const banner = document.createElement("p");
  banner.className = "draft-restored small";
  banner.textContent = "Recovered unfinished draft · review before saving. Reattach any new photo files.";
  form.querySelector(".modal-head")?.after(banner);
}
function storeDraft(key, form, extra) {
  try {
    draftStore().setItem(draftStoragePrefix + key, JSON.stringify(captureDraft(form, extra)));
  } catch {
    toast("Could not save the editing draft on this device.");
  }
}
function manageIngredientTags() {
  const existing = ingredientTags(),
    d = $("#editor");
  const row = (tag) =>
    `<div class="tag-manager-row" data-tag-id="${e(tag?.id || "")}"><input aria-label="Tag name" value="${e(tag?.title || "")}" maxlength="100" placeholder="Tag name" required><button type="button" class="danger remove-tag" aria-label="Remove tag">×</button></div>`;
  d.innerHTML = `<form><div class="modal-head"><h2>Ingredient tags</h2><button class="text-button" type="button" data-close aria-label="Close">×</button></div><div class="form-body"><p class="small">Tags group related ingredients, such as Alliums or Proteins. Renaming a tag updates every ingredient that uses it.</p><div id="tagRows">${existing.map(row).join("")}</div><button type="button" class="secondary" id="addTag">Add tag</button><p class="form-error" role="alert"></p></div><div class="form-actions"><button type="button" class="ghost" data-close>Cancel</button><button class="primary">Save</button></div></form>`;
  const form = d.querySelector("form"),
    rows = $("#tagRows"),
    bind = (element) => (element.querySelector(".remove-tag").onclick = () => element.remove());
  rows.querySelectorAll(".tag-manager-row").forEach(bind);
  $("#addTag").onclick = () => {
    rows.insertAdjacentHTML("beforeend", row());
    bind(rows.lastElementChild);
    rows.lastElementChild.querySelector("input").focus();
  };
  d.querySelectorAll("[data-close]").forEach((button) => (button.onclick = () => d.close()));
  form.onsubmit = async (event) => {
    event.preventDefault();
    const error = form.querySelector(".form-error");
    try {
      const values = [...rows.children].map((element) => ({
        id: element.dataset.tagId,
        title: element.querySelector("input").value.trim(),
      }));
      if (values.some((item) => !item.title)) throw Error("Every tag needs a name.");
      const lowered = values.map((item) => item.title.toLocaleLowerCase());
      if (new Set(lowered).size !== lowered.length) throw Error("Tag names must be unique.");
      const stamp = new Date().toISOString(),
        keptIds = new Set(),
        ops = [];
      for (const value of values) {
        const old = existing.find((tag) => tag.id === value.id);
        const id = old?.id || crypto.randomUUID();
        keptIds.add(id);
        ops.push({
          id,
          value: {
            id,
            type: "ingredientTag",
            title: value.title,
            createdAt: old?.createdAt || stamp,
            updatedAt: stamp,
          },
        });
      }
      const removed = existing.filter((tag) => !keptIds.has(tag.id));
      ops.push(...removed.map((tag) => ({ id: tag.id, value: { ...tag, deleted: true, updatedAt: stamp } })));
      for (const ingredient of ingredients()) {
        const tagIds = (ingredient.tagIds || []).filter((id) => !removed.some((tag) => tag.id === id));
        if (tagIds.length !== (ingredient.tagIds || []).length)
          ops.push({ id: ingredient.id, value: { ...ingredient, tagIds, updatedAt: stamp } });
      }
      await persist(ops);
      d.close();
      render();
      toast("Ingredient tags updated");
    } catch (caught) {
      error.textContent = caught.message;
    }
  };
  d.showModal();
}
function ingredientRichBody(item) {
  if (!item.body) return "";
  return item.richText ? sanitizeRichHTML(item.body) : `<p>${e(item.body).replace(/\r?\n/g, "<br>")}</p>`;
}
async function mergeIngredient(source) {
  const choices = ingredients().filter((item) => item.id !== source.id);
  if (!choices.length) {
    toast("Add another ingredient before merging.");
    return;
  }
  const d = $("#editor");
  d.innerHTML = `<form><div class="modal-head"><h2>Merge ${e(source.title)}</h2><button type="button" class="text-button" data-close aria-label="Close">×</button></div><div class="form-body">${select(
    "target",
    "Keep this ingredient",
    choices.map((item) => [item.id, item.title]),
    choices[0].id,
  )}<p class="small">All recipe links, tags, and aliases will move to the ingredient you keep. The original ingredient will be removed.</p><p class="form-error"></p></div><div class="form-actions"><button type="button" class="ghost" data-close>Cancel</button><button class="primary">Continue</button></div></form>`;
  d.querySelectorAll("[data-close]").forEach((button) => (button.onclick = () => d.close()));
  d.querySelector("form").onsubmit = async (event) => {
    event.preventDefault();
    const target = get(new FormData(event.target).get("target"));
    if (!target) return;
    d.close();
    if (
      !(await ask(
        "Merge ingredients?",
        `Replace ${source.title} with ${target.title} in every recipe?`,
        "Merge",
      ))
    )
      return;
    const stamp = new Date().toISOString(),
      aliases = [...(target.aliases || []), source.title, ...(source.aliases || [])].filter(
        (name, index, array) =>
          name.toLocaleLowerCase() !== target.title.toLocaleLowerCase() &&
          array.findIndex((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase()) === index,
      ),
      tags = [...new Set([...(target.tagIds || []), ...(source.tagIds || [])])],
      body =
        target.richText || source.richText
          ? [ingredientRichBody(target), ingredientRichBody(source)].filter(Boolean).join("<p></p>")
          : [target.body, source.body].filter(Boolean).join("\n\n"),
      substitutes = [target.substitutes, source.substitutes].filter(Boolean).join("\n"),
      merged = {
        ...target,
        aliases,
        tagIds: tags,
        body,
        substitutes,
        photos: target.photos?.length ? target.photos : source.photos || [],
        richText: !!(target.richText || source.richText),
        updatedAt: stamp,
      };
    const ops = [
      { id: merged.id, value: merged },
      { id: source.id, value: { ...source, deleted: true, updatedAt: stamp } },
    ];
    for (const recipe of recipesUsing(source.id))
      ops.push({
        id: recipe.id,
        value: {
          ...recipe,
          recipeIngredients: recipe.recipeIngredients.map((row) =>
            row.ingredientId === source.id ? { ...row, ingredientId: target.id } : row,
          ),
          updatedAt: stamp,
        },
      });
    await persist(ops);
    selected = target.id;
    foodView = "ingredients";
    writeViewHistory();
    render();
    toast(`Merged into ${target.title}`);
  };
  d.showModal();
}
function field(name, label, value = "", type = "text", required = false) {
  return `<label>${label}<input name="${name}" type="${type}" value="${e(value)}" ${required ? "required" : ""} ${type === "number" ? 'min="0" step="any"' : ""} ${type === "text" ? `maxlength="${FIELD_LIMITS[name] || 1000}"` : ""}></label>`;
}
function noteCategoryField(value = "General") {
  const categories = noteCategories();
  return `<label>Category<input name="category" type="text" value="${e(value)}" list="note-category-options" maxlength="100" autocomplete="off"><datalist id="note-category-options">${categories.map((category) => `<option value="${e(category)}"></option>`).join("")}</datalist><span class="small">Choose an existing category or type a new one.</span></label>`;
}
function area(name, label, value = "", max = 20000) {
  return `<label>${label}<textarea name="${name}" maxlength="${max}">${e(value)}</textarea></label>`;
}
function richArea(name, label, value = "", formatted = false, max = 20000) {
  const html = formatted ? sanitizeRichHTML(value) : e(value).replace(/\r?\n/g, "<br>");
  return `<div class="rich-field"><label for="rich-${name}">${label}</label><div id="rich-${name}" class="rich-editor" contenteditable="true" role="textbox" aria-label="${e(label)}" aria-multiline="true" data-name="${name}" data-max="${max}">${html}</div><textarea name="${name}" hidden>${e(sanitizeRichHTML(html))}</textarea></div>`;
}
function select(name, label, options, value) {
  return `<label>${label}<select name="${name}">${options.map(([v, l]) => `<option value="${v}" ${v === value ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
}
function photoKey(photo) {
  return typeof photo === "string" ? photo : photo?.id;
}
const CLOUDINARY_DELIVERY = {
  thumb: "f_auto,q_auto:eco,c_fill,g_auto,w_640,h_480",
  tiny: "f_auto,q_auto:eco,c_fill,g_auto,w_240,h_180",
  detail: "f_auto,q_auto,c_limit,w_1400,h_1400",
  lightbox: "f_auto,q_auto:good,c_limit,w_2400,h_2400",
};
function photoSource(photo, variant = "original") {
  const url = typeof photo === "string" ? photos.get(photo)?.data || "" : photo?.url || "";
  const transform = CLOUDINARY_DELIVERY[variant],
    marker = "/image/upload/";
  return transform && url.startsWith("https://res.cloudinary.com/") && url.includes(marker)
    ? url.replace(marker, `${marker}${transform}/`)
    : url;
}
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const canvasJPEG = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Could not resize this photo."))),
      "image/jpeg",
      0.9,
    ),
  );
function uploadRequest(url, form, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(Error("Cloudinary could not upload this photo."));
    request.onload = () => {
      let result = {};
      try {
        result = JSON.parse(request.responseText || "{}");
      } catch {}
      if (request.status < 200 || request.status >= 300) {
        reject(Error(result?.error?.message || "Cloudinary could not upload this photo."));
        return;
      }
      resolve(result);
    };
    request.send(form);
  });
}
async function uploadCloudinary(photo, type, onProgress) {
  if (!navigator.onLine)
    throw Error(
      "Connect to the internet to upload photos to Cloudinary. You can save the entry without photos while offline.",
    );
  const blob = photo.blob,
    remote =
      (type === "recipe" || type === "ingredient") && photo.remoteUrl
        ? validatePhotoUrl(photo.remoteUrl)
        : "";
  if (!remote && (!(blob instanceof Blob) || blob.size > MAX_IMAGE_BYTES))
    throw Error("This photo is still larger than 8 MB.");
  let authorization = {};
  try {
    const response = await fetch(UPLOAD_SIGNER, {
      method: "POST",
      headers: { Authorization: `Bearer ${await cloud.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    });
    try {
      authorization = await response.json();
    } catch {}
    if (!response.ok) throw Error(authorization?.error || "Photo upload authorization failed.");
  } catch (error) {
    throw Error(error.message || "Photo upload authorization failed.");
  }
  const { cloudName, apiKey, signature, parameters } = authorization,
    expectedFolder = {
      recipe: "Red Ridge/Recipes",
      ingredient: "Red Ridge/Ingredients",
      note: "Red Ridge/Notes",
      car: "Red Ridge/Cars",
      maintenance: "Red Ridge/Cars/Maintenance",
    }[type],
    keys = parameters && Object.keys(parameters).sort();
  if (
    !/^[A-Za-z0-9_-]+$/.test(cloudName || "") ||
    !/^[A-Za-z0-9_-]+$/.test(apiKey || "") ||
    !/^[a-f0-9]{40}$/.test(signature || "") ||
    JSON.stringify(keys) !==
      JSON.stringify(["asset_folder", "overwrite", "public_id", "timestamp", "upload_preset"]) ||
    parameters.asset_folder !== expectedFolder ||
    parameters.overwrite !== "false" ||
    !/^rr_[a-f0-9]{32}$/.test(parameters.public_id || "") ||
    !/^[0-9]{10}$/.test(parameters.timestamp || "") ||
    Math.abs(Date.now() / 1000 - Number(parameters.timestamp)) > 300 ||
    !/^[A-Za-z0-9_-]+$/.test(parameters.upload_preset || "")
  )
    throw Error("The upload service returned an invalid authorization.");
  const form = new FormData();
  if (remote) form.append("file", remote);
  else form.append("file", blob, photo.name || "red-ridge-photo.jpg");
  form.append("api_key", apiKey);
  form.append("signature", signature);
  for (const [key, value] of Object.entries(parameters)) form.append(key, value);
  const result = await uploadRequest(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    form,
    onProgress,
  );
  if (
    typeof result.secure_url !== "string" ||
    !result.secure_url.startsWith(`https://res.cloudinary.com/${cloudName}/image/upload/`) ||
    typeof result.public_id !== "string" ||
    result.public_id !== parameters.public_id
  )
    throw Error("Cloudinary returned an unexpected photo address.");
  return {
    id: photo.id,
    url: result.secure_url,
    publicId: result.public_id,
    width: Number(result.width) || null,
    height: Number(result.height) || null,
    bytes: Number(result.bytes) || null,
  };
}
async function compress(file, id = crypto.randomUUID()) {
  if (file.size > 80 * 1024 * 1024) throw Error("Choose photos smaller than 80 MB.");
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw Error("Use JPEG, PNG, WebP, or AVIF photos.");
  if (file.size <= MAX_IMAGE_BYTES)
    return {
      id,
      blob: file,
      previewUrl: URL.createObjectURL(file),
      name: file.name || "red-ridge-photo",
      bytes: file.size,
      status: "ready",
      progress: 0,
    };
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, Math.sqrt((MAX_IMAGE_BYTES * 0.9) / file.size)),
    w = Math.max(1, Math.floor(bitmap.width * scale)),
    h = Math.max(1, Math.floor(bitmap.height * scale)),
    blob;
  const canvas = document.createElement("canvas");
  for (let attempt = 0; attempt < 12; attempt++) {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    blob = await canvasJPEG(canvas);
    if (blob.size <= MAX_IMAGE_BYTES) break;
    const step = Math.min(0.9, Math.sqrt((MAX_IMAGE_BYTES * 0.9) / blob.size));
    w = Math.max(1, Math.floor(w * step));
    h = Math.max(1, Math.floor(h * step));
  }
  bitmap.close();
  if (!blob || blob.size > MAX_IMAGE_BYTES) throw Error("This photo could not be reduced below 8 MB.");
  return {
    id,
    blob,
    previewUrl: URL.createObjectURL(blob),
    name: "red-ridge-photo.jpg",
    bytes: blob.size,
    status: "ready",
    progress: 0,
  };
}
const activeIngredientPhotoUploads = new Set();
function ingredientPhotoDropTarget(event) {
  return event.target.closest?.("[data-ingredient-photo-drop]");
}
function setIngredientPhotoDropState(id, state, label) {
  document.querySelectorAll(`[data-ingredient-photo-drop="${CSS.escape(id)}"]`).forEach((target) => {
    target.classList.toggle("drag-over", state === "drag");
    target.classList.toggle("uploading", state === "upload");
    // Compact rows keep their name and show the message beside it.
    const message = target.querySelector(".ingredient-line-drop");
    if (message) message.textContent = label || "";
    else target.textContent = label || "Drop photo here";
  });
}
async function saveDroppedIngredientPhoto(id, file) {
  if (activeIngredientPhotoUploads.has(id)) return;
  const original = get(id);
  if (!original || original.type !== "ingredient" || original.deleted) return;
  if (original.photos?.length) {
    toast("This ingredient already has a photo. Use Edit to replace it.");
    return;
  }
  activeIngredientPhotoUploads.add(id);
  let prepared;
  try {
    setIngredientPhotoDropState(id, "upload", "Preparing…");
    prepared = await compress(file);
    setIngredientPhotoDropState(id, "upload", "Uploading 0%");
    const uploaded = await uploadCloudinary(prepared, "ingredient", (progress) =>
        setIngredientPhotoDropState(id, "upload", `Uploading ${progress}%`),
      ),
      latest = get(id);
    if (!latest || latest.deleted) throw Error("This ingredient no longer exists.");
    if (latest.photos?.length) throw Error("This ingredient already received a photo.");
    await save({ ...latest, photos: [uploaded] }, { waitForServer: navigator.onLine });
    renderList();
    renderDetail();
    toast("Ingredient photo added");
  } catch (error) {
    setIngredientPhotoDropState(id, "", null);
    toast(error.message || "The photo could not be added.");
  } finally {
    if (prepared?.previewUrl) URL.revokeObjectURL(prepared.previewUrl);
    activeIngredientPhotoUploads.delete(id);
  }
}
function bindIngredientPhotoDrops(container) {
  container.addEventListener("dragenter", (event) => {
    const target = ingredientPhotoDropTarget(event);
    if (!target) return;
    event.preventDefault();
    setIngredientPhotoDropState(target.dataset.ingredientPhotoDrop, "drag", "Drop to upload");
  });
  container.addEventListener("dragover", (event) => {
    const target = ingredientPhotoDropTarget(event);
    if (!target) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  container.addEventListener("dragleave", (event) => {
    const target = ingredientPhotoDropTarget(event);
    if (!target || target.contains(event.relatedTarget)) return;
    setIngredientPhotoDropState(target.dataset.ingredientPhotoDrop, "", null);
  });
  container.addEventListener("drop", (event) => {
    const target = ingredientPhotoDropTarget(event);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    suppressListClickUntil = performance.now() + 500;
    const files = [...event.dataTransfer.files];
    if (files.length !== 1) {
      setIngredientPhotoDropState(target.dataset.ingredientPhotoDrop, "", null);
      toast("Drop one photo at a time.");
      return;
    }
    saveDroppedIngredientPhoto(target.dataset.ingredientPhotoDrop, files[0]);
  });
}
function ingredientLookup(name, drafts = new Map(), excludeId = "") {
  const key = String(name || "")
    .trim()
    .toLocaleLowerCase();
  if (!key) return null;
  return (
    [...ingredients(), ...drafts.values()].find(
      (item) =>
        item.id !== excludeId &&
        [item.title, ...(item.aliases || [])].some(
          (value) => String(value).trim().toLocaleLowerCase() === key,
        ),
    ) || null
  );
}
function ingredientDatalist(drafts) {
  return `<datalist id="ingredient-options">${[...ingredients(), ...drafts.values()]
    .sort(alpha)
    .map((item) => `<option value="${e(item.title)}"></option>`)
    .join("")}</datalist>`;
}
function recipeIngredientRow(item = {}) {
  return `<div class="recipe-ingredient-row ${item.ingredientId || item.name || item.amount ? "" : "open"}" draggable="true" data-row-id="${e(item.id || crypto.randomUUID())}"><button type="button" class="ingredient-drag" aria-label="Move ingredient">⋮⋮</button><button type="button" class="ingredient-summary"></button><label class="ingredient-amount-field"><input aria-label="Amount" name="ingredientAmount" value="${e(item.amount || "")}" maxlength="100" placeholder="Amount"></label><label class="ingredient-name-field"><input aria-label="Ingredient" name="ingredientName" value="${e(item.ingredientId ? ingredientName(item.ingredientId) : item.name || "")}" data-ingredient-id="${e(item.ingredientId || "")}" list="ingredient-options" maxlength="200" autocomplete="off" placeholder="Ingredient"><button type="button" class="inline-ingredient-add" hidden></button></label><label class="ingredient-notes-field"><input aria-label="Notes" name="ingredientNotes" value="${e(item.notes || "")}" maxlength="300" placeholder="Notes"></label><button type="button" class="ingredient-remove" aria-label="Remove ingredient">×</button><button type="button" class="ingredient-done">Done</button></div>`;
}
function recipeIngredientEditor(recipe) {
  const rows = recipe.recipeIngredients?.length ? recipe.recipeIngredients : [{}];
  return `<fieldset class="recipe-ingredient-editor"><legend>Ingredients</legend><div id="recipeIngredientRows">${rows.map(recipeIngredientRow).join("")}</div><button type="button" class="secondary" id="addIngredientRow">Add ingredient</button></fieldset>`;
}
function bindRecipeIngredientEditor(form, drafts, markDirty) {
  const container = form.querySelector("#recipeIngredientRows");
  if (!container) return;
  const refreshOptions = () => {
    form.querySelector("#ingredient-options")?.remove();
    container.insertAdjacentHTML("afterend", ingredientDatalist(drafts));
  };
  const openRow = (row) => {
    for (const other of container.children) other.classList.toggle("open", other === row);
  };
  const bindRow = (row) => {
    const input = row.querySelector("[name=ingredientName]"),
      add = row.querySelector(".inline-ingredient-add");
    // On a phone each ingredient is one line until it is tapped (see .ingredient-summary).
    const value = (name) => row.querySelector(`[name=${name}]`).value.trim(),
      summary = row.querySelector(".ingredient-summary"),
      summarize = () => {
        const name = value("ingredientName"),
          note = !add.hidden ? "Not in Ingredients yet" : value("ingredientNotes");
        summary.classList.toggle("unresolved", !add.hidden);
        summary.innerHTML = `<strong>${e(name || "New ingredient")}</strong><span class="summary-amount">${e(value("ingredientAmount"))}</span>${note ? `<small>${e(note)}</small>` : ""}`;
      };
    summary.onclick = () => openRow(row);
    row.querySelector(".ingredient-done").onclick = () => row.classList.remove("open");
    row.addEventListener("input", summarize);
    const resolve = () => {
      const match = ingredientLookup(input.value, drafts);
      input.dataset.ingredientId = match?.id || "";
      const name = input.value.trim();
      add.hidden = !name || !!match;
      add.textContent = name ? `Add “${name}” to Ingredients` : "";
      summarize();
    };
    input.addEventListener("input", () => {
      resolve();
      markDirty();
    });
    input.addEventListener("change", resolve);
    add.onclick = () => {
      const name = input.value.trim();
      if (!name) return;
      const found = ingredientLookup(name, drafts);
      if (found) {
        input.dataset.ingredientId = found.id;
        input.value = found.title;
      } else {
        const item = {
          id: crypto.randomUUID(),
          type: "ingredient",
          title: name,
          aliases: [],
          tagIds: [],
          hidden: false,
          body: "",
          substitutes: "",
          photos: [],
          richText: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        drafts.set(item.id, item);
        input.dataset.ingredientId = item.id;
        input.value = item.title;
        refreshOptions();
      }
      add.hidden = true;
      summarize();
      markDirty();
    };
    row.querySelector(".ingredient-remove").onclick = () => {
      if (container.children.length === 1) {
        row.querySelectorAll("input").forEach((field) => (field.value = ""));
        input.dataset.ingredientId = "";
        resolve();
      } else row.remove();
      markDirty();
    };
    resolve();
  };
  container.querySelectorAll(".recipe-ingredient-row").forEach(bindRow);
  $("#addIngredientRow").onclick = () => {
    container.insertAdjacentHTML("beforeend", recipeIngredientRow());
    const row = container.lastElementChild;
    bindRow(row);
    openRow(row);
    row.querySelector("[name=ingredientAmount]").focus();
    markDirty();
  };
  let dragged = null;
  container.addEventListener("dragstart", (event) => {
    dragged = event.target.closest(".recipe-ingredient-row");
    if (!dragged) {
      event.preventDefault();
      return;
    }
    dragged.classList.add("dragging");
  });
  container.addEventListener("dragover", (event) => {
    if (!dragged) return;
    event.preventDefault();
    const target = event.target.closest(".recipe-ingredient-row");
    if (!target || target === dragged) return;
    const rect = target.getBoundingClientRect();
    container.insertBefore(dragged, event.clientY < rect.top + rect.height / 2 ? target : target.nextSibling);
  });
  container.addEventListener("dragend", () => {
    dragged?.classList.remove("dragging");
    dragged = null;
    markDirty();
  });
  container.addEventListener("keydown", (event) => {
    const handle = event.target.closest(".ingredient-drag");
    if (!handle || !event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const row = handle.closest(".recipe-ingredient-row"),
      sibling = event.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
    if (!sibling) return;
    if (event.key === "ArrowUp") container.insertBefore(row, sibling);
    else container.insertBefore(sibling, row);
    handle.focus();
    markDirty();
  });
  refreshOptions();
}
function collectRecipeIngredients(form, drafts) {
  const result = [];
  for (const row of form.querySelectorAll(".recipe-ingredient-row")) {
    const amount = row.querySelector("[name=ingredientAmount]").value.trim(),
      input = row.querySelector("[name=ingredientName]"),
      notes = row.querySelector("[name=ingredientNotes]").value.trim(),
      name = input.value.trim();
    if (!amount && !name && !notes) continue;
    let item = ingredientLookup(name, drafts);
    if (!item && input.dataset.ingredientId) item = get(input.dataset.ingredientId);
    if (!item) row.classList.add("open");
    if (!item) throw Error(`Choose “${name || "the ingredient"}” from the list or add it to Ingredients.`);
    result.push({ id: row.dataset.rowId || crypto.randomUUID(), ingredientId: item.id, amount, notes });
  }
  return result;
}
function ingredientFields(item) {
  const tags = ingredientTags();
  return `${field("title", "Ingredient name", item.title || "", "text", true)}${field("aliases", "Aliases (comma separated)", (item.aliases || []).join(", "))}${area("substitutes", "Substitutes", item.substitutes || "", 4000)}${richArea("body", "Cooking notes", item.body, item.richText)}<fieldset class="ingredient-tag-picker"><legend>Tags</legend>${tags.length ? tags.map((tag) => `<label class="check"><input type="checkbox" name="tagIds" value="${e(tag.id)}" ${(item.tagIds || []).includes(tag.id) ? "checked" : ""}>${e(tag.title)}</label>`).join("") : '<p class="small">No tags yet. Use Manage tags in the Ingredients tab.</p>'}</fieldset><label class="check"><input type="checkbox" name="hidden" ${item.hidden ? "checked" : ""}>Hide from the Ingredients list</label><p class="small">Hidden ingredients remain available in recipe autocomplete and direct links.</p>`;
}
function openEditor(record = null, kind = null, carId = null, prefill = null) {
  const type =
    kind ||
    record?.type ||
    (tab === "recipes"
      ? foodView === "ingredients"
        ? "ingredient"
        : "recipe"
      : { notes: "note", cars: "car", todos: "todo" }[tab]);
  if (!type) return;
  const r = record || prefill || {},
    d = $("#editor"),
    drafts = new Map(),
    draftKey = "entry:" + type + ":" + (record?.id || carId || "new"),
    saved = readDraft(draftKey),
    draftRecordId = record?.id || saved?.recordId || crypto.randomUUID();
  let attachmentIds = [...(record?.photos || [])],
    newPhotos = new Map(),
    removed = false;
  d.classList.toggle("note-editor", type === "note");
  let noteBody = "";
  let fields =
    type === "todo"
      ? `<label>To-Do<textarea class="todo-title" name="title" maxlength="300" rows="1" required autofocus>${e(r.title || "")}</textarea></label>`
      : type === "ingredient"
        ? ingredientFields(r)
        : field(
            "title",
            {
              recipe: "What did you cook?",
              note: "Title",
              car: "Name",
              maintenance: "What was done?",
              reminder: "What needs doing?",
            }[type],
            r.title || "",
            "text",
            true,
          );
  if (type === "recipe")
    fields +=
      select(
        "category",
        "Category",
        RECIPE_CATEGORIES.map((category) => [category, category]),
        recipeCategory(r),
      ) +
      field("date", "Date", r.date || localDate(), "date", true) +
      field("servings", "Original servings (optional)", r.servings || "", "number") +
      recipeIngredientEditor(r) +
      (r.ingredients ? richArea("ingredients", "Legacy ingredients", r.ingredients, r.richText) : "") +
      richArea("method", "Method", r.method, r.richText) +
      richArea("body", "Notes", r.body, r.richText);
  if (type === "note") {
    fields +=
      noteCategoryField(r.category || "General") +
      `<label class="check"><input name="pinned" type="checkbox" ${record?.pinned ? "checked" : ""}>Pin this note</label>`;
    noteBody = richArea("body", "Note", r.body, r.richText);
  }
  if (type === "car")
    fields += `<div class="two">${field("year", "Year", r.year, "number")}${field("make", "Make", r.make)}</div>${field("model", "Model / trim", r.model)}${field("owner", "Owner", r.owner)}${select(
      "status",
      "Ownership",
      [
        ["current", "Currently owned"],
        ["past", "Previously owned"],
      ],
      r.status || "current",
    )}<div class="two">${field("ownedFrom", "Owned from", r.ownedFrom, "date")}${field("ownedTo", "Owned until", r.ownedTo, "date")}</div><div class="two">${field("odometer", "Odometer", r.odometer, "number")}${select(
      "unit",
      "Units",
      [
        ["mi", "Miles"],
        ["km", "Kilometers"],
      ],
      r.unit || "mi",
    )}</div>${field("vin", "VIN", r.vin)}${richArea("body", "Details & memories", r.body, r.richText)}`;
  if (type === "todo")
    fields += `${!record ? '<label class="check recurring-check"><input name="recurring" type="checkbox">Set recurring</label>' : ""}<label><span id="todoDateLabel">Due date</span><input class="todo-date" name="date" type="text" value="${e(shortTodoDate(r.date))}" inputmode="numeric" autocomplete="off" placeholder="MM/DD/YY" maxlength="8" required></label>${
      !record
        ? `<div id="recurringFields" hidden>${select(
            "intervalMonths",
            "Frequency",
            Array.from({ length: 12 }, (_, i) => [String(i + 1), `Every ${i + 1} month${i ? "s" : ""}`]),
            "6",
          )}<p class="small">Each To-Do appears seven days before its due date. The schedule stays anchored to the start date.</p></div>`
        : ""
    }`;
  if (type === "maintenance" || type === "reminder")
    fields +=
      field(
        "date",
        type === "maintenance" ? "Date" : "Due date (optional)",
        r.date || (type === "maintenance" ? localDate() : ""),
        "date",
        type === "maintenance",
      ) +
      field(
        "mileage",
        type === "maintenance" ? "Odometer" : "Due at odometer (optional)",
        r.mileage,
        "number",
      ) +
      (type === "maintenance"
        ? field("cost", "Cost (USD)", r.cost, "number") + field("provider", "Shop / provider", r.provider)
        : "") +
      area("body", "Notes", r.body);
  const maxPhotos = type === "car" ? 100 : type === "ingredient" ? 1 : type === "recipe" ? 50 : 12;
  if (["recipe", "ingredient", "car", "maintenance"].includes(type))
    fields += `<label class="photo-drop-zone" id="photoDropZone"><input id="photoInput" type="file" accept="image/jpeg,image/png,image/webp,image/avif" ${maxPhotos > 1 ? "multiple" : ""}><span class="photo-drop-icon" aria-hidden="true">+</span><strong>${maxPhotos > 1 ? "Drop photos here or choose files" : "Drop a photo here or choose a file"}</strong><span>JPEG, PNG, WebP, or AVIF</span></label><p class="small">Photos up to 8 MB keep their original dimensions. Larger photos are scaled down until they fit. Images are never enlarged.${maxPhotos > 1 ? ` Select multiple photos at once. Up to ${maxPhotos} per entry.` : ""}</p><div id="attachments" class="photos"></div>`;
  const heading = `${record ? "Edit" : "New"} ${{ recipe: "recipe entry", ingredient: "ingredient", note: "note", car: "car", todo: "To-Do", maintenance: "maintenance log", reminder: "reminder" }[type]}`,
    actions = `${record && ["maintenance", "reminder", "todo"].includes(type) ? '<button type="button" class="danger" id="deleteChild">Delete</button>' : ""}${record?.type === "todo" && record.scheduleId ? '<button type="button" class="secondary" id="cancelTodoReminder">Cancel reminder</button>' : ""}${record?.type === "todo" ? `<button type="button" class="secondary" id="toggleTodo">${record.done ? "Restore" : "Complete"}</button>` : ""}<button type="button" class="ghost" data-close>Cancel</button><button class="primary" type="submit">Save</button>`;
  d.innerHTML =
    type === "note"
      ? `<form class="note-editor-form"><div class="modal-head"><h2>${e(heading)}</h2><button class="text-button" type="button" data-close aria-label="Close editor">×</button></div><div class="form-body note-editor-meta">${fields}<p class="form-error" role="alert"></p></div><div class="note-editor-content">${noteBody}</div><div class="form-actions">${actions}</div></form>`
      : `<form><div class="modal-head"><h2>${e(heading)}</h2><button class="text-button" type="button" data-close aria-label="Close editor">×</button></div><div class="form-body">${fields}${r.sourceHubId ? `<button type="button" class="ghost" id="openTodoSource">Open ${e(r.sourceLabel || "linked reference")}</button>` : ""}<p class="form-error" role="alert"></p></div><div class="form-actions">${actions}</div></form>`;
  let dirty = false,
    submitting = false;
  const form = d.querySelector("form");
  if (saved) {
    for (const item of saved.ingredients || []) drafts.set(item.id, item);
    const rows = form.querySelector("#recipeIngredientRows");
    if (rows && saved.rows?.length)
      rows.innerHTML = saved.rows
        .map((item) => recipeIngredientRow({ ...item, ingredientId: "", name: item.name }))
        .join("");
    restoreDraft(form, saved);
    dirty = true;
  }
  const markDirty = () => {
    dirty = true;
    storeDraft(draftKey, form, {
      recordId: draftRecordId,
      ingredients: [...drafts.values()],
      baseStamp: saved?.baseStamp || record?.updatedAt || "",
      baseRecord: saved?.baseRecord || record || null,
    });
  };
  form.oninput = markDirty;
  bindRichEditors(form, markDirty);
  bindRecipeIngredientEditor(form, drafts, markDirty);
  if (saved?.baseStamp && record && saved.baseStamp !== record.updatedAt) {
    form.querySelector(".draft-restored").textContent =
      "Recovered draft from an older version. Conflicting changes will not overwrite the saved entry.";
  }
  const releasePhoto = (photo) => {
    if (photo?.previewUrl) {
      URL.revokeObjectURL(photo.previewUrl);
      photo.previewUrl = "";
    }
  };
  const releasePreviews = () => newPhotos.forEach(releasePhoto);
  d.addEventListener("close", releasePreviews, { once: true });
  const close = async () => {
    if (submitting) return;
    if (dirty && !(await ask("Discard changes?", "Your unsaved changes will be lost.", "Discard", true)))
      return;
    clearDraft(draftKey);
    removed = true;
    d.close();
  };
  d.querySelectorAll("[data-close]").forEach((button) => (button.onclick = close));
  d.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  d.querySelector("[name=recurring]")?.addEventListener("change", (event) => {
    $("#recurringFields").hidden = !event.target.checked;
    $("#todoDateLabel").textContent = event.target.checked ? "Start date" : "Due date";
    dirty = true;
  });
  const statusText = (photo) =>
    photo?.status === "preparing"
      ? "Preparing…"
      : photo?.status === "uploading"
        ? `Uploading ${photo.progress || 0}%`
        : photo?.status === "error"
          ? photo.error || "Photo failed"
          : photo?.status === "uploaded"
            ? "Uploaded"
            : "Ready";
  const drawAttachments = () => {
    const area = $("#attachments");
    if (!area) return;
    area.innerHTML = attachmentIds
      .map((item) => {
        const key = photoKey(item),
          pendingPhoto = newPhotos.get(key),
          url = pendingPhoto?.previewUrl || photoSource(item, "tiny"),
          status = pendingPhoto ? statusText(pendingPhoto) : "";
        return `<div class="attachment" data-attachment-id="${e(key)}">${url ? `<img src="${e(url)}" alt="Attached photo" loading="lazy" decoding="async">` : '<span class="attachment-placeholder">Preparing photo…</span>'}${pendingPhoto ? `<span class="attachment-status ${pendingPhoto.status === "error" ? "error" : ""}">${e(status)}</span>${pendingPhoto.status === "uploading" ? `<span class="attachment-progress"><i style="width:${Math.max(0, Math.min(100, pendingPhoto.progress || 0))}%"></i></span>` : ""}${pendingPhoto.status === "error" ? `<button type="button" class="attachment-retry" data-retry-photo="${e(key)}">Retry</button>` : ""}` : ""}<button type="button" class="attachment-remove" data-remove-photo="${e(key)}" aria-label="Remove photo">×</button></div>`;
      })
      .join("");
  };
  const updateAttachmentStatus = (photo) => {
    const card = $("#attachments")?.querySelector(`[data-attachment-id="${CSS.escape(photo.id)}"]`),
      status = card?.querySelector(".attachment-status"),
      bar = card?.querySelector(".attachment-progress i");
    if (status) status.textContent = statusText(photo);
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, photo.progress || 0))}%`;
  };
  const preparePhoto = async (file, id) => {
    const previous = newPhotos.get(id);
    releasePhoto(previous);
    newPhotos.set(id, { id, file, name: file.name || "red-ridge-photo", status: "preparing", progress: 0 });
    drawAttachments();
    try {
      const photo = await compress(file, id);
      photo.file = file;
      newPhotos.set(id, photo);
    } catch (error) {
      newPhotos.set(id, {
        id,
        file,
        name: file.name || "red-ridge-photo",
        status: "error",
        progress: 0,
        error: error.message,
      });
    }
    if (!removed) drawAttachments();
  };
  const attachmentArea = $("#attachments");
  attachmentArea?.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove-photo]"),
      retry = event.target.closest("[data-retry-photo]");
    if (remove) {
      const key = remove.dataset.removePhoto;
      releasePhoto(newPhotos.get(key));
      newPhotos.delete(key);
      attachmentIds = attachmentIds.filter((item) => photoKey(item) !== key);
      dirty = true;
      drawAttachments();
      return;
    }
    if (retry) {
      const photo = newPhotos.get(retry.dataset.retryPhoto);
      if (photo?.file) preparePhoto(photo.file, photo.id);
    }
  });
  drawAttachments();
  const photoInput = $("#photoInput"),
    dropZone = $("#photoDropZone");
  if (photoInput && dropZone) {
    const processPhotos = async (files) => {
      files = [...files];
      if (!files.length) return;
      const button = form.querySelector("[type=submit]");
      button.disabled = true;
      photoInput.disabled = true;
      dropZone.classList.add("processing");
      try {
        if (attachmentIds.length + files.length > maxPhotos)
          throw Error(`Keep up to ${maxPhotos} photo${maxPhotos === 1 ? "" : "s"} per entry.`);
        const queued = files.map((file) => ({ file, id: crypto.randomUUID() }));
        for (const { file, id } of queued) {
          attachmentIds.push(id);
          newPhotos.set(id, {
            id,
            file,
            name: file.name || "red-ridge-photo",
            status: "preparing",
            progress: 0,
          });
        }
        dirty = true;
        drawAttachments();
        for (const { file, id } of queued) {
          if (removed) return;
          await preparePhoto(file, id);
        }
        form.querySelector(".form-error").textContent = "";
      } catch (error) {
        form.querySelector(".form-error").textContent = error.message;
      } finally {
        button.disabled = false;
        photoInput.disabled = false;
        photoInput.value = "";
        dropZone.classList.remove("processing", "drag-over");
      }
    };
    photoInput.addEventListener("change", (event) => processPhotos(event.target.files));
    for (const name of ["dragenter", "dragover"])
      dropZone.addEventListener(name, (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        dropZone.classList.add("drag-over");
      });
    dropZone.addEventListener("dragleave", (event) => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove("drag-over");
    });
    dropZone.addEventListener("drop", (event) => {
      event.preventDefault();
      dropZone.classList.remove("drag-over");
      processPhotos(event.dataTransfer.files);
    });
  }
  $("#deleteChild")?.addEventListener("click", async () => {
    d.close();
    if (record.type === "todo") await removeTodo(record);
    else await removeRecord(record);
  });
  $("#toggleTodo")?.addEventListener("click", async () => {
    await setTodoDone(record, !record.done);
    d.close();
  });
  $("#cancelTodoReminder")?.addEventListener("click", async () => {
    const schedule = get(record.scheduleId);
    d.close();
    await cancelSchedule(schedule);
  });
  $("#openTodoSource")?.addEventListener("click", () => {
    d.close();
    tab = "notes";
    filter = "all";
    selected = r.sourceHubId;
    writeViewHistory();
    render();
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    submitting = true;
    const button = form.querySelector("[type=submit]"),
      error = form.querySelector(".form-error");
    button.disabled = true;
    try {
      if (
        saved?.baseStamp &&
        record &&
        saved.baseStamp !== record.updatedAt &&
        !saved.baseRecord &&
        !(await ask(
          "Older draft",
          "This draft was created from an older saved version. Saving may overwrite fields changed elsewhere. Continue?",
          "Save draft",
        ))
      )
        return;
      const data = new FormData(form),
        val = (name) => String(data.get(name) || "").trim();
      if (!val("title")) throw Error("Add a title first.");
      const stamp = new Date().toISOString();
      let next = {
        ...(saved?.baseRecord || record),
        id: draftRecordId,
        type,
        title: val("title"),
        createdAt: record?.createdAt || stamp,
        updatedAt: stamp,
      };
      const fieldsByType = {
        recipe: ["category", "date", "ingredients", "method", "body"],
        ingredient: ["substitutes", "body"],
        note: ["category", "body"],
        car: [
          "year",
          "make",
          "model",
          "owner",
          "status",
          "ownedFrom",
          "ownedTo",
          "odometer",
          "unit",
          "vin",
          "body",
        ],
        todo: ["date"],
        maintenance: ["date", "mileage", "cost", "provider", "body"],
        reminder: ["date", "mileage", "body"],
      };
      for (const key of fieldsByType[type]) next[key] = val(key);
      if (type === "recipe") {
        next.recipeIngredients = collectRecipeIngredients(form, drafts);
        const servings = val("servings");
        if (
          servings &&
          (!Number.isFinite(Number(servings)) || Number(servings) <= 0 || Number(servings) > 1000)
        )
          throw Error("Enter a valid serving count.");
        const previous = saved?.baseRecord || record;
        if (Array.isArray(previous?.cookingIngredients)) {
          const named = (rows) =>
            (rows || []).map((row) => {
              const item = get(row.ingredientId) || drafts.get(row.ingredientId);
              return { ...row, name: item?.title || "", aliases: item?.aliases || [] };
            });
          next.cookingIngredients = updateStepAmounts(
            previous.cookingIngredients,
            named(previous.recipeIngredients),
            named(next.recipeIngredients),
          );
        }
        if (servings) next.servings = Number(servings);
        else delete next.servings;
      }
      if (type === "ingredient") {
        const duplicate = ingredientLookup(next.title, new Map(), next.id);
        if (duplicate) throw Error(`“${duplicate.title}” already uses that name or alias.`);
        next.aliases = val("aliases")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        const seen = new Set();
        next.aliases = next.aliases.filter((value) => {
          const key = value.toLocaleLowerCase();
          if (seen.has(key) || key === next.title.toLocaleLowerCase()) return false;
          seen.add(key);
          return true;
        });
        for (const alias of next.aliases) {
          const conflict = ingredientLookup(alias, new Map(), next.id);
          if (conflict) throw Error(`“${alias}” is already used by ${conflict.title}.`);
        }
        next.tagIds = data.getAll("tagIds").map(String);
        next.hidden = data.has("hidden");
      }
      if (type === "car" && next.odometer !== "" && next.odometer !== record?.odometer) {
        const n = Number(next.odometer);
        if (!Number.isFinite(n) || n < 0) throw Error("Enter a valid odometer reading.");
        next.odometerReadings = [
          ...(record?.odometerReadings || []),
          { id: crypto.randomUUID(), date: localDate(), value: n, unit: next.unit || "mi" },
        ];
      }
      if (type === "car" && next.ownedFrom && next.ownedTo && next.ownedTo < next.ownedFrom)
        throw Error("Owned until must be after owned from.");
      if (type === "reminder" && !next.date && !next.mileage)
        throw Error("Add a due date or odometer reading.");
      if (["maintenance", "reminder"].includes(type)) {
        next.carId = record?.carId || carId;
        next.done = record?.done || false;
      }
      if (type === "maintenance") {
        next.mileageUnit = record?.mileageUnit || get(next.carId)?.unit || "mi";
        next.scheduledDate = record?.scheduledDate || "";
        next.completedDate = record?.completedDate || "";
        if (record?.completedAt) next.completedAt = record.completedAt;
      }
      if (type === "todo") {
        const date = parseTodoDate(next.date),
          order =
            record?.order ?? listType("todo").reduce((max, item) => Math.max(max, item.order || 0), -1) + 1,
          source = {
            sourceHubId: r.sourceHubId || "",
            sourceItemId: r.sourceItemId || "",
            sourceLabel: r.sourceLabel || "",
          };
        if (!record && data.has("recurring")) {
          const intervalMonths = Number(val("intervalMonths"));
          if (!Number.isInteger(intervalMonths) || intervalMonths < 1 || intervalMonths > 12)
            throw Error("Choose a frequency from 1 to 12 months.");
          next = {
            id: "schedule_" + draftRecordId,
            type: "todoSchedule",
            title: next.title,
            startDate: date,
            intervalMonths,
            order,
            ...source,
            createdAt: next.createdAt,
            updatedAt: next.updatedAt,
          };
        } else {
          next.date = date;
          next.done = record?.done || false;
          next.order = order;
          Object.assign(next, source);
          if (record?.scheduleId) {
            next.scheduleId = record.scheduleId;
            next.scheduledDate = record.scheduledDate;
          }
        }
      }
      if (["recipe", "ingredient", "car", "maintenance"].includes(type)) {
        for (let index = 0; index < attachmentIds.length; index++) {
          const item = attachmentIds[index],
            key = photoKey(item),
            pendingPhoto = newPhotos.get(key);
          if (!pendingPhoto) continue;
          if (!(pendingPhoto.blob instanceof Blob))
            throw Error("Retry or remove the failed photo before saving.");
          pendingPhoto.status = "uploading";
          pendingPhoto.progress = 0;
          pendingPhoto.error = "";
          drawAttachments();
          try {
            const uploaded = await uploadCloudinary(pendingPhoto, type, (progress) => {
              pendingPhoto.progress = progress;
              updateAttachmentStatus(pendingPhoto);
            });
            pendingPhoto.status = "uploaded";
            pendingPhoto.progress = 100;
            attachmentIds[index] = uploaded;
            releasePhoto(pendingPhoto);
            newPhotos.delete(key);
            drawAttachments();
          } catch (uploadError) {
            pendingPhoto.status = "error";
            pendingPhoto.error = uploadError.message;
            drawAttachments();
            throw Error(`${pendingPhoto.name}: ${uploadError.message}`);
          }
        }
        next.photos = [...attachmentIds];
        if (["recipe", "car"].includes(type))
          next.coverPhotoId = next.photos.some((photo) => photoKey(photo) === record?.coverPhotoId)
            ? record.coverPhotoId
            : photoKey(next.photos[0]) || "";
      }
      if (["recipe", "ingredient", "note", "car"].includes(type)) next.richText = true;
      if (type === "note") {
        next.pinned = data.has("pinned");
        const existing = noteCategories().find(
          (category) => category.toLocaleLowerCase() === next.category.toLocaleLowerCase(),
        );
        next.category = existing || next.category || "General";
      }
      const ops = [...drafts.values()].map((item) => ({ id: item.id, value: item }));
      ops.push({
        id: next.id,
        value: next,
        base: record && recordTables().byId.has(record.id) ? saved?.baseRecord || record : null,
      });
      await persist(ops, { waitForServer: navigator.onLine });
      if (["maintenance", "reminder"].includes(type)) {
        tab = "cars";
        selected = next.carId;
        writeViewHistory(true);
      } else if (!["todo"].includes(type)) {
        selected = next.id;
        writeViewHistory();
      }
      clearDraft(draftKey);
      dirty = false;
      removed = true;
      d.close();
      renderList();
      renderDetail();
      toast(
        next.type === "todoSchedule"
          ? "Recurring reminder created"
          : navigator.onLine
            ? "Saved to Firebase"
            : "Saved to offline queue",
      );
    } catch (caught) {
      if (
        caught.conflict &&
        failedOps.some((op) => op.id === draftRecordId || op.id === "schedule_" + draftRecordId)
      ) {
        // The edit is held with the rejected changes, so compare the two versions instead.
        clearDraft(draftKey);
        dirty = false;
        removed = true;
        d.close();
        openConflicts();
      } else error.textContent = caught.message;
    } finally {
      submitting = false;
      button.disabled = false;
    }
  };
  d.showModal();
  if (type === "todo") {
    const input = form.elements.title,
      dateInput = form.elements.date,
      resize = () => {
        input.style.height = "auto";
        input.style.height = Math.min(input.scrollHeight, 240) + "px";
        input.style.overflowY = input.scrollHeight > 240 ? "auto" : "hidden";
      };
    input.addEventListener("input", resize);
    dateInput.addEventListener("input", () => {
      const formatted = formatTodoDateInput(dateInput.value);
      if (dateInput.value !== formatted) dateInput.value = formatted;
    });
    resize();
    requestAnimationFrame(() => input.focus());
  }
}
$("#editor").addEventListener("close", () => {
  const d = $("#editor");
  d.oncancel = null;
  d.classList.remove("note-editor");
  setTimeout(() => {
    if (!d.open) d.innerHTML = "";
  }, 240);
});
document.addEventListener(
  "click",
  (event) => {
    const dialog = event.target;
    if (dialog?.tagName !== "DIALOG" || !dialog.open) return;
    const rect = dialog.getBoundingClientRect(),
      outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
    if (!outside) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.querySelector("#no,[data-close],#closeCloudinary,#closePhoto")?.click();
  },
  true,
);
function closeDetailTray() {
  if (!selected || ["settings", "tools", "todos"].includes(tab)) return false;
  selected = null;
  writeViewHistory();
  $("#list")
    .querySelectorAll("[data-open].selected")
    .forEach((item) => item.classList.remove("selected"));
  renderDetail();
  restoreListScroll();
  return true;
}
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || document.querySelector("dialog[open]") || !closeDetailTray()) return;
  event.preventDefault();
  event.stopPropagation();
});
$("#list").addEventListener("click", handleListOpen, true);
bindIngredientPhotoDrops($("#list"));
bindCategoryPaging();
bindTodoPullClear();
$("#detail").addEventListener("click", handleDetailFoodNav, true);
$("#detail").addEventListener("click", handleDetailPhoto, true);
bindIngredientPhotoDrops($("#detail"));
$("#detail").addEventListener("click", (event) => event.stopPropagation());
$("#detail").addEventListener(
  "scroll",
  () => {
    const note = get(selected);
    if (isNoteHub(note)) hubState(note).scrollTop = $("#detail").scrollTop;
  },
  { passive: true },
);
$("#add").onclick = () => (tab === "notes" ? openNoteCreator() : openEditor());
$("#home").onclick = () => {
  tab = "recipes";
  selected = null;
  filter = "all";
  query = "";
  writeViewHistory();
  render();
};
function entryCover(r) {
  return r.photos?.find((p) => photoKey(p) === r.coverPhotoId) || r.photos?.[0];
}
function recipeCover(r) {
  return entryCover(r);
}
// Ingredients without a photo get a tinted tile with their initial; the colour is stable per ingredient.
const INGREDIENT_TILES = ["#ff9277", "#ffd064", "#8fd694", "#85c8d8", "#85b9f2", "#c4a0eb"];
function ingredientTile(item) {
  const name = String(item.title || "").trim();
  let hash = 0;
  for (const c of String(item.id)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return `data-initial="${e(Array.from(name)[0]?.toLocaleUpperCase() || "?")}" style="--tile:${INGREDIENT_TILES[hash % INGREDIENT_TILES.length]}"`;
}
function ingredientCover(r) {
  return r.photos?.[0];
}
function ingredientHero(r) {
  const cover = ingredientCover(r),
    url = photoSource(cover, "detail");
  return url
    ? `<button class="ingredient-hero" data-photo-index="0" aria-label="Open photo of ${e(title(r))}"><img src="${e(url)}" alt="${e(title(r))}" decoding="async"></button>`
    : `<div class="ingredient-hero ingredient-hero-empty ingredient-photo-drop" data-ingredient-photo-drop="${e(r.id)}" ${ingredientTile(r)}>Drop photo here</div>`;
}
async function install() {
  if (installPrompt) {
    await installPrompt.prompt();
    installPrompt = null;
  } else toast("Use your browser menu → Install app or Add to Home Screen.");
}
window.addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  installPrompt = ev;
});
window.addEventListener("online", () => {
  lastSyncError = "";
  syncStatus();
});
window.addEventListener("offline", syncStatus);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelCategoryPaging();
});
window.addEventListener("pagehide", () => cancelCategoryPaging());
window.addEventListener("resize", sizeDetailTray);
window.addEventListener("resize", placeNavIndicator);
window.visualViewport?.addEventListener("resize", sizeDetailTray);
// Android home-screen shortcuts (manifest "shortcuts") open ./?new=todo|recipe|note once entries have loaded.
const shortcutKind = new URLSearchParams(location.search).get("new");
let pendingShortcut = ["todo", "recipe", "note"].includes(shortcutKind) ? shortcutKind : null;
if (shortcutKind !== null) history.replaceState(history.state, "", location.pathname + location.hash);
function openShortcut() {
  const kind = pendingShortcut;
  pendingShortcut = null;
  tab = kind === "todo" ? "todos" : kind === "note" ? "notes" : "recipes";
  if (kind === "recipe") foodView = "recipes";
  filter = "all";
  query = "";
  selected = null;
  writeViewHistory();
  render();
  openEditor(null, kind);
}
// The image and video tools are only downloaded the first time Tools opens.
function loadMediaTools() {
  if (mediaToolsPromise) return mediaToolsPromise;
  const host = $("#media-tools");
  host.inert = true;
  host.setAttribute("aria-busy", "true");
  mediaToolsPromise = Promise.all([
    import("./image-resizer.mjs?v=112-cooking-log-recipe-layout"),
    import("./video-converter.mjs?v=112-cooking-log-recipe-layout"),
  ])
    .then(([{ setupImageResizer }, { setupVideoConverter }]) => {
      setupImageResizer($("#image-tools"));
      return setupVideoConverter($("#video-tools"));
    })
    .catch((err) => {
      mediaToolsPromise = null;
      toast("Tools could not load. Check your connection and try again.");
      throw err;
    })
    .finally(() => {
      host.inert = false;
      host.removeAttribute("aria-busy");
    });
  return mediaToolsPromise;
}
$$("[data-media-tool]").forEach(
  (button) =>
    (button.onclick = () => {
      const videos = button.dataset.mediaTool === "videos";
      for (const option of $$("[data-media-tool]"))
        option.setAttribute("aria-pressed", String(option === button));
      $("#image-tools").hidden = videos;
      $("#video-tools").hidden = !videos;
      if (videos)
        loadMediaTools()
          .then((openVideoTools) => openVideoTools())
          .catch(() => {});
    }),
);
$("#undoRecent").onclick = runUndo;
$("#reviewChanges").onclick = () => openConflicts();
// Titles stop at the limit while typing or pasting, so say so as it gets close.
document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.name !== "title" || !(el.maxLength > 0)) return;
  let count = el.parentElement.querySelector(":scope > .char-count");
  if (el.value.length < el.maxLength * 0.9) return count?.remove();
  if (!count) {
    count = document.createElement("span");
    count.className = "char-count";
    count.setAttribute("role", "status");
    el.after(count);
  }
  count.textContent = `${el.value.length} of ${el.maxLength} characters`;
});
initializeViewHistory();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {
    $("#gateStatus").textContent =
      "Offline installation is unavailable in this browser. Online use still works.";
  });
const recipeInbox = createRecipeInbox({
  ready: () => !!user && loaded && !!cloud && !lastSyncError && !pending,
  ingredients,
  allIngredients: () => records.filter((record) => record.type === "ingredient"),
  recipes: () => listType("recipe"),
  get,
  persist,
  date: localDate,
  notify: toast,
  account: {
    peek: () => cloud.recipeInboxAccount.peek(),
    acquire: (...args) => cloud.recipeInboxAccount.acquire(...args),
    renew: (...args) => cloud.recipeInboxAccount.renew(...args),
    release: (...args) => cloud.recipeInboxAccount.release(...args),
    configure: (...args) => cloud.recipeInboxAccount.configure(...args),
  },
  uploadPhoto: ({ id, url, type = "recipe" }) => uploadCloudinary({ id, remoteUrl: url }, type),
});
let recipeInboxStarted = false;
function recipeInboxInitialSync() {
  if (recipeInboxStarted) return;
  recipeInboxStarted = true;
  recipeInbox.sync();
}
initCloud().catch(() => {});
window.addEventListener("beforeunload", (event) => {
  if ((!trusted || recoveryStorageError) && (failedOps.length || pending)) {
    event.preventDefault();
    event.returnValue = "";
  }
});

window.redRidgeClipper = createNoteClipper({
  ready: () => ({
    ready: !!user && loaded && !!cloud,
    code: !clipperAuthResolved ? "loading" : !user ? "auth" : !loaded ? "loading" : "ready",
    message: !clipperAuthResolved
      ? "Red Ridge is opening…"
      : !user
        ? "Open Red Ridge and sign in, then retry."
        : !loaded
          ? "Red Ridge is still loading your notes."
          : "",
  }),
  categories: noteCategories,
  get,
  save: (note) => persist([{ id: note.id, value: note }], { waitForServer: true }),
  show: (note) => {
    if (!$("#editor").open) {
      tab = "notes";
      filter = "all";
      query = "";
      selected = note.id;
      writeViewHistory();
      render();
    }
    toast("Note received from Clipper");
  },
});

// Shared with the feature modules. Modules change view state through these setters, because
// an imported binding cannot be assigned from another module.
export function setTab(value) {
  return (tab = value);
}
export function setSelected(value) {
  return (selected = value);
}
export function setFilter(value) {
  return (filter = value);
}
export function setFoodView(value) {
  return (foodView = value);
}
export function setQuery(value) {
  return (query = value);
}
export {
  recipeScales,
  $,
  $$,
  APP_BUILD,
  EASE_OUT,
  MAX_IMAGE_BYTES,
  NOTE_HUBS,
  area,
  ask,
  cancelScheduledRender,
  clearAllDrafts,
  clearDraft,
  cloud,
  commitList,
  compress,
  dateLabel,
  discardFailedOps,
  entryCover,
  failedOps,
  field,
  filter,
  get,
  inViewTransition,
  ingredientName,
  install,
  lastSyncError,
  latest,
  listType,
  loaded,
  missingNoteHubs,
  noteCategory,
  noteKind,
  noteUpdatedLabel,
  openEditor,
  pending,
  persist,
  photoKey,
  photoLoaded,
  photoSource,
  photos,
  readDraft,
  reading,
  recipeCategory,
  recipeCover,
  recipeInbox,
  recordTables,
  records,
  recoveryKey,
  reducedMotion,
  render,
  renderDetail,
  renderList,
  restoreDraft,
  richArea,
  save,
  select,
  selected,
  serverRecords,
  storeDraft,
  syncStatus,
  tab,
  title,
  toast,
  trusted,
  uploadCloudinary,
  user,
  withViewTransition,
  writeViewHistory,
};

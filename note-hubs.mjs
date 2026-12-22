import {
  $,
  $$,
  NOTE_HUBS,
  area,
  ask,
  cancelScheduledRender,
  clearDraft,
  compress,
  dateLabel,
  field,
  filter,
  get,
  missingNoteHubs,
  noteCategory,
  noteKind,
  noteUpdatedLabel,
  openEditor,
  photoKey,
  photoSource,
  photos,
  readDraft,
  render,
  renderDetail,
  renderList,
  restoreDraft,
  richArea,
  save,
  select,
  selected,
  setFilter,
  setSelected,
  setTab,
  storeDraft,
  tab,
  title,
  toast,
  uploadCloudinary,
  writeViewHistory,
} from "./app.js?v=112-cooking-log-recipe-layout";
import {
  escapeHTML as e,
  linkify,
  localDate,
  stablePackingId,
} from "./core.mjs?v=112-cooking-log-recipe-layout";
import { showNestedHubPhoto } from "./photo-viewer.mjs?v=112-cooking-log-recipe-layout";
import {
  bindRichEditors,
  linkifyRichHTML,
  sanitizeRichHTML,
} from "./rich-text.mjs?v=112-cooking-log-recipe-layout";
import { TODO_MOTION } from "./todos.mjs?v=112-cooking-log-recipe-layout";
const hubViewState = new Map();
const hubArray = (note, key) => (Array.isArray(note?.[key]) ? note[key] : []);
const hubState = (note) => {
  if (!hubViewState.has(note.id))
    hubViewState.set(note.id, { tab: noteKind(note) === "homeManual" ? "items" : "", scrollTop: 0 });
  return hubViewState.get(note.id);
};
const hubRich = (value) => (value ? `<div class="reading rich-reading">${linkifyRichHTML(value)}</div>` : "");
const hubPhotos = (items, ownerId, captions = []) =>
  (items || []).length
    ? `<div class="hub-photo-strip">${items
        .map((photo, index) => {
          const url = photoSource(photo, "thumb"),
            caption = captions[index] || "";
          return url
            ? `<button type="button" data-hub-photo="${index}" data-hub-photo-owner="${e(ownerId)}"><img src="${e(url)}" alt="${e(caption)}" loading="lazy" decoding="async">${caption ? `<span>${e(caption)}</span>` : ""}</button>`
            : "";
        })
        .join("")}</div>`
    : "";
function hubTabs(note, tabs) {
  const state = hubState(note);
  if (!tabs.some(([key]) => key === state.tab)) state.tab = tabs[0][0];
  return `<div class="hub-tabs" role="tablist">${tabs.map(([key, label, count]) => `<button type="button" class="${state.tab === key ? "active" : ""}" data-hub-tab="${key}" role="tab" aria-selected="${state.tab === key}">${e(label)}${Number.isFinite(count) ? ` <span>${count}</span>` : ""}</button>`).join("")}</div>`;
}
function homeHubMarkup(note) {
  const state = hubState(note),
    items = hubArray(note, "homeItems"),
    history = hubArray(note, "homeHistory")
      .slice()
      .sort((a, b) =>
        String(b.completedDate || b.date || "").localeCompare(String(a.completedDate || a.date || "")),
      ),
    contacts = hubArray(note, "homeContacts");
  const tabs = hubTabs(note, [
    ["items", "Home", items.length],
    ["maintenance", "Maintenance", history.length],
    ["contacts", "Contacts", contacts.length],
  ]);
  let content = "";
  if (state.tab === "items")
    content = `<div class="hub-toolbar"><button class="primary" data-hub-action="add-home-item">Add item</button></div>${items.length ? `<div class="hub-card-grid">${items.map((item) => `<article class="hub-card">${hubPhotos(item.photos, item.id)}<div class="hub-card-body"><p class="hub-kicker">${e([item.kind, item.location].filter(Boolean).join(" · ") || "Home item")}</p><h3>${e(item.title || "Untitled item")}</h3>${item.fields?.length ? `<dl class="hub-facts">${item.fields.map((field) => `<div><dt>${e(field.label)}</dt><dd>${linkify(field.value)}</dd></div>`).join("")}</dl>` : ""}${[item.purchaseDate && `Purchased ${dateLabel(item.purchaseDate)}`, item.warrantyDate && `Warranty until ${dateLabel(item.warrantyDate)}`, item.seller, item.price].filter(Boolean).length ? `<p class="small">${e([item.purchaseDate && `Purchased ${dateLabel(item.purchaseDate)}`, item.warrantyDate && `Warranty until ${dateLabel(item.warrantyDate)}`, item.seller, item.price && `$${item.price}`].filter(Boolean).join(" · "))}</p>` : ""}${hubRich(item.body)}${item.links?.length ? `<div class="hub-links">${item.links.map((link) => `<a href="${e(link.url)}" target="_blank" rel="noopener noreferrer">${e(link.label || link.url)}</a>`).join("")}</div>` : ""}<div class="hub-card-actions"><button class="ghost" data-hub-action="edit-home-item" data-item-id="${e(item.id)}">Edit</button><button class="ghost" data-hub-action="home-todo" data-item-id="${e(item.id)}">Create To-Do</button><button class="danger text-button" data-hub-action="delete-home-item" data-item-id="${e(item.id)}">Delete</button></div></div></article>`).join("")}</div>` : '<div class="hub-empty"><h3>Start your home manual.</h3><p>Add a room, appliance, system, finish, or anything you may need to remember later.</p></div>'}`;
  if (state.tab === "maintenance")
    content = `<div class="hub-toolbar"><p>A single history across everything in your home.</p><button class="primary" data-hub-action="add-home-history">Log maintenance</button></div>${
      history.length
        ? `<div class="hub-timeline">${history
            .map((item) => {
              const source = items.find((entry) => entry.id === item.itemId);
              return `<article><time>${e(dateLabel(item.completedDate || item.date))}</time><div><h3>${e(item.title || "Maintenance")}</h3><p class="small">${e([source?.title, item.provider, item.cost && `$${item.cost}`].filter(Boolean).join(" · "))}</p>${item.scheduledDate ? `<p class="small">Originally due ${e(dateLabel(item.scheduledDate))}</p>` : ""}${hubRich(item.body)}<button class="ghost" data-hub-action="edit-home-history" data-item-id="${e(item.id)}">Edit</button><button class="danger text-button" data-hub-action="delete-home-history" data-item-id="${e(item.id)}">Delete</button></div></article>`;
            })
            .join("")}</div>`
        : '<div class="hub-empty"><h3>No maintenance history yet.</h3><p>Completed linked To-Dos can be added here automatically.</p></div>'
    }`;
  if (state.tab === "contacts")
    content = `<div class="hub-toolbar"><p>Tradespeople, shops, utilities, and other home contacts.</p><button class="primary" data-hub-action="add-home-contact">Add contact</button></div>${contacts.length ? `<div class="hub-card-grid compact">${contacts.map((item) => `<article class="hub-card"><div class="hub-card-body"><p class="hub-kicker">${e(item.role || "Contact")}</p><h3>${e(item.name || "Untitled contact")}</h3>${item.phone ? `<a href="tel:${e(item.phone)}">${e(item.phone)}</a>` : ""}${item.email ? `<a href="mailto:${e(item.email)}">${e(item.email)}</a>` : ""}${item.url ? `<a href="${e(item.url)}" target="_blank" rel="noopener noreferrer">Website</a>` : ""}${hubRich(item.body)}<div class="hub-card-actions"><button class="ghost" data-hub-action="edit-home-contact" data-item-id="${e(item.id)}">Edit</button><button class="danger text-button" data-hub-action="delete-home-contact" data-item-id="${e(item.id)}">Delete</button></div></div></article>`).join("")}</div>` : '<div class="hub-empty"><h3>No contacts yet.</h3><p>Keep the people and providers you trust close at hand.</p></div>'}`;
  return `${tabs}<div class="hub-panel">${content}</div>`;
}
const packingAlpha = (a, b) =>
  String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
// Pre-simplification records kept a master Template plus separate per-trip checklists. Only the
// Template survives the merge into one list; any trips and their checked-off state are dropped.
function legacyPackingTemplateItems(note) {
  const source = Array.isArray(note?.packingTemplate)
    ? note.packingTemplate
    : hubArray(note, "packingPacks").flatMap((pack) =>
        (pack.sections || []).flatMap((section) => section.items || []),
      );
  const seen = new Set(),
    result = [];
  for (const item of source) {
    const title = String(item?.title || "").trim(),
      key = title.toLocaleLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    result.push({ id: item.id || stablePackingId(note.id, result.length), title, done: false });
  }
  return result;
}
function packingItems(note) {
  const source = Array.isArray(note?.packingItems) ? note.packingItems : legacyPackingTemplateItems(note);
  return source
    .map((item, index) => ({
      id: item.id || stablePackingId(note.id, index),
      title: String(item.title || "").trim(),
      done: !!item.done,
    }))
    .filter((item) => item.title);
}
function packingItemMarkup(item) {
  return `<li class="packing-trip-wrap ${item.done ? "done" : ""}" data-packing-item-id="${e(item.id)}"><div class="underlay complete"><span>✓ ${item.done ? "Restore" : "Complete"}</span></div><div class="underlay delete"><span>Delete ×</span></div><div class="packing-trip-row" tabindex="0" role="button" aria-label="Edit ${e(item.title)}"><strong data-text="${e(item.title)}">${e(item.title)}</strong></div></li>`;
}
function packingHubMarkup(note) {
  const items = packingItems(note).sort((a, b) => Number(a.done) - Number(b.done) || packingAlpha(a, b)),
    doneCount = items.filter((item) => item.done).length;
  return `<div class="hub-panel packing-panel"><div class="packing-trip-toolbar"><button class="secondary" id="addPackingItem">Add item</button><button class="ghost" id="resetPackingList">Reset</button></div><p class="small packing-trip-progress">${doneCount} of ${items.length} completed</p><ul class="packing-trip-list" id="packingItemList">${items.map(packingItemMarkup).join("")}</ul>${items.length ? "" : '<div class="hub-empty"><h3>Your packing list is empty.</h3><p>Add the first item to your packing list.</p></div>'}</div>`;
}
function photographyHubMarkup(note) {
  const guides = hubArray(note, "photoGuides"),
    state = hubState(note);
  if (!guides.length) {
    state.tab = "";
    return '<div class="hub-panel"><div class="hub-empty"><h3>Add a photography guide.</h3><p>Create a tab for a custom mode, technique, or field reference.</p></div></div>';
  }
  const tabs = hubTabs(
      note,
      guides.map((guide) => [`guide:${guide.id}`, guide.title || "Untitled guide"]),
    ),
    guide = guides.find((item) => `guide:${item.id}` === state.tab) || guides[0],
    equipment = [guide.camera, guide.lens].filter(Boolean).join(" · ");
  return `${tabs}<div class="hub-panel photography-guide-panel">${hubPhotos(guide.photos, guide.id)}<div class="photography-guide-content"><p class="hub-kicker">${e(equipment || "Photography guide")}</p><h3>${e(guide.title || "Untitled guide")}</h3>${guide.settings?.length ? `<dl class="hub-facts">${guide.settings.map((setting) => `<div><dt>${e(setting.label)}</dt><dd>${e(setting.value)}</dd></div>`).join("")}</dl>` : ""}${hubRich(guide.body)}<div class="hub-card-actions"><button class="ghost" data-hub-action="edit-photo-guide" data-item-id="${e(guide.id)}">Edit guide</button><button class="danger text-button" data-hub-action="delete-photo-guide" data-item-id="${e(guide.id)}">Delete guide</button></div></div></div>`;
}
function renderNoteHub(note) {
  const kind = noteKind(note);
  return `<p class="sub">${e(noteCategory(note))} · ${e(noteUpdatedLabel(note))}</p><div class="note-hub" data-hub-kind="${e(kind)}">${kind === "homeManual" ? homeHubMarkup(note) : kind === "packing" ? packingHubMarkup(note) : photographyHubMarkup(note)}</div>`;
}
function newNoteHub(kind) {
  const definition = NOTE_HUBS[kind],
    stamp = new Date().toISOString(),
    base = {
      id: definition.id,
      type: "note",
      noteKind: kind,
      title: definition.title,
      category: definition.category,
      pinned: false,
      createdAt: stamp,
      updatedAt: stamp,
    };
  if (kind === "homeManual") return { ...base, homeItems: [], homeHistory: [], homeContacts: [] };
  if (kind === "packing") return { ...base, packingItems: [] };
  return { ...base, photoGuides: [] };
}
function openNoteCreator() {
  const missing = missingNoteHubs();
  if (!missing.length) {
    openEditor(null, "note");
    return;
  }
  const d = $("#editor");
  d.innerHTML = `<div class="modal-head"><h2>New note</h2><button class="text-button" type="button" data-close aria-label="Close">×</button></div><div class="form-body"><p class="small">Standard notes are unlimited. Each rich reference can be created once.</p><div class="note-type-grid"><button class="note-type-choice" data-note-type="standard"><strong>Standard note</strong><span>A flexible title and rich-text note.</span></button>${missing.map(([kind, definition]) => `<button class="note-type-choice" data-note-type="${e(kind)}"><strong>${e(definition.title)}</strong><span>${e(definition.description)}</span></button>`).join("")}</div></div>`;
  d.querySelectorAll("[data-close]").forEach((button) => (button.onclick = () => d.close()));
  d.querySelectorAll("[data-note-type]").forEach(
    (button) =>
      (button.onclick = async () => {
        const kind = button.dataset.noteType;
        d.close();
        if (kind === "standard") {
          openEditor(null, "note");
          return;
        }
        const hub = newNoteHub(kind);
        await save(hub, { waitForServer: navigator.onLine });
        setTab("notes");
        setFilter("all");
        setSelected(hub.id);
        hubViewState.delete(hub.id);
        writeViewHistory();
        render();
        toast(`${hub.title} created`);
      }),
  );
  d.oncancel = (event) => {
    event.preventDefault();
    d.close();
  };
  d.showModal();
}
const pairLines = (items) =>
  (items || []).map((item) => `${item.label || ""} | ${item.value || ""}`).join("\n");
function parsePairLines(value, max = 100) {
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, max)
    .map((line) => {
      const index = line.indexOf("|");
      return {
        id: crypto.randomUUID(),
        label: (index < 0 ? line : line.slice(0, index)).trim(),
        value: (index < 0 ? "" : line.slice(index + 1)).trim(),
      };
    })
    .filter((item) => item.label || item.value);
}
const linkLines = (items) =>
  (items || []).map((item) => `${item.label || ""} | ${item.url || ""}`).join("\n");
function parseLinkLines(value) {
  return parsePairLines(value, 50)
    .map((item) => ({ id: item.id, label: item.label, url: item.value }))
    .filter((item) => {
      try {
        return ["http:", "https:"].includes(new URL(item.url).protocol);
      } catch {
        return false;
      }
    });
}
function hubRecordUpdate(note, key, items) {
  return { ...note, [key]: items, updatedAt: new Date().toISOString() };
}
async function saveHubCollection(note, key, items, message = "Saved") {
  await save(hubRecordUpdate(note, key, items), { waitForServer: navigator.onLine, base: note });
  setSelected(note.id);
  renderList();
  renderDetail();
  toast(message);
}
function openHubForm({ heading, fields, photos = [], maxPhotos = 0, onSave, draftId = "new" }) {
  const d = $("#editor"),
    draftKey = "hub:" + selected + ":" + heading + ":" + draftId;
  let attachmentIds = [...photos],
    newPhotos = new Map(),
    dirty = false,
    submitting = false,
    closed = false;
  const photoFields = maxPhotos
    ? `<label class="photo-drop-zone" id="hubPhotoDrop"><input id="hubPhotoInput" type="file" accept="image/jpeg,image/png,image/webp,image/avif" ${maxPhotos > 1 ? "multiple" : ""}><span class="photo-drop-icon" aria-hidden="true">+</span><strong>${maxPhotos > 1 ? "Drop photos here or choose files" : "Drop a photo here or choose a file"}</strong><span>Up to ${maxPhotos}; 8 MB each after resizing</span></label><div class="photos" id="hubAttachments"></div>`
    : "";
  d.innerHTML = `<form><div class="modal-head"><h2>${e(heading)}</h2><button class="text-button" type="button" data-close aria-label="Close">×</button></div><div class="form-body">${fields}${photoFields}<p class="form-error" role="alert"></p></div><div class="form-actions"><button type="button" class="ghost" data-close>Cancel</button><button class="primary" type="submit">Save</button></div></form>`;
  const form = d.querySelector("form"),
    saved = readDraft(draftKey);
  if (saved) {
    restoreDraft(form, saved);
    dirty = true;
  }
  const hubBase = get(selected)?.updatedAt || "",
    mark = () => {
      dirty = true;
      storeDraft(draftKey, form, { baseStamp: saved?.baseStamp || hubBase });
    };
  form.oninput = mark;
  bindRichEditors(form, mark);
  const release = (photo) => {
    if (photo?.previewUrl) {
      URL.revokeObjectURL(photo.previewUrl);
      photo.previewUrl = "";
    }
  };
  d.addEventListener(
    "close",
    () => {
      closed = true;
      newPhotos.forEach(release);
    },
    { once: true },
  );
  const draw = () => {
    const area = $("#hubAttachments");
    if (!area) return;
    area.innerHTML = attachmentIds
      .map((item) => {
        const key = photoKey(item),
          pendingPhoto = newPhotos.get(key),
          url = pendingPhoto?.previewUrl || photoSource(item, "tiny");
        return `<div class="attachment" data-attachment-id="${e(key)}">${url ? `<img src="${e(url)}" alt="Attached photo">` : '<span class="attachment-placeholder">Preparing photo…</span>'}${pendingPhoto?.status === "uploading" ? `<span class="attachment-status">Uploading ${pendingPhoto.progress || 0}%</span><span class="attachment-progress"><i style="width:${pendingPhoto.progress || 0}%"></i></span>` : pendingPhoto?.status === "error" ? `<span class="attachment-status error">${e(pendingPhoto.error)}</span>` : ""}<button type="button" class="attachment-remove" data-remove-photo="${e(key)}" aria-label="Remove photo">×</button></div>`;
      })
      .join("");
  };
  const prepare = async (file, id) => {
    newPhotos.set(id, { id, file, name: file.name, status: "preparing" });
    draw();
    try {
      const photo = await compress(file, id);
      photo.file = file;
      newPhotos.set(id, photo);
    } catch (error) {
      newPhotos.set(id, { id, file, name: file.name, status: "error", error: error.message });
    }
    if (!closed) draw();
  };
  $("#hubAttachments")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-photo]");
    if (!button) return;
    const id = button.dataset.removePhoto;
    release(newPhotos.get(id));
    newPhotos.delete(id);
    attachmentIds = attachmentIds.filter((item) => photoKey(item) !== id);
    dirty = true;
    draw();
  });
  const input = $("#hubPhotoInput"),
    drop = $("#hubPhotoDrop");
  const process = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const error = form.querySelector(".form-error");
    if (attachmentIds.length + files.length > maxPhotos) {
      error.textContent = `Keep up to ${maxPhotos} photo${maxPhotos === 1 ? "" : "s"}.`;
      return;
    }
    for (const file of files) {
      const id = crypto.randomUUID();
      attachmentIds.push(id);
      dirty = true;
      await prepare(file, id);
    }
    input.value = "";
  };
  if (input && drop) {
    input.onchange = (event) => process(event.target.files);
    for (const name of ["dragenter", "dragover"])
      drop.addEventListener(name, (event) => {
        event.preventDefault();
        drop.classList.add("drag-over");
      });
    drop.ondragleave = () => drop.classList.remove("drag-over");
    drop.ondrop = (event) => {
      event.preventDefault();
      drop.classList.remove("drag-over");
      process(event.dataTransfer.files);
    };
  }
  draw();
  const close = async () => {
    if (submitting) return;
    if (dirty && !(await ask("Discard changes?", "Your unsaved changes will be lost.", "Discard", true)))
      return;
    clearDraft(draftKey);
    d.close();
  };
  d.querySelectorAll("[data-close]").forEach((button) => (button.onclick = close));
  d.oncancel = (event) => {
    event.preventDefault();
    close();
  };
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
        saved.baseStamp !== hubBase &&
        !(await ask(
          "Older draft",
          "This reference changed since you began editing. Review the recovered fields before saving.",
          "Save draft",
        ))
      )
        return;
      for (let index = 0; index < attachmentIds.length; index++) {
        const key = photoKey(attachmentIds[index]),
          pendingPhoto = newPhotos.get(key);
        if (!pendingPhoto) continue;
        if (!(pendingPhoto.blob instanceof Blob))
          throw Error(`${pendingPhoto.name || "A photo"} is not ready. Remove it and try again.`);
        pendingPhoto.status = "uploading";
        pendingPhoto.progress = 0;
        draw();
        attachmentIds[index] = await uploadCloudinary(pendingPhoto, "note", (progress) => {
          pendingPhoto.progress = progress;
          draw();
        });
        release(pendingPhoto);
        newPhotos.delete(key);
      }
      await onSave(new FormData(form), attachmentIds);
      clearDraft(draftKey);
      dirty = false;
      d.close();
    } catch (caught) {
      error.textContent = caught.message;
    } finally {
      submitting = false;
      button.disabled = false;
    }
  };
  d.showModal();
  requestAnimationFrame(() => form.querySelector("input,textarea,.rich-editor,select")?.focus());
}
function openHomeItemEditor(note, item) {
  item = item || {};
  openHubForm({
    draftId: item.id || "new",
    heading: item.id ? "Edit home item" : "Add home item",
    photos: item.photos || [],
    maxPhotos: 12,
    fields: `${field("title", "Name", item.title || "", "text", true)}<div class="two">${field("kind", "Type", item.kind || "", "text")}${field("location", "Room / location", item.location || "", "text")}</div><div class="two">${field("purchaseDate", "Purchase date", item.purchaseDate || "", "date")}${field("warrantyDate", "Warranty until", item.warrantyDate || "", "date")}</div><div class="two">${field("seller", "Seller / installer", item.seller || "")}${field("price", "Price", item.price || "", "number")}</div>${area("fields", "Details — one Label | Value per line", pairLines(item.fields), 8000)}${area("links", "Links — one Label | https://… per line", linkLines(item.links), 8000)}${richArea("body", "Notes", item.body, item.richText !== false)}<p class="small">Examples: Model | ABC-123, Paint color | Evening Shadow, Filter size | 16 × 20 × 1.</p>`,
    onSave: async (data, photos) => {
      const val = (name) => String(data.get(name) || "").trim(),
        title = val("title");
      if (!title) throw Error("Add a name first.");
      const next = {
        ...item,
        id: item.id || crypto.randomUUID(),
        title,
        kind: val("kind"),
        location: val("location"),
        purchaseDate: val("purchaseDate"),
        warrantyDate: val("warrantyDate"),
        seller: val("seller"),
        price: val("price"),
        fields: parsePairLines(val("fields")),
        links: parseLinkLines(val("links")),
        body: sanitizeRichHTML(val("body")),
        richText: true,
        photos,
      };
      const items = hubArray(note, "homeItems");
      await saveHubCollection(
        note,
        "homeItems",
        item.id ? items.map((entry) => (entry.id === item.id ? next : entry)) : [...items, next],
        "Home item saved",
      );
    },
  });
}
function openHomeHistoryEditor(note, item) {
  item = item || {};
  const homeItems = hubArray(note, "homeItems");
  openHubForm({
    draftId: item.id || "new",
    heading: item.id ? "Edit maintenance" : "Log maintenance",
    fields: `${field("title", "What was done?", item.title || "", "text", true)}${select("itemId", "Home item", [["", "General home"], ...homeItems.map((entry) => [entry.id, entry.title])], item.itemId || "")}<div class="two">${field("completedDate", "Completed date", item.completedDate || item.date || localDate(), "date", true)}${field("scheduledDate", "Originally due", item.scheduledDate || "", "date")}</div><div class="two">${field("provider", "Provider", item.provider || "")}${field("cost", "Cost", item.cost || "", "number")}</div>${richArea("body", "Notes", item.body, item.richText !== false)}`,
    onSave: async (data) => {
      const val = (name) => String(data.get(name) || "").trim(),
        title = val("title");
      if (!title) throw Error("Describe the maintenance first.");
      const next = {
        ...item,
        id: item.id || crypto.randomUUID(),
        title,
        itemId: val("itemId"),
        completedDate: val("completedDate"),
        scheduledDate: val("scheduledDate"),
        provider: val("provider"),
        cost: val("cost"),
        body: sanitizeRichHTML(val("body")),
        richText: true,
      };
      const items = hubArray(note, "homeHistory");
      await saveHubCollection(
        note,
        "homeHistory",
        item.id ? items.map((entry) => (entry.id === item.id ? next : entry)) : [...items, next],
        "Maintenance saved",
      );
    },
  });
}
function openHomeContactEditor(note, item) {
  item = item || {};
  openHubForm({
    draftId: item.id || "new",
    heading: item.id ? "Edit contact" : "Add contact",
    fields: `${field("name", "Name", item.name || "", "text", true)}${field("role", "Trade / role", item.role || "")}<div class="two">${field("phone", "Phone", item.phone || "", "tel")}${field("email", "Email", item.email || "", "email")}</div>${field("url", "Website", item.url || "", "url")}${richArea("body", "Notes", item.body, item.richText !== false)}`,
    onSave: async (data) => {
      const val = (name) => String(data.get(name) || "").trim(),
        name = val("name");
      if (!name) throw Error("Add a name first.");
      const next = {
        ...item,
        id: item.id || crypto.randomUUID(),
        name,
        role: val("role"),
        phone: val("phone"),
        email: val("email"),
        url: val("url"),
        body: sanitizeRichHTML(val("body")),
        richText: true,
      };
      const items = hubArray(note, "homeContacts");
      await saveHubCollection(
        note,
        "homeContacts",
        item.id ? items.map((entry) => (entry.id === item.id ? next : entry)) : [...items, next],
        "Contact saved",
      );
    },
  });
}
function packingNoteUpdate(note, changes) {
  const next = { ...note, ...changes, title: NOTE_HUBS.packing.title, updatedAt: new Date().toISOString() };
  delete next.packingPacks;
  delete next.packingTemplate;
  delete next.packingTrips;
  return next;
}
// packingNoteUpdate always strips the legacy packingTemplate/packingTrips fields, so every save
// must carry a real packingItems array forward — falling back to the migrated current list when
// the caller's own changes don't already include one (e.g. just toggling Hide Completed) — or a
// still-legacy-shaped note loses its items outright: they were never written to packingItems, and
// the fields they used to live in have just been deleted.
// Any packing save fully re-renders the list, which would otherwise silently discard whatever
// anyone was mid-typing in a DIFFERENT row's inline editor (not just the row actually being
// saved). Snapshot every other row still in edit mode first and reopen them afterward, with
// their typed-but-unsaved text intact, so saving one row never affects any other.
// Any packing save fully re-renders the list. A row still in edit mode at that point isn't part
// of the save, so a naive re-render would silently discard whatever it had typed; instead any
// such row (other than ones this save is itself closing, passed in exceptWraps) is snapshotted
// beforehand and reopened afterward with its text intact.
function packingEditSnapshot(exceptWraps) {
  const except = new Set(exceptWraps || []);
  return [...$$("#packingItemList .packing-trip-wrap.editing")]
    .filter((wrap) => !except.has(wrap))
    .map((wrap) => ({
      id: wrap.dataset.packingItemId,
      value: wrap.querySelector(".packing-item-input")?.value ?? "",
    }));
}
function restorePackingEdits(note, snapshot) {
  for (const entry of snapshot) {
    const existing = packingItems(note).find((item) => item.id === entry.id),
      isNew = !existing;
    let wrap = packingRowById(entry.id);
    if (!wrap) {
      if (!isNew) continue;
      wrap = insertBlankPackingRow({ id: entry.id, title: "", done: false });
    }
    if (wrap)
      openPackingEditUI(wrap, note, existing || { id: entry.id, title: "", done: false }, isNew, entry.value);
  }
}
async function savePackingNote(note, changes, message = "", exceptWraps = null) {
  const editing = packingEditSnapshot(exceptWraps);
  const next = packingNoteUpdate(note, { packingItems: packingItems(note), ...changes });
  await save(next, { waitForServer: navigator.onLine, base: note });
  // persist() schedules its own render via requestAnimationFrame; left alone it would fire after
  // ours below and wipe out the restored edits with no knowledge of them. Cancel it so there's
  // only the one render+restore cycle here.
  cancelScheduledRender();
  setSelected(note.id);
  renderList();
  renderDetail();
  if (message) toast(message);
  if (editing.length) restorePackingEdits(next, editing);
  return next;
}
function capturePackingLayout() {
  const positions = new Map(),
    states = new Map();
  for (const row of $$("#detail .packing-trip-wrap[data-packing-item-id]")) {
    positions.set(row.dataset.packingItemId, row.getBoundingClientRect().top);
    states.set(row.dataset.packingItemId, row.classList.contains("done"));
  }
  return { positions, states };
}
function animatePackingLayout(previous) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const row of $$("#detail .packing-trip-wrap[data-packing-item-id]")) {
    const id = row.dataset.packingItemId,
      oldTop = previous.positions.get(id),
      wasDone = previous.states.get(id),
      isDone = row.classList.contains("done"),
      title = row.querySelector(".packing-trip-row strong");
    if (wasDone === false && isDone) title?.classList.add("strike-entering");
    else if (wasDone === true && !isDone) title?.classList.add("strike-leaving");
    if (title?.classList.contains("strike-entering") || title?.classList.contains("strike-leaving"))
      setTimeout(() => title.classList.remove("strike-entering", "strike-leaving"), 500);
    if (!row.animate) continue;
    const newTop = row.getBoundingClientRect().top;
    if (oldTop !== undefined && Math.abs(oldTop - newTop) > 0.5)
      row.animate(
        [{ transform: `translateY(${oldTop - newTop}px)` }, { transform: "translateY(0)" }],
        TODO_MOTION,
      );
  }
}
async function setPackingItemDone(note, itemId, done) {
  const previous = capturePackingLayout(),
    items = packingItems(note).map((item) => (item.id === itemId ? { ...item, done } : item));
  await savePackingNote(note, { packingItems: items });
  toast(done ? "Item packed" : "Item unpacked", async () => {
    const current = get(note.id),
      row = packingItems(current).find((x) => x.id === itemId);
    if (!row || row.done !== done) throw Error("This packing item changed.");
    await savePackingNote(current, {
      packingItems: packingItems(current).map((x) => (x.id === itemId ? { ...x, done: !done } : x)),
    });
  });
  requestAnimationFrame(() => requestAnimationFrame(() => animatePackingLayout(previous)));
}
async function deletePackingItem(note, item) {
  const items = packingItems(note).filter((entry) => entry.id !== item.id);
  await savePackingNote(note, { packingItems: items });
  toast("Item deleted", async () => {
    const current = get(note.id);
    if (!current || packingItems(current).some((x) => x.id === item.id))
      throw Error("This packing item has already been restored.");
    await savePackingNote(current, { packingItems: [...packingItems(current), item] });
  });
}
async function resetPackingList(note) {
  if (
    !(await ask(
      "Reset packing list?",
      "Every checked-off item will be marked not packed again.",
      "Reset",
      true,
    ))
  )
    return;
  await savePackingNote(
    note,
    { packingItems: packingItems(note).map((item) => ({ ...item, done: false })) },
    "Packing list reset",
  );
}
function packingRowById(id) {
  return $(`#packingItemList .packing-trip-wrap[data-packing-item-id="${CSS.escape(id)}"]`);
}
function insertBlankPackingRow(item) {
  const list = $("#packingItemList");
  if (!list) return null;
  $("#detail .packing-panel .hub-empty")?.remove();
  list.insertAdjacentHTML("afterbegin", packingItemMarkup(item));
  return list.firstElementChild;
}
function packingEditingRows() {
  return [...$$("#packingItemList .packing-trip-wrap.editing")]
    .map((wrap) => wrap._packingEdit)
    .filter(Boolean);
}
// Pressing Save (or Enter) on any one row commits every row currently in edit mode together, in
// a single save — not just the row that was clicked. Otherwise, e.g. adding two new rows and
// saving only the second would leave the first an orphaned draft (or lose it outright once the
// list re-renders around a save that never accounted for it).
async function commitAllPackingEdits(note) {
  const rows = packingEditingRows();
  if (!rows.length) return;
  for (const r of rows) r.saveButton.disabled = true;
  let items = packingItems(note);
  const wraps = [];
  for (const r of rows) {
    const title = r.input.value.trim();
    if (!title && !r.isNew) {
      r.wrap.classList.remove("editing");
      r.row.innerHTML = `<strong data-text="${e(r.item.title)}">${e(r.item.title)}</strong>`;
      continue;
    }
    wraps.push(r.wrap);
    const finalTitle = title || "Item";
    items = r.isNew
      ? [...items, { ...r.item, title: finalTitle }]
      : items.map((entry) => (entry.id === r.item.id ? { ...entry, title: finalTitle } : entry));
  }
  if (!wraps.length) return;
  const message =
    wraps.length > 1
      ? "Items saved"
      : rows.find((r) => r.wrap === wraps[0])?.isNew
        ? "Item added"
        : "Item updated";
  await savePackingNote(note, { packingItems: items }, message, wraps);
}
// Tapping a row's label swaps it for an inline input + Save, in place, without a full re-render.
// Saving an existing item with a blank name reverts to its prior title; saving a brand-new one
// (added via Add Item, not yet persisted) defaults to "Item" instead, since it has no prior title.
// initialValue lets restorePackingEdits reopen a row with whatever was already typed rather than
// always starting from the item's saved title (or blank, for a still-unsaved new row).
function openPackingEditUI(wrap, note, item, isNew, initialValue) {
  wrap.classList.add("editing");
  const row = wrap.querySelector(".packing-trip-row");
  row.innerHTML = `<input class="packing-item-input" value="${e(initialValue)}" maxlength="300" placeholder="Item name" aria-label="Item name"><button type="button" class="secondary packing-item-save">Save</button>`;
  const input = row.querySelector(".packing-item-input"),
    saveButton = row.querySelector(".packing-item-save");
  wrap._packingEdit = { item, isNew, input, saveButton, row, wrap };
  input.focus();
  input.select();
  saveButton.onclick = () => commitAllPackingEdits(note);
  input.onkeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitAllPackingEdits(note);
    }
  };
}
function enterPackingItemEdit(wrap, note, item, isNew) {
  openPackingEditUI(wrap, note, item, isNew, isNew ? "" : item.title);
}
function addPackingItem(note) {
  const item = { id: crypto.randomUUID(), title: "", done: false },
    wrap = insertBlankPackingRow(item);
  if (wrap) enterPackingItemEdit(wrap, note, item, true);
}
function bindPackingRowGestures(wrap, note) {
  const row = wrap.querySelector(".packing-trip-row");
  let pointer = null,
    sx = 0,
    sy = 0,
    dx = 0,
    horizontal = false,
    moved = false,
    vertical = false;
  const threshold = () => Math.min(160, Math.max(108, wrap.clientWidth * 0.3)),
    reset = () => {
      row.classList.remove("dragging");
      wrap.classList.remove("swiping-right", "swiping-left");
      row.style.transform = "";
    };
  row.onpointerdown = (event) => {
    if (wrap.classList.contains("editing") || event.button !== 0) return;
    pointer = event.pointerId;
    sx = event.clientX;
    sy = event.clientY;
    dx = 0;
    horizontal = moved = vertical = false;
    row.setPointerCapture?.(pointer);
  };
  row.onpointermove = (event) => {
    if (event.pointerId !== pointer || vertical) return;
    const x = event.clientX - sx,
      y = event.clientY - sy;
    if (!horizontal && Math.abs(y) > 8 && Math.abs(y) > Math.abs(x)) {
      vertical = true;
      moved = true;
      return;
    }
    if (!horizontal && Math.abs(x) > 8 && Math.abs(x) > Math.abs(y)) horizontal = true;
    if (!horizontal) return;
    event.preventDefault();
    moved = true;
    dx = Math.max(-240, Math.min(240, x));
    row.classList.add("dragging");
    row.style.transform = `translateX(${dx}px)`;
    wrap.classList.toggle("swiping-right", dx > 12);
    wrap.classList.toggle("swiping-left", dx < -12);
  };
  row.onpointerup = (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    const itemId = wrap.dataset.packingItemId,
      done = wrap.classList.contains("done");
    if (dx >= threshold()) {
      row.classList.remove("dragging");
      row.classList.add("completing");
      navigator.vibrate?.(12);
      setTimeout(
        () =>
          setPackingItemDone(note, itemId, !done).catch((error) => {
            renderDetail();
            toast(error.message || "The packing item could not be updated.");
          }),
        180,
      );
      return;
    }
    if (dx <= -threshold()) {
      row.classList.remove("dragging");
      const item = packingItems(note).find((entry) => entry.id === itemId);
      if (!item) {
        reset();
        return;
      }
      ask("Delete this item?", `Remove “${item.title}” from your packing list?`, "Delete", true).then(
        (confirmed) => {
          if (!confirmed) {
            reset();
            return;
          }
          row.classList.add("deleting");
          navigator.vibrate?.(12);
          setTimeout(
            () =>
              deletePackingItem(note, item).catch((error) => {
                renderDetail();
                toast(error.message || "This item could not be deleted.");
              }),
            180,
          );
        },
      );
      return;
    }
    reset();
    if (!moved) {
      const item = packingItems(note).find((entry) => entry.id === itemId);
      if (item) enterPackingItemEdit(wrap, note, item, false);
    }
  };
  row.onpointercancel = () => {
    pointer = null;
    reset();
  };
  row.onkeydown = (event) => {
    if (wrap.classList.contains("editing") || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    const item = packingItems(note).find((entry) => entry.id === wrap.dataset.packingItemId);
    if (item) enterPackingItemEdit(wrap, note, item, false);
  };
}
function bindPackingSwipes(note) {
  $$("#detail .packing-trip-wrap").forEach((wrap) => bindPackingRowGestures(wrap, note));
}
function bindPackingListControls(note) {
  $("#addPackingItem")?.addEventListener("click", () => addPackingItem(note));
  $("#resetPackingList")?.addEventListener("click", () => resetPackingList(note));
}
function openPhotoGuideEditor(note, guide) {
  guide = guide || {};
  openHubForm({
    draftId: guide.id || "new",
    heading: guide.id ? "Edit photography guide" : "New photography guide",
    photos: guide.photos || [],
    maxPhotos: 20,
    fields: `${field("title", "Name", guide.title || "", "text", true)}<div class="two">${field("camera", "Camera", guide.camera || "")}${field("lens", "Lens", guide.lens || "")}</div>${area("settings", "Quick Settings — one Label | Value per line", pairLines(guide.settings), 8000)}${richArea("body", "Notes", guide.body, guide.richText !== false)}`,
    onSave: async (data, photos) => {
      const val = (name) => String(data.get(name) || "").trim(),
        title = val("title");
      if (!title) throw Error("Add a guide name first.");
      const next = {
        ...guide,
        id: guide.id || crypto.randomUUID(),
        title,
        camera: val("camera"),
        lens: val("lens"),
        settings: parsePairLines(val("settings")),
        body: sanitizeRichHTML(val("body")),
        richText: true,
        photos,
      };
      for (const key of ["location", "mapUrl", "checklist", "photoCaptions"]) delete next[key];
      const guides = hubArray(note, "photoGuides");
      hubState(note).tab = `guide:${next.id}`;
      await saveHubCollection(
        note,
        "photoGuides",
        guide.id ? guides.map((entry) => (entry.id === guide.id ? next : entry)) : [...guides, next],
        "Photography guide saved",
      );
    },
  });
}
async function deleteHubItem(note, key, id, label) {
  if (!(await ask(`Delete ${label}?`, "This removes it from the reference.", "Delete", true))) return;
  await saveHubCollection(
    note,
    key,
    hubArray(note, key).filter((item) => item.id !== id),
    `${label} deleted`,
  );
}
async function bindNoteHubActions(note) {
  const detail = $("#detail");
  detail.querySelectorAll("[data-hub-tab]").forEach(
    (button) =>
      (button.onclick = () => {
        hubState(note).tab = button.dataset.hubTab;
        hubState(note).scrollTop = 0;
        detail.scrollTop = 0;
        renderDetail();
      }),
  );
  detail
    .querySelectorAll("[data-hub-photo]")
    .forEach(
      (button) =>
        (button.onclick = () =>
          showNestedHubPhoto(note, Number(button.dataset.hubPhoto), button.dataset.hubPhotoOwner)),
    );
  detail.querySelectorAll("[data-hub-action]").forEach(
    (button) =>
      (button.onclick = async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const action = button.dataset.hubAction,
          id = button.dataset.itemId;
        if (action === "add-home-item") return openHomeItemEditor(note);
        if (action === "edit-home-item")
          return openHomeItemEditor(
            note,
            hubArray(note, "homeItems").find((item) => item.id === id),
          );
        if (action === "delete-home-item") return deleteHubItem(note, "homeItems", id, "home item");
        if (action === "add-home-history") return openHomeHistoryEditor(note);
        if (action === "edit-home-history")
          return openHomeHistoryEditor(
            note,
            hubArray(note, "homeHistory").find((item) => item.id === id),
          );
        if (action === "delete-home-history")
          return deleteHubItem(note, "homeHistory", id, "maintenance record");
        if (action === "add-home-contact") return openHomeContactEditor(note);
        if (action === "edit-home-contact")
          return openHomeContactEditor(
            note,
            hubArray(note, "homeContacts").find((item) => item.id === id),
          );
        if (action === "delete-home-contact") return deleteHubItem(note, "homeContacts", id, "contact");
        if (action === "home-todo") {
          const item = hubArray(note, "homeItems").find((entry) => entry.id === id);
          return openEditor(null, "todo", null, {
            title: item ? `Maintain ${item.title}` : "Home maintenance",
            date: localDate(),
            sourceHubId: note.id,
            sourceItemId: item?.id || "",
            sourceLabel: item?.title || note.title,
          });
        }
        if (action === "add-photo-guide") return openPhotoGuideEditor(note);
        if (action === "edit-photo-guide")
          return openPhotoGuideEditor(
            note,
            hubArray(note, "photoGuides").find((item) => item.id === id),
          );
        if (action === "delete-photo-guide")
          return deleteHubItem(note, "photoGuides", id, "photography guide");
      }),
  );
  if (noteKind(note) === "packing") {
    bindPackingListControls(note);
    bindPackingSwipes(note);
  }
}

export {
  hubViewState,
  hubArray,
  hubState,
  hubRich,
  hubPhotos,
  hubTabs,
  homeHubMarkup,
  packingAlpha,
  legacyPackingTemplateItems,
  packingItems,
  packingItemMarkup,
  packingHubMarkup,
  photographyHubMarkup,
  renderNoteHub,
  newNoteHub,
  openNoteCreator,
  pairLines,
  parsePairLines,
  linkLines,
  parseLinkLines,
  hubRecordUpdate,
  saveHubCollection,
  openHubForm,
  openHomeItemEditor,
  openHomeHistoryEditor,
  openHomeContactEditor,
  packingNoteUpdate,
  packingEditSnapshot,
  restorePackingEdits,
  savePackingNote,
  capturePackingLayout,
  animatePackingLayout,
  setPackingItemDone,
  deletePackingItem,
  resetPackingList,
  packingRowById,
  insertBlankPackingRow,
  packingEditingRows,
  commitAllPackingEdits,
  openPackingEditUI,
  enterPackingItemEdit,
  addPackingItem,
  bindPackingRowGestures,
  bindPackingSwipes,
  bindPackingListControls,
  openPhotoGuideEditor,
  deleteHubItem,
  bindNoteHubActions,
};

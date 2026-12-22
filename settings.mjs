import {
  $,
  $$,
  APP_BUILD,
  MAX_IMAGE_BYTES,
  ask,
  clearAllDrafts,
  cloud,
  dateLabel,
  failedOps,
  get,
  install,
  lastSyncError,
  listType,
  loaded,
  pending,
  persist,
  photoLoaded,
  photos,
  recipeInbox,
  recordTables,
  records,
  recoveryKey,
  toast,
  trusted,
  uploadCloudinary,
  user,
} from "./app.js?v=110-cooking-step-ingredients";
import {
  equalValue,
  escapeHTML as e,
  legacyPhotoIds,
  localDate,
  photoContainers,
  splitOperations,
  validateBackup,
} from "./core.mjs?v=110-cooking-step-ingredients";
import { cancelSchedule, nextScheduleDate } from "./todos.mjs?v=110-cooking-step-ingredients";
function todoSettingsCard() {
  const schedules = listType("todoSchedule").filter((schedule) => !schedule.cancelledOn);
  return `<section class="setting-card" style="--band:#e05c68"><h2>To-Do settings</h2><h3>Reminders</h3>${schedules.length ? `<div class="setting-reminders">${schedules.map((schedule) => `<div class="setting-reminder"><div><strong>${e(schedule.title)}</strong><span>Every ${schedule.intervalMonths} month${schedule.intervalMonths === 1 ? "" : "s"} · Next ${e(dateLabel(nextScheduleDate(schedule)))}</span></div><button class="ghost" data-cancel-schedule="${e(schedule.id)}">Cancel</button></div>`).join("")}</div>` : '<p class="small">No recurring reminders.</p>'}</section>`;
}
function renderSettings() {
  $("#settings").innerHTML =
    `<div class="setting-grid"><div><section class="setting-card" style="--band:#4c889c"><h2>Account & sync</h2><p>${e(user?.email || "Sign in with your Google account.")}</p><p class="small">${e(lastSyncError || "Red Ridge connects to your red-ridge-d47fa Firebase project.")}</p><button class="primary" id="retryFailed" ${failedOps.length ? "" : "hidden"}>Retry rejected changes</button><button class="secondary" id="exportRejected" ${failedOps.length ? "" : "hidden"}>Export rejected changes</button><button class="ghost" id="signOut">Sign out & clear this device</button></section><section class="setting-card" style="--band:#b85f4b"><h2>Cloudinary photos</h2><p>Protected signed uploads are enabled.</p><p class="small">Red Ridge verifies your Firebase account before authorizing each upload. Photos still use standard Cloudinary delivery URLs that can be opened by anyone who obtains the link.</p></section><section class="setting-card" style="--band:#b95443" id="recipeInboxSettings"></section></div><div>${todoSettingsCard()}${deletedCard()}<section class="setting-card" style="--band:#d2a64c"><h2>Backup & restore</h2><p>Quick JSON backups include photo references; complete ZIP backups also include the original image files.</p><p class="small">Entry text is readable in the backup. Keep it somewhere private. Import adds missing entries; existing IDs are kept.</p><button class="primary" id="export">Quick JSON backup</button><button class="secondary" id="exportComplete">Complete ZIP backup</button><button class="secondary" id="import">Import backup</button><input id="importFile" type="file" accept="application/json,.json,.zip,application/zip" hidden><p id="backupStatus" class="small"></p></section><section class="setting-card" style="--band:#4f8791"><h2>Offline & installation</h2><p>${trusted ? "Offline saving is enabled on this trusted device." : "Offline saving is off on this device."}</p><p class="small">${trusted ? "Open Red Ridge online once to cache the app and journal. Text changes queue while offline and sync when you reconnect. New photo uploads require a connection." : "Enable it to keep your journal and queued changes through restarts. Use only on your own device."}</p><button class="secondary" id="offlineToggle">${trusted ? "Turn off offline saving" : "Enable offline saving"}</button><button class="ghost" id="install">Install Red Ridge</button><p class="small">Notifications are not enabled. Maintenance reminders live in Cars.</p><p class="small" id="swState"></p><p class="small">Red Ridge build ${APP_BUILD}</p></section></div></div>`;
  $("#retryFailed")?.addEventListener("click", async () => {
    if (!navigator.onLine) {
      toast("Reconnect before retrying.");
      return;
    }
    const ops = failedOps.slice();
    try {
      await persist(ops, { waitForServer: true });
      toast("Rejected changes synced.");
    } catch (err) {
      toast(err.message);
    }
    renderSettings();
  });
  $("#exportRejected").onclick = () =>
    downloadBlob(
      new Blob([JSON.stringify({ app: "red-ridge-recovery", operations: failedOps }, null, 2)], {
        type: "application/json",
      }),
      "red-ridge-rejected-" + localDate() + ".json",
    );
  $$("[data-cancel-schedule]").forEach(
    (button) => (button.onclick = () => cancelSchedule(get(button.dataset.cancelSchedule))),
  );
  $("#signOut").onclick = async () => {
    if (pending || failedOps.length || lastSyncError.includes("queued")) {
      toast("Reconnect and wait for your changes to sync before signing out.");
      return;
    }
    if (
      !(await ask(
        "Sign out?",
        "Your offline copy will be removed from this device. Your synced journal stays in Firebase.",
        "Sign out",
      ))
    )
      return;
    try {
      recipeInbox.forget();
      await cloud.signOut();
      localStorage.removeItem(recoveryKey);
      clearAllDrafts();
      location.reload();
    } catch (err) {
      toast("Close other Red Ridge tabs, then reload to finish clearing this device. " + (err.code || ""));
    }
  };
  $$("[data-restore-entry]").forEach(
    (button) => (button.onclick = () => restoreDeleted(button.dataset.restoreEntry)),
  );
  $("#export").onclick = exportBackup;
  $("#exportComplete").onclick = exportCompleteBackup;
  $("#import").onclick = () => $("#importFile").click();
  $("#importFile").onchange = importBackup;
  $("#offlineToggle").onclick = async () => {
    if (pending || failedOps.length) {
      toast("Wait for changes to sync first.");
      return;
    }
    if (
      !(await ask(
        trusted ? "Turn off offline saving?" : "Enable offline saving?",
        trusted
          ? "Sign out and clear this device first. You can sign in again without offline saving."
          : "A copy of your journal will remain on this device. Only enable this on a private device.",
        "Continue",
      ))
    )
      return;
    try {
      recipeInbox.forget();
      await cloud.signOut();
      localStorage.removeItem(recoveryKey);
      clearAllDrafts();
      localStorage.setItem("red-ridge-trusted", String(!trusted));
      location.reload();
    } catch {
      toast("Close other Red Ridge tabs and try again.");
    }
  };
  $("#install").onclick = install;
  $("#swState").textContent =
    "Service worker: " +
    ("serviceWorker" in navigator
      ? navigator.serviceWorker.controller
        ? "active"
        : "ready after the first reload"
      : "not supported by this browser");
  recipeInbox.mount($("#recipeInboxSettings"));
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function buildBackup() {
  if (!loaded || !photoLoaded) throw Error("Wait for entries and photos to finish loading.");
  const legacy = new Map(),
    all = records.map((r) => structuredClone(r));
  for (const r of all)
    for (const container of photoContainers(r))
      container.photos = container.photos.map((photo) => {
        if (typeof photo === "string") {
          const stored = photos.get(photo);
          if (stored) legacy.set(photo, stored);
          else if (!r.deleted) throw Error("Some legacy photos are not cached. Connect before exporting.");
          return photo;
        }
        if (photo.url?.startsWith("data:image/jpeg;base64,")) {
          legacy.set(photo.id, { id: photo.id, data: photo.url });
          return photo.id;
        }
        return photo;
      });
  return {
    app: "red-ridge",
    version: 1,
    exportedAt: new Date().toISOString(),
    records: all,
    photos: [...legacy.values()],
  };
}
async function exportBackup() {
  try {
    const data = buildBackup();
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      "red-ridge-backup-" + localDate() + ".json",
    );
    toast("Backup exported");
  } catch (err) {
    toast(err.message);
  }
}
async function exportCompleteBackup() {
  const button = $("#exportComplete"),
    status = $("#backupStatus");
  button.disabled = true;
  try {
    if (!navigator.onLine) throw Error("Connect to download the original photos.");
    if (pending || failedOps.length) throw Error("Finish syncing before exporting a complete backup.");
    const data = buildBackup();
    await import("./vendor/jszip.min.js");
    const zip = new window.JSZip(),
      manifest = {},
      seen = new Map();
    let count = 0,
      total = 0;
    for (const r of data.records)
      for (const container of photoContainers(r))
        for (const photo of container.photos) {
          if (typeof photo === "string" || seen.has(photo.url)) continue;
          status.textContent = "Downloading photo " + ++count + "…";
          const response = await fetch(photo.url);
          if (!response.ok) throw Error("Could not download a photo. No complete backup was created.");
          const blob = await response.blob();
          total += blob.size;
          if (blob.size > MAX_IMAGE_BYTES || total > 450 * 1024 * 1024)
            throw Error("Complete backup is too large for this browser; use a JSON backup.");
          const path = "images/" + count;
          zip.file(path, blob);
          seen.set(photo.url, path);
          manifest[path] = { url: photo.url, mime: blob.type };
        }
    zip.file("journal.json", JSON.stringify(data));
    zip.file("photo-manifest.json", JSON.stringify(manifest));
    status.textContent = "Packaging complete backup…";
    downloadBlob(
      await zip.generateAsync({ type: "blob", compression: "STORE" }),
      "red-ridge-complete-" + localDate() + ".zip",
    );
    status.textContent = "Complete backup exported.";
  } catch (err) {
    status.textContent = err.message;
    toast(err.message);
  } finally {
    button.disabled = false;
  }
}
async function readBackupFile(file) {
  if (!/\.zip$/i.test(file.name)) {
    if (file.size > 100 * 1024 * 1024) throw Error("Choose a JSON backup smaller than 100 MB.");
    return { data: validateBackup(JSON.parse(await file.text())) };
  }
  if (file.size > 500 * 1024 * 1024) throw Error("Choose a ZIP smaller than 500 MB.");
  await import("./vendor/jszip.min.js");
  const zip = await window.JSZip.loadAsync(file),
    journal = zip.file("journal.json"),
    meta = zip.file("photo-manifest.json");
  if (!journal || !meta) throw Error("Not a Red Ridge complete backup.");
  const data = validateBackup(JSON.parse(await journal.async("string"))),
    manifest = JSON.parse(await meta.async("string")),
    byUrl = new Map();
  for (const [path, item] of Object.entries(manifest)) {
    if (
      !/^images\/\d+$/.test(path) ||
      !zip.file(path) ||
      !/^image\/(jpeg|png|webp|avif)$/.test(item.mime) ||
      byUrl.has(item.url)
    )
      throw Error("Invalid photo manifest.");
    byUrl.set(item.url, { path, mime: item.mime });
  }
  for (const r of data.records)
    for (const container of photoContainers(r))
      for (const photo of container.photos)
        if (typeof photo !== "string" && !byUrl.has(photo.url))
          throw Error("Complete backup is missing a photo.");
  return { data, zip, byUrl };
}
async function restoreArchivePhotos(fresh, archive) {
  if (!archive.zip) return;
  const restored = new Map();
  for (const r of fresh)
    for (const container of photoContainers(r))
      for (let i = 0; i < container.photos.length; i++) {
        const photo = container.photos[i];
        if (typeof photo === "string") continue;
        const type = ["recipe", "ingredient", "note", "car", "maintenance"].includes(r.type)
            ? r.type
            : "note",
          key = type + "|" + photo.url;
        if (!restored.has(key)) {
          const info = archive.byUrl.get(photo.url),
            bytes = await archive.zip.file(info.path).async("uint8array");
          if (bytes.length > MAX_IMAGE_BYTES) throw Error("Archived photo is too large.");
          const blob = new Blob([bytes], { type: info.mime });
          restored.set(key, await uploadCloudinary({ id: photo.id, blob, name: "backup-photo" }, type));
        }
        container.photos[i] = { ...restored.get(key), id: photo.id };
      }
}
function deletedCard() {
  const cutoff = Date.now() - 30 * 86400000,
    items = records.filter(
      (r) =>
        r.deleted &&
        r.deletedAt &&
        Date.parse(r.deletedAt) >= cutoff &&
        !r.scheduleId &&
        !(r.type === "reminder" && r.done) &&
        r.type !== "ingredientTag" &&
        r.type !== "todoSchedule",
    );
  return (
    '<section class="setting-card" style="--band:#4f8791"><h2>Recently deleted</h2><p class="small">Recover entries deleted in the last 30 days. Related records must still exist.</p>' +
    (items.length
      ? items
          .map(
            (r) =>
              '<div class="setting-reminder"><div><strong>' +
              e(r.title) +
              "</strong><span>" +
              e(r.type) +
              '</span></div><button class="ghost" data-restore-entry="' +
              e(r.id) +
              '">Restore</button></div>',
          )
          .join("")
      : '<p class="small">Nothing to restore.</p>') +
    "</section>"
  );
}
async function restoreDeleted(id) {
  const r = recordTables().byId.get(id);
  if (!r?.deleted) return;
  const refs = [
    r.carId,
    r.scheduleId,
    ...(r.recipeIngredients || []).map((x) => x.ingredientId),
    ...(r.tagIds || []),
  ].filter(Boolean);
  if (refs.some((id) => !get(id) || get(id).deleted)) {
    toast("Restore the related entries first.");
    return;
  }
  const stamp = new Date().toISOString(),
    next = { ...r, deleted: false, updatedAt: stamp };
  delete next.deletedAt;
  try {
    await persist([{ id, value: next, base: r }], { waitForServer: navigator.onLine });
    renderSettings();
    toast("Entry restored");
  } catch (err) {
    toast(err.message);
  }
}
async function importBackup(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  let confirmed = 0;
  try {
    if (!navigator.onLine || !loaded || !photoLoaded || pending || failedOps.length)
      throw Error("Connect and finish syncing your journal before importing.");
    const archive = await readBackupFile(file),
      data = archive.data,
      existing = new Map(records.map((r) => [r.id, r])),
      fresh = data.records.filter((r) => !existing.has(r.id)),
      duplicates = data.records.filter((r) => existing.has(r.id) && equalValue(existing.get(r.id), r)).length,
      conflicts = data.records.length - fresh.length - duplicates;
    if (!fresh.length) {
      toast("No new entries. Existing entries have been kept.");
      return;
    }
    if (
      !(await ask(
        "Import preview",
        fresh.length +
          " new entries · " +
          duplicates +
          " identical · " +
          conflicts +
          " existing entries with differences (kept unchanged). Deleted entries remain deleted.",
        "Import",
      ))
    )
      return;
    await restoreArchivePhotos(fresh, archive);
    const ids = new Set(fresh.flatMap(legacyPhotoIds)),
      ops = data.photos
        .filter((p) => ids.has(p.id) && !photos.has(p.id))
        .map((p) => ({ collection: "photos", id: p.id, value: p, base: null }))
        .concat(fresh.map((r) => ({ id: r.id, value: r, base: null })));
    for (const batch of splitOperations(ops)) {
      await persist(batch, { waitForServer: true });
      confirmed += batch.filter((op) => op.collection !== "photos").length;
    }
    toast("Imported " + confirmed + " entries · confirmed by Firebase");
  } catch (err) {
    toast((confirmed ? "Imported " + confirmed + " entries before stopping. " : "") + err.message);
  } finally {
    ev.target.value = "";
  }
}

export {
  todoSettingsCard,
  renderSettings,
  downloadBlob,
  buildBackup,
  exportBackup,
  exportCompleteBackup,
  readBackupFile,
  restoreArchivePhotos,
  deletedCard,
  restoreDeleted,
  importBackup,
};

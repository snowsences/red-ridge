import {
  $,
  entryCover,
  get,
  inViewTransition,
  latest,
  photoKey,
  photoSource,
  save,
  selected,
  setSelected,
  title,
  toast,
  withViewTransition,
} from "./app.js?v=112-cooking-log-recipe-layout";
import { escapeHTML as e } from "./core.mjs?v=112-cooking-log-recipe-layout";
import { hubArray } from "./note-hubs.mjs?v=112-cooking-log-recipe-layout";
let photoViewerState = null;
const prefetchedPhotoUrls = new Set();
function prefetchAdjacentPhotos(record, index) {
  if (!record?.photos?.length || record.photos.length < 2) return;
  const indexes = [
    (index - 1 + record.photos.length) % record.photos.length,
    (index + 1) % record.photos.length,
  ];
  const run = () => {
    for (const nextIndex of new Set(indexes)) {
      const url = photoSource(record.photos[nextIndex], "lightbox");
      if (!url || prefetchedPhotoUrls.has(url)) continue;
      prefetchedPhotoUrls.add(url);
      const image = new Image();
      image.decoding = "async";
      image.src = url;
    }
  };
  if (window.requestIdleCallback) window.requestIdleCallback(run);
  else window.setTimeout(run, 0);
}
function showPhoto(recordId, index = 0, recordOverride = null, sourceImage = null) {
  const r = recordOverride || get(recordId);
  if (!r?.photos?.length) return;
  let d = $("#photoViewer");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "photoViewer";
    d.className = "photo-viewer";
    d.setAttribute("aria-label", "Photo gallery");
    document.body.append(d);
    d.addEventListener("close", () => {
      photoViewerState = null;
      setTimeout(() => {
        if (!d.open) d.replaceChildren();
      }, 240);
    });
    d.addEventListener("cancel", (ev) => {
      ev.preventDefault();
      closePhotoViewer();
    });
    d.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        ev.preventDefault();
        stepPhoto(ev.key === "ArrowLeft" ? -1 : 1);
      }
    });
  }
  photoViewerState = { recordId, index, record: recordOverride };
  const open = () => {
    renderPhotoViewer();
    d.showModal();
    return d.querySelector(".photo-viewer-stage img");
  };
  if (sourceImage?.isConnected && !d.open) morphPhoto(sourceImage, open, "photo-open");
  else open();
  if (!recordOverride) setSelected(recordId);
}
function showNestedHubPhoto(note, index, ownerId) {
  const item =
    hubArray(note, "homeItems").find((entry) => entry.id === ownerId) ||
    hubArray(note, "photoGuides").find((entry) => entry.id === ownerId);
  if (!item?.photos?.length) return;
  showPhoto(note.id, index, {
    id: `${note.id}_${ownerId}`,
    type: "noteHubPhoto",
    title: item.title || note.title,
    photos: item.photos,
  });
}
function stepPhoto(direction) {
  if (!photoViewerState) return;
  const r = photoViewerState.record || get(photoViewerState.recordId);
  if (!r?.photos?.length) return;
  photoViewerState.index = (photoViewerState.index + direction + r.photos.length) % r.photos.length;
  renderPhotoViewer(direction < 0 ? "previousPhoto" : "nextPhoto");
}
// The tapped image and the lightbox image share a view-transition-name for one transition, so the photo grows into place.
async function morphPhoto(from, update, direction) {
  let to = null;
  from.style.viewTransitionName = "photo";
  await withViewTransition(direction, async () => {
    from.style.viewTransitionName = "";
    to = update();
    if (to && inViewTransition()) {
      to.style.viewTransitionName = "photo";
      await Promise.race([to.decode?.().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 300))]);
    }
  });
  from.style.viewTransitionName = "";
  if (to) to.style.viewTransitionName = "";
}
function closePhotoViewer() {
  const d = $("#photoViewer"),
    state = photoViewerState;
  if (!d?.open) return;
  const image = d.querySelector(".photo-viewer-stage img"),
    thumb =
      state && !state.record && state.recordId === selected
        ? $(`#detail [data-photo-index="${state.index}"] img`)
        : null;
  if (!image || !thumb?.getClientRects().length) {
    d.close();
    return;
  }
  image.style.viewTransitionName = "photo";
  withViewTransition("photo-close", () => {
    image.style.viewTransitionName = "";
    d.close();
    thumb.style.viewTransitionName = "photo";
  }).then(() => {
    thumb.style.viewTransitionName = "";
  });
}
function renderPhotoViewer(focusId) {
  const state = photoViewerState,
    d = $("#photoViewer");
  if (!state || !d) return;
  const r = state.record || get(state.recordId);
  if (!r?.photos?.length || r.deleted) {
    if (d.open) d.close();
    return;
  }
  state.index = Math.min(state.index, r.photos.length - 1);
  const photo = r.photos[state.index],
    url = photoSource(photo, "lightbox"),
    canChooseCover = ["car", "recipe"].includes(r.type),
    cover = canChooseCover && photoKey(entryCover(r)) === photoKey(photo);
  d.innerHTML = `<div class="photo-viewer-toolbar"><div>${canChooseCover ? (cover ? '<span class="cover-badge">Cover Photo</span>' : '<button class="primary" id="setCoverPhoto">Set as Cover Photo</button>') : `<span>${e(title(r))}</span>`}</div><button class="text-button" id="closePhoto" aria-label="Close photo gallery">×</button></div><div class="photo-viewer-stage">${url ? `<img src="${e(url)}" alt="${e(title(r))}, photo ${state.index + 1}">` : "<p>Photo is not available offline yet.</p>"}<button class="photo-arrow previous" id="previousPhoto" aria-label="Previous photo" ${r.photos.length < 2 ? "hidden" : ""}>&lt;</button><button class="photo-arrow next" id="nextPhoto" aria-label="Next photo" ${r.photos.length < 2 ? "hidden" : ""}>&gt;</button></div><p class="photo-position" aria-live="polite">${state.index + 1} / ${r.photos.length}</p>`;
  $("#closePhoto").onclick = closePhotoViewer;
  $("#previousPhoto").onclick = () => stepPhoto(-1);
  $("#nextPhoto").onclick = () => stepPhoto(1);
  const currentImage = d.querySelector(".photo-viewer-stage img"),
    prefetch = () => prefetchAdjacentPhotos(r, state.index);
  if (currentImage?.complete && currentImage.naturalWidth) prefetch();
  else currentImage?.addEventListener("load", prefetch, { once: true });
  $("#setCoverPhoto")?.addEventListener("click", async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      const latest = get(state.recordId);
      if (!latest || latest.deleted || !latest.photos?.some((p) => photoKey(p) === photoKey(photo)))
        throw Error("This photo is no longer attached to the entry.");
      setSelected(state.recordId);
      await save({ ...latest, coverPhotoId: photoKey(photo) });
      if (photoViewerState === state && d.open) renderPhotoViewer("closePhoto");
      toast("Cover photo updated · syncing");
    } catch (err) {
      toast(err.message);
      if (photoViewerState === state && d.open) renderPhotoViewer("setCoverPhoto");
    }
  });
  if (focusId) document.getElementById(focusId)?.focus();
}

export {
  photoViewerState,
  prefetchedPhotoUrls,
  prefetchAdjacentPhotos,
  showPhoto,
  showNestedHubPhoto,
  stepPhoto,
  morphPhoto,
  closePhotoViewer,
  renderPhotoViewer,
};

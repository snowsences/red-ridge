// Cooking log: "I made this" entries on a recipe, each with a date, an optional note and photo.
import {
  $,
  ask,
  compress,
  dateLabel,
  get,
  photoKey,
  photoSource,
  renderDetail,
  renderList,
  save,
  toast,
  uploadCloudinary,
} from "./app.js?v=112-cooking-log-recipe-layout";
import { cookLog, escapeHTML as e, linkify, localDate } from "./core.mjs?v=112-cooking-log-recipe-layout";

const photoIndex = (recipe, entry) =>
  entry.photoId ? (recipe.photos || []).findIndex((photo) => photoKey(photo) === entry.photoId) : -1;

export function cookLogMarkup(recipe) {
  const log = cookLog(recipe);
  const rows = log.map((entry) => {
    const index = photoIndex(recipe, entry),
      url = index < 0 ? "" : photoSource(recipe.photos[index], "tiny");
    return `<li><div class="cook-log-copy"><button type="button" class="cook-log-date" data-cook-entry="${e(entry.id)}">${e(dateLabel(entry.date))}</button>${entry.note ? `<p>${linkify(entry.note).replace(/\n/g, "<br>")}</p>` : ""}</div>${url ? `<button type="button" class="cook-log-photo" data-photo-index="${index}"><img src="${e(url)}" alt="" loading="lazy" decoding="async"></button>` : ""}</li>`;
  });
  return `<section class="cook-log"><div class="method-head"><h3>Cooking log</h3><button type="button" class="cook-launch" id="logCook">I made this</button></div>${rows.length ? `<ul>${rows.join("")}</ul>` : '<p class="small">Keep track of each time you make it.</p>'}</section>`;
}

// Adds an entry, or edits the one named by entryId. `done` receives the entry id ("" if deleted).
export function openCookLog(recipeId, entryId = "", done = () => {}) {
  const recipe = get(recipeId);
  if (!recipe) return;
  const entry = cookLog(recipe).find((item) => item.id === entryId),
    d = document.createElement("dialog");
  let photo = null,
    busy = false,
    keepPhoto = !!entry && photoIndex(recipe, entry) >= 0,
    preparing = 0;
  $("#cookLog")?.remove();
  d.id = "cookLog";
  d.className = "editor cook-log-form";
  d.innerHTML = `<form><div class="modal-head"><h2>${entry ? "Edit log entry" : "I made this"}</h2><button type="button" class="text-button" data-close aria-label="Close">×</button></div><div class="form-body"><p class="small">${e(recipe.title)}</p><label>Date<input name="date" type="date" required max="${localDate()}" value="${e(entry?.date || localDate())}"></label><label>How did it go? (optional)<textarea name="note" rows="4" maxlength="2000" placeholder="What you changed, what to do next time">${e(entry?.note || "")}</textarea></label><div class="cook-log-attach"></div><p class="form-error" role="alert"></p></div><div class="form-actions">${entry ? '<button type="button" class="danger" data-delete>Delete</button>' : ""}<button type="button" class="ghost" data-close>Cancel</button><button class="primary" type="submit">Save</button></div></form>`;
  $("#confirm").before(d);
  const form = d.querySelector("form"),
    error = form.querySelector(".form-error"),
    submit = form.querySelector("[type=submit]"),
    attach = form.querySelector(".cook-log-attach"),
    initial = JSON.stringify([form.elements.date.value, form.elements.note.value]);
  const releasePhoto = () => {
    if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
    photo = null;
  };
  const end = () => {
    preparing++;
    releasePhoto();
    if (d.open) d.close();
    d.remove();
  };
  const close = async () => {
    if (busy) return;
    const changed =
      photo ||
      keepPhoto !== (!!entry && photoIndex(recipe, entry) >= 0) ||
      JSON.stringify([form.elements.date.value, form.elements.note.value]) !== initial;
    if (changed && !(await ask("Discard this entry?", "It has not been saved.", "Discard", true))) return;
    end();
  };
  const drawPhoto = () => {
    const url =
      photo?.previewUrl || (keepPhoto ? photoSource(recipe.photos[photoIndex(recipe, entry)], "tiny") : "");
    attach.innerHTML = url
      ? `<img src="${e(url)}" alt=""><button type="button" class="ghost" data-remove-photo>Remove photo</button>`
      : '<label class="secondary cook-log-pick">Add a photo<input type="file" accept="image/*" hidden></label>';
    const input = attach.querySelector("input"),
      remove = attach.querySelector("[data-remove-photo]");
    if (remove)
      remove.onclick = () => {
        releasePhoto();
        keepPhoto = false;
        drawPhoto();
      };
    if (input)
      input.onchange = async () => {
        const file = input.files[0],
          turn = ++preparing;
        if (!file) return;
        error.textContent = "";
        submit.disabled = true;
        try {
          const ready = await compress(file);
          if (turn !== preparing) return void URL.revokeObjectURL(ready.previewUrl);
          photo = ready;
          drawPhoto();
        } catch (err) {
          error.textContent = err.message;
        } finally {
          submit.disabled = false;
        }
      };
  };
  drawPhoto();
  d.querySelectorAll("[data-close]").forEach((button) => (button.onclick = close));
  d.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  // Always writes onto the newest copy, since the recipe may have synced while this was open.
  const write = async (change) => {
    const current = get(recipeId);
    if (!current || current.deleted) throw Error("This recipe no longer exists.");
    await save({ ...current, ...change(current) }, { base: current, waitForServer: navigator.onLine });
    renderList();
    renderDetail();
  };
  const finish = (id, message) => {
    busy = false;
    end();
    done(id);
    toast(message);
  };
  const run = async (task) => {
    if (busy) return;
    busy = true;
    submit.disabled = true;
    error.textContent = "";
    try {
      await task();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      busy = false;
      submit.disabled = false;
      submit.textContent = "Save";
    }
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    run(async () => {
      const date = form.elements.date.value,
        note = form.elements.note.value.trim(),
        id = entry?.id || crypto.randomUUID();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > localDate())
        throw Error("Choose today or an earlier date.");
      let uploaded = photo?.uploaded || null;
      if (photo && !uploaded) {
        uploaded = await uploadCloudinary(photo, "recipe", (progress) => {
          submit.textContent = `Uploading ${progress}%`;
        });
        // Kept so that a failed save can be retried without uploading twice.
        photo.uploaded = uploaded;
      }
      const photoId = uploaded ? uploaded.id : keepPhoto ? entry.photoId : "";
      await write((current) => {
        const photos = [...(current.photos || []), ...(uploaded ? [uploaded] : [])];
        return {
          cookLog: [
            ...(current.cookLog || []).filter((item) => item.id !== id),
            { id, date, note, ...(photoId ? { photoId } : {}) },
          ],
          ...(uploaded ? { photos, coverPhotoId: current.coverPhotoId || photoKey(photos[0]) } : {}),
        };
      });
      finish(id, entry ? "Cooking log updated" : "Added to your cooking log");
    });
  };
  const remove = d.querySelector("[data-delete]");
  if (remove)
    remove.onclick = async () => {
      if (!(await ask("Delete this log entry?", "Its photo stays with the recipe.", "Delete", true))) return;
      run(async () => {
        await write((current) => ({
          cookLog: (current.cookLog || []).filter((item) => item.id !== entry.id),
        }));
        finish("", "Log entry deleted");
      });
    };
  d.showModal();
}

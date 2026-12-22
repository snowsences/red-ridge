import {
  $,
  ask,
  dateLabel,
  entryCover,
  field,
  latest,
  photoSource,
  reading,
  renderDetail,
  save,
  title,
  toast,
} from "./app.js?v=112-cooking-log-recipe-layout";
import { escapeHTML as e, localDate, odometerHistory } from "./core.mjs?v=112-cooking-log-recipe-layout";
function maintenanceHistoryLabel(item) {
  const completed = item.completedDate || item.completedAt?.slice(0, 10),
    scheduled = item.scheduledDate;
  if (completed && scheduled)
    return `Completed ${dateLabel(completed)} · originally due ${dateLabel(scheduled)}`;
  return completed ? `Completed ${dateLabel(completed)}` : dateLabel(item.date);
}
function odometerMarkup(car, logs) {
  const rows = odometerHistory(car, logs),
    unit = car.unit || "mi",
    latest = rows.at(-1),
    current = latest ? Math.round(latest.normalized) : car.odometer;
  const days = rows.length > 1 ? (Date.parse(latest.date) - Date.parse(rows[0].date)) / 86400000 : 0,
    change = days ? latest.normalized - rows[0].normalized : 0;
  const graph =
    rows.length > 1
      ? (() => {
          const vals = rows.map((r) => r.normalized),
            lo = Math.min(...vals),
            hi = Math.max(...vals),
            span = Math.max(1, hi - lo),
            first = Date.parse(rows[0].date),
            duration = Math.max(1, Date.parse(latest.date) - first),
            pts = rows.map((r) => [
              12 + ((Date.parse(r.date) - first) / duration) * 296,
              82 - ((r.normalized - lo) / span) * 64,
            ]);
          return (
            '<svg class="odometer-chart" viewBox="0 0 320 104" role="img" aria-label="Odometer history"><path d="' +
            pts.map((p, i) => (i ? "L" : "M") + p.join(" ")).join(" ") +
            '" fill="none" stroke="currentColor" stroke-width="2"/>' +
            pts
              .map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="currentColor"/>')
              .join("") +
            '<text x="12" y="100">' +
            e(rows[0].date.slice(0, 7)) +
            '</text><text x="308" y="100" text-anchor="end">' +
            e(latest.date.slice(0, 7)) +
            "</text></svg>"
          );
        })()
      : "";
  return (
    '<section class="odometer-section"><div class="section-action"><h3>Odometer history</h3><button class="ghost" id="addOdometer">+ Log reading</button></div><strong class="odometer-value">' +
    (current !== "" && current != null ? Number(current).toLocaleString() + " " + e(unit) : "No readings") +
    "</strong>" +
    (latest
      ? '<p class="small">Latest dated reading · ' +
        e(dateLabel(latest.date)) +
        "</p>" +
        (car.odometer && !car.odometerReadings?.length
          ? '<p class="small">Original saved odometer: ' +
            Number(car.odometer).toLocaleString() +
            " " +
            e(unit) +
            " (date unknown)</p>"
          : "")
      : car.odometer
        ? '<p class="small">Existing reading · date unknown</p>'
        : "") +
    (days > 0 && change >= 0
      ? '<p class="small">' +
        Math.round((change / days) * 365.25).toLocaleString() +
        " " +
        e(unit) +
        " / year · estimated from logged readings</p>"
      : "") +
    graph +
    (rows.length
      ? "<details><summary>" +
        rows.length +
        " dated readings</summary>" +
        [...rows]
          .reverse()
          .map(
            (r) =>
              '<div class="odometer-row"><span>' +
              e(dateLabel(r.date)) +
              "<small>" +
              e(r.source === "maintenance" ? r.title || "Maintenance" : "Manual reading") +
              "</small></span><strong>" +
              Number(r.value).toLocaleString() +
              " " +
              e(r.unit) +
              "</strong>" +
              (r.source === "manual"
                ? '<button class="ghost" data-odo-edit="' + e(r.id) + '">Edit</button>'
                : "") +
              "</div>",
          )
          .join("") +
        "</details>"
      : '<p class="small">Maintenance mileage will appear here automatically.</p>') +
    "</section>"
  );
}
function editOdometer(car, id) {
  const reading = (car.odometerReadings || []).find((r) => r.id === id),
    d = $("#editor"),
    unit = reading?.unit || car.unit || "mi";
  d.innerHTML =
    '<form><div class="modal-head"><h2>' +
    (reading ? "Edit" : "Log") +
    ' odometer reading</h2></div><div class="form-body">' +
    field("date", "Date", reading?.date || localDate(), "date", true) +
    field("value", "Odometer (" + e(unit) + ")", reading?.value ?? "", "number", true) +
    '<p class="form-error"></p></div><div class="form-actions">' +
    (reading ? '<button type="button" class="danger" id="deleteOdometer">Delete</button>' : "") +
    '<button type="button" class="ghost" data-close>Cancel</button><button class="primary">Save</button></div></form>';
  d.querySelector("[data-close]").onclick = () => d.close();
  d.oncancel = null;
  async function update(next) {
    await save({ ...car, odometerReadings: next }, { base: car, waitForServer: navigator.onLine });
    d.close();
    renderDetail();
    toast("Odometer history updated");
  }
  d.querySelector("form").onsubmit = async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget,
      f = new FormData(form),
      date = String(f.get("date")),
      value = Number(f.get("value")),
      button = form.querySelector(".primary");
    button.disabled = true;
    try {
      if (
        !f.get("value") ||
        !Number.isFinite(value) ||
        value < 0 ||
        date > localDate() ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date))
      )
        throw Error("Enter a valid reading and date no later than today.");
      const next = { id: reading?.id || crypto.randomUUID(), date, value, unit };
      await update([...(car.odometerReadings || []).filter((r) => r.id !== next.id), next]);
    } catch (err) {
      form.querySelector(".form-error").textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  $("#deleteOdometer")?.addEventListener("click", async () => {
    if (await ask("Delete reading?", "Remove this odometer reading?", "Delete", true))
      try {
        await update((car.odometerReadings || []).filter((r) => r.id !== id));
      } catch (err) {
        toast(err.message);
      }
  });
  d.showModal();
}
function carCover(r) {
  return entryCover(r);
}
function carOwnership(r) {
  if (r.status === "past")
    return r.ownedFrom
      ? `Owned ${dateLabel(r.ownedFrom)}${r.ownedTo ? " – " + dateLabel(r.ownedTo) : ""}`
      : r.ownedTo
        ? `Owned until ${dateLabel(r.ownedTo)}`
        : "Previously owned";
  return r.ownedFrom ? `Owned since ${dateLabel(r.ownedFrom)}` : "Currently owned";
}
function carHero(r) {
  const cover = carCover(r),
    url = photoSource(cover, "detail");
  return url
    ? `<button class="car-hero" data-photo-index="${r.photos.indexOf(cover)}" aria-label="Open photos of ${e(title(r))}"><img src="${e(url)}" alt="${e(title(r))}" decoding="async"><span class="photo-count">View ${r.photos.length === 1 ? "photo" : r.photos.length + " photos"}</span></button>`
    : "";
}
function carGallery(r) {
  return `<div class="car-gallery">${(r.photos || [])
    .map((photo, index) => {
      const url = photoSource(photo, "tiny");
      return url
        ? `<button class="car-gallery-thumb ${photo === carCover(r) ? "is-cover" : ""}" data-photo-index="${index}" aria-label="View photo ${index + 1}${photo === carCover(r) ? ", cover photo" : ""}"><img src="${e(url)}" alt="" loading="lazy" decoding="async"></button>`
        : "";
    })
    .join("")}</div><button class="ghost" id="addCarPhotos">Add photos</button>`;
}

export { odometerMarkup, editOdometer, carOwnership, carHero, carGallery, carCover, maintenanceHistoryLabel };

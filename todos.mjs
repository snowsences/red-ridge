import {
  $,
  $$,
  EASE_OUT,
  ask,
  commitList,
  dateLabel,
  field,
  get,
  listType,
  loaded,
  noteKind,
  openEditor,
  persist,
  recordTables,
  reducedMotion,
  renderDetail,
  renderList,
  save,
  selected,
  setSelected,
  setTab,
  tab,
  toast,
  writeViewHistory,
} from "./app.js?v=112-cooking-log-recipe-layout";
import { todoColorSlots, todoRowColors } from "./colors.mjs?v=112-cooking-log-recipe-layout";
import {
  completeReminderRecords,
  equalValue,
  escapeHTML as e,
  firstTodoLink,
  linkify,
  localDate,
  monthlyDate,
  shiftDate,
  snoozedTodoDate,
} from "./core.mjs?v=112-cooking-log-recipe-layout";
import { icon } from "./icons.mjs?v=112-cooking-log-recipe-layout";
import { hubArray } from "./note-hubs.mjs?v=112-cooking-log-recipe-layout";
import { renderSettings } from "./settings.mjs?v=112-cooking-log-recipe-layout";
function shortTodoDate(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
  return m ? `${m[2]}/${m[3]}/${m[1].slice(2)}` : "";
}
function parseTodoDate(value) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(String(value || "").trim());
  if (!m) throw Error("Enter the due date as MM/DD/YY.");
  const month = Number(m[1]),
    day = Number(m[2]),
    year = 2000 + Number(m[3]),
    d = new Date(year, month - 1, day, 12);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day)
    throw Error("Enter a valid due date in the 21st century.");
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function formatTodoDateInput(value) {
  const digits = String(value || "")
    .replace(/\D/g, "")
    .slice(0, 6);
  return digits.length <= 2
    ? digits
    : digits.length <= 4
      ? `${digits.slice(0, 2)}/${digits.slice(2)}`
      : `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}
const todayTodoCount = () => {
  const today = localDate();
  return listType("todo").filter((t) => !t.done && t.date && t.date <= today).length;
};
function updateTodoBadge() {
  const button = $('[data-tab="todos"]'),
    badge = button?.querySelector(".nav-badge");
  if (!badge) return;
  const count = todayTodoCount();
  if (loaded && lastBadgeCount !== null && count !== lastBadgeCount && !reducedMotion()) {
    if (count)
      requestAnimationFrame(() =>
        badge.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }], {
          duration: 340,
          easing: EASE_OUT,
        }),
      );
    else celebrateTodosCleared(button);
  }
  lastBadgeCount = loaded ? count : null;
  badge.hidden = !count;
  badge.textContent = count > 99 ? "99+" : String(count);
  button.setAttribute("aria-label", count ? `To-Dos, ${count} due or overdue` : "To-Dos");
}
let lastBadgeCount = null;
function celebrateTodosCleared(button) {
  if (reducedMotion() || !button) return;
  button.classList.add("nav-cleared");
  button
    .querySelector(".nav-icon")
    ?.animate?.(
      [
        { transform: "scale(1) rotate(0)" },
        { transform: "scale(1.3) rotate(-8deg)" },
        { transform: "scale(1) rotate(0)" },
      ],
      { duration: 520, easing: EASE_OUT },
    );
  navigator.vibrate?.([10, 60, 14]);
  setTimeout(() => button.classList.remove("nav-cleared"), 1200);
}
async function completeCarReminder(reminder, carId) {
  if (!reminder || reminder.deleted) return;
  const completedDate = localDate(),
    scheduledDate = reminder.scheduledDate || reminder.date || "";
  setTab("cars");
  setSelected(carId);
  try {
    await persist(
      completeReminderRecords(reminder, new Date().toISOString(), completedDate).map((op) => ({
        ...op,
        value:
          op.value.type === "maintenance"
            ? {
                ...op.value,
                scheduledMileage: reminder.mileage || "",
                mileage: "",
                mileageUnit: get(carId)?.unit || "mi",
              }
            : op.value,
        base: op.id === reminder.id ? reminder : null,
      })),
      { waitForServer: navigator.onLine },
    );
  } catch (err) {
    toast(err.message);
    return;
  }
  setTab("cars");
  setSelected(carId);
  writeViewHistory(true);
  renderList();
  renderDetail();
}
function nextScheduleDate(schedule, asOf = localDate()) {
  for (let i = 0; i < 1200; i++) {
    const date = monthlyDate(schedule.startDate, i * schedule.intervalMonths);
    if (!date || date >= asOf) return date || "";
  }
  return "";
}
async function cancelSchedule(schedule) {
  if (!schedule || schedule.cancelledOn) return;
  if (
    !(await ask(
      "Cancel reminder?",
      `Future “${schedule.title}” To-Dos will stop. To-Dos that have already appeared will remain.`,
      "Cancel reminder",
      true,
    ))
  )
    return;
  await save({ ...schedule, cancelledOn: localDate() });
  if (tab === "settings") renderSettings();
  else renderTodos();
  toast("Recurring reminder canceled");
}
const TODO_MOTION = { duration: 300, easing: "cubic-bezier(0.37, 0, 0.63, 1)" };
function captureTodoLayout() {
  const positions = new Map(),
    states = new Map();
  for (const wrap of $$("#list .task-wrap[data-id]")) {
    positions.set(wrap.dataset.id, wrap.getBoundingClientRect().top);
    states.set(wrap.dataset.id, wrap.classList.contains("done"));
  }
  return { positions, states };
}
function animateTodoLayout(previous) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const wrap of $$("#list .task-wrap[data-id]")) {
    const id = wrap.dataset.id,
      wasDone = previous.states.get(id),
      isDone = wrap.classList.contains("done"),
      label = wrap.querySelector(".task-label>span");
    if (!reduced && wasDone === false && isDone) label?.classList.add("strike-entering");
    else if (!reduced && wasDone === true && !isDone) label?.classList.add("strike-leaving");
    if (label?.classList.contains("strike-entering") || label?.classList.contains("strike-leaving"))
      setTimeout(() => label.classList.remove("strike-entering", "strike-leaving"), 500);
    if (reduced || !wrap.animate) continue;
    const oldTop = previous.positions.get(id),
      newTop = wrap.getBoundingClientRect().top;
    if (oldTop !== undefined && Math.abs(oldTop - newTop) > 0.5)
      wrap.animate(
        [{ transform: `translateY(${oldTop - newTop}px)` }, { transform: "translateY(0)" }],
        TODO_MOTION,
      );
    else if (oldTop === undefined && previous.positions.size)
      wrap.animate(
        [
          { opacity: 0, transform: "translateY(-8px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        TODO_MOTION,
      );
  }
}
async function snoozeTodo(todo, choice) {
  if (!todo || todo.done || todo.deleted) return;
  const date = snoozedTodoDate(choice),
    next = { ...todo, date, updatedAt: new Date().toISOString() };
  const base = recordTables().byId.get(todo.id) || null;
  await persist([{ id: next.id, value: next, base }], { waitForServer: false });
  toast("Snoozed until " + dateLabel(date), async () => {
    const current = get(todo.id);
    if (!current || current.date !== date) throw Error("This To-Do has changed.");
    await save({ ...current, date: todo.date }, { base: current });
    renderTodos();
  });
}
function openSnooze(todo) {
  const d = $("#editor");
  d.innerHTML =
    '<form><div class="modal-head"><h2>Snooze To-Do</h2></div><div class="form-body"><p>' +
    e(todo.title) +
    '</p><div class="snooze-options"><button type="button" class="secondary" data-snooze="tomorrow">Tomorrow</button><button type="button" class="secondary" data-snooze="week">In a week</button></div>' +
    field("date", "Custom date", shiftDate(localDate(), 1), "date", true) +
    '<p class="form-error"></p></div><div class="form-actions"><button type="button" class="ghost" data-close>Cancel</button><button class="primary">Snooze</button></div></form>';
  const form = d.querySelector("form");
  form.elements.date.min = shiftDate(localDate(), 1);
  const run = async (choice) => {
    try {
      await snoozeTodo(todo, choice);
      d.close();
      renderTodos();
    } catch (err) {
      form.querySelector(".form-error").textContent = err.message;
    }
  };
  form.onsubmit = (ev) => {
    ev.preventDefault();
    run(form.elements.date.value);
  };
  d.querySelectorAll("[data-snooze]").forEach((b) => (b.onclick = () => run(b.dataset.snooze)));
  d.querySelector("[data-close]").onclick = () => d.close();
  d.oncancel = null;
  if (!d.open) d.showModal();
}
function renderTodos() {
  const previous = captureTodoLayout();
  updateTodoBadge();
  const ordered = (done) =>
    listType("todo")
      .filter((t) => !!t.done === done)
      .sort(
        (a, b) =>
          String(a.date || "9999-12-31").localeCompare(String(b.date || "9999-12-31")) ||
          (a.order || 0) - (b.order || 0),
      );
  const active = ordered(false),
    done = ordered(true);
  const slots = todoColorSlots(active);
  const row = (t) => {
    const link = firstTodoLink(t.title),
      slot = slots.get(t.id),
      colors = todoRowColors(t.date, slot?.index, slot?.total);
    return `<li class="task-wrap ${t.done ? "done" : ""}" data-id="${e(t.id)}"><div class="underlay complete"><span>✓ ${t.done ? "Restore" : "Complete"}</span></div><div class="underlay delete"><span>Delete ×</span></div><div class="task-row" tabindex="0" role="button" aria-label="Edit ${e(t.title)}" style="--band-top:${colors.top};--band-bottom:${colors.bottom}"><div class="task-label">${t.date ? `<small>${e(dateLabel(t.date))}${!t.done && t.date < localDate() ? " · Overdue" : ""}</small>` : ""}<span data-text="${e(link.text)}">${linkify(link.text)}</span></div>${!t.done ? `<button class="todo-snooze" data-snooze-id="${e(t.id)}" title="Snooze" aria-label="Snooze ${e(t.title)}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg></button>` : ""}${link.url ? `<a class="todo-web-link" href="${e(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open link for ${e(t.title)}">${icon("web")}</a>` : ""}</div></li>`;
  };
  const changed = commitList(
    `<ul class="task-list" aria-label="Active To-Dos">${active.length ? active.map(row).join("") : done.length ? "" : '<li class="empty"><h2>Nothing pressing.</h2><p>Enjoy the blank space.</p></li>'}</ul>${done.length ? `<div class="completed-group"><ul class="task-list" aria-label="Completed To-Dos">${done.map(row).join("")}</ul><div class="pull-clear-completed" id="pullClearCompleted" aria-hidden="true">${icon("trash")}<span>Pull up to clear completed</span></div></div>` : ""}`,
  );
  if (changed) {
    bindSwipes();
    animateTodoLayout(previous);
  }
  $$("[data-snooze-id]").forEach(
    (b) =>
      (b.onclick = (ev) => {
        ev.stopPropagation();
        openSnooze(get(b.dataset.snoozeId));
      }),
  );
}
function bindSwipes() {
  $$(".task-wrap").forEach((wrap) => {
    const row = wrap.querySelector(".task-row"),
      done = wrap.classList.contains("done");
    let pointer = null,
      sx = 0,
      sy = 0,
      dx = 0,
      horizontal = false,
      moved = false,
      vertical = false;
    const threshold = () => Math.min(160, Math.max(108, wrap.clientWidth * 0.3));
    const reset = () => {
      row.classList.remove("dragging");
      wrap.classList.remove("swiping-right", "swiping-left");
      row.style.transform = "";
    };
    row.onpointerdown = (ev) => {
      if (ev.target.closest("a,button") || ev.button !== 0) return;
      pointer = ev.pointerId;
      sx = ev.clientX;
      sy = ev.clientY;
      dx = 0;
      horizontal = moved = vertical = false;
      row.setPointerCapture?.(pointer);
    };
    row.onpointermove = (ev) => {
      if (ev.pointerId !== pointer || vertical) return;
      const x = ev.clientX - sx,
        y = ev.clientY - sy;
      if (!horizontal && Math.abs(y) > 8 && Math.abs(y) > Math.abs(x)) {
        vertical = true;
        moved = true;
        return;
      }
      if (!horizontal && Math.abs(x) > 8 && Math.abs(x) > Math.abs(y)) horizontal = true;
      if (!horizontal) return;
      ev.preventDefault();
      moved = true;
      dx = done ? Math.max(0, Math.min(240, x)) : Math.max(-240, Math.min(240, x));
      row.classList.add("dragging");
      row.style.transform = `translateX(${dx}px)`;
      wrap.classList.toggle("swiping-right", dx > 12);
      wrap.classList.toggle("swiping-left", !done && dx < -12);
    };
    row.onpointerup = (ev) => {
      if (ev.pointerId !== pointer) return;
      pointer = null;
      const r = get(wrap.dataset.id);
      if (done && dx >= threshold()) {
        row.classList.remove("dragging");
        row.classList.add("completing");
        navigator.vibrate?.(12);
        setTimeout(() => setTodoDone(r, false), 180);
        return;
      }
      if (!done && Math.abs(dx) >= threshold()) {
        navigator.vibrate?.(12);
        if (dx > 0) {
          row.classList.remove("dragging");
          row.classList.add("completing");
          setTimeout(() => setTodoDone(r, true), 180);
        } else {
          reset();
          removeTodo(r);
        }
        return;
      }
      reset();
      if (!moved) openEditor(r);
    };
    row.onpointercancel = () => {
      pointer = null;
      reset();
    };
    row.onkeydown = (ev) => {
      if (ev.target.closest("a,button")) return;
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openEditor(get(wrap.dataset.id));
      }
    };
  });
}
const TODO_CLEAR_HEIGHT = 80,
  TODO_CLEAR_MAX = 104;
let todoClearPull = null;
function completedTodos() {
  return listType("todo").filter((item) => item.done);
}
function atPageBottom() {
  return Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 4;
}
function todoClearPullArea(y) {
  const group = $("#list .completed-group");
  if (!group) return false;
  return y >= group.getBoundingClientRect().bottom - 4 || y >= window.innerHeight - 150;
}
function updateTodoClearPull(distance) {
  const control = $("#pullClearCompleted");
  if (!control || !todoClearPull) return;
  control.classList.add("pulling");
  todoClearPull.amount = Math.max(0, Math.min(distance, TODO_CLEAR_MAX));
  const progress = Math.min(1, todoClearPull.amount / TODO_CLEAR_HEIGHT),
    ready = todoClearPull.amount >= TODO_CLEAR_HEIGHT;
  control.style.transform = `translateY(${TODO_CLEAR_HEIGHT - Math.min(todoClearPull.amount, TODO_CLEAR_HEIGHT)}px)`;
  control.style.setProperty("--pull-progress", String(progress));
  control.setAttribute("aria-hidden", progress ? "false" : "true");
  control.querySelector("span").textContent = ready
    ? "Release to clear completed"
    : "Pull up to clear completed";
  if (ready && !control.classList.contains("ready")) {
    control.classList.add("ready");
    navigator.vibrate?.(8);
  } else if (!ready) control.classList.remove("ready");
  todoClearPull.ready = ready;
}
function collapseTodoClearPull() {
  const control = $("#pullClearCompleted");
  if (!control) return;
  control.classList.remove("ready", "pulling", "clearing");
  control.style.transform = "translateY(80px)";
  control.style.setProperty("--pull-progress", "0");
  control.setAttribute("aria-hidden", "true");
  control.querySelector("span").textContent = "Pull up to clear completed";
  setTimeout(() => {
    if (!todoClearPull && control.isConnected) {
      control.style.transform = "";
      control.style.removeProperty("--pull-progress");
    }
  }, 160);
}
async function finishTodoClearPull() {
  if (!todoClearPull) return;
  const state = todoClearPull;
  todoClearPull = null;
  if (!state.ready) {
    collapseTodoClearPull();
    return;
  }
  const control = $("#pullClearCompleted");
  if (control) {
    control.classList.remove("pulling", "ready");
    control.classList.add("clearing");
    control.style.setProperty("--pull-progress", "1");
    control.querySelector("span").textContent = "Clearing completed…";
  }
  navigator.vibrate?.(16);
  await deleteCompleted(state.items);
}
function beginTodoClearPull(x, y) {
  if (tab !== "todos" || !atPageBottom() || !todoClearPullArea(y)) return;
  const items = completedTodos();
  if (!items.length) return;
  todoClearPull = { startX: x, startY: y, amount: 0, items, ready: false };
}
function moveTodoClearPull(x, y, event) {
  if (!todoClearPull) return;
  const up = todoClearPull.startY - y,
    sideways = Math.abs(todoClearPull.startX - x);
  if (up <= 0 || up <= sideways) return;
  event?.preventDefault();
  updateTodoClearPull(up);
}
function bindTodoPullClear() {
  const list = $("#list");
  list.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.touches[0];
      if (touch && event.touches.length === 1) beginTodoClearPull(touch.clientX, touch.clientY);
    },
    { passive: true },
  );
  list.addEventListener(
    "touchmove",
    (event) => {
      const touch = event.touches[0];
      if (touch && event.touches.length === 1) moveTodoClearPull(touch.clientX, touch.clientY, event);
    },
    { passive: false },
  );
  list.addEventListener("touchend", finishTodoClearPull);
  list.addEventListener("touchcancel", () => {
    if (!todoClearPull) return;
    todoClearPull = null;
    collapseTodoClearPull();
  });
  list.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") beginTodoClearPull(event.clientX, event.clientY);
  });
  list.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse") moveTodoClearPull(event.clientX, event.clientY);
  });
  list.addEventListener("pointerup", (event) => {
    if (event.pointerType === "mouse") finishTodoClearPull();
  });
  list.addEventListener("pointercancel", (event) => {
    if (event.pointerType !== "mouse" || !todoClearPull) return;
    todoClearPull = null;
    collapseTodoClearPull();
  });
}
async function undoTodoChange(before, after) {
  const current = get(before.id);
  if (
    !current ||
    !!current.deleted !== !!after.deleted ||
    !!current.done !== !!after.done ||
    current.date !== after.date ||
    current.title !== after.title
  )
    throw Error("This To-Do changed after the action. Review it before undoing.");
  const next = {
    ...current,
    done: !!before.done,
    deleted: !!before.deleted,
    date: before.date,
    updatedAt: new Date().toISOString(),
  };
  if (!next.deleted) delete next.deletedAt;
  await persist([{ id: next.id, value: next, base: current }], { waitForServer: false });
  renderTodos();
}
async function removeTodo(r) {
  if (!r) return false;
  if (!r.done && !(await ask("Delete this To-Do?", "You can recover this with Undo.", "Delete", true)))
    return false;
  const next = { ...r, deleted: true };
  await save(next);
  toast("To-Do deleted", () => undoTodoChange(r, next));
  return true;
}
async function deleteCompleted(items) {
  if (!items.length) return;
  const stamp = new Date().toISOString();
  await persist(items.map((item) => ({ id: item.id, value: { ...item, deleted: true, updatedAt: stamp } })));
  toast("Completed To-Dos cleared", async () => {
    const ops = items.map((item) => {
      const current = get(item.id);
      if (!current?.deleted || current.title !== item.title || !current.done)
        throw Error("A cleared task has changed; review it before restoring.");
      const value = { ...current, deleted: false, updatedAt: new Date().toISOString() };
      delete value.deletedAt;
      return { id: item.id, value, base: current };
    });
    await persist(ops);
    renderTodos();
  });
}
async function setTodoDone(todo, done) {
  if (!todo || todo.deleted) return;
  const stamp = new Date().toISOString(),
    next = { ...todo, done, updatedAt: stamp };
  if (done && todo.sourceHubId) {
    const hub = get(todo.sourceHubId);
    if (noteKind(hub) === "homeManual") {
      const add = await ask(
        "Add to maintenance history?",
        `“${todo.title}” will be completed either way. Add a record to the Home Owner’s Manual too?`,
        "Complete & add",
        false,
        "Complete only",
      );
      if (add) {
        const history = hubArray(hub, "homeHistory"),
          record = {
            id: crypto.randomUUID(),
            title: todo.title,
            itemId: todo.sourceItemId || "",
            completedDate: localDate(),
            scheduledDate: todo.date || todo.scheduledDate || "",
            provider: "",
            cost: "",
            body: "",
            richText: true,
          };
        await persist(
          [
            { id: next.id, value: next },
            { id: hub.id, value: { ...hub, homeHistory: [...history, record], updatedAt: stamp } },
          ],
          { waitForServer: false },
        );
        toast("To-Do completed and maintenance logged", async () => {
          const current = get(todo.id),
            currentHub = get(hub.id),
            entry = hubArray(currentHub, "homeHistory").find((x) => x.id === record.id);
          if (!current?.done || !equalValue(entry, record))
            throw Error("The task or maintenance record changed.");
          await persist([
            {
              id: current.id,
              value: { ...current, done: !!todo.done, updatedAt: new Date().toISOString() },
              base: current,
            },
            {
              id: currentHub.id,
              value: {
                ...currentHub,
                homeHistory: hubArray(currentHub, "homeHistory").filter((x) => x.id !== record.id),
                updatedAt: new Date().toISOString(),
              },
              base: currentHub,
            },
          ]);
          renderTodos();
        });
        return;
      }
    }
  }
  await persist([{ id: next.id, value: next }], { waitForServer: false });
  toast(done ? "To-Do completed" : "To-Do restored", () => undoTodoChange(todo, next));
}

export {
  completeCarReminder,
  nextScheduleDate,
  cancelSchedule,
  TODO_MOTION,
  captureTodoLayout,
  animateTodoLayout,
  snoozeTodo,
  openSnooze,
  renderTodos,
  bindSwipes,
  TODO_CLEAR_HEIGHT,
  TODO_CLEAR_MAX,
  todoClearPull,
  completedTodos,
  atPageBottom,
  todoClearPullArea,
  updateTodoClearPull,
  collapseTodoClearPull,
  finishTodoClearPull,
  beginTodoClearPull,
  moveTodoClearPull,
  bindTodoPullClear,
  undoTodoChange,
  removeTodo,
  deleteCompleted,
  setTodoDone,
  shortTodoDate,
  parseTodoDate,
  formatTodoDateInput,
  todayTodoCount,
  updateTodoBadge,
  lastBadgeCount,
  celebrateTodosCleared,
};

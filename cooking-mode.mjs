// Cooking Mode: one recipe step per screen, sized to read from a phone propped on the counter.
// Tap the right side (or swipe left) for the next step, the left side for the previous one.
// The screen is kept awake while it is open, and times in a step can start a timer.
import {
  $,
  ask,
  get,
  ingredientName,
  recipeScales,
  renderDetail,
  toast,
} from "./app.js?v=112-cooking-log-recipe-layout";
import { openCookLog } from "./cook-log.mjs?v=112-cooking-log-recipe-layout";
import { escapeHTML as e, linkify, scaleIngredientAmount } from "./core.mjs?v=112-cooking-log-recipe-layout";
import {
  amountMismatches,
  amountSegments,
  hasMeasuredAmount,
  findDurations,
  formatClock,
  splitPlainSteps,
  ingredientsForStep,
  stripEnumerator,
} from "./cooking-steps.mjs?v=112-cooking-log-recipe-layout";
import { sanitizeRichHTML } from "./rich-text.mjs?v=112-cooking-log-recipe-layout";

const SIZE_KEY = "red-ridge-cook-size",
  RESUME_KEY = "red-ridge-cooking",
  RESUME_MS = 6 * 60 * 60 * 1000,
  SIZES = [22, 26, 30, 36],
  checkedByRecipe = new Map();

const svg = (path, size = 24) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const ICON = {
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  back: svg('<path d="m15 5-7 7 7 7"/>', 28),
  next: svg('<path d="m9 5 7 7-7 7"/>', 28),
  timer: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>', 22),
  sun: svg(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    16,
  ),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 22),
  minus: svg('<path d="M6 12h12"/>', 22),
  plus: svg('<path d="M12 6v12M6 12h12"/>', 22),
};

// Steps for display, as [{ html, text }]. Rich methods use their list items or paragraphs;
// plain methods use blank lines (or single lines when there are none).
export function recipeSteps(recipe) {
  if (!recipe?.method) return [];
  if (!recipe.richText)
    return splitPlainSteps(recipe.method).map((text) => ({
      text,
      html: linkify(text).replace(/\n/g, "<br>"),
    }));
  const template = document.createElement("template");
  template.innerHTML = sanitizeRichHTML(recipe.method);
  const blocks = [];
  let lines = [[]];
  const flushLines = () => {
    const groups = lines.map((line) => line.filter((n) => n.textContent.trim() || n.nodeName !== "#text"));
    const hasBlank = groups.some(
      (g, i) => i > 0 && i < groups.length - 1 && !g.some((n) => n.textContent.trim()),
    );
    let current = [];
    const push = (nodes) => {
      if (!nodes.length) return;
      const box = document.createElement("div");
      nodes.forEach((n, i) => {
        if (i) box.append(document.createElement("br"));
        box.append(...n);
      });
      blocks.push(box);
    };
    for (const group of groups) {
      const empty = !group.some((n) => n.textContent.trim());
      if (hasBlank) {
        if (empty) {
          push(current);
          current = [];
        } else current.push(group);
      } else if (!empty) push([group]);
    }
    push(current);
    lines = [[]];
  };
  const walk = (parent) => {
    for (const node of [...parent.childNodes]) {
      const tag = node.nodeName;
      if (tag === "OL" || tag === "UL") {
        flushLines();
        for (const item of node.children) blocks.push(item);
      } else if (tag === "P" || tag === "DIV" || tag === "BLOCKQUOTE") {
        flushLines();
        if ([...node.children].some((child) => /^(P|DIV|OL|UL|BLOCKQUOTE)$/.test(child.nodeName))) walk(node);
        else blocks.push(node);
      } else if (tag === "BR") lines.push([]);
      else lines.at(-1).push(node);
    }
    flushLines();
  };
  walk(template.content);
  return blocks
    .map((block) => {
      const first = [...block.childNodes].find((n) => n.textContent.trim());
      if (first?.nodeType === Node.TEXT_NODE) first.data = stripEnumerator(first.data);
      else if (first?.firstChild?.nodeType === Node.TEXT_NODE)
        first.firstChild.data = stripEnumerator(first.firstChild.data);
      return { html: block.innerHTML.trim(), text: (block.textContent || "").trim() };
    })
    .filter((step) => step.text);
}

let session = null;

export async function openCookingMode(recipe) {
  const steps = recipeSteps(recipe);
  if (!steps.length) {
    toast("Add a method to this recipe to use Cooking Mode.");
    return;
  }
  session?.end();
  const items = (recipe.recipeIngredients || []).map((item) => ({
    ...item,
    name: ingredientName(item.ingredientId),
    aliases: get(item.ingredientId)?.aliases || [],
  }));
  const stepItems = steps.map((step) => ingredientsForStep(step.text, items, recipe.cookingIngredients));
  const repeatedItems = new Set(
    items
      .filter(
        (item) =>
          stepItems.filter((rows) => rows.some((row) => !row.explicit && row.id === item.id)).length > 1,
      )
      .map((item) => item.id),
  );
  const mismatches = amountMismatches(
    steps.map((step) => step.text),
    items,
  );
  const legacyIngredients = String(recipe.ingredients || "").trim();
  const hasReady = items.length > 0 || !!legacyIngredients;
  const notes = String(recipe.body || "").trim();
  // Screen list: optional "Get ready" ingredients screen, every step, then a finish screen.
  const screens = [
    ...(hasReady ? [{ kind: "ready" }] : []),
    ...steps.map((step, i) => ({
      kind: "step",
      number: i + 1,
      ...step,
      items: stepItems[i],
      mismatches: mismatches[i],
      timers: findDurations(step.text),
    })),
    { kind: "done" },
  ];
  const checked = checkedByRecipe.get(recipe.id) || new Set();
  checkedByRecipe.set(recipe.id, checked);

  let index = 0;
  let resumed = false;
  try {
    const saved = JSON.parse(localStorage.getItem(RESUME_KEY) || "null");
    if (
      saved?.id === recipe.id &&
      Date.now() - saved.at < RESUME_MS &&
      saved.index > 0 &&
      saved.index < screens.length - 1
    ) {
      index = saved.index;
      resumed = true;
    }
  } catch {}
  let size = 1;
  try {
    const saved = localStorage.getItem(SIZE_KEY);
    if (saved !== null && Number(saved) >= 0 && Number(saved) < SIZES.length) size = Number(saved);
  } catch {}

  const d = document.createElement("dialog");
  d.id = "cookingMode";
  d.className = "cook";
  d.setAttribute("aria-label", `Cooking mode: ${recipe.title}`);
  d.innerHTML = `
    <header class="cook-top">
      <button type="button" class="cook-icon" data-close aria-label="Exit cooking mode">${ICON.close}</button>
      <div class="cook-heading"><strong>${e(recipe.title)}</strong><span class="cook-wake" hidden>${ICON.sun} Screen stays on</span></div>
      <div class="cook-size" role="group" aria-label="Text size">
        <button type="button" class="cook-icon small-a" data-size="-1" aria-label="Smaller text">A</button>
        <button type="button" class="cook-icon big-a" data-size="1" aria-label="Larger text">A</button>
      </div>
    </header>
    <div class="cook-progress" aria-hidden="true">${screens.map(() => "<span></span>").join("")}</div>
    <div class="cook-timers"></div>
    <div class="cook-stage" aria-live="polite"></div>
    <footer class="cook-nav">
      <button type="button" class="cook-back">${ICON.back}<span>Back</span></button>
      <button type="button" class="cook-next"><span>Next</span>${ICON.next}</button>
    </footer>`;
  $("#confirm") ? $("#confirm").before(d) : document.body.append(d);
  const stage = d.querySelector(".cook-stage"),
    timerDock = d.querySelector(".cook-timers"),
    back = d.querySelector(".cook-back"),
    next = d.querySelector(".cook-next");

  // ---- Timers --------------------------------------------------------------------------
  const timers = [];
  let audio = null,
    ticker = 0,
    timerSeq = 0;
  const beep = () => {
    if (!audio) return;
    const now = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, now + i * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.35, now + i * 0.3 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.3 + 0.22);
      osc.connect(gain).connect(audio.destination);
      osc.start(now + i * 0.3);
      osc.stop(now + i * 0.3 + 0.25);
    }
  };
  const drawTimers = () => {
    timerDock.innerHTML = timers
      .map((t) => {
        const left = (t.end - Date.now()) / 1000,
          done = left <= 0,
          pct = done ? 100 : Math.min(100, (1 - left / t.total) * 100);
        return `<div class="cook-timer ${done ? "done" : ""}" style="--pct:${pct.toFixed(1)}%"><button type="button" class="cook-timer-main" data-timer-go="${t.id}" aria-label="${done ? `Timer for step ${t.step} is done` : `Step ${t.step} timer, ${formatClock(left)} left`}. Show step ${t.step}.">${ICON.timer}<span>Step ${t.step}</span><b>${done ? "Time’s up" : formatClock(left)}</b></button><button type="button" class="cook-timer-x" data-timer-cancel="${t.id}" aria-label="${done ? "Dismiss" : "Cancel"} timer">${ICON.close}</button></div>`;
      })
      .join("");
  };
  const tick = () => {
    for (const t of timers) {
      if (t.end <= Date.now() && t.alarms < 6 && Date.now() >= t.nextAlarm) {
        t.alarms++;
        t.nextAlarm = Date.now() + 4000;
        beep();
        navigator.vibrate?.([300, 150, 300, 150, 300]);
        if (t.alarms === 1) {
          toast(`Step ${t.step} timer is done`);
          if (screens[index]?.number === t.step) {
            const top = stage.scrollTop;
            show(index);
            stage.scrollTop = top;
          }
        }
      }
    }
    drawTimers();
    if (!timers.length) {
      clearInterval(ticker);
      ticker = 0;
    }
  };
  const startTimer = (step, duration) => {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume?.();
    } catch {}
    timers.push({
      id: ++timerSeq,
      step,
      total: duration.seconds,
      end: Date.now() + duration.seconds * 1000,
      alarms: 0,
      nextAlarm: 0,
    });
    if (!ticker) ticker = setInterval(tick, 250);
    tick();
  };
  timerDock.addEventListener("click", (event) => {
    const go = event.target.closest("[data-timer-go]"),
      cancel = event.target.closest("[data-timer-cancel]");
    const id = Number((go || cancel)?.dataset.timerGo || (go || cancel)?.dataset.timerCancel);
    const i = timers.findIndex((t) => t.id === id);
    if (i < 0) return;
    const timer = timers[i];
    if (cancel || timer.end <= Date.now()) timers.splice(i, 1);
    if (go) show(screens.findIndex((s) => s.number === timer.step));
    tick();
  });

  // ---- Screen wake lock ------------------------------------------------------------------
  let wake = null;
  const holdScreen = async () => {
    if (!d.open || document.hidden || !("wakeLock" in navigator)) return;
    try {
      wake = await navigator.wakeLock.request("screen");
      d.querySelector(".cook-wake").hidden = false;
      wake.addEventListener("release", () => {
        wake = null;
        if (d.isConnected) d.querySelector(".cook-wake").hidden = true;
      });
    } catch {
      d.querySelector(".cook-wake").hidden = true;
    }
  };
  const onVisible = () => {
    if (!document.hidden && !wake) holdScreen();
    tick();
  };
  document.addEventListener("visibilitychange", onVisible);

  // ---- Screens ---------------------------------------------------------------------------
  const factor = () => recipeScales.get(recipe.id) || 1;
  const amount = (item) => scaleIngredientAmount(item.amount, factor());
  const stepAmount = (item) => {
    if (item.explicit) return /\b(?:batch|portion|half)\b/i.test(item.amount) ? item.amount : amount(item);
    if (item.stepAmounts.length)
      return item.stepAmounts.map((value) => scaleIngredientAmount(value, factor())).join(" + ");
    return amount(item) + (repeatedItems.has(item.id) && item.amount ? " (recipe total)" : "");
  };
  const base = Number(recipe.servings) || 0;
  // Step text with the amounts beside ingredient names scaled and highlighted.
  const scaledStep = (screen) => {
    const f = factor();
    if (f === 1) return { html: screen.html, note: "" };
    const template = document.createElement("template"),
      known = [...items, ...screen.items];
    template.innerHTML = screen.html;
    let changed = false,
      rest = "";
    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT),
      texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    for (const node of texts) {
      const parts = amountSegments(node.data, known).map((part) => {
        const text = part.amount ? scaleIngredientAmount(part.text, f) : part.text;
        if (text === part.text) {
          rest += text;
          return document.createTextNode(text);
        }
        changed = true;
        const mark = document.createElement("mark");
        mark.className = "cook-scaled";
        mark.textContent = text;
        return mark;
      });
      if (parts.length) node.replaceWith(...parts);
    }
    const original = base ? `${base} serving${base === 1 ? "" : "s"}` : "the original recipe",
      left = hasMeasuredAmount(rest);
    return {
      html: template.innerHTML,
      note: changed
        ? `Scaled from ${original}. Highlighted amounts are adjusted${left ? "; the others are as written" : ""}.`
        : left
          ? `Amounts in this text are as written, for ${original}.`
          : "",
    };
  };
  const checkNotes = (screen) => {
    const scaled = (value) => scaleIngredientAmount(value, factor());
    return [
      ...screen.mismatches.map(
        (m) => `${m.name}: this step says ${scaled(m.step)}, your ingredient list says ${scaled(m.list)}.`,
      ),
      ...screen.items
        .filter((item) => item.listAmount && !screen.mismatches.some((m) => m.name === item.name))
        .map((item) => `${item.name}: your ingredient list total is now ${scaled(item.listAmount)}.`),
    ];
  };
  const scaleControl = () => {
    const f = factor();
    if (base)
      return `<div class="cook-servings"><span>Servings</span><button type="button" class="cook-icon" data-servings="-1" aria-label="Fewer servings">${ICON.minus}</button><b>${e(Math.round(base * f * 100) / 100)}</b><button type="button" class="cook-icon" data-servings="1" aria-label="More servings">${ICON.plus}</button></div>`;
    return `<div class="cook-servings" role="group" aria-label="Amount"><span>Amount</span>${[0.5, 1, 2, 3].map((m) => `<button type="button" class="cook-chip ${m === f ? "active" : ""}" data-multiply="${m}" aria-pressed="${m === f}">${m === 0.5 ? "½" : m}×</button>`).join("")}</div>`;
  };
  const ingredientRow = (item) =>
    `<li><button type="button" class="cook-check ${checked.has(item.id) ? "checked" : ""}" data-check="${e(item.id)}" aria-pressed="${checked.has(item.id)}"><span class="cook-box">${ICON.check}</span><span class="cook-ing"><span class="ing-line"><span class="ing-name">${e(item.name)}</span> <span class="ing-amount">${e(amount(item))}</span></span>${item.notes ? `<small>${e(item.notes)}</small>` : ""}</span></button></li>`;
  // Id of the cooking log entry added from the last screen, so a second tap edits it.
  let logged = "";
  const screenHTML = (screen) => {
    if (screen.kind === "ready")
      return `<p class="cook-kicker">Get ready</p><h2 class="cook-ready-title">Gather your ingredients</h2>${base || items.length ? scaleControl() : ""}${items.length ? `<ul class="cook-checklist">${items.map(ingredientRow).join("")}</ul>` : ""}${legacyIngredients ? `<div class="cook-legacy">${recipe.richText ? sanitizeRichHTML(legacyIngredients) : linkify(legacyIngredients).replace(/\n/g, "<br>")}</div>` : ""}`;
    if (screen.kind === "done")
      return `<p class="cook-kicker">All steps done</p><h2 class="cook-ready-title">Enjoy your ${e(recipe.title)}</h2>${logged ? `<button type="button" class="cook-log-button logged" data-log-cook>${ICON.check}<span>Added to your cooking log</span></button>` : `<button type="button" class="cook-log-button" data-log-cook>${ICON.plus}<span>I made this</span></button>`}${notes ? `<h3 class="cook-subhead">Notes</h3><div class="cook-notes">${recipe.richText ? sanitizeRichHTML(notes) : linkify(notes).replace(/\n/g, "<br>")}</div>` : ""}`;
    const running = new Set(
      timers.filter((t) => t.step === screen.number && t.end > Date.now()).map((t) => t.total),
    );
    const shown = scaledStep(screen),
      checks = checkNotes(screen);
    return `<p class="cook-kicker">Step ${screen.number} <span>of ${steps.length}</span></p>
      <div class="cook-text">${shown.html}</div>${shown.note ? `<p class="cook-note">${e(shown.note)}</p>` : ""}${checks.length ? `<div class="cook-check-note"><strong>Check the amount</strong>${checks.map((note) => `<span>${e(note)}</span>`).join("")}</div>` : ""}
      ${
        screen.timers.length || screen.items.length
          ? `<div class="cook-extras">${screen.timers
              .map(
                (t, i) =>
                  `<button type="button" class="cook-start-timer" data-start-timer="${i}" ${running.has(t.seconds) ? "disabled" : ""}>${ICON.timer}<span>${running.has(t.seconds) ? `Timer running · ${e(t.label)}` : `Start ${e(t.label)} timer`}</span></button>`,
              )
              .join(
                "",
              )}${screen.items.length ? `<ul class="cook-step-ings" aria-label="Ingredients in this step">${screen.items.map((item) => `<li class="ing-line"><span class="ing-name">${e(item.name)}</span> <span class="ing-amount">${e(stepAmount(item))}</span></li>`).join("")}</ul>` : ""}</div>`
          : ""
      }`;
  };
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function show(target, { direction = 0, banner = "" } = {}) {
    if (target < 0 || target >= screens.length) return;
    const screen = screens[target];
    const revisit = target === index && !direction;
    index = target;
    stage.dataset.kind = screen.kind;
    stage.innerHTML = `${banner}<div class="cook-card">${screenHTML(screen)}</div>`;
    if (!revisit) stage.scrollTop = 0;
    if (direction && !reduceMotion())
      stage.querySelector(".cook-card").animate(
        [
          { opacity: 0, transform: `translateX(${direction * 28}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
    d.querySelectorAll(".cook-progress span").forEach((bar, i) => {
      bar.classList.toggle("past", i < index);
      bar.classList.toggle("current", i === index);
    });
    back.disabled = index === 0;
    next.querySelector("span").textContent =
      screen.kind === "ready"
        ? "Start"
        : screen.kind === "done"
          ? "Done"
          : index === screens.length - 2
            ? "Finish"
            : "Next";
    next.classList.toggle("finish", screen.kind === "done");
    try {
      if (screen.kind === "step")
        localStorage.setItem(RESUME_KEY, JSON.stringify({ id: recipe.id, index, at: Date.now() }));
      else if (screen.kind === "done") localStorage.removeItem(RESUME_KEY);
    } catch {}
  }
  const go = (delta) => {
    if (delta > 0 && screens[index].kind === "done") return close();
    show(index + delta, { direction: delta });
  };

  stage.addEventListener("click", (event) => {
    const check = event.target.closest("[data-check]");
    if (check) {
      const id = check.dataset.check;
      checked.has(id) ? checked.delete(id) : checked.add(id);
      check.classList.toggle("checked", checked.has(id));
      check.setAttribute("aria-pressed", String(checked.has(id)));
      return;
    }
    if (event.target.closest("[data-log-cook]")) {
      openCookLog(recipe.id, logged, (id) => {
        logged = id;
        if (screens[index].kind === "done") show(index);
      });
      return;
    }
    const startButton = event.target.closest("[data-start-timer]");
    if (startButton) {
      const screen = screens[index];
      startTimer(screen.number, screen.timers[Number(startButton.dataset.startTimer)]);
      show(index);
      return;
    }
    const servings = event.target.closest("[data-servings],[data-multiply]");
    if (servings) {
      const f = factor();
      const nextFactor = servings.dataset.multiply
        ? Number(servings.dataset.multiply)
        : Math.max(1, Math.round(base * f) + Number(servings.dataset.servings)) / base;
      recipeScales.set(recipe.id, nextFactor);
      show(index);
      return;
    }
    if (event.target.closest("[data-restart]")) {
      show(hasReady ? 0 : 0, { direction: -1 });
      return;
    }
    // Tap to turn the page on step screens: left third goes back, the rest goes forward.
    if (screens[index].kind !== "step" || event.target.closest("a,button,input,label")) return;
    if (swipeHandled || String(getSelection?.() || "").trim()) return;
    const box = stage.getBoundingClientRect();
    go(event.clientX - box.left < box.width * 0.3 ? -1 : 1);
  });
  let swipe = null,
    swipeHandled = false;
  stage.addEventListener("pointerdown", (event) => {
    swipe = { x: event.clientX, y: event.clientY, id: event.pointerId };
    swipeHandled = false;
  });
  stage.addEventListener("pointerup", (event) => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x,
      dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swipeHandled = true;
      go(dx < 0 ? 1 : -1);
    }
  });
  back.onclick = () => go(-1);
  next.onclick = () => go(1);
  d.addEventListener("keydown", (event) => {
    if (event.target.closest("input,textarea")) return;
    if (
      ["ArrowRight", "PageDown"].includes(event.key) ||
      (event.key === " " && !event.target.closest("button"))
    ) {
      event.preventDefault();
      go(1);
    } else if (["ArrowLeft", "PageUp"].includes(event.key)) {
      event.preventDefault();
      go(-1);
    }
  });
  const applySize = () => {
    d.style.setProperty("--cook-size", `${SIZES[size]}px`);
    d.querySelector('[data-size="-1"]').disabled = size === 0;
    d.querySelector('[data-size="1"]').disabled = size === SIZES.length - 1;
  };
  d.querySelectorAll("[data-size]").forEach(
    (button) =>
      (button.onclick = () => {
        size = Math.max(0, Math.min(SIZES.length - 1, size + Number(button.dataset.size)));
        try {
          localStorage.setItem(SIZE_KEY, String(size));
        } catch {}
        applySize();
      }),
  );

  // ---- Closing ---------------------------------------------------------------------------
  let closing = false;
  const end = () => {
    clearInterval(ticker);
    document.removeEventListener("visibilitychange", onVisible);
    wake?.release().catch(() => {});
    audio?.close?.().catch?.(() => {});
    if (d.open) d.close();
    d.remove();
    if (session?.dialog === d) session = null;
  };
  async function close() {
    if (closing) return;
    const running = timers.some((t) => t.end > Date.now());
    if (running) {
      closing = true;
      const leave = await ask(
        "Leave Cooking Mode?",
        "A timer is still running. Leaving will stop it.",
        "Leave",
        false,
        "Keep cooking",
      );
      closing = false;
      if (!leave) return;
    }
    end();
    renderDetail();
  }
  d.querySelector("[data-close]").onclick = close;
  d.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  session = { dialog: d, end };

  applySize();
  d.showModal();
  show(index, {
    banner: resumed
      ? `<div class="cook-resume">Picked up at step ${screens[index].number}<button type="button" class="text-button" data-restart>Start over</button></div>`
      : "",
  });
  next.focus({ preventScroll: true });
  holdScreen();
}

import {
  $,
  dateLabel,
  ingredientName,
  photoSource,
  recipeCategory,
  recipeCover,
  toast,
} from "./app.js?v=112-cooking-log-recipe-layout";
import { sanitizeRichHTML } from "./rich-text.mjs?v=112-cooking-log-recipe-layout";
// Flattens sanitized rich HTML into an array of plain lines, one per block/list item, with a
// bullet or number prefix for list items, since canvas can only draw plain wrapped text.
// A blank '' entry marks a paragraph gap (an extra Enter to separate paragraphs); callers draw
// it as vertical space with no text. Leading/trailing/duplicate blanks are trimmed either way.
function trimBlankLines(lines) {
  const out = [];
  for (const l of lines) if (l !== "" || (out.length && out[out.length - 1] !== "")) out.push(l);
  while (out.length && out[0] === "") out.shift();
  while (out.length && out[out.length - 1] === "") out.pop();
  return out;
}
function richTextBlockLines(value, formatted) {
  const text = String(value || "");
  if (!text.trim()) return [];
  if (!formatted) return trimBlankLines(text.split(/\r?\n/).map((l) => l.trim()));
  const template = document.createElement("template");
  template.innerHTML = sanitizeRichHTML(text);
  const lines = [];
  let buffer = "",
    pendingPrefix = "";
  // pendingPrefix is consumed by the first non-empty flush after it's set, so a bullet/number
  // lands on a list item's first sub-line even when an internal <br> splits it into several.
  const flush = () => {
    const t = buffer.replace(/\s+/g, " ").trim();
    buffer = "";
    if (t) {
      lines.push(pendingPrefix + t);
      pendingPrefix = "";
    }
  };
  const isEmptyBlock = (el) => !(el.textContent || "").replace(/ /g, " ").trim();
  // Loose text sitting directly under the root (a common contenteditable quirk for the first
  // line typed) has no wrapping element, so it's tracked in `buffer` alongside <br>-separated
  // runs within a paragraph, and only flushed to its own line at each block/break boundary.
  const walk = (parent) => {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        buffer += child.data;
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      if (child.tagName === "BR") {
        flush();
        continue;
      }
      if (child.tagName === "UL") {
        flush();
        for (const li of child.children) {
          pendingPrefix = "•  ";
          walk(li);
          flush();
        }
        continue;
      }
      if (child.tagName === "OL") {
        flush();
        [...child.children].forEach((li, i) => {
          pendingPrefix = `${i + 1}.  `;
          walk(li);
          flush();
        });
        continue;
      }
      // An empty <p>/<div> (just a stray <br> or nothing) is the paragraph-separating blank row a
      // second Enter press creates; a non-empty one is walked as usual for its text.
      if (child.tagName === "P" || child.tagName === "DIV") {
        flush();
        if (isEmptyBlock(child)) lines.push("");
        else {
          walk(child);
          flush();
        }
        continue;
      }
      walk(child);
    }
  };
  walk(template.content);
  flush();
  return lines.length
    ? trimBlankLines(lines)
    : [template.content.textContent.replace(/\s+/g, " ").trim()].filter(Boolean);
}
// Standard canvas word-wrap: greedily fills each line up to maxWidth, breaking on spaces.
function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(" "),
    lines = [];
  let line = "";
  for (const word of words) {
    const attempt = line ? `${line} ${word}` : word;
    if (ctx.measureText(attempt).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = attempt;
  }
  if (line) lines.push(line);
  return lines;
}
function loadImageForCanvas(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error("image failed to load"));
    img.src = url;
  });
}
async function buildRecipeShareImage(r) {
  const W = 1080,
    PAD = 64,
    CW = W - PAD * 2;
  const sourceRow = $("#list").querySelector(`[data-open="${CSS.escape(r.id)}"]`);
  const accent = sourceRow?.style.getPropertyValue("--band-top") || "#F9732F";
  const cover = recipeCover(r),
    photoUrl = cover ? photoSource(cover, "detail") : "";
  let photo = null;
  if (photoUrl) {
    try {
      photo = await loadImageForCanvas(photoUrl);
    } catch {
      photo = null;
    }
  }
  await Promise.all(
    ["700 56px Figtree", "600 40px Figtree", "600 34px Figtree", "400 32px Figtree"].map((f) =>
      document.fonts.load(f).catch(() => {}),
    ),
  );
  const meta = [recipeCategory(r), dateLabel(r.date)].filter(Boolean).join(" · ");
  const ingredientRows = (r.recipeIngredients || []).map((item) => ({
    amount: item.amount || "",
    name: ingredientName(item.ingredientId),
    notes: item.notes || "",
  }));
  const legacyIngredients = ingredientRows.length ? [] : richTextBlockLines(r.ingredients, false);
  const methodLines = richTextBlockLines(r.method, r.richText);
  const notesLines = richTextBlockLines(r.body, r.richText);
  const PHOTO_H = photo ? Math.round((CW * 3) / 4) : 0;
  const measure = document.createElement("canvas").getContext("2d");
  const section = (heading, lines, font) => {
    if (!lines.length) return { lines: [], height: 0 };
    measure.font = font;
    const wrapped = lines.flatMap((l) => (l === "" ? [""] : wrapCanvasText(measure, l, CW)));
    const fontSize = parseInt(font.match(/(\d+)px/)[1]),
      lineHeight = Math.round(fontSize * 1.45);
    return { heading, lines: wrapped, lineHeight, height: 56 + wrapped.length * lineHeight + 28 };
  };
  measure.font = "700 56px Figtree";
  const titleLines = wrapCanvasText(measure, r.title, CW);
  const ingredientLineHeight = 48;
  measure.font = "400 30px Figtree";
  // Each row wraps "name, notes" as a hanging block indented past the amount column, with the
  // amount's own width reserved so wrapped continuation lines still clear it.
  const ingredientRowsWrapped = ingredientRows.map((row) => {
    const amountText = row.amount ? `${row.amount}  ` : "";
    const amountWidth = amountText ? measure.measureText(amountText).width : 0;
    const fullText = row.notes ? `${row.name}, ${row.notes}` : row.name;
    const wrapped = wrapCanvasText(measure, fullText, CW - amountWidth);
    const boundary = row.notes ? row.name.length : fullText.length;
    return { amountText, amountWidth, wrapped, boundary };
  });
  const ingredientTotalLines = ingredientRowsWrapped.reduce((n, row) => n + row.wrapped.length, 0);
  const ingredientsHeight = ingredientRows.length
    ? 56 + ingredientTotalLines * ingredientLineHeight + 28
    : section("Ingredients", legacyIngredients, "400 32px Figtree").height;
  const methodSection = section("Method", methodLines, "400 32px Figtree");
  const notesSection = section("Notes", notesLines, "400 32px Figtree");
  let y = PAD;
  y += 40; // wordmark
  y += titleLines.length * 66 + 16;
  y += meta ? 44 : 0;
  y += PHOTO_H ? PHOTO_H + 36 : 0;
  if (ingredientRows.length || legacyIngredients.length) y += ingredientsHeight;
  y += methodSection.height;
  y += notesSection.height;
  y += 64; // footer
  const totalHeight = y + PAD;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = totalHeight;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#17242d";
  ctx.fillRect(0, 0, W, totalHeight);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 8);
  let cy = PAD;
  ctx.fillStyle = "#ffc44c";
  ctx.font = "600 26px Figtree";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Red Ridge", PAD, cy + 22);
  cy += 40;
  ctx.fillStyle = "#f5f8fa";
  ctx.font = "700 56px Figtree";
  for (const line of titleLines) {
    cy += 52;
    ctx.fillText(line, PAD, cy);
    cy += 14;
  }
  cy += 16;
  if (meta) {
    ctx.fillStyle = "#b3c4ce";
    ctx.font = "400 30px Figtree";
    cy += 30;
    ctx.fillText(meta, PAD, cy);
    cy += 14;
  }
  if (photo) {
    const dx = PAD,
      dy = cy + 16,
      dw = CW,
      dh = PHOTO_H,
      r2 = 24;
    ctx.save();
    if (ctx.roundRect) {
      const path = new Path2D();
      path.roundRect(dx, dy, dw, dh, r2);
      ctx.clip(path);
    } else {
      ctx.beginPath();
      ctx.moveTo(dx + r2, dy);
      ctx.arcTo(dx + dw, dy, dx + dw, dy + dh, r2);
      ctx.arcTo(dx + dw, dy + dh, dx, dy + dh, r2);
      ctx.arcTo(dx, dy + dh, dx, dy, r2);
      ctx.arcTo(dx, dy, dx + dw, dy, r2);
      ctx.closePath();
      ctx.clip();
    }
    const scale = Math.max(dw / photo.width, dh / photo.height),
      sw = dw / scale,
      sh = dh / scale,
      sx = (photo.width - sw) / 2,
      sy = (photo.height - sh) / 2;
    ctx.drawImage(photo, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.restore();
    cy = dy + dh + 36;
  }
  const heading = (text) => {
    ctx.fillStyle = accent;
    ctx.font = "600 34px Figtree";
    cy += 34;
    ctx.fillText(text, PAD, cy);
    cy += 22;
  };
  if (ingredientRows.length) {
    heading("Ingredients");
    ctx.font = "400 30px Figtree";
    for (const row of ingredientRowsWrapped) {
      const x = PAD + row.amountWidth;
      let consumed = 0;
      row.wrapped.forEach((line, i) => {
        cy += ingredientLineHeight;
        if (i === 0 && row.amountText) {
          ctx.fillStyle = "#b3c4ce";
          ctx.fillText(row.amountText, PAD, cy);
        }
        const lineStart = consumed,
          lineEnd = lineStart + line.length;
        if (row.boundary >= lineEnd) {
          ctx.fillStyle = "#f5f8fa";
          ctx.fillText(line, x, cy);
        } else if (row.boundary <= lineStart) {
          ctx.fillStyle = "#b3c4ce";
          ctx.fillText(line, x, cy);
        } else {
          const splitAt = row.boundary - lineStart,
            brightPart = line.slice(0, splitAt),
            quietPart = line.slice(splitAt);
          ctx.fillStyle = "#f5f8fa";
          ctx.fillText(brightPart, x, cy);
          const brightWidth = ctx.measureText(brightPart).width;
          ctx.fillStyle = "#b3c4ce";
          ctx.fillText(quietPart, x + brightWidth, cy);
        }
        consumed = lineEnd + 1;
      });
    }
    cy += 28;
  } else if (legacyIngredients.length) {
    heading("Ingredients");
    ctx.fillStyle = "#f5f8fa";
    ctx.font = "400 30px Figtree";
    for (const line of legacyIngredients.flatMap((l) => (l === "" ? [""] : wrapCanvasText(measure, l, CW)))) {
      cy += 44;
      ctx.fillText(line, PAD, cy);
    }
    cy += 28;
  }
  if (methodSection.lines.length) {
    heading("Method");
    ctx.fillStyle = "#f5f8fa";
    ctx.font = "400 32px Figtree";
    for (const line of methodSection.lines) {
      cy += methodSection.lineHeight;
      ctx.fillText(line, PAD, cy);
    }
    cy += 28;
  }
  if (notesSection.lines.length) {
    heading("Notes");
    ctx.fillStyle = "#f5f8fa";
    ctx.font = "400 32px Figtree";
    for (const line of notesSection.lines) {
      cy += notesSection.lineHeight;
      ctx.fillText(line, PAD, cy);
    }
    cy += 28;
  }
  ctx.fillStyle = "#b3c4ce";
  ctx.font = "400 24px Figtree";
  ctx.fillText("Shared from Red Ridge", PAD, totalHeight - PAD + 8);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png", 0.95));
}
async function shareRecipeCard(r) {
  const button = $("#shareRecipe");
  if (button) button.disabled = true;
  try {
    const blob = await buildRecipeShareImage(r);
    if (!blob) throw Error("Could not create the image.");
    const file = new File([blob], `${(r.title || "recipe").replace(/[^\w-]+/g, "-").slice(0, 60)}.png`, {
      type: "image/png",
    });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: r.title });
    } else {
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("Sharing images isn’t supported here · image downloaded instead");
    }
  } catch (err) {
    if (err.name !== "AbortError") toast(err.message || "Could not share this recipe.");
  } finally {
    if (button) button.disabled = false;
  }
}

export {
  trimBlankLines,
  richTextBlockLines,
  wrapCanvasText,
  loadImageForCanvas,
  buildRecipeShareImage,
  shareRecipeCard,
};

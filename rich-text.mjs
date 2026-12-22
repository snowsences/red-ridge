import { $$, field } from "./app.js?v=112-cooking-log-recipe-layout";
import { escapeHTML as e, linkify } from "./core.mjs?v=112-cooking-log-recipe-layout";
const RICH_TAGS = new Set(["A", "B", "BLOCKQUOTE", "BR", "DIV", "LI", "OL", "P", "STRONG", "UL"]);
function sanitizeRichHTML(value) {
  const template = document.createElement("template");
  template.innerHTML = String(value || "");
  const clean = (parent) => {
    for (const child of [...parent.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType === Node.TEXT_NODE && child.data.includes("\u200B"))
        child.data = child.data.replaceAll("\u200B", "");
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      if (!RICH_TAGS.has(child.tagName)) {
        clean(child);
        child.replaceWith(...child.childNodes);
        continue;
      }
      const href = child.tagName === "A" ? child.getAttribute("href") : "";
      for (const attribute of [...child.attributes]) child.removeAttribute(attribute.name);
      if (child.tagName === "A")
        try {
          const url = new URL(href);
          if (!["http:", "https:"].includes(url.protocol)) throw Error();
          child.href = url.href;
          child.target = "_blank";
          child.rel = "noopener noreferrer";
        } catch {
          child.removeAttribute("href");
        }
      clean(child);
    }
  };
  clean(template.content);
  return template.innerHTML;
}
function linkifyRichHTML(value) {
  const template = document.createElement("template");
  template.innerHTML = sanitizeRichHTML(value);
  const visit = (parent) => {
    for (const child of [...parent.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE && parent.tagName !== "A" && /https?:\/\//.test(child.data)) {
        const span = document.createElement("span");
        span.innerHTML = linkify(child.data);
        child.replaceWith(...span.childNodes);
      } else if (child.nodeType === Node.ELEMENT_NODE) visit(child);
    }
  };
  visit(template.content);
  return template.innerHTML;
}
function plainRichText(value, formatted = false) {
  if (!formatted) return String(value || "");
  const node = document.createElement("div");
  node.innerHTML = sanitizeRichHTML(value);
  return node.textContent || "";
}
// First non-empty line, for list previews. Block ends count as line breaks.
function firstLine(value, formatted = false) {
  const text = formatted
    ? plainRichText(String(value || "").replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6])>/gi, "\n$&"), true)
    : String(value || "");
  return (
    text
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .find(Boolean) || ""
  ).slice(0, 200);
}
// Rich-text commands edit the DOM through ranges (execCommand is deprecated), so each editor keeps its own undo history.
const BOLD_TAGS = "strong,b",
  ZERO_WIDTH = "​";
function caretOffset(editor) {
  const selection = getSelection();
  if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) return null;
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.setEnd(selection.anchorNode, selection.anchorOffset);
  return range.toString().length;
}
function restoreCaret(editor, offset) {
  const range = document.createRange(),
    walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let node,
    left = offset ?? Infinity;
  while ((node = walker.nextNode()) && left > node.length) left -= node.length;
  if (node) range.setStart(node, left);
  else {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
function selectRange(range) {
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
function boldAncestor(node, editor) {
  for (
    let n = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    n && n !== editor;
    n = n.parentElement
  )
    if (n.matches(BOLD_TAGS)) return n;
  return null;
}
const hasContent = (node) => !!node.textContent.replaceAll(ZERO_WIDTH, "") || !!node.querySelector?.("br");
// Moves node out of bold: bold's content before and after node stays bold in copies of the element.
function unboldAround(node, bold) {
  const range = document.createRange(),
    right = bold.cloneNode(false),
    left = bold.cloneNode(false);
  range.setStartAfter(node);
  range.setEnd(bold, bold.childNodes.length);
  right.append(range.extractContents());
  range.setStart(bold, 0);
  range.setEndBefore(node);
  left.append(range.extractContents());
  bold.before(left);
  bold.after(right);
  bold.replaceWith(...bold.childNodes);
  for (const part of [left, right]) if (!hasContent(part)) part.remove();
}
function selectedTextNodes(range) {
  const { startContainer: start, startOffset, endContainer: end, endOffset } = range;
  if (end.nodeType === Node.TEXT_NODE && endOffset > 0 && endOffset < end.length) end.splitText(endOffset);
  if (start.nodeType === Node.TEXT_NODE && startOffset > 0 && startOffset < start.length)
    range.setStart(start.splitText(startOffset), 0);
  const root = range.commonAncestorContainer,
    nodes = [];
  if (root.nodeType === Node.TEXT_NODE) return root.length ? [root] : [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode()))
    if (
      node.length &&
      range.intersectsNode(node) &&
      !(node === range.endContainer && range.endOffset === 0) &&
      !(node === range.startContainer && range.startOffset === node.length)
    )
      nodes.push(node);
  return nodes;
}
function toggleBold(editor) {
  const selection = getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;
  if (range.collapsed) {
    // A zero-width character gives the caret a place to type inside (or just outside) the bold text.
    const bold = boldAncestor(range.startContainer, editor),
      mark = document.createTextNode(ZERO_WIDTH);
    if (bold) {
      const tail = document.createRange(),
        rest = bold.cloneNode(false);
      tail.setStart(range.startContainer, range.startOffset);
      tail.setEnd(bold, bold.childNodes.length);
      rest.append(tail.extractContents());
      bold.after(mark);
      if (hasContent(rest)) mark.after(rest);
      if (!hasContent(bold)) bold.remove();
    } else {
      const strong = document.createElement("strong");
      strong.append(mark);
      range.insertNode(strong);
    }
    range.setStart(mark, 1);
    range.collapse(true);
    selectRange(range);
    return;
  }
  const nodes = selectedTextNodes(range);
  if (!nodes.length) return;
  if (nodes.every((node) => boldAncestor(node, editor)))
    for (const node of nodes) for (let bold; (bold = boldAncestor(node, editor));) unboldAround(node, bold);
  else
    for (const node of nodes) {
      if (boldAncestor(node, editor)) continue;
      const previous = node.previousSibling;
      if (previous?.nodeName === "STRONG") previous.append(node);
      else {
        const strong = document.createElement("strong");
        node.replaceWith(strong);
        strong.append(node);
      }
    }
  range.setStart(nodes[0], 0);
  range.setEnd(nodes.at(-1), nodes.at(-1).length);
  selectRange(range);
}
function startList(editor, block, ordered) {
  const tag = ordered ? "OL" : "UL",
    caret = document.createRange();
  if (block.tagName === "LI") {
    const list = block.parentElement;
    if (list.tagName !== tag) {
      const renamed = document.createElement(tag);
      renamed.append(...list.childNodes);
      list.replaceWith(renamed);
    }
    block.replaceChildren(document.createElement("br"));
    caret.setStart(block, 0);
  } else {
    const list = document.createElement(tag),
      item = document.createElement("li");
    item.append(document.createElement("br"));
    list.append(item);
    if (block === editor) editor.replaceChildren(list);
    else block.replaceWith(list);
    caret.setStart(item, 0);
  }
  caret.collapse(true);
  selectRange(caret);
}
function indentListItem(item, outdent) {
  const list = item.parentElement,
    tag = list.tagName;
  if (!outdent) {
    const previous = item.previousElementSibling;
    if (previous?.tagName !== "LI") return false;
    let sub = previous.lastElementChild;
    if (sub?.tagName !== tag) {
      sub = document.createElement(tag);
      previous.append(sub);
    }
    sub.append(item);
    return true;
  }
  const following = [];
  for (let n = item.nextSibling; n; n = n.nextSibling) following.push(n);
  const rest = following.length ? document.createElement(tag) : null;
  rest?.append(...following);
  if (list.parentElement?.tagName === "LI") {
    if (rest) item.append(rest);
    list.parentElement.after(item);
  } else {
    const line = document.createElement("div");
    line.append(...item.childNodes);
    if (!line.firstChild) line.append(document.createElement("br"));
    list.after(line);
    if (rest) line.after(rest);
    item.remove();
  }
  if (!list.children.length) list.remove();
  return true;
}
function bindRichEditors(form, markDirty) {
  const placeCaret = (node) => {
    const selection = getSelection(),
      range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const selectionNode = (editor) => {
    const selection = getSelection();
    if (!selection?.rangeCount) return null;
    let node = selection.anchorNode;
    if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
    return node && editor.contains(node) ? node : null;
  };
  for (const editor of $$(".rich-editor")) {
    if (!form.contains(editor)) continue;
    const field = form.elements[editor.dataset.name],
      max = Number(editor.dataset.max) || 20000;
    let last = field.value;
    const sync = () => {
      const html = sanitizeRichHTML(editor.innerHTML);
      if (plainRichText(html, true).length > max) {
        editor.innerHTML = last;
        placeCaret(editor);
        return false;
      }
      last = html;
      field.value = html;
      markDirty();
      return true;
    };
    const history = [{ html: editor.innerHTML, caret: null, typing: false }];
    let position = 0,
      typedAt = 0;
    const remember = (typing = false) => {
      const html = editor.innerHTML;
      if (html === history[position].html) return;
      const entry = { html, caret: caretOffset(editor), typing },
        now = Date.now();
      history.length = position + 1;
      if (typing && history[position].typing && now - typedAt < 1000) history[position] = entry;
      else {
        history.push(entry);
        if (history.length > 100) history.shift();
        position = history.length - 1;
      }
      if (typing) typedAt = now;
    };
    const travel = (step) => {
      const next = position + step;
      if (next < 0 || next >= history.length) return;
      position = next;
      editor.innerHTML = history[position].html;
      restoreCaret(editor, history[position].caret);
      sync();
    };
    const command = (action) => {
      editor.focus();
      action();
      if (sync()) remember();
    };
    editor.addEventListener("input", () => {
      if (sync()) remember(true);
    });
    editor.addEventListener("beforeinput", (event) => {
      if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
        event.preventDefault();
        travel(event.inputType === "historyUndo" ? -1 : 1);
      }
    });
    editor.addEventListener("paste", (event) => {
      event.preventDefault();
      const html = event.clipboardData?.getData("text/html"),
        text = event.clipboardData?.getData("text/plain") || "",
        safe = html ? sanitizeRichHTML(html) : e(text).replace(/\r?\n/g, "<br>");
      command(() => {
        const selection = getSelection();
        if (!selection?.rangeCount || !editor.contains(selection.getRangeAt(0).commonAncestorContainer))
          placeCaret(editor);
        const range = getSelection().getRangeAt(0),
          template = document.createElement("template");
        template.innerHTML = safe;
        const end = template.content.lastChild;
        range.deleteContents();
        if (!end) return;
        range.insertNode(template.content);
        range.setStartAfter(end);
        range.collapse(true);
        selectRange(range);
      });
    });
    editor.addEventListener("keydown", (event) => {
      const modifier = event.metaKey || event.ctrlKey,
        key = event.key.toLowerCase();
      if (modifier && !event.altKey && (key === "z" || key === "y")) {
        event.preventDefault();
        travel(key === "y" || event.shiftKey ? 1 : -1);
        return;
      }
      if (modifier && key === "b") {
        event.preventDefault();
        command(() => toggleBold(editor));
        return;
      }
      const node = selectionNode(editor),
        item = node?.closest?.("li");
      if (event.key === "Tab" && item) {
        event.preventDefault();
        command(() => {
          const caret = caretOffset(editor);
          if (indentListItem(item, event.shiftKey)) restoreCaret(editor, caret);
        });
        return;
      }
      if (event.key === " " && !modifier && !event.altKey) {
        let block = node;
        while (block && block !== editor && !["DIV", "P", "LI"].includes(block.tagName))
          block = block.parentElement;
        const marker = (block || editor).textContent.replaceAll(ZERO_WIDTH, "").trim();
        if (["1.", "•", "-", "*"].includes(marker)) {
          event.preventDefault();
          command(() => startList(editor, block || editor, marker === "1."));
        }
      }
    });
    editor.addEventListener("blur", sync);
  }
}

export {
  RICH_TAGS,
  sanitizeRichHTML,
  linkifyRichHTML,
  plainRichText,
  firstLine,
  BOLD_TAGS,
  ZERO_WIDTH,
  caretOffset,
  restoreCaret,
  selectRange,
  boldAncestor,
  hasContent,
  unboldAround,
  selectedTextNodes,
  toggleBold,
  startList,
  indentListItem,
  bindRichEditors,
};

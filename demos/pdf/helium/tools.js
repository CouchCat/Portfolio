// "Page tools" panel added to the pdf.js toolbar. Everything here works on
// the document exactly as you see it, including unsaved highlights, form
// entries, signatures and page-manager changes, then either downloads a new
// file or reloads the result in the viewer so you can keep editing.

/* global PDFLib, PDFViewerApplication */

const app = window.PDFViewerApplication;
const { PDFDocument, StandardFonts, degrees, rgb } = window.PDFLib;

// ---------------------------------------------------------------------------
// Helpers

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c != null) node.append(c);
  }
  return node;
}

function baseName() {
  const name = app._docFilename || "document.pdf";
  return name.replace(/\.pdf$/i, "");
}

function saveBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Bytes of the document as currently shown, edits included. */
async function currentBytes() {
  app.pdfViewer._layerProperties?.annotationEditorUIManager?.endCurrentEditing();
  const doc = app.pdfDocument;
  const thumbs = app.pdfThumbnailViewer;
  if (thumbs?.hasStructuralChanges?.()) {
    const { pageInfos, copyLevels } = thumbs.getStructuralChanges();
    return doc.extractPages(pageInfos, copyLevels);
  }
  if (doc.annotationStorage.size > 0) {
    await app.pdfScriptingManager?.dispatchWillSave?.();
    return doc.saveDocument();
  }
  return doc.getData();
}

async function loadLib(bytes) {
  try {
    return await PDFDocument.load(bytes);
  } catch (e) {
    if (/encrypt/i.test(String(e))) {
      throw new Error("This PDF is encrypted, so these tools can't change it. Highlighting, comments and form filling still work.");
    }
    throw e;
  }
}

/** Show the edited bytes in the viewer, on the same page, with Save ready. */
async function reloadInViewer(bytes) {
  const page = app.page;
  const downloadUrl = app._downloadUrl;
  let filename = app._docFilename || "document.pdf";
  if (!/\.pdf$/i.test(filename)) filename += ".pdf"; // keeps the name through reloads
  const loaded = new Promise((resolve) => {
    app.eventBus.on("pagesloaded", resolve, { once: true });
  });
  await app.open({ data: bytes, filename });
  app._downloadUrl = downloadUrl;
  app._isMergedDocument = true;
  app._mergedDocumentNeedsSaving = true;
  await loaded;
  app.page = Math.min(page, app.pagesCount);
}

// ---------------------------------------------------------------------------
// Page lists like "1-3, 7, 10-", "odd", "even", "all", or printed page
// numbers such as "iv-x, 12" when the PDF has page labels.

let labelCache = { doc: null, labels: null };
async function pageLabels() {
  if (labelCache.doc !== app.pdfDocument) {
    labelCache = { doc: app.pdfDocument, labels: await app.pdfDocument.getPageLabels() };
  }
  return labelCache.labels;
}

async function parsePages(spec, count) {
  const labels = (await pageLabels()) || [];
  const byLabel = new Map();
  labels.forEach((l, i) => {
    const key = String(l).trim().toLowerCase();
    if (key && !byLabel.has(key)) byLabel.set(key, i);
  });
  const resolve = (token) => {
    const t = token.trim().toLowerCase();
    if (t === "last" || t === "end") return count - 1;
    if (byLabel.has(t)) return byLabel.get(t);
    if (/^\d+$/.test(t)) {
      const n = Number(t);
      if (n >= 1 && n <= count) return n - 1;
    }
    throw new Error(`There's no page "${token.trim()}" in this document.`);
  };

  const result = [];
  for (const part of spec.split(/[,;]+/)) {
    const p = part.trim().toLowerCase();
    if (!p) continue;
    if (p === "all" || p === "*") {
      for (let i = 0; i < count; i++) result.push(i);
    } else if (p === "odd" || p === "even") {
      for (let i = p === "odd" ? 0 : 1; i < count; i += 2) result.push(i);
    } else if (byLabel.has(p)) {
      result.push(byLabel.get(p)); // labels like "A-1" contain dashes
    } else if (p.includes("-")) {
      const [a, b] = p.split("-", 2);
      const start = a.trim() ? resolve(a) : 0;
      const end = b.trim() ? resolve(b) : count - 1;
      const step = start <= end ? 1 : -1;
      for (let i = start; i !== end + step; i += step) result.push(i);
    } else {
      result.push(resolve(p));
    }
  }
  if (!result.length) throw new Error("Type which pages, for example 1-3, 7, 10-");
  return result;
}

// ---------------------------------------------------------------------------
// Operations

async function extractToNew(src, indices) {
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return out;
}

const ops = {
  async exportPages({ pages }) {
    const src = await loadLib(await currentBytes());
    const idx = await parsePages(pages, src.getPageCount());
    const out = await extractToNew(src, idx);
    const tag = pages.replace(/[^\w,-]+/g, "").slice(0, 40) || "pages";
    saveBytes(await out.save(), `${baseName()} (p ${tag}).pdf`);
    return `Downloaded ${idx.length} page${idx.length === 1 ? "" : "s"}.`;
  },

  async split({ mode, every, ranges }) {
    const src = await loadLib(await currentBytes());
    const count = src.getPageCount();
    const groups = [];
    if (mode === "every") {
      const n = Math.max(1, parseInt(every, 10) || 1);
      for (let i = 0; i < count; i += n) {
        groups.push(Array.from({ length: Math.min(n, count - i) }, (_, k) => i + k));
      }
    } else {
      for (const part of ranges.split(/[,;]+/)) {
        if (part.trim()) groups.push(await parsePages(part, count));
      }
    }
    if (!groups.length) throw new Error("Nothing to split.");
    let n = 0;
    for (const g of groups) {
      const out = await extractToNew(src, g);
      const label = g.length === 1 ? `${g[0] + 1}` : `${g[0] + 1}-${g.at(-1) + 1}`;
      saveBytes(await out.save(), `${baseName()} part ${++n} (p ${label}).pdf`);
      await new Promise((r) => setTimeout(r, 250)); // let the browser queue each download
    }
    return `Downloaded ${groups.length} files. If only one appeared, allow multiple downloads for this extension.`;
  },

  async rotate({ pages, angle }) {
    const doc = await loadLib(await currentBytes());
    const idx = await parsePages(pages, doc.getPageCount());
    for (const i of new Set(idx)) {
      const p = doc.getPage(i);
      p.setRotation(degrees((p.getRotation().angle + Number(angle)) % 360));
    }
    await reloadInViewer(await doc.save());
    return `Rotated ${new Set(idx).size} page(s). Press Save to keep it.`;
  },

  async remove({ pages }) {
    const doc = await loadLib(await currentBytes());
    const idx = [...new Set(await parsePages(pages, doc.getPageCount()))].sort((a, b) => b - a);
    if (idx.length >= doc.getPageCount()) throw new Error("That would delete every page.");
    idx.forEach((i) => doc.removePage(i));
    await reloadInViewer(await doc.save());
    return `Deleted ${idx.length} page(s). Press Save to keep it.`;
  },

  async blank({ after }) {
    const doc = await loadLib(await currentBytes());
    const count = doc.getPageCount();
    let at = 0;
    if (String(after).trim() !== "0") at = (await parsePages(String(after), count))[0] + 1;
    const ref = doc.getPage(Math.min(at, count - 1));
    const { width, height } = ref.getSize();
    doc.insertPage(at, [width, height]);
    await reloadInViewer(await doc.save());
    app.page = at + 1;
    return `Blank page inserted as page ${at + 1}. Press Save to keep it.`;
  },

  async numbers({ format, position, start, skipFirst, size }) {
    const doc = await loadLib(await currentBytes());
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const fontSize = Math.max(6, Math.min(36, Number(size) || 10));
    const first = Number.isFinite(parseInt(start, 10)) ? parseInt(start, 10) : 1;
    const numbered = pages.length - (skipFirst ? 1 : 0);
    pages.forEach((page, i) => {
      if (skipFirst && i === 0) return;
      const n = first + i - (skipFirst ? 1 : 0);
      const total = first + numbered - 1;
      const text = { plain: `${n}`, page: `Page ${n}`, of: `Page ${n} of ${total}`, dash: `- ${n} -` }[format];
      const box = page.getCropBox();
      const w = font.widthOfTextAtSize(text, fontSize);
      const margin = 24;
      const x = { center: box.x + (box.width - w) / 2, right: box.x + box.width - w - margin, left: box.x + margin }[position.split("-")[1]];
      const y = position.startsWith("top") ? box.y + box.height - margin - fontSize : box.y + margin;
      page.drawText(text, { x, y, size: fontSize, font, color: rgb(0.2, 0.2, 0.2) });
    });
    await reloadInViewer(await doc.save());
    return "Page numbers added. Press Save to keep them.";
  },

  async watermark({ text, opacity, size, pages }) {
    if (!text.trim()) throw new Error("Type the watermark text.");
    const doc = await loadLib(await currentBytes());
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const idx = pages.trim() ? await parsePages(pages, doc.getPageCount()) : doc.getPages().map((_, i) => i);
    const fontSize = Number(size) || 60;
    for (const i of new Set(idx)) {
      const page = doc.getPage(i);
      const box = page.getCropBox();
      const w = font.widthOfTextAtSize(text, fontSize);
      const a = Math.PI / 4;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      page.drawText(text, {
        x: cx - (w / 2) * Math.cos(a) + (fontSize / 3) * Math.sin(a),
        y: cy - (w / 2) * Math.sin(a) - (fontSize / 3) * Math.cos(a),
        size: fontSize,
        font,
        rotate: degrees(45),
        color: rgb(0.5, 0.5, 0.5),
        opacity: Math.max(0.05, Math.min(1, Number(opacity) / 100)),
      });
    }
    await reloadInViewer(await doc.save());
    return "Watermark added. Press Save to keep it.";
  },

  async flatten() {
    const doc = await loadLib(await currentBytes());
    const form = doc.getForm();
    const fields = form.getFields().length;
    if (!fields) throw new Error("This PDF has no form fields to flatten.");
    form.flatten();
    await reloadInViewer(await doc.save());
    return `Locked ${fields} form field(s) into the page. Press Save to keep it.`;
  },

  async info({ title, author, subject, keywords }) {
    const doc = await loadLib(await currentBytes());
    doc.setTitle(title);
    doc.setAuthor(author);
    doc.setSubject(subject);
    doc.setKeywords(keywords.split(",").map((k) => k.trim()).filter(Boolean));
    doc.setModificationDate(new Date());
    await reloadInViewer(await doc.save({ updateFieldAppearances: false }));
    return "Document info updated. Press Save to keep it.";
  },
};

// ---------------------------------------------------------------------------
// UI

const field = (label, input) => el("label", { class: "hpField" }, el("span", {}, label), input);
const text = (name, placeholder = "", value = "") => el("input", { type: "text", name, placeholder, value, autocomplete: "off" });
const num = (name, value, min, max) => el("input", { type: "number", name, value, min, max });
const select = (name, options) =>
  el("select", { name }, options.map(([v, t]) => el("option", { value: v }, t)));
const check = (name, label) => el("label", { class: "hpCheck" }, el("input", { type: "checkbox", name }), label);

function card(title, hint, op, fields, button) {
  const status = el("p", { class: "hpStatus", role: "status" });
  const form = el(
    "form",
    {
      class: "hpCard",
      onsubmit: async (e) => {
        e.preventDefault();
        if (!app.pdfDocument) return;
        const data = Object.fromEntries(new FormData(form));
        for (const box of form.querySelectorAll("input[type=checkbox]")) data[box.name] = box.checked;
        const btn = form.querySelector("button");
        btn.disabled = true;
        status.className = "hpStatus";
        status.textContent = "Working…";
        try {
          status.textContent = await ops[op](data);
        } catch (err) {
          console.error(err);
          status.className = "hpStatus hpError";
          status.textContent = err.message || String(err);
        } finally {
          btn.disabled = false;
        }
      },
    },
    el("details", { open: op === "exportPages" },
      el("summary", {}, title),
      hint ? el("p", { class: "hpHint" }, hint) : null,
      fields,
      el("button", { type: "submit", class: "hpButton" }, button),
      status
    )
  );
  return form;
}

const labelNote = el("p", { class: "hpHint hpLabelNote", hidden: true });

const panel = el(
  "aside",
  { id: "heliumTools", hidden: true, "aria-label": "Page tools" },
  el("header", {},
    el("h2", {}, "Page tools"),
    el("button", { type: "button", class: "hpClose", title: "Close (Esc)", onclick: () => toggle(false) }, "×")
  ),
  el("p", { class: "hpHint" },
    "Highlight, Draw, Text, Image, Sign and Comment are in the toolbar. ",
    "Reorder, delete, copy or merge pages from the Manage pages sidebar (drag other PDFs or images onto it). ",
    "To use your own PDF, drop it on the page. Files stay in your browser."
  ),
  labelNote,
  card("Export pages", "Save chosen pages as a new PDF. Examples: 3   ·   1-4, 9   ·   10-   ·   odd", "exportPages",
    [field("Pages", text("pages", "1-3, 7"))], "Download"),
  card("Split into files", null, "split",
    [
      field("Split", select("mode", [["every", "Every N pages"], ["ranges", "One file per range"]])),
      field("N", num("every", 1, 1, 9999)),
      field("Ranges", text("ranges", "1-5, 6-10, 11-")),
    ],
    "Download files"),
  card("Rotate pages", "Rotation is saved into the file, unlike the view-only rotate.", "rotate",
    [field("Pages", text("pages", "all")), field("Turn", select("angle", [["90", "90° clockwise"], ["180", "180°"], ["270", "90° counter-clockwise"]]))],
    "Rotate"),
  card("Delete pages", null, "remove", [field("Pages", text("pages", "2, 5-6"))], "Delete"),
  card("Insert blank page", "0 puts it at the very start.", "blank", [field("After page", text("after", "", "0"))], "Insert"),
  card("Add page numbers", null, "numbers",
    [
      field("Style", select("format", [["plain", "1"], ["page", "Page 1"], ["of", "Page 1 of 9"], ["dash", "- 1 -"]])),
      field("Where", select("position", [["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["top-right", "Top right"], ["top-center", "Top centre"]])),
      field("Start at", num("start", 1, 0, 99999)),
      field("Size", num("size", 10, 6, 36)),
      check("skipFirst", "Skip the first page (cover)"),
    ],
    "Add numbers"),
  card("Watermark", null, "watermark",
    [
      field("Text", text("text", "DRAFT")),
      field("Opacity %", num("opacity", 20, 5, 100)),
      field("Size", num("size", 60, 10, 200)),
      field("Pages", text("pages", "all (leave empty)")),
    ],
    "Add watermark"),
  card("Flatten form", "Turns filled-in fields into plain page content so nobody can change them.", "flatten", [], "Flatten"),
  card("Document info", "Title, author and so on, as shown in file properties.", "info",
    [field("Title", text("title")), field("Author", text("author")), field("Subject", text("subject")), field("Keywords", text("keywords", "comma, separated"))],
    "Update info"),
  el("footer", {},
    el("a", { class: "hpLink", href: "../../merge/merge.html", target: "_blank" }, "Combine several files…")
  )
);
document.body.append(panel);

// Toolbar button, placed just before the Print and Save group, which phones hide.
const toolsButton = el(
  "button",
  { id: "heliumToolsButton", class: "toolbarButton", type: "button", title: "Page tools: export, split, rotate, number, watermark", "aria-expanded": "false", "aria-controls": "heliumTools" },
  el("span", {}, "Page tools")
);
toolsButton.addEventListener("click", () => toggle());
const download = document.getElementById("downloadButton");
download.parentElement.before(toolsButton);

function toggle(force) {
  const show = force ?? panel.hidden;
  panel.hidden = !show;
  toolsButton.classList.toggle("toggled", show);
  toolsButton.setAttribute("aria-expanded", String(show));
  if (show) prefill();
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panel.hidden && !document.querySelector("dialog[open]")) toggle(false);
  if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "t") {
    e.preventDefault();
    toggle();
  }
});

async function prefill() {
  if (!app.pdfDocument) return;
  const labels = await pageLabels();
  labelNote.hidden = !labels;
  if (labels) {
    labelNote.textContent = `This PDF has printed page numbers (${labels[0]}, ${labels[1] ?? ""}…). You can type those, e.g. "${labels[Math.min(2, labels.length - 1)]}", or plain page positions.`;
  }
  const { info } = await app.pdfDocument.getMetadata();
  const infoForm = panel.querySelectorAll("form")[8];
  for (const [name, key] of [["title", "Title"], ["author", "Author"], ["subject", "Subject"], ["keywords", "Keywords"]]) {
    const input = infoForm.elements[name];
    if (!input.dataset.touched) input.value = info?.[key] || "";
    input.oninput = () => (input.dataset.touched = "1");
  }
}

app.initializedPromise.then(() => {
  app.eventBus.on("documentloaded", () => {
    for (const input of panel.querySelectorAll("input[data-touched]")) delete input.dataset.touched;
    if (!panel.hidden) prefill();
  });
});

// ---------------------------------------------------------------------------
// Empty viewer (opened from the toolbar popup): offer to open a file.

if (!new URLSearchParams(location.search).get("file")) {
  const welcome = el(
    "div",
    { id: "heliumWelcome" },
    el("div", { class: "hwBox" },
      el("h1", {}, "Open a PDF"),
      el("p", {}, "Drop a PDF anywhere on this page, or"),
      el("button", { type: "button", class: "hpButton", onclick: () => app._openFileInput?.click() }, "Choose a file…"),
      el("p", { class: "hpHint" }, "Files stay in your browser.")
    )
  );
  document.body.append(welcome);
  app.initializedPromise.then(() => {
    app.eventBus.on("documentloaded", () => welcome.remove(), { once: true });
  });
}

// ---------------------------------------------------------------------------
// If a PDF can't be loaded here (damaged or locked files), say so
// instead of leaving a blank "0 of 0" page.

app.initializedPromise.then(() => {
  app.eventBus.on("documenterror", ({ message, reason }) => {
    if (document.getElementById("heliumError")) return;
    document.getElementById("heliumWelcome")?.remove();
    const box = el("div", { id: "heliumWelcome", class: "hwError" },
      el("div", { class: "hwBox", id: "heliumError" },
        el("h1", {}, "This PDF didn't load"),
        el("p", {}, String(reason?.message || message || "Unknown error"))
      )
    );
    document.body.append(box);
  });
});

// ---------------------------------------------------------------------------
// Fast printing. pdf.js prints by drawing every page as a picture first,
// which takes ages on long files. Instead, hand the PDF (edits included) to
// the browser's own PDF engine in a hidden frame and print that, which is
// what happens when you print a PDF without this extension. If anything
// goes wrong, fall back to pdf.js printing.

const pdfjsPrint = window.print;
let printFrame = null;
let printBusy = false;

window.print = async function fastPrint() {
  if (printBusy) return;
  if (!app.pdfDocument) {
    pdfjsPrint.call(window);
    return;
  }
  printBusy = true;
  toolsButton.ownerDocument.body.classList.add("hpPrinting");
  try {
    const bytes = await currentBytes();
    printFrame?.remove();
    if (printFrame?.src) URL.revokeObjectURL(printFrame.src);
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    printFrame = el("iframe", { class: "hpPrintFrame", src: url, "aria-hidden": "true", tabindex: "-1" });
    const loaded = new Promise((resolve, reject) => {
      printFrame.addEventListener("load", resolve, { once: true });
      setTimeout(() => reject(new Error("print frame timed out")), 20_000);
    });
    document.body.append(printFrame);
    await loaded;
    // Give the built-in viewer a moment to start inside the frame.
    await new Promise((r) => setTimeout(r, 300));
    printFrame.contentWindow.focus();
    printFrame.contentWindow.print();
  } catch (err) {
    console.warn("Fast print failed, using pdf.js printing instead:", err);
    printFrame?.remove();
    printFrame = null;
    pdfjsPrint.call(window);
  } finally {
    printBusy = false;
    document.body.classList.remove("hpPrinting");
  }
};

// ---------------------------------------------------------------------------
// Shift-click in the Pages sidebar selects a whole range, inclusive, like a
// file list. Works on the checkboxes and on the thumbnails themselves.

let selectAnchor = null; // index in the sidebar of the last plain click

function thumbIndexOf(node) {
  const thumbs = app.pdfThumbnailViewer?._thumbnails || [];
  const div = node.closest(".thumbnail");
  return thumbs.findIndex((t) => t.div === div);
}

function selectRange(from, to, checked) {
  const thumbs = app.pdfThumbnailViewer._thumbnails;
  const [a, b] = from < to ? [from, to] : [to, from];
  for (let i = a; i <= b; i++) {
    const box = thumbs[i]?.checkbox;
    // A real click runs the viewer's own selection code (menus, counters).
    if (box && box.checked !== checked) box.click();
  }
}

document.getElementById("thumbnailsView")?.addEventListener(
  "click",
  (e) => {
    const onBox = e.target instanceof HTMLInputElement && e.target.type === "checkbox";
    const onThumb = e.target.closest?.(".thumbnailImageContainer, .thumbnailImage, canvas, img");
    if (!onBox && !onThumb) return;
    const index = thumbIndexOf(e.target);
    if (index < 0) return;
    if (!e.shiftKey || !e.isTrusted) {
      if (e.isTrusted) selectAnchor = index;
      return;
    }
    const anchor = selectAnchor ?? Math.max(0, (app.page || 1) - 1);
    if (onBox) {
      // The clicked box has already flipped; give the rest of the range the same state.
      const checked = e.target.checked;
      setTimeout(() => selectRange(anchor, index, checked));
    } else {
      e.preventDefault();
      e.stopImmediatePropagation(); // don't jump to the page
      selectRange(anchor, index, true);
    }
    selectAnchor = index;
  },
  true
);

// ---------------------------------------------------------------------------
// The Color / Size panel that opens under a tool button covers the page.
// Tuck it away as soon as you start working on an empty part of the page;
// the tool stays on. Click the tool button twice to bring it back. Clicking
// a box keeps the panel open, so its size and color can be changed (the
// panel then moves out of the box's way, see below).

document.getElementById("viewerContainer")?.addEventListener(
  "pointerdown",
  (e) => {
    if (e.target.closest?.(".freeTextEditor, .inkEditor, .stampEditor, .signatureEditor, .editToolbar")) return;
    for (const panel of document.querySelectorAll(".editorParamsToolbar:not(.hidden)")) {
      panel.classList.add("hidden");
      const button = document.querySelector(`[aria-controls="${panel.id}"]`);
      button?.setAttribute("aria-expanded", "false");
    }
  },
  true
);

// ---------------------------------------------------------------------------
// When the Color / Size panel is open, keep it off the box you're working on:
// slide the panel sideways, or scroll the page down a bit if there's no room.

function keepPanelOffSelectedBox() {
  const panel = document.querySelector(".editorParamsToolbar:not(.hidden)");
  if (!panel) return;
  panel.style.translate = "";
  const box = document.querySelector(".annotationEditorLayer .selectedEditor");
  if (!box) return;
  const gap = 8;
  const hits = (p, b) => !(p.right <= b.left || p.left >= b.right || p.bottom <= b.top || p.top >= b.bottom);
  let p = panel.getBoundingClientRect();
  let b = box.getBoundingClientRect();
  if (!hits(p, b)) return;
  const toLeft = b.left - gap - p.right; // negative: move left
  const toRight = b.right + gap - p.left; // positive: move right
  if (p.left + toLeft >= 0) {
    panel.style.translate = `${toLeft}px 0`;
    return;
  }
  if (p.right + toRight <= window.innerWidth) {
    panel.style.translate = `${toRight}px 0`;
    return;
  }
  const container = document.getElementById("viewerContainer");
  if (container) container.scrollTop -= p.bottom + gap - b.top;
}
const schedulePanelCheck = () => requestAnimationFrame(keepPanelOffSelectedBox);
const panelObserver = new MutationObserver(schedulePanelCheck);
for (const panel of document.querySelectorAll(".editorParamsToolbar")) {
  panelObserver.observe(panel, { attributes: true, attributeFilter: ["class"] });
}
for (const type of ["pointerup", "input", "keyup"]) {
  document.addEventListener(type, schedulePanelCheck, true);
}

/* global PDFLib */
const { PDFDocument } = PDFLib;
const $ = (id) => document.getElementById(id);
const items = []; // { id, file, bytes, kind, pages }
let nextId = 1;

function setStatus(text, error = false) {
  $("status").textContent = text;
  $("status").className = error ? "error" : "";
}

async function addFiles(files) {
  for (const file of files) {
    const kind = file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "pdf" : /^image\/(png|jpeg)$/.test(file.type) ? file.type : null;
    if (!kind) {
      setStatus(`Skipped ${file.name}: only PDF, PNG and JPG work here.`, true);
      continue;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let pages = 1;
    if (kind === "pdf") {
      try {
        pages = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
      } catch {
        setStatus(`Couldn't read ${file.name}. Is it a damaged PDF?`, true);
        continue;
      }
    }
    items.push({ id: nextId++, file, bytes, kind, pages, range: "" });
  }
  render();
}

function render() {
  const list = $("list");
  list.textContent = "";
  for (const item of items) {
    const li = document.createElement("li");
    li.draggable = true;
    li.dataset.id = item.id;
    const grip = Object.assign(document.createElement("span"), { className: "grip", textContent: "⋮⋮", title: "Drag to reorder" });
    const name = document.createElement("div");
    name.className = "fname";
    name.textContent = item.file.name;
    const small = document.createElement("small");
    small.textContent = item.kind === "pdf" ? `${item.pages} page${item.pages === 1 ? "" : "s"}` : "image, one page";
    name.append(small);
    const range = Object.assign(document.createElement("input"), { placeholder: item.kind === "pdf" ? "Pages, e.g. 1-3, 5" : "", value: item.range, disabled: item.kind !== "pdf" });
    range.addEventListener("input", () => (item.range = range.value));
    const remove = Object.assign(document.createElement("button"), { className: "remove", textContent: "×", title: "Remove" });
    remove.addEventListener("click", () => {
      items.splice(items.indexOf(item), 1);
      render();
    });
    li.append(grip, name, range, remove);
    li.addEventListener("dragstart", () => li.classList.add("dragging"));
    li.addEventListener("dragend", () => {
      li.classList.remove("dragging");
      const order = [...list.children].map((c) => Number(c.dataset.id));
      items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    });
    list.append(li);
  }
  $("open").disabled = $("save").disabled = items.length === 0;
}

$("list").addEventListener("dragover", (e) => {
  const dragging = document.querySelector("li.dragging");
  if (!dragging) return;
  e.preventDefault();
  const after = [...$("list").children].find((c) => c !== dragging && e.clientY < c.getBoundingClientRect().top + c.offsetHeight / 2);
  $("list").insertBefore(dragging, after || null);
});

function parseRange(spec, count) {
  if (!spec.trim()) return [...Array(count).keys()];
  const out = [];
  for (const part of spec.split(",")) {
    const p = part.trim();
    if (!p) continue;
    const [a, b] = p.includes("-") ? p.split("-") : [p, p];
    const start = a.trim() ? Number(a) : 1;
    const end = b.trim() ? Number(b) : count;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > count || start > end) {
      throw new Error(`"${p}" isn't a valid page range (this file has ${count} pages).`);
    }
    for (let i = start; i <= end; i++) out.push(i - 1);
  }
  return out;
}

async function combine() {
  const out = await PDFDocument.create();
  for (const item of items) {
    if (item.kind === "pdf") {
      const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
      let idx;
      try {
        idx = parseRange(item.range, src.getPageCount());
      } catch (e) {
        throw new Error(`${item.file.name}: ${e.message}`);
      }
      (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
    } else {
      const img = item.kind === "image/png" ? await out.embedPng(item.bytes) : await out.embedJpg(item.bytes);
      // Fit the image on a US Letter / A4-ish page, keeping its shape.
      const page = out.addPage(img.width > img.height ? [792, 612] : [612, 792]);
      const { width, height } = page.getSize();
      const scale = Math.min((width - 36) / img.width, (height - 36) / img.height, 1);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h });
    }
  }
  return out.save();
}

function fileName() {
  const n = $("name").value.trim() || "combined.pdf";
  return /\.pdf$/i.test(n) ? n : `${n}.pdf`;
}

async function run(action) {
  setStatus("Combining…");
  try {
    const bytes = await combine();
    const url = URL.createObjectURL(new File([bytes], fileName(), { type: "application/pdf" }));
    if (action === "open") {
      // The editor reads the blob from this tab, so keep this tab open until it loads.
      window.open(`../pdfjs/web/viewer.html?file=${encodeURIComponent(url)}`, "_blank");
      setStatus("Opened in a new tab. Use its Save button to keep the result.");
    } else {
      const a = Object.assign(document.createElement("a"), { href: url, download: fileName() });
      a.click();
      setStatus("Downloaded.");
    }
  } catch (e) {
    console.error(e);
    setStatus(e.message || String(e), true);
  }
}

$("open").addEventListener("click", () => run("open"));
$("save").addEventListener("click", () => run("save"));
$("picker").addEventListener("change", (e) => {
  addFiles([...e.target.files]); // copy first: clearing the input empties the list
  e.target.value = "";
});
const drop = $("drop");
drop.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && $("picker").click());
for (const t of ["dragenter", "dragover"]) {
  drop.addEventListener(t, (e) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    drop.classList.add("over");
  });
}
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  addFiles([...e.dataTransfer.files]);
});

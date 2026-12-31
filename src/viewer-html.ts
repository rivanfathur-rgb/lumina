import { PDF_FILES, PDF_LIB, PDF_WORKER } from './pdfjs-bundle';

// Halaman web kecil tempat PDF digambar. Tidak boleh mengakses internet.
const POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  'worker-src blob:',
  'connect-src file: blob:',
  'img-src blob: data:',
  "style-src 'unsafe-inline'",
  'font-src data: blob:',
].join('; ');

const STYLE = `
:root { --panel: #EEEDF3; --border: #C5C6D0; --text: #1A1B20; --accent: #475C91; }
html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; }
body { touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
#track, .slot { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.slot { overflow: hidden; }
.sheet { position: absolute; background: #fff; transform-origin: 0 0; }
canvas { display: block; width: 100%; height: 100%; }
.image, .marks { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.marks { mix-blend-mode: multiply; }
.marks div { position: absolute; border-radius: 2px; }
.marks .active { outline: 1.5px solid var(--accent); }
.marks .found { outline: 2px solid #E8590C; background: rgba(255, 146, 43, 0.4); }

/* Lapisan teks tak terlihat, posisinya menimpa huruf di gambar halaman */
.text {
  position: absolute; left: 0; top: 0; overflow: clip; line-height: 1; text-align: initial;
  transform-origin: 0 0; letter-spacing: normal; word-spacing: normal; -webkit-text-size-adjust: none;
  --scale-round-x: 1px; --scale-round-y: 1px; --min-font-size: 1;
  --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
  --min-font-size-inv: calc(1 / var(--min-font-size));
}
.text span, .text br { color: transparent; position: absolute; white-space: pre; transform-origin: 0 0; }
.text span:not(.markedContent) {
  --font-height: 0; --scale-x: 1; --rotate: 0deg;
  font-size: calc(var(--text-scale-factor) * var(--font-height));
  transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
}
.text .markedContent { display: contents; }
.text[data-main-rotation="90"] { transform: rotate(90deg) translateY(-100%); }
.text[data-main-rotation="180"] { transform: rotate(180deg) translate(-100%, -100%); }
.text[data-main-rotation="270"] { transform: rotate(270deg) translateX(-100%); }

.handle { position: fixed; display: none; width: 40px; height: 40px; margin-left: -20px; z-index: 5; }
.handle::before { content: ''; position: absolute; left: 11px; top: 2px; width: 18px; height: 18px; border-radius: 50%; background: var(--accent); }
#bar {
  position: fixed; display: none; left: 50%; transform: translateX(-50%); z-index: 6; gap: 2px; padding: 6px 8px;
  border-radius: 32px; background: var(--panel); border: 1px solid var(--border); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
}
#bar button { width: 42px; height: 42px; padding: 0; border: 0; background: none; display: flex; align-items: center; justify-content: center; color: var(--text); }
#bar i { width: 28px; height: 28px; border-radius: 50%; box-sizing: border-box; border: 1px solid rgba(0, 0, 0, 0.15); }
#bar .sep { width: 1px; margin: 8px 4px; background: var(--border); }
#bar .chosen i { border: 3px solid var(--accent); }
#toast {
  position: fixed; display: none; left: 24px; right: 24px; bottom: 24px; z-index: 7; padding: 12px 16px; border-radius: 12px;
  background: var(--panel); color: var(--text); border: 1px solid var(--border); font: 14px sans-serif; text-align: center;
}
`;

// Dipasang paling awal supaya kegagalan mesin tetap dilaporkan ke aplikasi
const GUARD = String.raw`
window.send = function (message) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
};
window.onerror = function (message) {
  window.send({ type: 'error', message: String(message) });
};
`;

const VIEWER = String.raw`
const lib = globalThis.pdfjsLib;
const send = window.send;
const MAX_ZOOM = 4;
const MAX_PIXELS = 9000000;
const track = document.getElementById('track');
const slots = new Map();
const zoom = { s: 1, x: 0, y: 0 };
let doc = null;
let total = 0;
let current = 1;
let width = window.innerWidth;
let height = window.innerHeight;
let moving = null;
let sharpenTimer = 0;
let colors = {};
let highlights = [];
// Teks yang sedang dipilih, atau highlight yang sedang diubah
let selection = null;
let found = null;
let searchRun = 0;
const texts = new Map();
const bar = document.getElementById('bar');
const toast = document.getElementById('toast');
const handles = {
  start: document.getElementById('start'),
  end: document.getElementById('end'),
};

class EmbeddedFiles {
  async fetch({ filename }) {
    const base64 = window.PDF_FILES[filename];
    if (!base64) throw new Error('File tidak ada: ' + filename);
    const text = atob(base64);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return bytes;
  }
}

lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(
  new Blob([document.getElementById('worker').textContent], { type: 'text/javascript' })
);

const limit = (value, min, max) => Math.min(Math.max(value, min), max);
const exists = (number) => number >= 1 && number <= total;

function readFile(uri) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('GET', uri);
    request.responseType = 'arraybuffer';
    request.onload = () =>
      request.response && request.response.byteLength
        ? resolve(new Uint8Array(request.response))
        : reject(new Error('File PDF kosong'));
    request.onerror = () => reject(new Error('File PDF tidak bisa dibaca'));
    request.send();
  });
}

// Ukuran halaman dipaskan ke layar, lalu digambar setajam yang dibutuhkan
async function draw(slot, quality) {
  const version = ++slot.version;
  if (!slot.page) slot.page = await doc.getPage(slot.number);
  if (version !== slot.version || slots.get(slot.number) !== slot) return;
  const base = slot.page.getViewport({ scale: 1 });
  const fit = Math.min(width / base.width, height / base.height);
  if (!slot.width) {
    slot.fit = fit;
    slot.width = base.width * fit;
    slot.height = base.height * fit;
    slot.left = (width - slot.width) / 2;
    slot.top = (height - slot.height) / 2;
    Object.assign(slot.sheet.style, {
      width: slot.width + 'px',
      height: slot.height + 'px',
      left: slot.left + 'px',
      top: slot.top + 'px',
    });
  }
  const ratio = Math.min(
    fit * window.devicePixelRatio * quality,
    Math.sqrt(MAX_PIXELS / (base.width * base.height))
  );
  if (ratio <= slot.ratio * 1.05) return;
  if (slot.task) slot.task.cancel();
  const viewport = slot.page.getViewport({ scale: ratio });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  slot.task = slot.page.render({ canvas, viewport });
  try {
    await slot.task.promise;
  } catch (error) {
    if (error.name === 'RenderingCancelledException') return;
    throw error;
  }
  if (version !== slot.version || slots.get(slot.number) !== slot) return;
  slot.image.replaceChildren(canvas);
  slot.ratio = ratio;
}

function createSlot(number) {
  const [element, sheet, image, marks, text] = ['slot', 'sheet', 'image', 'marks', 'text'].map(
    (name) => Object.assign(document.createElement('div'), { className: name })
  );
  sheet.append(image, marks, text);
  element.append(sheet);
  track.append(element);
  const slot = { number, element, sheet, image, marks, textBox: text, ratio: 0, version: 0, width: 0 };
  slots.set(number, slot);
  return slot;
}

function removeSlot(slot) {
  slots.delete(slot.number);
  if (slot.task) slot.task.cancel();
  const canvas = slot.image.firstChild;
  if (canvas) canvas.width = 0;
  slot.element.remove();
}

function moveTrack(offset, animated) {
  track.style.transition = animated ? 'transform 0.25s ease-out' : 'none';
  track.style.transform = 'translateX(' + offset + 'px)';
}

// Tampilkan satu halaman, siapkan juga halaman sebelum dan sesudahnya
async function show(number) {
  const changed = number !== current;
  current = number;
  clearSelection();
  Object.assign(zoom, { s: 1, x: 0, y: 0 });
  const wanted = [number, number + 1, number - 1].filter(exists);
  for (const slot of [...slots.values()]) {
    if (!wanted.includes(slot.number)) removeSlot(slot);
  }
  for (const n of wanted) {
    const slot = slots.get(n) || createSlot(n);
    slot.element.style.transform = 'translateX(' + (n - number) * width + 'px)';
    slot.sheet.style.transform = 'none';
  }
  moveTrack(0, false);
  if (changed) send({ type: 'page', page: number });
  for (const n of wanted) {
    const slot = slots.get(n);
    if (current !== number || !slot) return;
    await draw(slot, 1);
    await prepareText(slot);
  }
}

const fail = (error) => send({ type: 'error', message: String(error.message || error) });

// Teks satu halaman digabung jadi satu, posisi tiap potongan dicatat
function readText(number) {
  if (!texts.has(number)) {
    const job = doc
      .getPage(number)
      .then((page) => page.getTextContent())
      .then((content) => {
        const items = content.items.filter((item) => typeof item.str === 'string');
        const starts = [];
        let text = '';
        for (const item of items) {
          starts.push(text.length);
          text += item.str + (item.hasEOL ? '\n' : '');
        }
        return { content, items, starts, text };
      });
    texts.set(number, job);
  }
  return texts.get(number);
}

function prepareText(slot) {
  if (!slot.textJob) {
    slot.textJob = (async () => {
      const data = await readText(slot.number);
      if (slots.get(slot.number) !== slot) return;
      slot.textBox.style.setProperty('--total-scale-factor', slot.fit);
      const layer = new lib.TextLayer({
        textContentSource: data.content,
        container: slot.textBox,
        viewport: slot.page.getViewport({ scale: slot.fit }),
      });
      await layer.render();
      if (slots.get(slot.number) !== slot) return;
      slot.spans = layer.textDivs;
      slot.data = data;
      paint(slot);
    })();
  }
  return slot.textJob;
}

// Kotak-kotak di layar yang menutupi teks dari posisi start sampai end
function rectsFor(slot, start, end) {
  const lines = [];
  const range = document.createRange();
  const { items, starts } = slot.data;
  for (let i = 0; i < items.length && starts[i] < end; i++) {
    const node = slot.spans[i] && slot.spans[i].firstChild;
    const from = Math.max(0, start - starts[i]);
    const to = Math.min(items[i].str.length, end - starts[i]);
    if (!node || to <= from) continue;
    range.setStart(node, from);
    range.setEnd(node, to);
    for (const r of range.getClientRects()) {
      if (r.width <= 0) continue;
      const last = lines[lines.length - 1];
      const overlap = last ? Math.min(last.bottom, r.bottom) - Math.max(last.top, r.top) : 0;
      if (last && overlap > Math.min(r.height, last.bottom - last.top) / 2 && r.left - last.right < r.height * 1.5) {
        last.left = Math.min(last.left, r.left);
        last.right = Math.max(last.right, r.right);
        last.top = Math.min(last.top, r.top);
        last.bottom = Math.max(last.bottom, r.bottom);
      } else {
        lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
    }
  }
  return lines;
}

function paint(slot) {
  if (!slot.spans) return;
  slot.marks.replaceChildren();
  const sheet = slot.sheet.getBoundingClientRect();
  const add = (item, color, name) => {
    for (const r of rectsFor(slot, item.start, item.end)) {
      const mark = document.createElement('div');
      if (name) mark.className = name;
      Object.assign(mark.style, {
        left: ((r.left - sheet.left) / sheet.width) * 100 + '%',
        top: ((r.top - sheet.top) / sheet.height) * 100 + '%',
        width: ((r.right - r.left) / sheet.width) * 100 + '%',
        height: ((r.bottom - r.top) / sheet.height) * 100 + '%',
      });
      if (color) mark.style.background = color;
      slot.marks.append(mark);
    }
  };
  for (const item of highlights) {
    if (item.page !== slot.number) continue;
    const active = selection && selection.id === item.id;
    add(item, colors[item.color], active ? 'active' : '');
  }
  if (selection && !selection.id && selection.page === slot.number) {
    add(selection, 'rgba(66, 133, 244, 0.35)', '');
  }
  if (found && found.page === slot.number) add(found, '', 'found');
}

function paintAll() {
  for (const slot of slots.values()) paint(slot);
  placeControls();
}

// Titik penarik dan pilihan warna mengikuti posisi teks yang dipilih
function placeControls() {
  const slot = slots.get(current);
  const dragging = gesture && (gesture.mode === 'select' || gesture.mode === 'handle');
  const rects = selection && slot && slot.spans ? rectsFor(slot, selection.start, selection.end) : [];
  const withHandles = rects.length > 0 && !selection.id && !(gesture && gesture.mode === 'select');
  const first = rects[0];
  const last = rects[rects.length - 1];
  for (const [side, handle] of Object.entries(handles)) {
    handle.style.display = withHandles ? 'block' : 'none';
    if (!withHandles) continue;
    handle.style.left = (side === 'start' ? first.left : last.right) + 'px';
    handle.style.top = (side === 'start' ? first.bottom : last.bottom) - 2 + 'px';
  }
  if (!rects.length || dragging) {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = 'flex';
  const low = last.bottom > height * 0.72;
  bar.style.top = low ? '16px' : 'auto';
  bar.style.bottom = low ? 'auto' : '16px';
  for (const button of bar.querySelectorAll('[data-color]')) {
    button.classList.toggle('chosen', button.dataset.color === selection.color);
  }
  document.getElementById('remove').style.display = selection.id ? 'flex' : 'none';
}

function clearSelection() {
  if (!selection) return;
  selection = null;
  paintAll();
}

// Huruf yang paling dekat dengan titik di layar
function offsetAt(slot, x, y, tolerance) {
  if (!slot || !slot.spans) return null;
  let best = null;
  slot.spans.forEach((span, index) => {
    if (!span.firstChild || !slot.data.items[index].str.trim()) return;
    const r = span.getBoundingClientRect();
    const dx = Math.max(r.left - x, x - r.right, 0);
    const dy = Math.max(r.top - y, y - r.bottom, 0);
    const score = dy * 4 + dx;
    if (!best || score < best.score) best = { index, span, dx, dy, score };
  });
  if (!best || best.dx > tolerance || best.dy > tolerance) return null;
  const node = best.span.firstChild;
  const range = document.createRange();
  let nearest = 0;
  let gap = Infinity;
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const r = range.getBoundingClientRect();
    const distance = Math.abs((r.left + r.right) / 2 - x);
    if (distance < gap) {
      gap = distance;
      nearest = i;
    }
  }
  return slot.data.starts[best.index] + nearest;
}

const LETTER = /[\p{L}\p{N}'’-]/u;

function wordAt(text, offset) {
  let start = offset;
  let end = offset + 1;
  if (LETTER.test(text[offset] || '')) {
    while (start > 0 && LETTER.test(text[start - 1])) start--;
    while (end < text.length && LETTER.test(text[end])) end++;
  }
  return { start, end };
}

function showToast(message) {
  toast.textContent = message;
  toast.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (toast.style.display = 'none'), 2600);
}

// Tahan jari di teks: pilih satu kata
function longPress() {
  if (!gesture || gesture.mode) return;
  const slot = slots.get(current);
  if (!slot || !slot.spans) return;
  if (!slot.data.text.trim()) {
    showToast('Halaman ini hasil scan, teksnya tidak bisa dipilih.');
    gesture.mode = 'none';
    return;
  }
  const offset = offsetAt(slot, gesture.x, gesture.y, 14);
  if (offset === null) return;
  const word = wordAt(slot.data.text, offset);
  gesture.mode = 'select';
  gesture.anchor = word;
  selection = { page: current, start: word.start, end: word.end };
  paintAll();
}

function dragSelection(touch) {
  const slot = slots.get(current);
  if (!selection) return;
  if (gesture.mode === 'select') {
    const offset = offsetAt(slot, touch.clientX, touch.clientY, Infinity);
    if (offset === null) return;
    const word = wordAt(slot.data.text, offset);
    selection.start = Math.min(gesture.anchor.start, word.start);
    selection.end = Math.max(gesture.anchor.end, word.end);
  } else {
    const offset = offsetAt(slot, touch.clientX - gesture.grabX, touch.clientY - gesture.grabY, Infinity);
    if (offset === null) return;
    if (gesture.side === 'start') selection.start = Math.min(offset, selection.end - 1);
    else selection.end = Math.max(offset + 1, selection.start + 1);
  }
  paintAll();
}

function grabHandle(side, touch) {
  const rects = rectsFor(slots.get(current), selection.start, selection.end);
  const rect = side === 'start' ? rects[0] : rects[rects.length - 1];
  const x = side === 'start' ? rect.left + 2 : rect.right - 2;
  gesture = {
    mode: 'handle',
    side,
    grabX: touch.clientX - x,
    grabY: touch.clientY - (rect.top + rect.bottom) / 2,
  };
  placeControls();
}

function highlightAt(x, y) {
  const slot = slots.get(current);
  if (!slot || !slot.spans) return null;
  return highlights.find(
    (item) =>
      item.page === current &&
      rectsFor(slot, item.start, item.end).some(
        (r) => x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 4 && y <= r.bottom + 4
      )
  );
}

function chooseColor(color) {
  if (!selection) return;
  const slot = slots.get(current);
  if (selection.id) {
    send({ type: 'highlight', action: 'color', id: selection.id, color });
    highlights = highlights.map((item) => (item.id === selection.id ? { ...item, color } : item));
  } else {
    // Digabung dengan highlight lama yang bertumpuk
    let { start, end } = selection;
    const overlaps = (item) => item.page === current && item.start < end && item.end > start;
    for (const item of highlights.filter(overlaps)) {
      start = Math.min(start, item.start);
      end = Math.max(end, item.end);
    }
    const text = clean(slot.data.text.slice(start, end));
    const added = { id: -Date.now(), page: current, start, end, text, color };
    send({ type: 'highlight', action: 'add', page: current, start, end, text, color });
    highlights = highlights.filter((item) => !overlaps(item)).concat(added);
  }
  selection = null;
  paintAll();
}

function removeSelected() {
  if (!selection || !selection.id) return;
  const id = selection.id;
  send({ type: 'highlight', action: 'remove', id });
  highlights = highlights.filter((item) => item.id !== id);
  selection = null;
  paintAll();
}

// Teks pilihan disalin lewat kotak teks sementara, lalu perintah salin milik WebView
let copying = false;
function copySelected() {
  if (!selection) return;
  const slot = slots.get(selection.page || current);
  if (!slot || !slot.data) return;
  const text = clean(slot.data.text.slice(selection.start, selection.end));
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;user-select:text;-webkit-user-select:text;';
  document.body.append(area);
  area.select();
  area.setSelectionRange(0, text.length);
  copying = true;
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (error) {
    ok = false;
  }
  copying = false;
  area.remove();
  selection = null;
  paintAll();
  showToast(ok ? 'Teks disalin.' : 'Gagal menyalin teks.');
}

function buildBar() {
  bar.replaceChildren();
  const copy = document.createElement('button');
  copy.id = 'copy';
  copy.setAttribute('aria-label', 'Salin');
  copy.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
  copy.addEventListener('click', copySelected);
  bar.append(copy);
  const sep = document.createElement('div');
  sep.className = 'sep';
  bar.append(sep);
  for (const [name, value] of Object.entries(colors)) {
    const button = document.createElement('button');
    const dot = document.createElement('i');
    button.dataset.color = name;
    dot.style.background = value;
    button.append(dot);
    button.addEventListener('click', () => chooseColor(name));
    bar.append(button);
  }
  const trash = document.createElement('button');
  trash.id = 'remove';
  trash.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
  trash.addEventListener('click', removeSelected);
  bar.append(trash);
}

// Pergantian baris dirapikan untuk ditampilkan di aplikasi
function clean(text) {
  return text.replace(/-\n/g, '-').replace(/\s+/g, ' ');
}

// Untuk mencari: huruf kecil, spasi dirapikan, tanda hubung diabaikan
// (kata yang terpotong di ujung baris tetap ketemu). Posisi asli tiap huruf diingat
function simplify(text) {
  let plain = '';
  const map = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '-' || text[i] === '\u00ad') {
      if (text[i + 1] === '\n') i++;
      continue;
    }
    let letter = /\s/.test(text[i]) ? ' ' : text[i].toLowerCase()[0];
    if (letter === '’' || letter === '‘') letter = "'";
    if (letter === '“' || letter === '”') letter = '"';
    if (letter === ' ' && plain.endsWith(' ')) continue;
    plain += letter;
    map.push(i);
  }
  return { plain, map };
}

async function search(query) {
  const run = ++searchRun;
  const key = simplify(String(query)).plain.trim();
  let results = [];
  let count = 0;
  const report = (page, done) => {
    send({ type: 'search', query, results, page, total, done });
    results = [];
  };
  if (key.length < 2 || !total) return report(total, true);
  for (let page = 1; page <= total; page++) {
    const data = await readText(page);
    if (run !== searchRun) return;
    const { plain, map } = simplify(data.text);
    for (let at = plain.indexOf(key); at >= 0 && count < 300; at = plain.indexOf(key, at + key.length)) {
      const start = map[at];
      const end = map[at + key.length - 1] + 1;
      results.push({
        page,
        start,
        end,
        before: clean(data.text.slice(Math.max(0, start - 40), start)),
        match: clean(data.text.slice(start, end)),
        after: clean(data.text.slice(end, end + 60)),
      });
      count++;
    }
    if (count >= 300) return report(page, true);
    if (results.length || page % 10 === 0) report(page, false);
  }
  report(total, true);
}

// Loncat ke hasil pencarian atau highlight, lalu disorot sebentar
async function reveal(page, start, end) {
  finishMove();
  const target = { page: limit(page, 1, total), start, end };
  found = target;
  await show(target.page);
  paintAll();
  setTimeout(() => {
    if (found !== target) return;
    found = null;
    paintAll();
  }, 2500);
}

function finishMove() {
  if (!moving) return;
  clearTimeout(moving.timer);
  const target = moving.target;
  moving = null;
  if (target === current) moveTrack(0, false);
  else show(target).catch(fail);
}

function slideTo(target) {
  finishMove();
  moveTrack((current - target) * width, true);
  moving = { target, timer: setTimeout(finishMove, 260) };
}

function go(number) {
  finishMove();
  const target = limit(Math.round(number), 1, total);
  if (!total || target === current) return;
  if (Math.abs(target - current) === 1) slideTo(target);
  else show(target).catch(fail);
}

// Geser halaman yang diperbesar tanpa boleh keluar dari tepinya
function clampAxis(position, size, screen, start) {
  const scaled = size * zoom.s;
  if (scaled <= screen) return (screen - scaled) / 2 - start;
  return limit(position, screen - scaled - start, -start);
}

function applyZoom(x, y) {
  const slot = slots.get(current);
  if (!slot || !slot.width) return;
  if (zoom.s <= 1) {
    Object.assign(zoom, { s: 1, x: 0, y: 0 });
  } else {
    zoom.x = clampAxis(x, slot.width, width, slot.left);
    zoom.y = clampAxis(y, slot.height, height, slot.top);
  }
  slot.sheet.style.transform =
    'translate(' + zoom.x + 'px, ' + zoom.y + 'px) scale(' + zoom.s + ')';
  if (selection) placeControls();
}

function sharpen() {
  clearTimeout(sharpenTimer);
  sharpenTimer = setTimeout(() => {
    const slot = slots.get(current);
    if (slot && zoom.s > 1) draw(slot, zoom.s).catch(fail);
  }, 200);
}

// Perbesar dengan titik di bawah jari tetap di tempatnya
function zoomTo(scale, from, to) {
  const slot = slots.get(current);
  if (!slot || !slot.width) return;
  const pointX = (from.x - slot.left - from.zx) / from.zs;
  const pointY = (from.y - slot.top - from.zy) / from.zs;
  zoom.s = limit(scale, 1, MAX_ZOOM);
  applyZoom(to.x - slot.left - zoom.s * pointX, to.y - slot.top - zoom.s * pointY);
}

let gesture = null;
let lastTap = null;
let pressTimer = 0;

const middle = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

function begin(touches, keepOffset, timeStamp) {
  clearTimeout(pressTimer);
  if (touches.length >= 2) {
    const center = middle(touches[0], touches[1]);
    moveTrack(0, false);
    gesture = {
      mode: 'pinch',
      distance: Math.max(distance(touches[0], touches[1]), 1),
      from: { x: center.x, y: center.y, zs: zoom.s, zx: zoom.x, zy: zoom.y },
    };
    return;
  }
  const touch = touches[0];
  gesture = {
    mode: keepOffset ? 'after-pinch' : null,
    x: touch.clientX,
    y: touch.clientY,
    zx: zoom.x,
    zy: zoom.y,
    time: performance.now(),
    offset: 0,
    speed: 0,
    lastX: touch.clientX,
    lastTime: timeStamp,
  };
  if (!keepOffset) pressTimer = setTimeout(longPress, 420);
}

addEventListener('touchstart', (event) => {
  if (!total) return;
  if (event.target.closest('#bar')) {
    gesture = null;
    return;
  }
  finishMove();
  const handle = event.target.closest('.handle');
  if (handle && selection && event.touches.length === 1) {
    grabHandle(handle.id, event.touches[0]);
    return;
  }
  begin(event.touches, false, event.timeStamp);
});

addEventListener(
  'touchmove',
  (event) => {
    event.preventDefault();
    if (!gesture) return;
    if (gesture.mode === 'pinch') {
      if (event.touches.length < 2) return;
      const [a, b] = event.touches;
      zoomTo((gesture.from.zs * distance(a, b)) / gesture.distance, gesture.from, middle(a, b));
      return;
    }
    const touch = event.touches[0];
    if (gesture.mode === 'select' || gesture.mode === 'handle') {
      dragSelection(touch);
      return;
    }
    const dx = touch.clientX - gesture.x;
    const dy = touch.clientY - gesture.y;
    if (!gesture.mode || gesture.mode === 'after-pinch') {
      if (Math.hypot(dx, dy) < 8) return;
      clearTimeout(pressTimer);
      if (zoom.s > 1) gesture.mode = 'pan';
      else if (gesture.mode === 'after-pinch') return;
      else gesture.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'none';
      if (gesture.mode === 'swipe') clearSelection();
    }
    // Pakai waktu sentuhan asli, tidak terpengaruh kalau HP sedang sibuk menggambar
    gesture.speed = (touch.clientX - gesture.lastX) / Math.max(event.timeStamp - gesture.lastTime, 1);
    gesture.lastX = touch.clientX;
    gesture.lastTime = event.timeStamp;

    let offset = 0;
    if (gesture.mode === 'swipe') offset = dx;
    if (gesture.mode === 'pan') {
      applyZoom(gesture.zx + dx, gesture.zy + dy);
      // Sisa geseran di tepi halaman dipakai untuk pindah halaman
      const rest = gesture.zx + dx - zoom.x;
      const slot = slots.get(current);
      if (slot && slot.width * zoom.s > width) offset = rest;
      else offset = dx;
    }
    gesture.offset = offset;
    const neighbor = current + (offset < 0 ? 1 : -1);
    moveTrack(exists(neighbor) ? offset : offset * 0.3, false);
  },
  { passive: false }
);

function end(event) {
  clearTimeout(pressTimer);
  if (!gesture) return;
  if (event.touches.length > 0) {
    if (gesture.mode === 'pinch') {
      sharpen();
      begin(event.touches, event.touches.length < 2, event.timeStamp);
    }
    return;
  }
  const done = gesture;
  gesture = null;
  if (done.mode === 'select' || done.mode === 'handle') {
    placeControls();
    return;
  }
  if (done.mode === 'pinch') {
    if (zoom.s < 1.05) {
      zoom.s = 1;
      applyZoom(0, 0);
    }
    sharpen();
    return;
  }
  if (done.mode === 'swipe' || done.mode === 'pan') {
    const direction = done.offset < 0 ? 1 : -1;
    const far = Math.abs(done.offset) > width * 0.22;
    const flick =
      Math.abs(done.offset) > 24 &&
      Math.abs(done.speed) > 0.35 &&
      Math.sign(done.speed) === Math.sign(done.offset);
    if (event.type === 'touchend' && (far || flick) && exists(current + direction)) {
      slideTo(current + direction);
    } else if (done.offset) {
      slideTo(current);
    }
    if (done.mode === 'pan') sharpen();
    return;
  }
  const now = performance.now();
  if (done.mode || event.type !== 'touchend' || now - done.time > 350) return;
  // Ketuk highlight untuk mengubahnya, ketuk tempat lain untuk menutup pilihan
  const touched = highlightAt(done.x, done.y);
  if (touched) {
    lastTap = null;
    selection = { ...touched };
    paintAll();
    return;
  }
  if (selection) {
    lastTap = null;
    clearSelection();
    return;
  }
  // Ketuk dua kali untuk memperbesar atau kembali
  if (
    lastTap &&
    now - lastTap.time < 320 &&
    Math.hypot(done.x - lastTap.x, done.y - lastTap.y) < 40
  ) {
    lastTap = null;
    const from = { x: done.x, y: done.y, zs: zoom.s, zx: zoom.x, zy: zoom.y };
    zoomTo(zoom.s > 1 ? 1 : 2.5, from, from);
    sharpen();
  } else {
    lastTap = { x: done.x, y: done.y, time: now };
  }
}

addEventListener('touchend', end);
addEventListener('touchcancel', end);
addEventListener('contextmenu', (event) => event.preventDefault());
addEventListener('copy', (event) => {
  if (!copying) event.preventDefault();
});

addEventListener('resize', () => {
  if (window.innerWidth === width && window.innerHeight === height) return;
  width = window.innerWidth;
  height = window.innerHeight;
  for (const slot of [...slots.values()]) removeSlot(slot);
  if (total) show(current).catch(fail);
});

// Warna aplikasi dipakai untuk latar dan kotak pilihan
function theme(values) {
  if (values.background) document.body.style.background = values.background;
  for (const name of ['panel', 'border', 'text', 'accent']) {
    if (values[name]) document.documentElement.style.setProperty('--' + name, values[name]);
  }
}

const DEFAULT_COLORS = {
  yellow: '#FFE27A',
  green: '#B8E6A3',
  blue: '#A9D4FF',
  pink: '#FFBAD3',
  purple: '#D6C1FF',
  orange: '#FFC896',
};

function setHighlights(list) {
  highlights = list;
  // Highlight yang sedang dipilih bisa saja sudah tidak ada
  if (selection && selection.id && !list.some((item) => item.id === selection.id)) selection = null;
  paintAll();
}

async function open(options) {
  try {
    theme(options.theme || { background: options.background });
    colors = options.colors || DEFAULT_COLORS;
    highlights = options.highlights || [];
    buildBar();
    const data = await readFile(options.uri);
    doc = await lib.getDocument({
      data,
      BinaryDataFactory: EmbeddedFiles,
      useWorkerFetch: false,
      useSystemFonts: false,
      standardFontDataUrl: 'tertanam/',
      wasmUrl: 'tertanam/',
      enableXfa: false,
    }).promise;
    total = doc.numPages;
    const start = limit(options.page, 1, total);
    send({ type: 'loaded', total, page: start });
    current = start;
    await show(start);
  } catch (error) {
    fail(error);
  }
}

window.lumina = {
  open,
  go,
  theme,
  background: (color) => theme({ background: color }),
  setHighlights,
  search: (query) => search(query).catch(fail),
  stopSearch: () => searchRun++,
  reveal: (page, start, end) => reveal(page, start, end).catch(fail),
};
send({ type: 'ready' });
`;

export function buildViewerHtml() {
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">',
    `<style>${STYLE}</style></head><body><div id="track"></div>`,
    '<div id="start" class="handle"></div><div id="end" class="handle"></div>',
    '<div id="bar"></div><div id="toast"></div>',
    `<script>${GUARD}</script>`,
    `<script>window.PDF_FILES = ${JSON.stringify(PDF_FILES)};</script>`,
    `<script type="text/plain" id="worker">${PDF_WORKER}</script>`,
    `<script type="module">${PDF_LIB}</script>`,
    `<script type="module">${VIEWER}</script>`,
    '</body></html>',
  ].join('');
}
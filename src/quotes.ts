import Storage from 'expo-sqlite/kv-store';
import { driveFileUrl } from './drive';

const FOLDER_ID = process.env.EXPO_PUBLIC_DRIVE_FOLDER_ID;
const API_KEY = process.env.EXPO_PUBLIC_DRIVE_API_KEY;
const SUBFOLDER = 'Kutipan';
const CACHE_KEY = 'quotes';
const ROTATION_KEY = 'quotes-rotation';

export type Quote = { text: string; name: string; book: string };

// Format: "isi kutipan" - nama - judul buku
// Kutipan baru dimulai di baris yang diawali tanda kutip
export function parseQuotes(content: string) {
  const blocks: string[] = [];
  for (const raw of content.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^["“”]/.test(line)) blocks.push(line);
    else if (blocks.length) blocks[blocks.length - 1] += ` ${line}`;
  }

  const quotes: Quote[] = [];
  for (const block of blocks) {
    // Tanda kutip terakhir dianggap penutup, jadi kutip di tengah isi tetap aman
    const match = block.match(/^["“”](.+)["“”](.*)$/);
    if (!match) continue;
    const source = match[2].trim().replace(/^[-–—]\s*/, '');
    const [name = '', ...book] = source.split(/\s+[-–—]\s+/);
    quotes.push({ text: match[1].trim(), name, book: book.join(' - ') });
  }
  return quotes;
}

// Beda huruf besar atau tanda baca saja tetap dianggap kutipan yang sama
function keyOf(text: string) {
  return text.toLowerCase().replace(/[\s"'“”‘’.,!?;:…()\-–—]+/g, '');
}

export function getQuotes(): Quote[] {
  return JSON.parse(Storage.getItemSync(CACHE_KEY) ?? '[]');
}

async function request(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Drive ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function listFiles(query: string) {
  const url =
    'https://www.googleapis.com/drive/v3/files' +
    `?q=${encodeURIComponent(`${query} and trashed = false`)}` +
    `&fields=files(id,name)&pageSize=1000&key=${API_KEY}`;
  return JSON.parse(await request(url)).files as { id: string; name: string }[];
}

// Mengambil semua file .txt di subfolder "Kutipan". Gagal = data lama tetap dipakai
export async function syncQuotes() {
  const [folder] = await listFiles(
    `'${FOLDER_ID}' in parents and name = '${SUBFOLDER}'` +
      " and mimeType = 'application/vnd.google-apps.folder'"
  );
  if (!folder) throw new Error(`Folder ${SUBFOLDER} tidak ditemukan`);

  const files = await listFiles(`'${folder.id}' in parents`);
  const contents = await Promise.all(
    files
      .filter((file) => file.name.toLowerCase().endsWith('.txt'))
      .map((file) => request(driveFileUrl(file.id)))
  );
  // Kutipan kembar cukup disimpan sekali
  const unique = new Map(
    contents.flatMap(parseQuotes).map((quote) => [keyOf(quote.text), quote])
  );
  Storage.setItemSync(CACHE_KEY, JSON.stringify([...unique.values()]));
  return unique.size;
}

// Urutan lama diacak sedikit: tiap kutipan bergeser maksimal sejauh "spread"
function reshuffle(keys: string[], spread: number) {
  return keys
    .map((key, index) => ({ key, order: index + Math.random() * spread }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.key);
}

// Tiap putaran semua kutipan tampil sekali. Putaran berikutnya mengikuti urutan
// lama dengan sedikit diacak, jadi yang baru tampil tidak cepat muncul lagi
export function nextQuote(): Quote | null {
  const quotes = getQuotes();
  if (quotes.length === 0) return null;
  const byKey = new Map(quotes.map((quote) => [keyOf(quote.text), quote]));

  const saved = JSON.parse(Storage.getItemSync(ROTATION_KEY) ?? '{}');
  let done: string[] = (saved.done ?? []).filter((key: string) => byKey.has(key));
  let queue: string[] = (saved.queue ?? []).filter((key: string) => byKey.has(key));

  // Kutipan baru disisipkan di posisi acak pada antrean
  const known = new Set([...done, ...queue]);
  for (const key of byKey.keys()) {
    if (known.has(key)) continue;
    queue.splice(Math.floor(Math.random() * (queue.length + 1)), 0, key);
  }

  if (queue.length === 0) {
    queue = reshuffle(done, Math.floor(done.length / 3));
    done = [];
  }

  const [key, ...rest] = queue;
  Storage.setItemSync(
    ROTATION_KEY,
    JSON.stringify({ queue: rest, done: [...done, key] })
  );
  return byKey.get(key) ?? null;
}
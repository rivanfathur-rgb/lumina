import Storage from 'expo-sqlite/kv-store';
import { Book, driveFileUrl } from './drive';

const FOLDER_ID = process.env.EXPO_PUBLIC_DRIVE_FOLDER_ID;
const API_KEY = process.env.EXPO_PUBLIC_DRIVE_API_KEY;
const SUBFOLDER = 'Info';
const CACHE_KEY = 'book-info';

export type BookInfo = { categories: string[]; blurb: string };
type Cache = Record<string, BookInfo & { id: string; modified: string }>;
type DriveFile = { id: string; name: string; modifiedTime: string };

// Spasi, tanda baca, huruf besar, dan akhiran .pdf/.txt diabaikan saat mencocokkan
function nameKey(name: string) {
  return name
    .replace(/(\.(txt|pdf))+$/i, '')
    .toLowerCase()
    .replace(/[\s\-–—_.,:;'’‘"“”()]+/g, '');
}

// Baris pertama "Kategori: A, B", sisanya blurb
export function parseInfo(content: string): BookInfo {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const [first = '', ...rest] = text.split('\n');
  const match = first.match(/^kategori\s*:(.*)$/i);
  if (!match) return { categories: [], blurb: text };
  const categories = match[1]
    .split(/[,;]/)
    .map((item) => item.trim())
    .filter(Boolean);
  return { categories, blurb: rest.join('\n').trim() };
}

export function readInfo(): Cache {
  return JSON.parse(Storage.getItemSync(CACHE_KEY) ?? '{}');
}

// Nama file info boleh "Judul - Penulis.txt" atau "Judul.txt"
export function findInfo(book: Book, cache: Cache = readInfo()): BookInfo {
  const names = [`${book.title} - ${book.author ?? ''}`, book.title];
  for (const name of names) {
    const found = cache[nameKey(name)];
    if (found) return found;
  }
  return { categories: [], blurb: '' };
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
    `&fields=files(id,name,modifiedTime)&pageSize=1000&key=${API_KEY}`;
  return JSON.parse(await request(url)).files as DriveFile[];
}

// Hanya file baru atau yang diubah yang diunduh ulang
export async function syncInfo() {
  const [folder] = await listFiles(
    `'${FOLDER_ID}' in parents and name = '${SUBFOLDER}'` +
      " and mimeType = 'application/vnd.google-apps.folder'"
  );
  if (!folder) throw new Error(`Folder ${SUBFOLDER} tidak ditemukan`);

  const files = (await listFiles(`'${folder.id}' in parents`)).filter((file) =>
    file.name.toLowerCase().endsWith('.txt')
  );
  const old = readInfo();
  const next: Cache = {};
  // Enam file sekaligus supaya tidak membanjiri jaringan
  for (let start = 0; start < files.length; start += 6) {
    await Promise.all(
      files.slice(start, start + 6).map(async (file) => {
        const key = nameKey(file.name);
        const saved = old[key];
        if (saved?.id === file.id && saved.modified === file.modifiedTime) {
          next[key] = saved;
          return;
        }
        const content = await request(driveFileUrl(file.id));
        next[key] = {
          ...parseInfo(content),
          id: file.id,
          modified: file.modifiedTime,
        };
      })
    );
  }
  Storage.setItemSync(CACHE_KEY, JSON.stringify(next));
  return files.length;
}
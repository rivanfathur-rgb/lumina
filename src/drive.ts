import { Directory, File, Paths } from 'expo-file-system';

const FOLDER_ID = process.env.EXPO_PUBLIC_DRIVE_FOLDER_ID;
const API_KEY = process.env.EXPO_PUBLIC_DRIVE_API_KEY;
const API = 'https://www.googleapis.com/drive/v3/files';

export type Book = {
  id: string;
  title: string;
  author: string;
  size: number;
  cover: { id: string; ext: string } | null;
};

type DriveFile = { id: string; name: string; size?: string };
type DriveList = {
  files: DriveFile[];
  nextPageToken?: string;
  error?: { message: string };
};

const catalogFile = new File(Paths.document, 'catalog.json');
const coverDir = new Directory(Paths.document, 'covers');
const baseName = (name: string) => name.replace(/\.(pdf|jpe?g|png)$/i, '');

export const driveFileUrl = (id: string) =>
  `${API}/${id}?alt=media&key=${API_KEY}`;

async function listDriveFiles() {
  if (!FOLDER_ID || !API_KEY) throw new Error('.env.local belum terbaca');
  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${FOLDER_ID}' in parents and trashed=false`,
      fields: 'nextPageToken,files(id,name,size)',
      pageSize: '1000',
      key: API_KEY,
    });
    if (pageToken) params.set('pageToken', pageToken);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res: Response = await fetch(`${API}?${params.toString()}`, {
        signal: controller.signal,
      });
      const data: DriveList = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? `Error ${res.status}`);
      files.push(...data.files);
      pageToken = data.nextPageToken;
    } finally {
      clearTimeout(timer);
    }
  } while (pageToken);
  return files;
}

export async function readCatalog(): Promise<Book[]> {
  if (!catalogFile.exists) return [];
  try {
    return JSON.parse(await catalogFile.text());
  } catch {
    return [];
  }
}

export async function syncCatalog() {
  const files = await listDriveFiles();

  const covers = new Map<string, Book['cover']>();
  for (const file of files) {
    const ext = file.name.match(/\.(jpe?g|png)$/i)?.[1];
    if (ext) covers.set(baseName(file.name), { id: file.id, ext: ext.toLowerCase() });
  }

  const books: Book[] = files
    .filter((file) => /\.pdf$/i.test(file.name))
    .map((file) => {
      const name = baseName(file.name);
      const split = name.lastIndexOf(' - ');
      return {
        id: file.id,
        title: split > 0 ? name.slice(0, split) : name,
        author: split > 0 ? name.slice(split + 3) : '',
        size: Number(file.size ?? 0),
        cover: covers.get(name) ?? null,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  if (!catalogFile.exists) catalogFile.create();
  await catalogFile.write(JSON.stringify(books));
  return books;
}

export function coverFile(book: Book) {
  return book.cover
    ? new File(coverDir, `${book.cover.id}.${book.cover.ext}`)
    : null;
}

export async function downloadCovers(books: Book[]) {
  coverDir.create({ intermediates: true, idempotent: true });
  let failed = 0;
  for (const book of books) {
    const target = coverFile(book);
    if (!book.cover || !target || target.exists) continue;
    const temp = new File(coverDir, `${book.cover.id}.tmp`);
    try {
      await File.downloadFileAsync(driveFileUrl(book.cover.id), temp, {
        idempotent: true,
      });
      await temp.move(target);
    } catch {
      failed++;
    }
  }
  return failed;
}
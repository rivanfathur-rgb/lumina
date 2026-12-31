import { openDatabaseSync } from 'expo-sqlite';

const db = openDatabaseSync('lumina.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS highlights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id TEXT NOT NULL,
    page INTEGER NOT NULL,
    start_at INTEGER NOT NULL,
    end_at INTEGER NOT NULL,
    text TEXT NOT NULL,
    color TEXT NOT NULL,
    created TEXT NOT NULL
  );
`);

// Enam warna lembut
export const HIGHLIGHT_COLORS = {
  yellow: '#FFE27A',
  green: '#B8E6A3',
  blue: '#A9D4FF',
  pink: '#FFBAD3',
  purple: '#D6C1FF',
  orange: '#FFC896',
};

export type HighlightColor = keyof typeof HIGHLIGHT_COLORS;

export type Highlight = {
  id: number;
  bookId: string;
  page: number;
  // Posisi huruf awal dan akhir di dalam teks halaman
  start: number;
  end: number;
  text: string;
  color: HighlightColor;
  created: string;
};

export type NewHighlight = Pick<
  Highlight,
  'bookId' | 'page' | 'start' | 'end' | 'text' | 'color'
>;

const isColor = (color: string) => Object.keys(HIGHLIGHT_COLORS).includes(color);

const SELECT = `
  SELECT id, book_id AS bookId, page, start_at AS "start", end_at AS "end",
         text, color, created
  FROM highlights`;

export function getBookHighlights(bookId: string) {
  return db.getAllSync<Highlight>(
    `${SELECT} WHERE book_id = ? ORDER BY page, start_at`,
    bookId
  );
}

// Untuk halaman kumpulan highlight, yang terbaru di atas
export function getAllHighlights() {
  return db.getAllSync<Highlight>(`${SELECT} ORDER BY created DESC, id DESC`);
}

export function addHighlight(item: NewHighlight) {
  const text = item.text.replace(/\s+/g, ' ').trim();
  if (!text || item.end <= item.start || !isColor(item.color)) {
    return false;
  }
  db.withTransactionSync(() => {
    // Highlight lama yang bertumpuk digantikan yang baru
    db.runSync(
      `DELETE FROM highlights
       WHERE book_id = ? AND page = ? AND start_at < ? AND end_at > ?`,
      item.bookId, item.page, item.end, item.start
    );
    db.runSync(
      `INSERT INTO highlights
         (book_id, page, start_at, end_at, text, color, created)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      item.bookId, item.page, item.start, item.end, text, item.color,
      new Date().toISOString()
    );
  });
  return true;
}

export function setHighlightColor(id: number, color: HighlightColor) {
  if (!isColor(color)) return;
  db.runSync('UPDATE highlights SET color = ? WHERE id = ?', color, id);
}

export function removeHighlight(id: number) {
  db.runSync('DELETE FROM highlights WHERE id = ?', id);
}
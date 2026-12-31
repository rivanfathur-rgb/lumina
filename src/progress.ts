import { openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';

const db = openDatabaseSync('lumina.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS book_state (
    book_id TEXT PRIMARY KEY NOT NULL,
    round INTEGER NOT NULL DEFAULT 1,
    total INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS marks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id TEXT NOT NULL,
    round INTEGER NOT NULL,
    date TEXT NOT NULL,
    page INTEGER NOT NULL,
    counted INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS days (
    date TEXT PRIMARY KEY NOT NULL,
    target INTEGER NOT NULL
  );
`);

const TARGET_KEY = 'daily-target';

export function dateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function getTarget() {
  return Number(Storage.getItemSync(TARGET_KEY) ?? 10);
}

function saveDay(date: string, target: number) {
  db.runSync(
    `INSERT INTO days (date, target) VALUES (?, ?)
     ON CONFLICT(date) DO UPDATE SET target = excluded.target`,
    date, target
  );
}

// Berlaku mulai hari ini, riwayat hari lain tidak berubah
export function setTarget(target: number) {
  if (!Number.isInteger(target) || target < 1) return false;
  Storage.setItemSync(TARGET_KEY, String(target));
  saveDay(dateKey(), target);
  return true;
}

export function getProgress(bookId: string) {
  const state = db.getFirstSync<{ round: number; total: number }>(
    'SELECT round, total FROM book_state WHERE book_id = ?',
    bookId
  );
  const round = state?.round ?? 1;
  const total = state?.total ?? 0;
  const last = db.getFirstSync<{ page: number; date: string }>(
    `SELECT page, date FROM marks WHERE book_id = ? AND round = ?
     ORDER BY id DESC LIMIT 1`,
    bookId, round
  );
  const page = last?.page ?? 0;
  return {
    round,
    total,
    page,
    finished: total > 0 && page >= total,
    canUndo: last?.date === dateKey(),
    isFirstMark: round === 1 && !last,
  };
}

// false = angka halaman salah
export function saveMark(
  bookId: string,
  page: number,
  total: number,
  skipTarget = false
) {
  const progress = getProgress(bookId);
  if (!Number.isInteger(page) || page <= progress.page || page > total) {
    return false;
  }
  const skip = progress.round > 1 || (progress.isFirstMark && skipTarget);
  const counted = skip ? 0 : page - progress.page;
  const today = dateKey();

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO book_state (book_id, round, total) VALUES (?, ?, ?)
       ON CONFLICT(book_id) DO UPDATE SET total = excluded.total`,
      bookId, progress.round, total
    );
    db.runSync(
      `INSERT INTO marks (book_id, round, date, page, counted)
       VALUES (?, ?, ?, ?, ?)`,
      bookId, progress.round, today, page, counted
    );
    saveDay(today, getTarget());
  });
  return true;
}

// Hanya penandaan terakhir, dan hanya kalau dibuat hari ini
export function undoMark(bookId: string) {
  const { round } = getProgress(bookId);
  // Rating milik penandaan yang dibatalkan ikut dibuang
  db.runSync(
    `DELETE FROM ratings WHERE mark_id = (
       SELECT id FROM marks WHERE date = ? AND id = (
         SELECT id FROM marks WHERE book_id = ? AND round = ?
         ORDER BY id DESC LIMIT 1))`,
    dateKey(), bookId, round
  );
  db.runSync(
    `DELETE FROM marks WHERE date = ? AND id = (
       SELECT id FROM marks WHERE book_id = ? AND round = ?
       ORDER BY id DESC LIMIT 1)`,
    dateKey(), bookId, round
  );
}

export function restartBook(bookId: string) {
  if (!getProgress(bookId).finished) return;
  db.runSync(
    'UPDATE book_state SET round = round + 1 WHERE book_id = ?',
    bookId
  );
}

export function getToday() {
  const row = db.getFirstSync<{ pages: number }>(
    'SELECT COALESCE(SUM(counted), 0) AS pages FROM marks WHERE date = ?',
    dateKey()
  );
  const pages = row?.pages ?? 0;
  const target = getTarget();
  return {
    pages,
    target,
    left: Math.max(0, target - pages),
    met: pages >= target,
  };
}

// Hari ini yang belum terpenuhi belum memutus streak
export function getStreak() {
  const rows = db.getAllSync<{ date: string }>(
    `SELECT d.date AS date FROM days d JOIN marks m ON m.date = d.date
     GROUP BY d.date, d.target HAVING SUM(m.counted) >= d.target`
  );
  const met = new Set(rows.map((row) => row.date));
  const day = new Date();
  if (!met.has(dateKey(day))) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (met.has(dateKey(day))) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

export function getLastBookId() {
  const row = db.getFirstSync<{ book_id: string }>(
    'SELECT book_id FROM marks ORDER BY id DESC LIMIT 1'
  );
  return row?.book_id ?? null;
}

db.execSync(`
  CREATE TABLE IF NOT EXISTS dismissed (
    book_id TEXT PRIMARY KEY NOT NULL,
    mark_id INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS hidden_history (
    mark_id INTEGER PRIMARY KEY NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ratings (
    mark_id INTEGER PRIMARY KEY NOT NULL,
    stars INTEGER NOT NULL
  );
`);

// Buku yang ditandai, belum tamat, dan tidak disingkirkan
export function getReading() {
  return db.getAllSync<{ bookId: string; page: number; total: number }>(
    `SELECT m.book_id AS bookId, m.page AS page, s.total AS total
     FROM marks m
     JOIN book_state s ON s.book_id = m.book_id AND s.round = m.round
     WHERE m.id = (SELECT MAX(id) FROM marks
                   WHERE book_id = m.book_id AND round = m.round)
       AND m.page < s.total
       AND m.id > COALESCE((SELECT mark_id FROM dismissed
                            WHERE book_id = m.book_id), 0)
     ORDER BY m.id DESC`
  );
}

// Muncul lagi otomatis kalau bukunya ditandai lagi
export function dismissBook(bookId: string) {
  db.runSync(
    `INSERT INTO dismissed (book_id, mark_id)
     SELECT book_id, MAX(id) FROM marks WHERE book_id = ? GROUP BY book_id
     ON CONFLICT(book_id) DO UPDATE SET mark_id = excluded.mark_id`,
    bookId
  );
}

export function getHistory() {
  return db.getAllSync<{
    id: number;
    bookId: string;
    date: string;
    stars: number | null;
  }>(
    `SELECT m.id AS id, m.book_id AS bookId, m.date AS date, r.stars AS stars
     FROM marks m JOIN book_state s ON s.book_id = m.book_id
     LEFT JOIN ratings r ON r.mark_id = m.id
     WHERE m.page >= s.total
       AND m.id NOT IN (SELECT mark_id FROM hidden_history)
     ORDER BY m.id DESC`
  );
}

// Hanya membuang dari daftar Riwayat, statistik tetap
export function removeHistory(id: number) {
  db.runSync('INSERT OR IGNORE INTO hidden_history (mark_id) VALUES (?)', id);
}

export function getDailyPages() {
  return db.getAllSync<{ date: string; pages: number; target: number }>(
    `SELECT m.date AS date, SUM(m.counted) AS pages, d.target AS target
     FROM marks m JOIN days d ON d.date = m.date
     GROUP BY m.date, d.target ORDER BY m.date`
  );
}

// Streak terpanjang yang pernah dicapai
export function getRecord() {
  let best = 0;
  let run = 0;
  let expected = '';
  for (const day of getDailyPages()) {
    if (day.pages < day.target) continue;
    run = day.date === expected ? run + 1 : 1;
    best = Math.max(best, run);
    const [year, month, date] = day.date.split('-').map(Number);
    expected = dateKey(new Date(year, month - 1, date + 1));
  }
  return best;
}

// Rincian halaman yang masuk target hari ini, per buku
export function getTodayDetail() {
  return db.getAllSync<{
    bookId: string;
    fromPage: number;
    toPage: number;
    pages: number;
  }>(
    `SELECT book_id AS bookId,
            MIN(page - counted + 1) AS fromPage,
            MAX(page) AS toPage,
            SUM(counted) AS pages
     FROM marks
     WHERE date = ? AND counted > 0
     GROUP BY book_id
     ORDER BY MIN(id)`,
    dateKey()
  );
}

// Id penandaan terakhir sebuah buku. Untuk buku yang baru tamat, ini kunci ratingnya
export function getLastMarkId(bookId: string) {
  const row = db.getFirstSync<{ id: number }>(
    'SELECT id FROM marks WHERE book_id = ? ORDER BY id DESC LIMIT 1',
    bookId
  );
  return row?.id ?? null;
}

// stars 1 sampai 5. 0 = hapus rating
export function setRating(markId: number, stars: number) {
  if (!Number.isInteger(stars) || stars < 0 || stars > 5) return false;
  if (stars === 0) {
    db.runSync('DELETE FROM ratings WHERE mark_id = ?', markId);
    return true;
  }
  db.runSync(
    `INSERT INTO ratings (mark_id, stars) VALUES (?, ?)
     ON CONFLICT(mark_id) DO UPDATE SET stars = excluded.stars`,
    markId, stars
  );
  return true;
}
import { Directory, File, Paths } from 'expo-file-system';
import { Book, driveFileUrl } from './drive';

const bookDir = new Directory(Paths.document, 'books');

export const pdfFile = (id: string) => new File(bookDir, `${id}.pdf`);

export async function downloadBook(
  book: Book,
  onProgress: (percent: number) => void
) {
  bookDir.create({ intermediates: true, idempotent: true });
  if (pdfFile(book.id).exists) return;

  const temp = new File(bookDir, `${book.id}.tmp`);
  try {
    await File.downloadFileAsync(driveFileUrl(book.id), temp, {
      idempotent: true,
      onProgress: ({ bytesWritten, totalBytes }) => {
        const total = totalBytes > 0 ? totalBytes : book.size;
        if (total > 0) {
          onProgress(Math.min(100, Math.floor((bytesWritten / total) * 100)));
        }
      },
    });
    if (book.size && temp.size !== book.size) {
      throw new Error('File tidak lengkap, coba lagi');
    }
    await temp.move(pdfFile(book.id));
  } catch (error) {
    if (temp.exists) temp.delete();
    throw error;
  }
}

export function deleteBook(id: string) {
  const file = pdfFile(id);
  if (file.exists) file.delete();
}
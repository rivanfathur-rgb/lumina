# Lumina

Aplikasi perpustakaan PDF pribadi untuk Android. Offline, tanpa login, dan bukunya diambil dari folder Google Drive milik sendiri, jadi menambah buku tidak perlu membangun ulang aplikasi.

> Proyek pribadi. Repo ini tidak berisi buku atau file PDF apa pun, hanya kode aplikasi.
> Buku yang tampil di screenshot adalah koleksi ebook pribadi saya yang tersimpan di Google Drive. Lumina tidak menyertakan buku apa pun: aplikasi ini terhubung ke folder Google Drive dan menampilkan buku yang ada di folder tersebut, jadi isi perpustakaannya selalu mengikuti isi folder Drive pemiliknya.

## Tampilan

Beranda, dengan status dan kutipan yang bergeser otomatis, Perpustakaan, memuat beberapa buku:

<p>
  <img src="docs/screenshots/beranda.gif" width="230" alt="Beranda, status dan kutipan bergeser otomatis">
  <img src="docs/screenshots/perpustakaan.gif" width="230" alt="Perpustakaan">
  <img src="docs/screenshots/buku.gif" width="230" alt="buku">
</p>

<p>
  <img src="docs/screenshots/riwayat.jpg" width="230" alt="Riwayat buku tamat dengan rating">
  <img src="docs/screenshots/perpustakaan-1.jpg" width="230" alt="Perpustakaan, rak kategori">
  <img src="docs/screenshots/perpustakaan-2.jpg" width="230" alt="Perpustakaan, rak kategori">
</p>
<p>
  <img src="docs/screenshots/highlight.jpg" width="230" alt="Kumpulan highlight">
  <img src="docs/screenshots/pengaturan.jpg" width="230" alt="Pengaturan">
</p>


## Fitur

**Perpustakaan**
- Katalog buku dibaca dari folder Google Drive, lengkap dengan sampul
- Cari berdasarkan judul atau penulis
- Urutkan berdasarkan judul, penulis, atau kategori (kategori tampil sebagai rak buku kayu yang bisa digeser)
- Kategori dan sinopsis buku dibaca dari file info `.txt` di Drive
- Unduh buku ke penyimpanan privat aplikasi, lalu baca tanpa internet

**Pembaca PDF**
- Mesin PDF.js di dalam WebView: geser halaman, zoom, loncat ke nomor halaman
- Cari teks di dalam buku
- Highlight teks dengan 6 warna, salin teks terpilih
- Halaman kumpulan highlight, bisa langsung loncat ke halaman asalnya
- Penanda halaman terakhir dibaca

**Kebiasaan membaca**
- Target halaman harian, streak dengan api berwarna yang naik level
- Rekor streak, kalender aktivitas gaya GitHub, grafik 30 hari
- Pengingat harian
- Riwayat buku tamat dengan rating bintang
- Banner kutipan dari buku yang bergeser otomatis di Beranda
- Tema terang dan gelap

**Keamanan**
- File PDF disimpan di penyimpanan privat aplikasi, tidak bisa dibuka lewat penyimpanan HP
- Blokir screenshot di halaman baca (opsional, lewat variabel lingkungan)

## Teknologi

- Expo SDK 58, React Native, TypeScript, expo-router
- expo-sqlite untuk progres, highlight, dan rating
- react-native-webview + pdfjs-dist untuk pembaca PDF
- Google Drive API v3 (hanya baca)
- EAS Build untuk membuat APK

## Struktur folder Drive

```
Library/
  Judul - Penulis.pdf
  Judul - Penulis.jpg      (sampul, nama sama dengan bukunya)
  Info/
    Judul - Penulis.txt    (baris pertama: "Kategori: A, B", sisanya sinopsis)
  Kutipan/
    ...                    (file teks berisi kutipan untuk banner Beranda)
```

## Menjalankan

1. Pasang dependensi:

   ```
   npm install
   ```

2. Buat file `.env.local` di root proyek (file ini sudah masuk `.gitignore`, jangan di-commit):

   ```
   EXPO_PUBLIC_DRIVE_FOLDER_ID=<id folder Library di Google Drive>
   EXPO_PUBLIC_DRIVE_API_KEY=<API key Google Drive API>
   ```

   Opsional, untuk memblokir screenshot di halaman baca:

   ```
   EXPO_PUBLIC_BLOCK_SCREENSHOT=1
   ```

3. Buat development build lalu jalankan:

   ```
   eas build --profile development --platform android
   npx expo start
   ```

Bundel PDF.js (`src/pdfjs-bundle.ts`) dibuat dari `scripts/build-pdfjs.js`.

## Catatan keamanan

API key dan ID folder ikut tertanam di dalam APK. Karena itu APK hanya dibagikan ke orang yang dipercaya, dan API key sebaiknya dibatasi hanya untuk Google Drive API.

## Status

Masih dikembangkan sebagai proyek pribadi.

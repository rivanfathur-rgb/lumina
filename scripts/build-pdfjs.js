// Mengemas mesin PDF.js jadi satu file supaya pembaca baru bisa jalan offline
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
const output = path.join(__dirname, '..', 'src', 'pdfjs-bundle.ts');
const { version } = require(path.join(root, 'package.json'));

// Kode mesin disisipkan sebagai teks
const script = (file) =>
  fs
    .readFileSync(path.join(root, 'legacy', 'build', file), 'utf8')
    .replace(/<\/script/gi, '<\\/script');

// Pembaca gambar scan dan huruf bawaan PDF disimpan sebagai base64
const files = {};
for (const name of ['jbig2.wasm', 'openjpeg.wasm']) {
  files[name] = fs.readFileSync(path.join(root, 'wasm', name)).toString('base64');
}
for (const name of fs.readdirSync(path.join(root, 'standard_fonts'))) {
  if (!/\.(pfb|ttf)$/i.test(name)) continue;
  files[name] = fs.readFileSync(path.join(root, 'standard_fonts', name)).toString('base64');
}

const content = [
  '// Dibuat otomatis oleh scripts/build-pdfjs.js, jangan diedit',
  `export const PDFJS_VERSION = ${JSON.stringify(version)};`,
  `export const PDF_LIB: string = ${JSON.stringify(script('pdf.min.mjs'))};`,
  `export const PDF_WORKER: string = ${JSON.stringify(script('pdf.worker.min.mjs'))};`,
  `export const PDF_FILES: Record<string, string> = ${JSON.stringify(files)};`,
  '',
].join('\n');

fs.writeFileSync(output, content);
const size = (fs.statSync(output).size / 1048576).toFixed(1);
console.log(`Berhasil: PDF.js ${version}, ${Object.keys(files).length} file pendukung, ${size} MB`);
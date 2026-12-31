import { File, Paths } from 'expo-file-system';
import { Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import {
  addHighlight,
  getBookHighlights,
  HIGHLIGHT_COLORS,
  removeHighlight,
  setHighlightColor,
} from './highlights';
import { useTheme } from './theme';
import { buildViewerHtml } from './viewer-html';

const FILE_NAME = 'pembaca.html';

// Halaman pembaca cukup ditulis sekali setiap aplikasi dibuka
let saved: Promise<string> | null = null;

async function writeViewer() {
  const file = new File(Paths.document, FILE_NAME);
  file.create({ overwrite: true });
  await file.write(buildViewerHtml());
  return file.uri;
}

function viewerUri() {
  saved ??= writeViewer().catch((error) => {
    saved = null;
    throw error;
  });
  return saved;
}

export type SearchResult = {
  page: number;
  start: number;
  end: number;
  before: string;
  match: string;
  after: string;
};

// Hasil pencarian datang bertahap selama halaman diperiksa
export type SearchReport = {
  query: string;
  results: SearchResult[];
  page: number;
  total: number;
  done: boolean;
};

export type PdfViewHandle = {
  setPage: (page: number) => void;
  search: (query: string) => void;
  stopSearch: () => void;
  // Buka halaman lalu sorot sebentar teksnya
  reveal: (page: number, start: number, end: number) => void;
};

type Props = {
  ref?: Ref<PdfViewHandle>;
  bookId: string;
  uri: string;
  // Halaman awal saat buku dibuka
  page: number;
  background: string;
  onLoadComplete: (total: number) => void;
  onPageChanged: (page: number) => void;
  onError: (message: string) => void;
  onSearch?: (report: SearchReport) => void;
};

export function PdfView({
  ref,
  bookId,
  uri,
  page,
  background,
  onLoadComplete,
  onPageChanged,
  onError,
  onSearch,
}: Props) {
  const { colors } = useTheme();
  const web = useRef<WebView<object>>(null);
  const [html, setHtml] = useState<string | null>(null);

  const run = (code: string) => web.current?.injectJavaScript(`${code}; true;`);

  // Warna kotak pilihan di pembaca mengikuti tema aplikasi
  const look = JSON.stringify({
    background,
    panel: colors.card,
    border: colors.border,
    text: colors.text,
    accent: colors.primary,
  });

  useImperativeHandle(ref, () => ({
    setPage: (target) => run(`window.lumina.go(${Number(target)})`),
    search: (query) => run(`window.lumina.search(${JSON.stringify(query)})`),
    stopSearch: () => run('window.lumina.stopSearch()'),
    reveal: (target, start, end) =>
      run(`window.lumina.reveal(${Number(target)}, ${Number(start)}, ${Number(end)})`),
  }));

  useEffect(() => {
    viewerUri()
      .then(setHtml)
      .catch((error) => onError(String(error)));
    // Cukup sekali saat layar dibuka
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    run(`window.lumina && window.lumina.theme(${look})`);
  }, [look]);

  // Simpan perubahan highlight, lalu kirim balik daftar terbaru
  const saveHighlight = (message: any) => {
    if (message.action === 'add') addHighlight({ ...message, bookId });
    if (message.action === 'color') setHighlightColor(message.id, message.color);
    if (message.action === 'remove') removeHighlight(message.id);
    run(`window.lumina.setHighlights(${JSON.stringify(getBookHighlights(bookId))})`);
  };

  const receive = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data);
    if (message.type === 'ready') {
      const options = {
        uri,
        page,
        theme: JSON.parse(look),
        colors: HIGHLIGHT_COLORS,
        highlights: getBookHighlights(bookId),
      };
      run(`window.lumina.open(${JSON.stringify(options)})`);
    }
    if (message.type === 'loaded') {
      onLoadComplete(message.total);
      onPageChanged(message.page);
    }
    if (message.type === 'page') onPageChanged(message.page);
    if (message.type === 'highlight') saveHighlight(message);
    if (message.type === 'search') onSearch?.(message);
    if (message.type === 'error') onError(message.message);
  };

  if (!html) return <View style={{ flex: 1, backgroundColor: background }} />;

  return (
    <WebView<object>
      ref={web}
      source={{ uri: html }}
      // Hanya halaman pembaca yang boleh dibuka, tidak ada tautan keluar
      originWhitelist={['file://*']}
      onShouldStartLoadWithRequest={(request) =>
        request.url.startsWith('file://') && request.url.endsWith(FILE_NAME)
      }
      allowFileAccess
      allowFileAccessFromFileURLs
      setSupportMultipleWindows={false}
      setBuiltInZoomControls={false}
      overScrollMode="never"
      scrollEnabled={false}
      textZoom={100}
      onMessage={receive}
      onError={(event) => onError(event.nativeEvent.description)}
      onRenderProcessGone={() => onError('Pembaca berhenti, buka ulang bukunya.')}
      style={{ flex: 1, backgroundColor: background }}
    />
  );
}
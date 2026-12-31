import { Stack, useLocalSearchParams } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import { SymbolView, SymbolViewProps } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { showDialog } from '../../dialog';
import {
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pdfFile } from '../../downloads';
import { readCatalog } from '../../drive';
import { PdfView, PdfViewHandle } from '../../pdf-view';
import {
  dismissBook,
  getProgress,
  getLastMarkId,
  getReading,
  getToday,
  restartBook,
  saveMark,
  setRating,
  undoMark,
} from '../../progress';
import { SearchPanel, SearchPanelHandle } from '../../search-panel';
import { Stars } from '../../stars';
import { useTheme } from '../../theme';

// Mati secara default. Dinyalakan nanti untuk versi orang lain.
const BLOCK_SCREENSHOT = process.env.EXPO_PUBLIC_BLOCK_SCREENSHOT === '1';

type IconName = SymbolViewProps['name'];

const icons = {
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  menu: { ios: 'ellipsis', android: 'more_vert', web: 'more_vert' },
  previous: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  next: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  mark: { ios: 'bookmark.fill', android: 'bookmark_add', web: 'bookmark_add' },
  goToMark: { ios: 'bookmark', android: 'bookmark', web: 'bookmark' },
  undo: { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' },
  reread: { ios: 'arrow.counterclockwise', android: 'replay', web: 'replay' },
  dismiss: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
} satisfies Record<string, IconName>;

export default function Reader() {
  // resume = '1' artinya langsung buka di halaman penanda
  // halaman, awal, akhir dikirim dari halaman Highlight
  const { id, resume, halaman, awal, akhir } = useLocalSearchParams<{
    id: string;
    resume?: string;
    halaman?: string;
    awal?: string;
    akhir?: string;
  }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const pdf = useRef<PdfViewHandle>(null);
  const searchPanel = useRef<SearchPanelHandle>(null);
  const [searching, setSearching] = useState(false);
  const [title, setTitle] = useState('Membaca');
  const [startPage] = useState(() => {
    if (halaman) return Number(halaman);
    return resume === '1' ? Math.max(getProgress(id).page, 1) : 1;
  });
  const [page, setPage] = useState(startPage);
  const [listed, setListed] = useState(false);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState('');
  const [panel, setPanel] = useState<'menu' | 'mark' | 'jump' | 'rate' | null>(null);
  // Rating untuk buku yang baru tamat: id penandaan terakhirnya dan bintang pilihan
  const [rateMark, setRateMark] = useState<number | null>(null);
  const [stars, setStars] = useState(0);
  const [progress, setProgress] = useState(() => getProgress(id));
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [skipTarget, setSkipTarget] = useState(false);
  const uri = useMemo(() => pdfFile(id).uri, [id]);

  useEffect(() => {
    readCatalog().then((books) => {
      const book = books.find((item) => item.id === id);
      if (book) setTitle(book.title);
    });
  }, [id]);

  useEffect(() => {
    if (!BLOCK_SCREENSHOT) return;
    ScreenCapture.preventScreenCaptureAsync('reader');
    return () => {
      ScreenCapture.allowScreenCaptureAsync('reader');
    };
  }, []);

  const go = (target: number) => {
    if (target >= 1 && target <= total) pdf.current?.setPage(target);
  };

  const loaded = (pages: number) => {
    setTotal(pages);
    // Datang dari halaman Highlight: teksnya disorot sebentar
    if (awal && akhir) pdf.current?.reveal(startPage, Number(awal), Number(akhir));
  };

  const openMenu = () => {
    setProgress(getProgress(id));
    setListed(getReading().some((item) => item.bookId === id));
    setPanel('menu');
  };

  const openSearch = () => {
    setPanel(null);
    setSearching(true);
  };

  const openMark = () => {
    setInput(String(page));
    setInvalid(false);
    setSkipTarget(false);
    setPanel('mark');
  };

  const openJump = () => {
    if (!total) return;
    setInput('');
    setInvalid(false);
    setPanel('jump');
  };

  const jump = () => {
    const value = /^\d+$/.test(input) ? Number(input) : NaN;
    if (!(value >= 1 && value <= total)) {
      setInvalid(true);
      return;
    }
    setPanel(null);
    go(value);
  };

  const askRating = () => {
    setRateMark(getLastMarkId(id));
    setStars(0);
    setPanel('rate');
  };

  const saveRating = () => {
    if (rateMark !== null && stars > 0) setRating(rateMark, stars);
    setPanel(null);
  };

  const save = () => {
    const value = /^\d+$/.test(input) ? Number(input) : NaN;
    if (!saveMark(id, value, total, skipTarget)) {
      setInvalid(true);
      return;
    }
    setPanel(null);
    const finished = getProgress(id).finished;
    const today = getToday();
    showDialog(
      today.met ? 'Target tercapai!' : 'Tersimpan',
      `Hari ini ${today.pages} dari ${today.target} halaman` +
        (today.met ? '' : `\nSisa ${today.left} lagi`),
      [{ text: 'Oke', onPress: finished ? () => setTimeout(askRating, 250) : undefined }],
      today.pages / today.target
    );
  };

  const goToMark = () => {
    setPanel(null);
    go(progress.page);
  };

  const confirmUndo = () => {
    setPanel(null);
    showDialog('Batalkan penandaan terakhir?', `Halaman ${progress.page}`, [
      { text: 'Tidak', style: 'cancel' },
      { text: 'Batalkan', style: 'destructive', onPress: () => undoMark(id) },
    ]);
  };

  const confirmRestart = () => {
    setPanel(null);
    showDialog('Baca ulang?', 'Halaman bacaan ulang tidak menambah target.', [
      { text: 'Tidak', style: 'cancel' },
      {
        text: 'Baca ulang',
        onPress: () => {
          restartBook(id);
          go(1);
        },
      },
    ]);
  };

  const confirmDismiss = () => {
    setPanel(null);
    showDialog(
      'Singkirkan dari Lanjut baca?',
      'Buku muncul lagi kalau kamu menandainya lagi.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Singkirkan', style: 'destructive', onPress: () => dismissBook(id) },
      ]
    );
  };

  const menuItem = (
    icon: IconName,
    label: string,
    onPress: () => void,
    enabled = true
  ) => (
    <Pressable
      disabled={!enabled}
      onPress={onPress}
      style={[styles.item, { opacity: enabled ? 1 : 0.4 }]}>
      <SymbolView name={icon} size={22} tintColor={colors.textSoft} />
      <Text style={[styles.itemText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );

  const card = [styles.card, { backgroundColor: colors.card }];

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <Pressable onPress={openMenu} hitSlop={12} style={styles.dots}>
              <SymbolView name={icons.menu} size={26} tintColor={colors.text} />
            </Pressable>
          ),
        }}
      />
      {message ? (
        <Text style={[styles.message, { color: colors.danger }]}>{message}</Text>
      ) : (
        <PdfView
          ref={pdf}
          bookId={id}
          uri={uri}
          page={startPage}
          background={colors.background}
          onLoadComplete={loaded}
          onPageChanged={setPage}
          onError={(detail) =>
            setMessage(`PDF gagal dibuka. Coba unduh ulang.\n${detail}`)
          }
          onSearch={(report) => searchPanel.current?.receive(report)}
        />
      )}
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            paddingBottom: insets.bottom + 8,
          },
        ]}>
        <Pressable onPress={() => go(page - 1)} style={styles.nav}>
          <SymbolView name={icons.previous} size={32} tintColor={colors.primary} />
        </Pressable>
        <Pressable onPress={openJump} hitSlop={8} accessibilityLabel="Loncat ke halaman">
          <Text style={{ color: colors.text }}>
            {total ? `Halaman ${page} / ${total}` : 'Memuat...'}
          </Text>
        </Pressable>
        <Pressable onPress={() => go(page + 1)} style={styles.nav}>
          <SymbolView name={icons.next} size={32} tintColor={colors.primary} />
        </Pressable>
      </View>

      <Modal
        visible={panel !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPanel(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPanel(null)} />
          {panel === 'rate' ? (
            <View style={card}>
              <Text style={[styles.heading, { color: colors.text }]}>Buku tamat!</Text>
              <Text style={{ color: colors.textSoft }}>
                Beri rating untuk {title}
              </Text>
              <View style={styles.stars}>
                <Stars value={stars} onChange={setStars} size={44} />
              </View>
              <Pressable
                disabled={stars === 0}
                onPress={saveRating}
                style={[
                  styles.save,
                  { backgroundColor: colors.primary, opacity: stars === 0 ? 0.4 : 1 },
                ]}>
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Simpan</Text>
              </Pressable>
              <Pressable onPress={() => setPanel(null)} style={styles.skip}>
                <Text style={{ color: colors.textSoft, fontWeight: '600' }}>Lewati</Text>
              </Pressable>
            </View>
          ) : panel === 'jump' ? (
            <View style={card}>
              <Text style={[styles.heading, { color: colors.text }]}>
                Loncat ke halaman
              </Text>
              <Text style={{ color: colors.textSoft }}>
                Pilih halaman 1 sampai {total}
              </Text>
              <TextInput
                value={input}
                onChangeText={(text) => {
                  setInput(text);
                  setInvalid(false);
                }}
                onSubmitEditing={jump}
                keyboardType="number-pad"
                returnKeyType="go"
                autoFocus
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: invalid ? colors.danger : colors.border,
                  },
                ]}
              />
              {invalid && (
                <Text style={{ color: colors.danger }}>Angka halaman salah</Text>
              )}
              <Pressable
                onPress={jump}
                style={[styles.save, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Loncat</Text>
              </Pressable>
            </View>
          ) : panel === 'menu' ? (
            <View style={card}>
              {menuItem(icons.search, 'Cari teks', openSearch, total > 0)}
              {menuItem(
                icons.mark,
                'Tandai terakhir dibaca',
                openMark,
                total > 0 && progress.page < total
              )}
              {menuItem(
                icons.goToMark,
                progress.page
                  ? `Kembali ke halaman ${progress.page}`
                  : 'Belum ada penanda',
                goToMark,
                total > 0 && progress.page > 0
              )}
              {progress.canUndo &&
                menuItem(icons.undo, 'Batalkan penandaan terakhir', confirmUndo)}
              {progress.finished &&
                menuItem(icons.reread, 'Baca ulang', confirmRestart)}
              {listed &&
                menuItem(icons.dismiss, 'Singkirkan dari Lanjut baca', confirmDismiss)}
            </View>
          ) : (
            <View style={card}>
              <Text style={[styles.heading, { color: colors.text }]}>
                Sudah dibaca sampai halaman?
              </Text>
              <Text style={{ color: colors.textSoft }}>
                Penanda sebelumnya: {progress.page} dari {total}
              </Text>
              <TextInput
                value={input}
                onChangeText={(text) => {
                  setInput(text);
                  setInvalid(false);
                }}
                keyboardType="number-pad"
                autoFocus
                selectTextOnFocus
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: invalid ? colors.danger : colors.border,
                  },
                ]}
              />
              {invalid && (
                <Text style={{ color: colors.danger }}>Angka halaman salah</Text>
              )}
              {progress.isFirstMark && (
                <View style={styles.switchRow}>
                  <Text style={{ color: colors.text }}>Jangan hitung ke target</Text>
                  <Switch
                    value={skipTarget}
                    onValueChange={setSkipTarget}
                    trackColor={{ true: colors.primary }}
                  />
                </View>
              )}
              {progress.round > 1 && (
                <Text style={{ color: colors.textSoft }}>
                  Baca ulang: tidak menambah target
                </Text>
              )}
              <Pressable
                onPress={save}
                style={[styles.save, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Simpan</Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>

      <SearchPanel
        ref={searchPanel}
        visible={searching}
        onSearch={(query) => pdf.current?.search(query)}
        onStop={() => pdf.current?.stopSearch()}
        onPick={(result) => {
          setSearching(false);
          pdf.current?.reveal(result.page, result.start, result.end);
        }}
        onClose={() => setSearching(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%' },
  message: { flex: 1, padding: 24, textAlign: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingHorizontal: 16,
    borderTopWidth: 1,
  },
  nav: { paddingHorizontal: 24, paddingVertical: 6 },
  dots: { paddingHorizontal: 8 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 24,
    paddingTop: 100,
  },
  card: { borderRadius: 16, padding: 16, gap: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  itemText: { flex: 1, fontSize: 16 },
  heading: { fontSize: 18, fontWeight: '700' },
  input: { borderWidth: 2, borderRadius: 12, padding: 12, fontSize: 20 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stars: { alignItems: 'center', paddingVertical: 8 },
  skip: { alignItems: 'center', padding: 10 },
  save: { padding: 14, borderRadius: 12, alignItems: 'center' },
});
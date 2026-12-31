import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { showDialog } from '../../dialog';
import { deleteBook, downloadBook, pdfFile } from '../../downloads';
import { Book, coverFile, readCatalog } from '../../drive';
import { BookInfo, findInfo, syncInfo } from '../../info';
import { useTheme } from '../../theme';

// Disimpan di luar layar supaya unduhan tetap terpantau walau layar ditutup
const running = new Map<string, number>();

export default function BookDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const [book, setBook] = useState<Book | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [message, setMessage] = useState('');
  const [info, setInfo] = useState<BookInfo>({ categories: [], blurb: '' });

  useEffect(() => {
    readCatalog().then((books) => {
      const found = books.find((item) => item.id === id) ?? null;
      setBook(found);
      if (!found) return;
      // Tampilkan simpanan di HP dulu, lalu perbarui dari Drive kalau online
      setInfo(findInfo(found));
      syncInfo()
        .then(() => setInfo(findInfo(found)))
        .catch((error) => console.warn('Info buku gagal diperbarui', error));
    });
    const check = () => {
      setPercent(running.get(id) ?? null);
      setDownloaded(pdfFile(id).exists);
    };
    check();
    const timer = setInterval(check, 400);
    return () => clearInterval(timer);
  }, [id]);

  const download = async () => {
    if (!book || running.has(id)) return;
    setMessage('');
    running.set(id, 0);
    setPercent(0);
    try {
      await downloadBook(book, (value) => running.set(id, value));
      setDownloaded(true);
    } catch (error) {
      console.warn('Unduhan gagal', error);
      setMessage('Unduhan gagal. Periksa internet, lalu coba lagi.');
    } finally {
      running.delete(id);
      setPercent(null);
    }
  };

  const confirmDelete = () =>
    showDialog('Hapus unduhan?', 'Buku bisa diunduh lagi kapan saja.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          deleteBook(id);
          setDownloaded(false);
        },
      },
    ]);

  if (!book) return <Stack.Screen options={{ title: 'Detail Buku' }} />;
  const cover = coverFile(book);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Detail Buku' }} />
      <View style={[styles.cover, { backgroundColor: colors.card }]}>
        {cover?.exists ? (
          <Image source={cover.uri} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <Text style={[styles.placeholder, { color: colors.primary }]}>{book.title}</Text>
        )}
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{book.title}</Text>
      <Text style={{ color: colors.textSoft }}>{book.author}</Text>
      <Text style={{ color: colors.textSoft }}>
        {(book.size / 1048576).toFixed(1)} MB
      </Text>
      {info.categories.length > 0 ? (
        <View style={styles.chips}>
          {info.categories.map((category, index) => (
            <View
              key={`${category}-${index}`}
              style={[styles.chip, { backgroundColor: colors.indicator }]}>
              <Text style={[styles.chipText, { color: colors.onIndicator }]}>{category}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {percent !== null ? (
        <View style={styles.full}>
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View
              style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.primary }}
            />
          </View>
          <Text style={[styles.center, { color: colors.text }]}>
            Mengunduh {percent}%
          </Text>
        </View>
      ) : downloaded ? (
        <View style={styles.full}>
          <View style={styles.status}>
            <SymbolView
              name={{ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }}
              size={18}
              tintColor={colors.primary}
            />
            <Text style={{ color: colors.text }}>Sudah diunduh</Text>
          </View>
          <Pressable
            onPress={() =>
              router.push({ pathname: '/reader/[id]', params: { id } })
            }
            style={[styles.button, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Baca</Text>
          </Pressable>
          <Pressable
            onPress={confirmDelete}
            style={[styles.button, { borderWidth: 1, borderColor: colors.danger }]}>
            <Text style={{ color: colors.danger, fontWeight: '700' }}>Hapus unduhan</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={download}
          style={[styles.button, styles.full, { backgroundColor: colors.primary }]}>
          <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Unduh</Text>
        </Pressable>
      )}
      {message ? <Text style={{ color: colors.danger }}>{message}</Text> : null}
      {info.blurb ? (
        <View style={styles.full}>
          <Text style={[styles.heading, { color: colors.text }]}>Deskripsi</Text>
          <Text style={[styles.blurb, { color: colors.textSoft }]}>{info.blurb}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 56, alignItems: 'center', gap: 8 },
  cover: { width: 180, height: 270, borderRadius: 14, overflow: 'hidden', justifyContent: 'center' },
  placeholder: { padding: 12, textAlign: 'center', fontWeight: '700', fontSize: 18 },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center', marginTop: 12 },
  full: { alignSelf: 'stretch', marginTop: 16, gap: 10 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  center: { textAlign: 'center' },
  button: { padding: 16, borderRadius: 12, alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  chipText: { fontSize: 12, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  heading: { fontSize: 16, fontWeight: '700' },
  blurb: { lineHeight: 22 },
});
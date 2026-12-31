import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Book,
  coverFile,
  downloadCovers,
  readCatalog,
  syncCatalog,
} from '../../drive';
import { findInfo, readInfo, syncInfo } from '../../info';
import { Shelf } from '../../shelf';
import { useTheme } from '../../theme';

type Item = Book & { coverUri: string | null };
type Sort = 'title' | 'author' | 'category';
type Row =
  | { key: string; shelf: string; books: Item[] }
  | { key: string; books: Item[] };

const SORT_KEY = 'library-sort';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'title', label: 'Judul A–Z' },
  { value: 'author', label: 'Penulis A–Z' },
  { value: 'category', label: 'Kategori' },
];

const withCovers = (books: Book[]): Item[] =>
  books.map((book) => {
    const file = coverFile(book);
    return { ...book, coverUri: file?.exists ? file.uri : null };
  });

// Pembanding dibuat sekali saja, karena localeCompare() membuatnya ulang tiap dipanggil
const collator = new Intl.Collator('id', { sensitivity: 'base', numeric: true });
const compare = (a: string, b: string) => collator.compare(a, b);

const byTitle = (a: Item, b: Item) => compare(a.title, b.title);

// Buku tanpa nama penulis ditaruh paling bawah
const byAuthor = (a: Item, b: Item) =>
  Number(!a.author) - Number(!b.author) ||
  compare(a.author ?? '', b.author ?? '') ||
  byTitle(a, b);

// Judul dan penulis: baris berisi 3 buku. Kategori: satu baris = satu rak
function toRows(books: Item[], sort: Sort, info: ReturnType<typeof readInfo>): Row[] {
  const sorted = [...books].sort(sort === 'author' ? byAuthor : byTitle);
  if (sort !== 'category') {
    const rows: Row[] = [];
    for (let start = 0; start < sorted.length; start += 3) {
      rows.push({ key: sorted[start].id, books: sorted.slice(start, start + 3) });
    }
    return rows;
  }

  // Satu buku boleh masuk beberapa kategori
  const groups = new Map<string, { name: string; books: Item[] }>();
  const others: Item[] = [];
  for (const book of sorted) {
    const { categories } = findInfo(book, info);
    if (categories.length === 0) others.push(book);
    for (const name of categories) {
      const key = name.toLowerCase();
      const group = groups.get(key) ?? { name, books: [] };
      if (!group.books.includes(book)) group.books.push(book);
      groups.set(key, group);
    }
  }
  const ordered = [...groups.values()].sort((a, b) => compare(a.name, b.name));
  if (others.length > 0) ordered.push({ name: 'Tanpa kategori', books: others });

  return ordered.map((group) => ({
    key: `rak-${group.name}`,
    shelf: group.name,
    books: group.books,
  }));
}

export default function Library() {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<Item[]>([]);
  const [info, setInfo] = useState(readInfo);
  const [sort, setSort] = useState<Sort>(
    () => (Storage.getItemSync(SORT_KEY) as Sort | null) ?? 'title'
  );
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const itemWidth = Math.floor((width - 16 * 2 - 12 * 2) / 3);

  const refresh = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      const latest = await syncCatalog();
      setItems(withCovers(latest));
      const [failed, infoFailed] = await Promise.all([
        downloadCovers(latest),
        syncInfo().then(
          () => {
            setInfo(readInfo());
            return false;
          },
          (error) => {
            console.warn('Info buku gagal diperbarui', error);
            return true;
          }
        ),
      ]);
      setItems(withCovers(latest));
      const problems = [
        failed ? `${failed} sampul gagal diunduh.` : '',
        infoFailed ? 'Kategori buku gagal diperbarui.' : '',
      ];
      setMessage(problems.filter(Boolean).join(' '));
    } catch (error) {
      console.warn('Katalog gagal diperbarui', error);
      setMessage('Gagal memperbarui. Data tersimpan tetap dipakai, periksa internet.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    readCatalog().then((saved) => {
      setItems(withCovers(saved));
      refresh();
    });
  }, [refresh]);

  // Info baru dibaca ulang kalau memang berubah. Kalau sama, daftar tidak digambar ulang
  const infoRaw = useRef(Storage.getItemSync('book-info'));
  useFocusEffect(
    useCallback(() => {
      const raw = Storage.getItemSync('book-info');
      if (raw === infoRaw.current) return;
      infoRaw.current = raw;
      setInfo(readInfo());
    }, [])
  );

  const openBook = (id: string) =>
    router.push({ pathname: '/book/[id]', params: { id } });

  const chooseSort = (value: Sort) => {
    Storage.setItemSync(SORT_KEY, value);
    setSort(value);
  };

  const keyword = query.trim().toLowerCase();
  const shown = items.filter(
    (item) =>
      item.title.toLowerCase().includes(keyword) ||
      (item.author ?? '').toLowerCase().includes(keyword)
  );
  const rows = toRows(shown, sort, info);

  return (
    <View style={styles.page}>
      <View style={styles.top}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari judul atau penulis"
          placeholderTextColor={colors.textSoft}
          style={[
            styles.search,
            {
              color: colors.text,
              backgroundColor: colors.search,
              borderColor: colors.search,
            },
          ]}
        />
        <View style={styles.sorts}>
          <SymbolView
            name={{ ios: 'arrow.up.arrow.down', android: 'sort', web: 'sort' }}
            size={20}
            tintColor={colors.textSoft}
          />
          {SORTS.map((option) => {
            const active = option.value === sort;
            return (
              <Pressable
                key={option.value}
                onPress={() => chooseSort(option.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.indicator : 'transparent',
                    borderColor: active ? colors.indicator : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.onIndicator : colors.textSoft },
                  ]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: colors.textSoft }}>{shown.length} buku</Text>
        {message ? (
          <Text style={{ color: colors.danger }}>{message}</Text>
        ) : null}
      </View>

      <FlatList
        // Ganti urutan = daftar kembali ke paling atas
        key={sort}
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={sort === 'category' ? styles.shelves : styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refresh} />
        }
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={[styles.empty, { color: colors.textSoft }]}>
              Buku tidak ditemukan
            </Text>
          )
        }
        renderItem={({ item: row, index }) =>
          'shelf' in row ? (
            <Shelf
              name={row.shelf}
              books={row.books}
              offset={index * 2}
              onPress={openBook}
            />
          ) : (
            <View style={styles.row}>
              {row.books.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => openBook(item.id)}
                  style={{ width: itemWidth, gap: 4 }}>
                  <View
                    style={[
                      styles.cover,
                      { height: itemWidth * 1.5, backgroundColor: colors.card },
                    ]}>
                    {item.coverUri ? (
                      <Image
                        source={item.coverUri}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                      />
                    ) : (
                      <Text
                        numberOfLines={5}
                        style={[styles.placeholder, { color: colors.primary }]}>
                        {item.title}
                      </Text>
                    )}
                  </View>
                  <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.textSoft, fontSize: 11 }}>
                    {item.author}
                  </Text>
                </Pressable>
              ))}
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  top: { padding: 16, paddingBottom: 0, gap: 8 },
  search: { borderWidth: 1, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 14 },
  sorts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 12, fontWeight: '600' },
  list: { padding: 16, gap: 16 },
  shelves: { paddingTop: 8, paddingBottom: 24, gap: 24 },
  row: { flexDirection: 'row', gap: 12 },
  cover: { borderRadius: 10, overflow: 'hidden', justifyContent: 'center' },
  placeholder: { padding: 8, textAlign: 'center', fontWeight: '700' },
  title: { fontSize: 12, fontWeight: '600' },
  empty: { textAlign: 'center', marginTop: 40 },
});
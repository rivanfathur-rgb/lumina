import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { showDialog } from '../dialog';
import { pdfFile } from '../downloads';
import { readCatalog } from '../drive';
import {
  getAllHighlights,
  Highlight,
  HIGHLIGHT_COLORS,
  HighlightColor,
  removeHighlight,
  setHighlightColor,
} from '../highlights';
import { useTheme } from '../theme';

const COLOR_NAMES = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[];

export default function Highlights() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState(() => getAllHighlights());
  const [titles, setTitles] = useState<Record<string, string>>({});
  // Kartu yang sedang memilih warna baru
  const [editing, setEditing] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      setItems(getAllHighlights());
      readCatalog().then((books) =>
        setTitles(Object.fromEntries(books.map((book) => [book.id, book.title])))
      );
    }, [])
  );

  const open = (item: Highlight) => {
    if (!pdfFile(item.bookId).exists) {
      showDialog('Buku belum diunduh', 'Unduh dulu untuk membuka halamannya.', [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Buka detail',
          onPress: () =>
            router.push({ pathname: '/book/[id]', params: { id: item.bookId } }),
        },
      ]);
      return;
    }
    router.push({
      pathname: '/reader/[id]',
      params: {
        id: item.bookId,
        halaman: String(item.page),
        awal: String(item.start),
        akhir: String(item.end),
      },
    });
  };

  const changeColor = (id: number, color: HighlightColor) => {
    setHighlightColor(id, color);
    setItems(getAllHighlights());
    setEditing(null);
  };

  const confirmRemove = (item: Highlight) => {
    const preview = item.text.length > 80 ? `${item.text.slice(0, 80)}...` : item.text;
    showDialog('Hapus highlight?', preview, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          removeHighlight(item.id);
          setItems(getAllHighlights());
        },
      },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Highlight' }} />
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <SymbolView
              name={{ ios: 'highlighter', android: 'border_color', web: 'border_color' }}
              size={48}
              tintColor={colors.outline}
            />
            <Text style={[styles.emptyText, { color: colors.textSoft }]}>
              Belum ada highlight. Tahan jari di teks saat membaca untuk menandai.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item)}
            style={[styles.card, { backgroundColor: colors.card }]}>
            <View style={[styles.strip, { backgroundColor: HIGHLIGHT_COLORS[item.color] }]} />
            <View style={styles.body}>
              <Text numberOfLines={6} style={[styles.quote, { color: colors.text }]}>
                {item.text}
              </Text>
              <View style={styles.footer}>
                <Text numberOfLines={2} style={[styles.source, { color: colors.textSoft }]}>
                  {titles[item.bookId] ?? 'Buku'} · Halaman {item.page}
                </Text>
                <Pressable
                  onPress={() => setEditing(editing === item.id ? null : item.id)}
                  accessibilityLabel="Ganti warna"
                  hitSlop={8}>
                  <SymbolView
                    name={{ ios: 'paintpalette', android: 'palette', web: 'palette' }}
                    size={22}
                    tintColor={colors.textSoft}
                  />
                </Pressable>
                <Pressable
                  onPress={() => confirmRemove(item)}
                  accessibilityLabel="Hapus highlight"
                  hitSlop={8}>
                  <SymbolView
                    name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                    size={22}
                    tintColor={colors.textSoft}
                  />
                </Pressable>
              </View>
              {editing === item.id ? (
                <View style={styles.palette}>
                  {COLOR_NAMES.map((color) => (
                    <Pressable
                      key={color}
                      onPress={() => changeColor(item.id, color)}
                      accessibilityLabel={color}
                      style={[
                        styles.dot,
                        {
                          backgroundColor: HIGHLIGHT_COLORS[color],
                          borderColor: color === item.color ? colors.primary : colors.border,
                          borderWidth: color === item.color ? 3 : 1,
                        },
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          </Pressable>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 80, paddingHorizontal: 24 },
  emptyText: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
  card: { flexDirection: 'row', borderRadius: 20, overflow: 'hidden' },
  strip: { width: 8 },
  body: { flex: 1, padding: 14, gap: 10 },
  quote: { fontSize: 15, lineHeight: 22 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  source: { flex: 1, fontSize: 12 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  dot: { width: 32, height: 32, borderRadius: 16 },
});
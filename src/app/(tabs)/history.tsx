import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { showDialog } from '../../dialog';
import { readCatalog } from '../../drive';
import { getAllHighlights } from '../../highlights';
import { getHistory, removeHistory, setRating } from '../../progress';
import { Stars } from '../../stars';
import { useTheme } from '../../theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// '2026-11-28' menjadi '28 Nov 2026'
function formatDate(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export default function History() {
  const { colors } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState(() => getHistory());
  const [marked, setMarked] = useState(() => getAllHighlights().length);
  const [titles, setTitles] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      setItems(getHistory());
      setMarked(getAllHighlights().length);
      readCatalog().then((books) =>
        setTitles(Object.fromEntries(books.map((book) => [book.id, book.title])))
      );
    }, [])
  );

  const confirmRemove = (id: number, title: string) => {
    showDialog('Hapus dari Riwayat?', `${title}\nStatistik bacaan tidak berubah.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          removeHistory(id);
          setItems(getHistory());
        },
      },
    ]);
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <Pressable
          onPress={() => router.push('/highlights')}
          style={[styles.item, { backgroundColor: colors.indicator }]}>
          <SymbolView
            name={{ ios: 'highlighter', android: 'border_color', web: 'border_color' }}
            size={26}
            tintColor={colors.onIndicator}
          />
          <View style={styles.info}>
            <Text style={[styles.title, { color: colors.onIndicator }]}>Highlight</Text>
            <Text style={{ color: colors.onIndicator }}>{marked} teks ditandai</Text>
          </View>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            size={26}
            tintColor={colors.onIndicator}
          />
        </Pressable>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <SymbolView
            name={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }}
            size={48}
            tintColor={colors.outline}
          />
          <Text style={[styles.emptyText, { color: colors.textSoft }]}>
            Belum ada buku yang tamat.
          </Text>
        </View>
      }
      renderItem={({ item }) => {
        const title = titles[item.bookId] ?? 'Buku';
        return (
          <View style={[styles.item, { backgroundColor: colors.card }]}>
            <SymbolView
              name={{
                ios: 'checkmark.circle.fill',
                android: 'check_circle',
                web: 'check_circle',
              }}
              size={26}
              tintColor={colors.primary}
            />
            <View style={styles.info}>
              <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
                {title}
              </Text>
              <Text style={{ color: colors.textSoft }}>
                Tamat {formatDate(item.date)}
              </Text>
              <Stars
                value={item.stars ?? 0}
                size={26}
                onChange={(stars) => {
                  setRating(item.id, stars);
                  setItems(getHistory());
                }}
              />
            </View>
            <Pressable onPress={() => confirmRemove(item.id, title)} hitSlop={12}>
              <SymbolView
                name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                size={24}
                tintColor={colors.textSoft}
              />
            </Pressable>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 80 },
  emptyText: { fontSize: 15 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
  },
  info: { flex: 1, gap: 4 },
  title: { fontSize: 16, fontWeight: '600' },
});
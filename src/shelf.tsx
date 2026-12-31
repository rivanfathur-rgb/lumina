import { Image } from 'expo-image';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from './theme';

export type ShelfBook = { id: string; title: string; coverUri: string | null };

// Tinggi dan kemiringan dibuat bergantian supaya rak terlihat alami
const SHAPES = [
  { height: 1, tilt: 0 },
  { height: 0.86, tilt: -1 },
  { height: 1.08, tilt: 0 },
  { height: 0.92, tilt: -3 },
  { height: 1, tilt: 2.5 },
];

const WOOD = {
  light: {
    top: '#E3C186',
    shine: '#F3DCAE',
    front: '#C99C5C',
    edge: '#8A6433',
    shadow: 'rgba(60, 40, 10, 0.28)',
    wall: 'rgba(20, 20, 40, 0.06)',
    plate: '#FBF1DC',
    plateText: '#4A3214',
  },
  dark: {
    top: '#80623C',
    shine: '#9A794C',
    front: '#65492A',
    edge: '#3A2812',
    shadow: 'rgba(0, 0, 0, 0.6)',
    wall: 'rgba(255, 255, 255, 0.04)',
    plate: '#2E2112',
    plateText: '#F1DDBB',
  },
};

type Props = {
  name: string;
  books: ShelfBook[];
  // Supaya pola miring tiap rak tidak sama
  offset: number;
  onPress: (id: string) => void;
};

export function Shelf({ name, books, offset, onPress }: Props) {
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const wood = scheme === 'dark' ? WOOD.dark : WOOD.light;
  const bookWidth = Math.round(width * 0.18);
  const bookHeight = Math.round(bookWidth * 1.5);

  return (
    <View>
      <View
        style={[styles.wall, styles.wallLeft, { height: bookHeight, backgroundColor: wood.wall }]}
      />
      <View
        style={[styles.wall, styles.wallRight, { height: bookHeight, backgroundColor: wood.wall }]}
      />

      {/* Digeser bebas mengikuti jari, tanpa loncat per buku */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.books}>
        {books.map((book, index) => {
          const shape = SHAPES[(index + offset) % SHAPES.length];
          return (
            <Pressable
              key={book.id}
              onPress={() => onPress(book.id)}
              accessibilityRole="button"
              accessibilityLabel={book.title}
              style={({ pressed }) => [
                styles.book,
                {
                  width: bookWidth,
                  height: Math.round(bookHeight * shape.height),
                  opacity: pressed ? 0.8 : 1,
                  transform: [{ rotate: `${shape.tilt}deg` }],
                },
              ]}>
              <View style={styles.spine} />
              <View style={[styles.cover, { backgroundColor: colors.card }]}>
                {book.coverUri ? (
                  <Image
                    source={book.coverUri}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : (
                  <Text numberOfLines={5} style={[styles.placeholder, { color: colors.primary }]}>
                    {book.title}
                  </Text>
                )}
                <View style={styles.crease} />
              </View>
              <View style={styles.pages} />
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.plank, { boxShadow: `0px 7px 10px ${wood.shadow}` }]}>
        <View style={[styles.top, { backgroundColor: wood.top }]} />
        <View style={[styles.shine, { backgroundColor: wood.shine }]} />
        <View style={[styles.front, { backgroundColor: wood.front }]}>
          <View style={[styles.plate, { backgroundColor: wood.plate }]}>
            <Text numberOfLines={1} style={[styles.plateText, { color: wood.plateText }]}>
              {name}
            </Text>
          </View>
        </View>
        <View style={[styles.edge, { backgroundColor: wood.edge }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { position: 'absolute', bottom: 34, width: '13%' },
  wallLeft: { left: 0 },
  wallRight: { right: 0 },
  // Kaki buku sedikit menimpa permukaan papan
  scroll: { zIndex: 1, marginBottom: -5 },
  books: { paddingHorizontal: 22, paddingTop: 12, gap: 16, alignItems: 'flex-end' },
  book: {
    flexDirection: 'row',
    borderRadius: 4,
    transformOrigin: 'bottom',
    boxShadow: '3px 1px 7px rgba(0, 0, 0, 0.35)',
  },
  spine: { width: '12%', backgroundColor: '#1B1611', borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  cover: { flex: 1, overflow: 'hidden', justifyContent: 'center' },
  placeholder: { padding: 4, textAlign: 'center', fontSize: 9, fontWeight: '700' },
  crease: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '22%', backgroundColor: 'rgba(0, 0, 0, 0.18)' },
  pages: { width: 3, backgroundColor: '#E6DDCB', borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  plank: { borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
  top: { height: 10 },
  shine: { height: 2 },
  front: { height: 22, justifyContent: 'center', alignItems: 'flex-start', paddingHorizontal: 16 },
  plate: { maxWidth: '80%', height: 18, justifyContent: 'center', borderRadius: 4, paddingHorizontal: 10 },
  plateText: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
  edge: { height: 5, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
});
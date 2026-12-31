import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView, SymbolViewProps } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Activity } from '../../activity';
import { Banner } from '../../banner';
import { StreakCard } from '../../streak';
import { pdfFile } from '../../downloads';
import { readCatalog } from '../../drive';
import {
  dateKey,
  getDailyPages,
  getReading,
  getRecord,
  getStreak,
  getToday,
  getTodayDetail,
} from '../../progress';
import { useTheme } from '../../theme';

type IconName = SymbolViewProps['name'];

const icons = {
  streak: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  record: { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' },
  today: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
  open: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  close: { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' },
  target: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  next: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
} satisfies Record<string, IconName>;

function loadData() {
  return {
    today: getToday(),
    streak: getStreak(),
    record: getRecord(),
    detail: getTodayDetail(),
    reading: getReading().slice(0, 3),
    days: getDailyPages(),
    todayKey: dateKey(),
  };
}

export default function Home() {
  const router = useRouter();
  const { colors } = useTheme();
  const [data, setData] = useState(loadData);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        setData(loadData());
        readCatalog().then((books) =>
          setTitles(Object.fromEntries(books.map((book) => [book.id, book.title])))
        );
      };
      refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => subscription.remove();
    }, [])
  );

  const { today, streak, record, detail, reading, days, todayKey } = data;

  const openBook = (id: string) => {
    if (pdfFile(id).exists) {
      router.push({ pathname: '/reader/[id]', params: { id, resume: '1' } });
    } else {
      router.push({ pathname: '/book/[id]', params: { id } });
    }
  };

  const bar = (ratio: number) => (
    <View style={[styles.track, { backgroundColor: colors.border }]}>
      <View
        style={[
          styles.fill,
          { backgroundColor: colors.primary, width: `${Math.min(1, ratio) * 100}%` },
        ]}
      />
    </View>
  );

  const stat = (icon: IconName, tint: string, value: number, label: string) => (
    <View style={[styles.stat, { backgroundColor: colors.card }]}>
      <SymbolView name={icon} size={28} tintColor={tint} />
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSoft }]}>{label}</Text>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Banner met={today.met} left={today.left} />

      <View style={styles.stats}>
        <StreakCard streak={streak} met={today.met} />
        {stat(icons.record, colors.primary, record, 'Rekor')}
        {stat(icons.today, colors.primary, today.pages, 'Hari ini')}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <Pressable onPress={() => setExpanded(!expanded)} style={styles.targetHeader}>
          <View style={styles.row}>
            <Text style={[styles.heading, { color: colors.text }]}>Target harian</Text>
            <SymbolView
              name={expanded ? icons.close : icons.open}
              size={24}
              tintColor={colors.textSoft}
            />
          </View>
          <Text style={{ color: colors.textSoft }}>
            {today.pages} / {today.target} halaman
          </Text>
          {bar(today.pages / today.target)}
        </Pressable>

        {expanded && (
          <View style={[styles.detail, { borderColor: colors.border }]}>
            {detail.length === 0 ? (
              <Text style={{ color: colors.textSoft }}>
                Belum ada halaman yang dihitung hari ini.
              </Text>
            ) : (
              detail.map((item) => (
                <View key={item.bookId} style={styles.row}>
                  <Text numberOfLines={1} style={[styles.flex, { color: colors.text }]}>
                    {titles[item.bookId] ?? 'Buku'}
                  </Text>
                  <Text style={{ color: colors.textSoft }}>
                    {item.fromPage === item.toPage
                      ? item.toPage
                      : `${item.fromPage}–${item.toPage}`}
                  </Text>
                </View>
              ))
            )}
            <Pressable
              onPress={() => router.navigate('/settings')}
              style={[styles.button, { borderColor: colors.outline }]}>
              <SymbolView name={icons.target} size={20} tintColor={colors.primary} />
              <Text style={[styles.buttonText, { color: colors.primary }]}>
                Atur target
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      <Activity days={days} todayKey={todayKey} />

      <Text style={[styles.heading, { color: colors.text }]}>Lanjut baca</Text>
      {reading.length === 0 ? (
        <Pressable
          onPress={() => router.navigate('/library')}
          style={[styles.card, styles.row, { backgroundColor: colors.card }]}>
          <Text style={[styles.flex, { color: colors.textSoft }]}>
            Belum ada buku yang sedang dibaca. Pilih dari Perpustakaan.
          </Text>
          <SymbolView name={icons.next} size={24} tintColor={colors.textSoft} />
        </Pressable>
      ) : (
        reading.map((item) => (
          <Pressable
            key={item.bookId}
            onPress={() => openBook(item.bookId)}
            style={[styles.card, { backgroundColor: colors.card }]}>
            <Text numberOfLines={1} style={[styles.bookTitle, { color: colors.text }]}>
              {titles[item.bookId] ?? 'Buku'}
            </Text>
            <Text style={{ color: colors.textSoft }}>
              Halaman {item.page} / {item.total}
            </Text>
            {bar(item.page / item.total)}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 14, borderRadius: 20 },
  statValue: { fontSize: 24, fontWeight: '700' },
  statLabel: { fontSize: 12, textAlign: 'center' },
  card: { borderRadius: 20, padding: 18, gap: 8 },
  targetHeader: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  heading: { fontSize: 17, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  detail: { borderTopWidth: 1, paddingTop: 12, marginTop: 4, gap: 10 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 24,
  },
  buttonText: { fontWeight: '700' },
  bookTitle: { fontSize: 16, fontWeight: '600' },
});
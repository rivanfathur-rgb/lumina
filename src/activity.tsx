import { SymbolView } from 'expo-symbols';
import { ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { dateKey } from './progress';
import { useTheme } from './theme';

type Day = { date: string; pages: number; target: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const GAP = 3;
const WEEKS_SHOWN = 18; // kira-kira 4 bulan
const CHART_DAYS = 30;
const BAR_HEIGHT = 100;
// Kosong, di bawah 50%, di bawah target, tercapai, 150% ke atas
const LEVELS = [0.45, 0.35, 0.55, 0.78, 1];

function parseDate(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

function getLevel(day?: Day) {
  if (!day || day.pages <= 0) return 0;
  const ratio = day.pages / day.target;
  if (ratio < 0.5) return 1;
  if (ratio < 1) return 2;
  return ratio < 1.5 ? 3 : 4;
}

// Kolom = minggu (Minggu sampai Sabtu), dari data pertama sampai hari ini
function buildWeeks(days: Day[], todayKey: string) {
  const today = parseDate(todayKey);
  const lastStart = addDays(today, -today.getDay());
  let start = addDays(lastStart, -7 * (WEEKS_SHOWN - 1));
  if (days.length > 0) {
    const first = parseDate(days[0].date);
    const firstStart = addDays(first, -first.getDay());
    if (firstStart < start) start = firstStart;
  }
  const weeks: Date[][] = [];
  for (let sunday = start; sunday <= lastStart; sunday = addDays(sunday, 7)) {
    weeks.push([0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(sunday, offset)));
  }
  return weeks;
}

export function Activity({ days, todayKey }: { days: Day[]; todayKey: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const calendar = useRef<ComponentRef<typeof ScrollView>>(null);
  const chart = useRef<ComponentRef<typeof ScrollView>>(null);

  const byDate = new Map(days.map((day) => [day.date, day]));
  const weeks = buildWeeks(days, todayKey);
  const cell = Math.max(0, (width - GAP * (WEEKS_SHOWN - 1)) / WEEKS_SHOWN);
  const recent = Array.from({ length: CHART_DAYS }, (_, index) => {
    const date = addDays(parseDate(todayKey), index - CHART_DAYS + 1);
    return { date, key: dateKey(date), day: byDate.get(dateKey(date)) };
  });
  const highest = Math.max(1, ...recent.map((item) => item.day?.pages ?? 0));

  const square = (level: number, size: number) => ({
    width: size,
    height: size,
    borderRadius: 3,
    backgroundColor: level === 0 ? colors.border : colors.primary,
    opacity: LEVELS[level],
  });

  // Nama bulan di atas minggu yang memuat tanggal 1
  const monthLabel = (week: Date[]) => {
    const first = week.find((date) => date.getDate() === 1);
    if (!first) return null;
    return first.getMonth() === 0 ? String(first.getFullYear()) : MONTHS[first.getMonth()];
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Text style={[styles.heading, { color: colors.text }]}>Aktivitas baca</Text>

      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView
            ref={calendar}
            horizontal
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => calendar.current?.scrollToEnd({ animated: false })}
            contentContainerStyle={styles.weeks}>
            {weeks.map((week) => (
              <View key={dateKey(week[0])} style={[styles.week, { width: cell }]}>
                <View style={styles.month}>
                  <Text
                    numberOfLines={1}
                    style={[styles.monthText, { color: colors.textSoft }]}>
                    {monthLabel(week)}
                  </Text>
                </View>
                {week.map((date) => {
                  const key = dateKey(date);
                  if (key > todayKey) {
                    return <View key={key} style={{ width: cell, height: cell }} />;
                  }
                  return (
                    <View key={key} style={{ width: cell, height: cell }}>
                      <View style={square(getLevel(byDate.get(key)), cell)} />
                      {key === todayKey && (
                        <View style={[styles.todayRing, { borderColor: colors.text }]} />
                      )}
                    </View>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={styles.legend}>
        <Text style={[styles.small, { color: colors.textSoft }]}>Sedikit</Text>
        {LEVELS.map((_, level) => (
          <View key={level} style={square(level, 11)} />
        ))}
        <Text style={[styles.small, { color: colors.textSoft }]}>Banyak</Text>
      </View>

      <Pressable
        onPress={() => setExpanded(!expanded)}
        style={[styles.toggle, { borderColor: colors.border }]}>
        <Text style={[styles.toggleText, { color: colors.primary }]}>Grafik 30 hari</Text>
        <SymbolView
          name={
            expanded
              ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
              : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
          }
          size={24}
          tintColor={colors.primary}
        />
      </Pressable>

      {expanded && (
        <ScrollView
          ref={chart}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => chart.current?.scrollToEnd({ animated: false })}>
          {recent.map(({ date, key, day }) => {
            const pages = day?.pages ?? 0;
            const met = !!day && pages >= day.target;
            return (
              <View key={key} style={styles.column}>
                <View style={styles.barArea}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: pages ? Math.max(4, (pages / highest) * BAR_HEIGHT) : 2,
                        backgroundColor: pages ? colors.primary : colors.border,
                        opacity: pages && !met ? 0.45 : 1,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.pages, { color: colors.text }]}>{pages}</Text>
                <Text style={[styles.small, { color: colors.textSoft }]}>
                  {date.getDate()}/{date.getMonth() + 1}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, gap: 12 },
  heading: { fontSize: 17, fontWeight: '700' },
  weeks: { gap: GAP },
  week: { gap: GAP },
  month: { height: 15 },
  monthText: { position: 'absolute', left: 0, width: 36, fontSize: 10 },
  todayRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1.5,
    borderRadius: 3,
  },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  small: { fontSize: 10 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
  },
  toggleText: { fontWeight: '700' },
  column: { width: 36, alignItems: 'center', gap: 2 },
  barArea: { height: BAR_HEIGHT, justifyContent: 'flex-end' },
  bar: { width: 18, borderRadius: 4 },
  pages: { fontSize: 12, fontWeight: '700' },
});
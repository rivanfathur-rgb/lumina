import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, Text, View } from 'react-native';
import { nextQuote, Quote, syncQuotes } from './quotes';
import { useTheme } from './theme';

const INTERVAL = 5500;
const SLIDE_TIME = 500;

// null = slide status target
type Slides = {
  current: Quote | null;
  previous: Quote | null;
  progress: Animated.Value;
  turn: number;
};

export function Banner({ met, left }: { met: boolean; left: number }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [slides, setSlides] = useState<Slides>(() => ({
    current: null,
    previous: null,
    progress: new Animated.Value(1),
    turn: 0,
  }));
  const showingQuote = useRef(false);

  // Ambil kutipan terbaru saat aplikasi dibuka
  useEffect(() => {
    const sync = () => {
      syncQuotes().catch((error) =>
        console.warn('Kutipan gagal diperbarui:', error.message)
      );
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, []);


   // Bergantian status dan kutipan. Waktu tetap dihitung saat Beranda ditinggalkan
  const lastChange = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const advance = () => {
        lastChange.current = Date.now();
        const next = showingQuote.current ? null : nextQuote();
        // Belum ada kutipan: tetap di status
        if (!next && !showingQuote.current) return;
        showingQuote.current = next !== null;
        setSlides((old) => ({
          current: next,
          previous: old.current,
          progress: new Animated.Value(0),
          turn: old.turn + 1,
        }));
      };
      // Kembali setelah lebih dari 5.5 detik: langsung ganti, tidak menunggu lagi
      if (!lastChange.current) lastChange.current = Date.now();
      else if (Date.now() - lastChange.current >= INTERVAL) advance();
      const timer = setInterval(advance, INTERVAL);
      return () => clearInterval(timer);
    }, [])
  );

  useEffect(() => {
    Animated.timing(slides.progress, {
      toValue: 1,
      duration: SLIDE_TIME,
      useNativeDriver: true,
    }).start();
  }, [slides.progress]);

  const renderSlide = (quote: Quote | null, key: string, from: number, to: number) => {
    const background = quote
      ? colors.indicator
      : met
        ? colors.primary
        : colors.accent;
    const color = quote ? colors.onIndicator : met ? colors.onPrimary : colors.onAccent;
    const translateX = slides.progress.interpolate({
      inputRange: [0, 1],
      outputRange: [from, to],
    });
    return (
      <Animated.View
        key={key}
        style={[styles.slide, { backgroundColor: background, transform: [{ translateX }] }]}>
        {quote ? (
          <>
            <Text numberOfLines={4} style={[styles.quote, { color }]}>
              “{quote.text}”
            </Text>
            <Text numberOfLines={1} style={[styles.source, { color }]}>
              {[quote.name, quote.book].filter(Boolean).join(' · ')}
            </Text>
          </>
        ) : (
          <View style={styles.status}>
            <SymbolView
              name={
                met
                  ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }
                  : { ios: 'clock', android: 'schedule', web: 'schedule' }
              }
              size={26}
              tintColor={color}
            />
            <Text style={[styles.statusText, { color }]}>
              {met
                ? 'Target hari ini sudah tercapai'
                : `Sisa ${left} halaman lagi hari ini`}
            </Text>
          </View>
        )}
      </Animated.View>
    );
  };

  return (
    <View
      style={styles.container}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {slides.turn > 0 &&
        renderSlide(slides.previous, `old-${slides.turn}`, 0, -width)}
      {renderSlide(slides.current, `new-${slides.turn}`, slides.turn > 0 ? width : 0, 0)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 96, borderRadius: 20, overflow: 'hidden' },
  slide: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
    paddingHorizontal: 16,
    justifyContent: 'center',
    gap: 4,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusText: { flex: 1, fontSize: 16, fontWeight: '700' },
  quote: { fontSize: 12, lineHeight: 16, fontStyle: 'italic' },
  source: { fontSize: 11, textAlign: 'right', opacity: 0.75 },
});
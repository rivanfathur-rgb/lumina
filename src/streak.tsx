import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';

// Mulai angka ini kartunya diberi bingkai menyala
const GLOW_FROM = 90;

// Warna api naik mengikuti panjang streak
function flameColor(streak: number) {
  if (streak <= 3) return '#F5B400'; // kuning
  if (streak <= 10) return '#FF8A00'; // oren
  if (streak <= 20) return '#FF5314'; // oren kemerahan
  if (streak <= 30) return '#E3242B'; // merah
  if (streak <= 59) return '#2F7BFF'; // biru
  return '#8B3DFF'; // ungu
}

// "phase" = terang redup tiap percikan, supaya berkelip bergantian
const sparkles = [
  { top: -7, left: 27, size: 17, phase: [1, 0.25, 0.55] },
  { top: 13, left: -17, size: 14, phase: [0.25, 1, 0.25] },
  { top: -10, left: -9, size: 11, phase: [0.65, 0.25, 1] },
];

export function StreakCard({ streak, met }: { streak: number; met: boolean }) {
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));
  // Api hanya menyala kalau target hari ini sudah tercapai
  const lit = met && streak > 0;
  const color = lit ? flameColor(streak) : colors.outline;

  useEffect(() => {
    if (!lit) return;
    const step = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: 900,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [lit, pulse]);

  const range = (from: number, to: number) =>
    pulse.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      {lit && streak >= GLOW_FROM && (
        <Animated.View
          style={[
            styles.border,
            {
              borderColor: color,
              boxShadow: `0px 0px 14px 3px ${color}`,
              opacity: range(0.35, 1),
            },
          ]}
        />
      )}
      <View style={styles.flame}>
        {lit && (
          <Animated.View
            style={[
              styles.glow,
              {
                backgroundColor: `${color}22`,
                boxShadow: `0px 0px 16px 9px ${color}55`,
                opacity: range(0.4, 1),
                transform: [{ scale: range(0.8, 1.15) }],
              },
            ]}
          />
        )}
        <Animated.View style={{ transform: [{ scale: lit ? range(0.96, 1.1) : 1 }] }}>
          <SymbolView
            name={{
              ios: 'flame.fill',
              android: 'local_fire_department',
              web: 'local_fire_department',
            }}
            size={28}
            tintColor={color}
          />
        </Animated.View>
        {lit &&
          sparkles.map((spark, index) => {
            const light = pulse.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: spark.phase,
            });
            return (
              <Animated.View
                key={index}
                style={[
                  styles.spark,
                  {
                    top: spark.top,
                    left: spark.left,
                    opacity: light,
                    transform: [{ scale: light }],
                  },
                ]}>
                <SymbolView
                  name={{ ios: 'sparkle', android: 'auto_awesome', web: 'auto_awesome' }}
                  size={spark.size}
                  tintColor={color}
                />
              </Animated.View>
            );
          })}
      </View>
      <Text style={[styles.value, { color: colors.text }]}>{streak}</Text>
      <Text style={[styles.label, { color: colors.textSoft }]}>Hari berturut</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 14, borderRadius: 20 },
  border: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
    borderWidth: 2,
  },
  flame: { width: 28, height: 28 },
  glow: {
    position: 'absolute',
    top: 5,
    left: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  spark: { position: 'absolute' },
  value: { fontSize: 24, fontWeight: '700' },
  label: { fontSize: 12, textAlign: 'center' },
});
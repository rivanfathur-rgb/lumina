import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';

type Props = {
  value: number;
  // Tanpa onChange, bintang hanya ditampilkan. Ketuk bintang yang sama = hapus rating
  onChange?: (stars: number) => void;
  size?: number;
};

const GOLD = '#F4B400';

export function Stars({ value, onChange, size = 28 }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityLabel={`Rating ${value} dari 5`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        const glyph = (
          <Text
            style={{
              fontSize: size,
              lineHeight: Math.round(size * 1.25),
              color: filled ? GOLD : colors.outline,
            }}>
            {filled ? '★' : '☆'}
          </Text>
        );
        return onChange ? (
          <Pressable
            key={star}
            hitSlop={6}
            accessibilityLabel={`${star} bintang`}
            onPress={() => onChange(star === value ? 0 : star)}>
            {glyph}
          </Pressable>
        ) : (
          <View key={star}>{glyph}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
});
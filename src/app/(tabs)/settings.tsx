import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { showDialog } from '../../dialog';
import { getTarget, setTarget } from '../../progress';
import { getReminder, Reminder, setReminder } from '../../reminder';
import { ThemeMode, useTheme } from '../../theme';

const options: { label: string; value: ThemeMode }[] = [
  { label: 'Terang', value: 'light' },
  { label: 'Gelap', value: 'dark' },
  { label: 'Ikut HP', value: 'system' },
];

const pad = (value: number) => String(value).padStart(2, '0');

export default function Settings() {
  const { colors, mode, setMode } = useTheme();
  const [input, setInput] = useState(() => String(getTarget()));
  const [invalid, setInvalid] = useState(false);
  const [reminder, setSavedReminder] = useState(() => getReminder());
  const [hour, setHour] = useState(() => pad(getReminder().hour));
  const [minute, setMinute] = useState(() => pad(getReminder().minute));
  const [timeInvalid, setTimeInvalid] = useState(false);

  // Angka yang belum disimpan dikembalikan saat halaman dibuka lagi
  useFocusEffect(
    useCallback(() => {
      setInput(String(getTarget()));
      setInvalid(false);
      setHour(pad(getReminder().hour));
      setMinute(pad(getReminder().minute));
      setTimeInvalid(false);
    }, [])
  );

  const saveTarget = () => {
    const value = /^\d+$/.test(input) ? Number(input) : NaN;
    if (!setTarget(value)) {
      setInvalid(true);
      return;
    }
    Keyboard.dismiss();
    setInput(String(value));
    showDialog('Target disimpan', `Target hari ini ${value} halaman.`);
  };

  const applyReminder = async (next: Reminder) => {
    if (!(await setReminder(next))) {
      showDialog(
        'Izin notifikasi ditolak',
        'Izinkan notifikasi untuk Lumina di pengaturan HP, lalu coba lagi.'
      );
      return false;
    }
    setSavedReminder(next);
    return true;
  };

  const saveTime = async () => {
    const h = /^\d{1,2}$/.test(hour) ? Number(hour) : NaN;
    const m = /^\d{1,2}$/.test(minute) ? Number(minute) : NaN;
    if (!(h <= 23 && m <= 59)) {
      setTimeInvalid(true);
      return;
    }
    Keyboard.dismiss();
    setHour(pad(h));
    setMinute(pad(m));
    if (await applyReminder({ enabled: true, hour: h, minute: m })) {
      showDialog(
        'Pengingat disimpan',
        `Setiap hari pukul ${pad(h)}.${pad(m)}, dilewati kalau target sudah tercapai.`
      );
    }
  };

  const timeInput = (value: string, onChange: (text: string) => void) => (
    <TextInput
      value={value}
      onChangeText={(text) => {
        onChange(text);
        setTimeInvalid(false);
      }}
      keyboardType="number-pad"
      maxLength={2}
      selectTextOnFocus
      style={[
        styles.input,
        styles.time,
        {
          color: colors.text,
          borderColor: timeInvalid ? colors.danger : colors.border,
        },
      ]}
    />
  );

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}>
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Target harian</Text>
        <Text style={{ color: colors.textSoft }}>
          Jumlah halaman per hari, gabungan semua buku. Berlaku mulai hari ini.
        </Text>
        <View style={styles.row}>
          <TextInput
            value={input}
            onChangeText={(text) => {
              setInput(text);
              setInvalid(false);
            }}
            keyboardType="number-pad"
            maxLength={4}
            selectTextOnFocus
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor: invalid ? colors.danger : colors.border,
              },
            ]}
          />
          <Pressable
            onPress={saveTarget}
            style={[styles.save, { backgroundColor: colors.primary }]}>
            <Text style={{ fontWeight: '700', color: colors.onPrimary }}>Simpan</Text>
          </Pressable>
        </View>
        {invalid && (
          <Text style={{ color: colors.danger }}>Isi angka 1 atau lebih</Text>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.switchRow}>
          <Text style={[styles.heading, { color: colors.text }]}>Pengingat harian</Text>
          <Switch
            value={reminder.enabled}
            onValueChange={(enabled) => {
              applyReminder({ ...reminder, enabled });
            }}
            trackColor={{ true: colors.primary }}
          />
        </View>
        <Text style={{ color: colors.textSoft }}>
          Sekali sehari, dilewati kalau target sudah tercapai.
        </Text>
        {reminder.enabled && (
          <View style={styles.row}>
            {timeInput(hour, setHour)}
            <Text style={[styles.colon, { color: colors.text }]}>:</Text>
            {timeInput(minute, setMinute)}
            <Pressable
              onPress={saveTime}
              style={[styles.save, { backgroundColor: colors.primary }]}>
              <Text style={{ fontWeight: '700', color: colors.onPrimary }}>Simpan</Text>
            </Pressable>
          </View>
        )}
        {reminder.enabled && timeInvalid && (
          <Text style={{ color: colors.danger }}>Jam 0–23, menit 0–59</Text>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Tema</Text>
        <View style={styles.row}>
          {options.map((option) => {
            const active = mode === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setMode(option.value)}
                style={[
                  styles.option,
                  {
                    borderColor: active ? colors.primary : colors.outline,
                    backgroundColor: active ? colors.primary : 'transparent',
                  },
                ]}>
                <Text
                  style={{
                    fontWeight: '600',
                    color: active ? colors.onPrimary : colors.text,
                  }}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  card: { borderRadius: 20, padding: 18, gap: 12 },
  heading: { fontSize: 17, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 20,
  },
  save: { justifyContent: 'center', paddingHorizontal: 24, borderRadius: 24 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: { textAlign: 'center' },
  colon: { alignSelf: 'center', fontSize: 22, fontWeight: '700' },
  option: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
  },
});
import { SymbolView } from 'expo-symbols';
import { Ref, useImperativeHandle, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SearchReport, SearchResult } from './pdf-view';
import { useTheme } from './theme';

export type SearchPanelHandle = {
  // Terima hasil pencarian yang datang bertahap dari pembaca
  receive: (report: SearchReport) => void;
};

type Props = {
  ref?: Ref<SearchPanelHandle>;
  visible: boolean;
  onSearch: (query: string) => void;
  onStop: () => void;
  onPick: (result: SearchResult) => void;
  onClose: () => void;
};

const keyOf = (result: SearchResult) => `${result.page}-${result.start}`;

function statusOf(report: SearchReport | null) {
  if (!report) return 'Ketik kata atau kalimat, lalu tekan tombol cari di keyboard.';
  if (report.query.length < 2) return 'Ketik minimal 2 huruf.';
  const count = report.results.length;
  if (!report.done) {
    const where = report.page ? ` halaman ${report.page} dari ${report.total}` : '';
    return `Mencari...${where}` + (count ? ` · ${count} hasil` : '');
  }
  if (!count) return 'Tidak ditemukan. Halaman hasil scan tidak bisa dicari.';
  // Pembaca berhenti di 300 hasil
  return count >= 300 ? '300 hasil pertama' : `${count} hasil`;
}

export function SearchPanel({ ref, visible, onSearch, onStop, onPick, onClose }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Isinya tetap tersimpan walau panel ditutup, selama buku masih terbuka
  const [input, setInput] = useState('');
  const [report, setReport] = useState<SearchReport | null>(null);
  const [picked, setPicked] = useState('');

  useImperativeHandle(ref, () => ({
    receive: (next) =>
      setReport((old) =>
        // Hasil dari kata kunci lama diabaikan
        !old || old.done || old.query !== next.query
          ? old
          : { ...next, results: [...old.results, ...next.results] }
      ),
  }));

  const submit = () => {
    const query = input.trim();
    if (!query || query === report?.query) return;
    setPicked('');
    setReport({ query, results: [], page: 0, total: 0, done: query.length < 2 });
    if (query.length < 2) onStop();
    else onSearch(query);
  };

  const clear = () => {
    onStop();
    setInput('');
    setReport(null);
    setPicked('');
  };

  const pick = (result: SearchResult) => {
    setPicked(keyOf(result));
    onPick(result);
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View
        style={[
          styles.screen,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} accessibilityLabel="Tutup" hitSlop={12}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              size={26}
              tintColor={colors.text}
            />
          </Pressable>
          <View style={[styles.box, { backgroundColor: colors.search }]}>
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={submit}
              returnKeyType="search"
              autoFocus={!report}
              autoCorrect={false}
              maxLength={100}
              placeholder="Cari teks di buku ini"
              placeholderTextColor={colors.textSoft}
              style={[styles.input, { color: colors.text }]}
            />
            {input ? (
              <Pressable onPress={clear} accessibilityLabel="Hapus" hitSlop={12}>
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  size={22}
                  tintColor={colors.textSoft}
                />
              </Pressable>
            ) : null}
          </View>
        </View>
        <Text style={[styles.status, { color: colors.textSoft }]}>{statusOf(report)}</Text>
        <FlatList
          data={report?.results ?? []}
          keyExtractor={keyOf}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => pick(item)}
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  // Hasil yang terakhir dibuka diberi bingkai
                  borderColor: keyOf(item) === picked ? colors.primary : colors.card,
                },
              ]}>
              <Text style={[styles.page, { color: colors.primary }]}>
                Halaman {item.page}
              </Text>
              <Text numberOfLines={3} style={[styles.snippet, { color: colors.text }]}>
                ...{item.before}
                <Text
                  style={[
                    styles.match,
                    { backgroundColor: colors.indicator, color: colors.onIndicator },
                  ]}>
                  {item.match}
                </Text>
                {item.after}...
              </Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 28,
    paddingHorizontal: 16,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 12 },
  status: { fontSize: 13, paddingHorizontal: 20, paddingBottom: 8 },
  list: { paddingHorizontal: 16, gap: 10 },
  card: { borderRadius: 16, borderWidth: 2, padding: 14, gap: 6 },
  page: { fontSize: 12, fontWeight: '700' },
  snippet: { fontSize: 15, lineHeight: 22 },
  match: { fontWeight: '700' },
});
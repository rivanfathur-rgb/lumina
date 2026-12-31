import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';

type Button = {
  text: string;
  style?: 'cancel' | 'destructive';
  onPress?: () => void;
};
type Dialog = {
  title: string;
  message?: string;
  buttons: Button[];
  progress?: number;
};

let show: ((dialog: Dialog) => void) | null = null;

export function showDialog(
  title: string,
  message?: string,
  buttons: Button[] = [{ text: 'Oke' }],
  progress?: number
) {
  show?.({ title, message, buttons, progress });
}

export function DialogHost() {
  const { colors } = useTheme();
  const [dialog, setDialog] = useState<Dialog | null>(null);

  useEffect(() => {
    show = setDialog;
    return () => {
      show = null;
    };
  }, []);

  const press = (button: Button) => {
    setDialog(null);
    button.onPress?.();
  };

  return (
    <Modal
      visible={dialog !== null}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => setDialog(null)}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}>
          <Text style={[styles.title, { color: colors.text }]}>{dialog?.title}</Text>
          {dialog?.message ? (
            <Text style={[styles.message, { color: colors.textSoft }]}>
              {dialog.message}
            </Text>
          ) : null}
          {dialog?.progress !== undefined && (
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View
                style={{
                  width: `${Math.min(1, dialog.progress) * 100}%`,
                  height: '100%',
                  backgroundColor: colors.primary,
                }}
              />
            </View>
          )}
          <View style={styles.row}>
            {dialog?.buttons.map((button) => {
              const cancel = button.style === 'cancel';
              const danger = button.style === 'destructive';
              return (
                <Pressable
                  key={button.text}
                  onPress={() => press(button)}
                  style={[
                    styles.button,
                    {
                      borderColor: cancel
                        ? colors.border
                        : danger
                          ? colors.danger
                          : colors.primary,
                      backgroundColor: cancel
                        ? 'transparent'
                        : danger
                          ? colors.danger
                          : colors.primary,
                    },
                  ]}>
                  <Text
                    style={{
                      fontWeight: '700',
                      color: cancel
                        ? colors.text
                        : danger
                          ? colors.card
                          : colors.onPrimary,
                    }}>
                    {button.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 32,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  card: { borderRadius: 24, borderWidth: 1, padding: 24, gap: 14 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
  button: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
});
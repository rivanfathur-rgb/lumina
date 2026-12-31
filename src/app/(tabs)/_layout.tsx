import { NativeTabs } from 'expo-router/native-tabs';
import { useTheme } from '../../theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <NativeTabs
      backgroundColor={colors.card}
      indicatorColor={colors.indicator}
      rippleColor={colors.indicator}
      iconColor={{ default: colors.textSoft, selected: colors.onIndicator }}
      labelStyle={{
        default: { color: colors.textSoft },
        selected: { color: colors.text },
      }}
      labelVisibilityMode="labeled">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon md="home" />
        <NativeTabs.Trigger.Label>Beranda</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon md="library_books" />
        <NativeTabs.Trigger.Label>Perpustakaan</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Icon md="history" />
        <NativeTabs.Trigger.Label>Riwayat</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon md="settings" />
        <NativeTabs.Trigger.Label>Pengaturan</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
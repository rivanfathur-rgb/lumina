import { createContext, ReactNode, useContext, useState } from 'react';
import { useColorScheme } from 'react-native';
import Storage from 'expo-sqlite/kv-store';

const palettes = {
  light: {
    background: '#F9F8FE',
    card: '#EEEDF3',
    search: '#E7E7F3',
    text: '#1A1B20',
    textSoft: '#45464F',
    primary: '#475C91',
    onPrimary: '#FFFFFF',
    indicator: '#DCE2FA',
    onIndicator: '#151B2C',
    accent: '#FCD7F9',
    onAccent: '#2A122B',
    outline: '#75767F',
    border: '#C5C6D0',
    danger: '#BA1A1A',
  },
  dark: {
    background: '#121318',
    card: '#1E1F24',
    search: '#222430',
    text: '#E2E3E8',
    textSoft: '#C5C6D0',
    primary: '#B0C6FF',
    onPrimary: '#152E60',
    indicator: '#3F4659',
    onIndicator: '#DCE2F9',
    accent: '#5A3D59',
    onAccent: '#FFD7F9',
    outline: '#8F9099',
    border: '#44464F',
    danger: '#FFB4AB',
  },
};

export type ThemeMode = 'light' | 'dark' | 'system';
type Scheme = keyof typeof palettes;
type Theme = {
  colors: (typeof palettes)['light'];
  scheme: Scheme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

const KEY = 'theme-mode';
const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(
    () => (Storage.getItemSync(KEY) as ThemeMode | null) ?? 'system'
  );
  const scheme: Scheme =
    mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

  const setMode = (next: ThemeMode) => {
    Storage.setItemSync(KEY, next);
    setModeState(next);
  };

  return (
    <ThemeContext.Provider
      value={{ colors: palettes[scheme], scheme, mode, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme harus di dalam ThemeProvider');
  return theme;
}
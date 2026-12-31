import { AppState } from 'react-native';
import { syncReminders } from './reminder';

// Jadwal diperbarui saat aplikasi dibuka dan saat ditinggalkan
AppState.addEventListener('change', (state) => {
  if (state === 'active' || state === 'background') syncReminders();
});

syncReminders();
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { dateKey, getToday } from './progress';

const STORAGE_KEY = 'reminder';
const CHANNEL = 'reminder';
const DAYS_AHEAD = 30;

export type Reminder = { enabled: boolean; hour: number; minute: number };

export function getReminder(): Reminder {
  const saved = Storage.getItemSync(STORAGE_KEY);
  return saved ? JSON.parse(saved) : { enabled: false, hour: 19, minute: 0 };
}

// Saat aplikasi sedang dibuka, pengingat tidak tampil kalau target sudah tercapai
Notifications.setNotificationHandler({
  handleNotification: async () => {
    const show = !getToday().met;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

async function schedule() {
  const { enabled, hour, minute } = getReminder();
  if (!enabled) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return;
  }
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;

  const today = getToday();
  const now = new Date();
  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      hour,
      minute
    );
    const identifier = `reminder-${dateKey(date)}`;
    // Target hari ini sudah tercapai: batalkan pengingat hari ini
    if (offset === 0 && today.met) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
      continue;
    }
    // Jam sudah lewat: jangan dibatalkan, bisa jadi Android belum menampilkannya
    if (date <= now) continue;
    // Identifier yang sama menimpa jadwal lama
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: 'Waktunya membaca',
        body:
          offset === 0
            ? `Sisa ${today.left} halaman lagi hari ini.`
            : `Target hari ini ${today.target} halaman.`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        channelId: CHANNEL,
      },
    });
  }
}

// Antrean supaya dua penjadwalan tidak saling menimpa
let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>) {
  queue = queue
    .then(task)
    .catch((error) => console.warn('Pengingat gagal dijadwalkan', error));
  return queue;
}

export function syncReminders() {
  return enqueue(schedule);
}

// false = izin notifikasi ditolak
export async function setReminder(reminder: Reminder) {
  if (reminder.enabled) {
    // Channel harus dibuat dulu supaya Android 13+ memunculkan permintaan izin
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Pengingat baca',
      importance: Notifications.AndroidImportance.HIGH,
    });
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) return false;
  }
  Storage.setItemSync(STORAGE_KEY, JSON.stringify(reminder));
  // Jam diubah: buang semua jadwal lama, lalu susun ulang
  await enqueue(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await schedule();
  });
  return true;
}
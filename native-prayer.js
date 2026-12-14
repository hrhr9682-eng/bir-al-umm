import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const prayerIds = [101, 102, 103, 104, 105];
const prayers = [
  ['Fajr', 'صلاة الفجر'],
  ['Dhuhr', 'صلاة الظهر'],
  ['Asr', 'صلاة العصر'],
  ['Maghrib', 'صلاة المغرب'],
  ['Isha', 'صلاة العشاء']
];

async function ensureChannel() {
  if (Capacitor.getPlatform() === 'android') {
    try {
      await LocalNotifications.createChannel({
        id: 'prayer-times',
        name: 'تنبيهات الصلاة',
        description: 'تنبيهات دخول وقت الصلاة',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true
      });
    } catch (_) {}
  }
}

async function requestPermission() {
  if (!Capacitor.isNativePlatform()) return 'web';
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== 'granted') {
    permission = await LocalNotifications.requestPermissions();
  }
  if (permission.display !== 'granted') {
    throw new Error('لم يتم السماح بإشعارات التطبيق من أندرويد.');
  }
  await ensureChannel();
  return 'granted';
}

async function cancelAll() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: prayerIds.map(id => ({ id }))
    });
  } catch (_) {}
}

async function scheduleToday(timings, prefs) {
  if (!Capacitor.isNativePlatform()) return { native: false, scheduled: 0 };
  if (!prefs || !prefs.enabled) {
    await cancelAll();
    return { native: true, scheduled: 0 };
  }
  await requestPermission();
  await cancelAll();
  const now = new Date();
  const notifications = [];
  prayers.forEach(([key, title], index) => {
    if (prefs[key] === false || !timings || !timings[key]) return;
    const match = String(timings[key]).match(/^(\\d{1,2}):(\\d{2})/);
    if (!match) return;
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(match[1]), Number(match[2]), 0, 0);
    if (at.getTime() <= now.getTime()) return;
    notifications.push({
      id: prayerIds[index],
      title: 'حان الآن وقت ' + title,
      body: 'تقبّل الله طاعتكم 🌙',
      schedule: { at, allowWhileIdle: true },
      channelId: 'prayer-times',
      smallIcon: 'ic_stat_icon_config_sample',
      extra: { prayer: key }
    });
  });
  if (notifications.length) await LocalNotifications.schedule({ notifications });
  return { native: true, scheduled: notifications.length };
}

window.NativePrayerNotifications = {
  isNative: () => Capacitor.isNativePlatform(),
  requestPermission,
  scheduleToday,
  cancelAll
};

import { Capacitor, registerPlugin } from '@capacitor/core';
const NativeCompassPlugin = registerPlugin('NativeCompass');
import { LocalNotifications } from '@capacitor/local-notifications';
import { Geolocation } from '@capacitor/geolocation';

const prayerIds = Array.from({ length: 35 }, (_, i) => 5000 + i);
const legacyPrayerIds = [101, 102, 103, 104, 105];
const prayers = [
  ['Fajr', 'صلاة الفجر'],
  ['Dhuhr', 'صلاة الظهر'],
  ['Asr', 'صلاة العصر'],
  ['Maghrib', 'صلاة المغرب'],
  ['Isha', 'صلاة العشاء']
];

const soundOptions = {
  default: { channel: 'prayer-default-v8', name: 'افتراضي', sound: 'prayer_tone' },
  bird: { channel: 'prayer-bird-v2', name: 'عصفور', sound: 'prayer_bird' },
  adhan: { channel: 'prayer-adhan-v4', name: 'أذان (اختبار العصفور)', sound: 'prayer_bird' },
  calm: { channel: 'prayer-calm-v2', name: 'نغمة هادئة', sound: 'prayer_calm' },
  silent: { channel: 'prayer-silent-v2', name: 'بدون صوت', sound: 'prayer_silent' }
};
function selectedSound(prefs) {
  return soundOptions[(prefs && prefs.soundChoice)] || soundOptions.default;
}
async function ensureChannel(choice = 'default') {
  if (Capacitor.getPlatform() !== 'android') return;
  const selected = soundOptions[choice] || soundOptions.default;
  // Android expects the raw resource name without the .wav extension.
  // Versioned channel IDs force Android to apply the corrected sound URI.
  const channel = {
    id: selected.channel,
    name: 'تنبيهات الصلاة - ' + selected.name,
    description: 'تنبيهات دخول وقت الصلاة',
    importance: 5,
    visibility: 1,
    vibration: true,
    lights: true,
    sound: selected.sound
  };
  await LocalNotifications.createChannel(channel);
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
  return 'granted';
}


async function getCurrentPosition() {
  if (!Capacitor.isNativePlatform()) {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('تحديد الموقع غير مدعوم.'));
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 300000 });
    });
  }
  let permission = await Geolocation.checkPermissions();
  if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
    permission = await Geolocation.requestPermissions();
  }
  if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
    throw new Error('لم يتم السماح للتطبيق بالوصول إلى الموقع من إعدادات أندرويد.');
  }
  return Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 300000 });
}

async function cancelAll() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [...prayerIds, ...legacyPrayerIds].map(id => ({ id }))
    });
  } catch (_) {}
}

async function scheduleDays(days, prefs) {
  if (!Capacitor.isNativePlatform()) return { native: false, scheduled: 0 };
  if (!prefs || !prefs.enabled) {
    await cancelAll();
    return { native: true, scheduled: 0 };
  }
  await requestPermission();
  await cancelAll();
  const selected = selectedSound(prefs);
  await ensureChannel(prefs.soundChoice);
  const notifications = [];
  const now = new Date();
  (Array.isArray(days) ? days.slice(0, 7) : []).forEach((day, dayIndex) => {
    if (!day || !day.date || !day.timings) return;
    const parts = String(day.date).split('-').map(Number);
    if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return;
    const [year, month, date] = parts;
    prayers.forEach(([key, title], prayerIndex) => {
      if (prefs[key] === false || !day.timings[key]) return;
      const match = String(day.timings[key]).match(/^(\d{1,2}):(\d{2})/);
      if (!match) return;
      const at = new Date(year, month - 1, date, Number(match[1]), Number(match[2]), 0, 0);
      if (at.getTime() <= now.getTime()) return;
      notifications.push({
        id: 5000 + dayIndex * 5 + prayerIndex,
        title: 'حان الآن وقت ' + title,
        body: 'تقبّل الله طاعتكم 🌙',
        schedule: { at, allowWhileIdle: true },
        channelId: selected.channel,
        extra: { prayer: key, date: day.date }
      });
    });
  });
  if (notifications.length) await LocalNotifications.schedule({ notifications });
  return { native: true, scheduled: notifications.length, days: Array.isArray(days) ? Math.min(days.length, 7) : 0 };
}

async function scheduleTest(choice = 'default') {
  await requestPermission();
  await ensureChannel(choice);
  const selected = soundOptions[choice] || soundOptions.default;
  const at = new Date(Date.now() + 3 * 1000);
  await LocalNotifications.schedule({ notifications: [{
    id: 5999,
    title: 'تنبيه تجريبي من برّ الوالدين',
    body: 'إذا سمعتِ هذه النغمة فتنبيهات التطبيق تعمل.',
    schedule: { at, allowWhileIdle: true },
    channelId: selected.channel
  }] });
  return true;
}

async function scheduleToday(timings, prefs) {
  const now = new Date();
  const date = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  return scheduleDays([{ date, timings }], prefs);
}

window.NativeCompass = {
  isNative: () => Capacitor.isNativePlatform(),
  start: () => NativeCompassPlugin.start(),
  stop: () => NativeCompassPlugin.stop(),
  addListener: callback => NativeCompassPlugin.addListener('heading', callback)
};

window.NativePrayerNotifications = {
  isNative: () => Capacitor.isNativePlatform(),
  requestPermission,
  getCurrentPosition,
  scheduleToday,
  scheduleDays,
  scheduleTest,
  cancelAll
};

import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { saveFcmToken } from './firebaseSync';

let registered = false;

export async function initNativePush() {
  if (registered || !Capacitor.isNativePlatform()) return;
  registered = true;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return;

    await PushNotifications.addListener('registration', (token) => {
      if (token?.value) {
        saveFcmToken(token.value).catch(() => {});
      }
    });

    await PushNotifications.addListener('registrationError', (err) => {
      console.warn('Push registration error:', err);
    });

    await PushNotifications.register();
  } catch (err) {
    console.warn('Native push init skipped:', err);
  }
}

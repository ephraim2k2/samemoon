import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { auth } from './firebase';
import { saveFcmToken } from './firebaseSync';

const TOKEN_STORAGE_KEY = 'samemoon_fcm_token';
let registered = false;

export async function syncSavedFcmToken() {
  if (!auth.currentUser) return;
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      await saveFcmToken(token);
    }
  } catch {
    // Retry on next auth change
  }
}

export async function initNativePush() {
  if (registered || !Capacitor.isNativePlatform()) return;
  registered = true;

  try {
    if (Capacitor.getPlatform() === 'android') {
      await PushNotifications.createChannel({
        id: 'samemoon_alerts',
        name: 'Messages, Games & Calls',
        description: 'Notifications for new messages, game invites, and incoming calls',
        importance: 5,
        visibility: 1,
        sound: 'default',
        vibration: true,
      }).catch(() => {});
    }

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return;

    await PushNotifications.addListener('registration', (token) => {
      if (token?.value) {
        try {
          localStorage.setItem(TOKEN_STORAGE_KEY, token.value);
        } catch {}
        if (auth.currentUser) {
          saveFcmToken(token.value).catch(() => {});
        }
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

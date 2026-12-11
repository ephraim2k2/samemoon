import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isDarkThemeActive() {
  if (typeof document === 'undefined') return false;
  const theme = document.documentElement.dataset.theme;
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

export async function syncNativeStatusBar() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const dark = isDarkThemeActive();
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: dark ? '#0d0b17' : '#7c3aed' });
    }
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function hapticLight() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {}
}

export async function hapticSuccess() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {}
}

export function registerNativeBackHandler(onBack) {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle = null;
  let cancelled = false;
  CapApp.addListener('backButton', () => {
    const handled = onBack?.();
    if (!handled) {
      CapApp.exitApp();
    }
  }).then((h) => {
    if (cancelled) h.remove();
    else handle = h;
  });
  return () => {
    cancelled = true;
    handle?.remove?.();
  };
}

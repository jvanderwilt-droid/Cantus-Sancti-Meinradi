export type DevicePlatform = 'android' | 'ios' | 'desktop';

export interface InstallPlatformGuide {
  id: DevicePlatform;
  title: string;
  browserLabel: string;
  steps: string[];
}

export function detectDevicePlatform(userAgent: string, maxTouchPoints = 0): DevicePlatform {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) {
    return 'android';
  }
  if (/iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && maxTouchPoints > 1)) {
    return 'ios';
  }
  return 'desktop';
}

export function isRunningInStandaloneMode(
  displayModeMatches: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(displayModeMatches || navigatorStandalone === true);
}

export function getOrderedInstallGuides(primary: DevicePlatform): InstallPlatformGuide[] {
  const all: Record<DevicePlatform, InstallPlatformGuide> = {
    android: {
      id: 'android',
      title: 'Android Phone & Tablet',
      browserLabel: 'Google Chrome or Edge',
      steps: [
        'Open this app directly in Chrome on your Android device (not inside an embedded preview).',
        'Tap the three-dot menu (⋮) in the top-right corner of Chrome.',
        'Tap "Install app" or "Add to Home screen", then confirm to place Cantus Sancti Meinradi on your home screen.',
      ],
    },
    ios: {
      id: 'ios',
      title: 'iPhone & iPad',
      browserLabel: 'Safari',
      steps: [
        'Open this app directly in Safari on your iPhone or iPad.',
        'Tap the Share button (square with upward arrow) in the Safari toolbar.',
        'Scroll down and tap "Add to Home Screen", then tap "Add".',
      ],
    },
    desktop: {
      id: 'desktop',
      title: 'Desktop (Windows, macOS, Chromebook)',
      browserLabel: 'Chrome or Microsoft Edge',
      steps: [
        'Open the app in its own Chrome or Edge browser tab.',
        'Click the Install App icon on the right side of the address bar (or open the browser menu → Cast, save, and share → Install page as app).',
        'Launch Cantus Sancti Meinradi anytime as a standalone desktop window with offline Meinrad font support.',
      ],
    },
  };

  const order: DevicePlatform[] =
    primary === 'android'
      ? ['android', 'desktop', 'ios']
      : primary === 'ios'
        ? ['ios', 'android', 'desktop']
        : ['android', 'desktop', 'ios'];

  return order.map((key) => all[key]);
}

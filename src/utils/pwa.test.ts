import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDevicePlatform,
  getOrderedInstallGuides,
  isRunningInStandaloneMode,
} from './pwa';

test('detects Android, iOS (including iPadOS), and Desktop user agents accurately', () => {
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0'),
    'android'
  );
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Safari/604.1'),
    'ios'
  );
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5),
    'ios'
  );
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0', 0),
    'desktop'
  );
});

test('detects standalone installed mode from media query or iOS navigator flag', () => {
  assert.equal(isRunningInStandaloneMode(true, false), true);
  assert.equal(isRunningInStandaloneMode(false, true), true);
  assert.equal(isRunningInStandaloneMode(false, false), false);
  assert.equal(isRunningInStandaloneMode(false, undefined), false);
});

test('orders platform install guides with Android or iOS prioritized cleanly', () => {
  const androidGuides = getOrderedInstallGuides('android');
  assert.equal(androidGuides[0].id, 'android');
  assert.equal(androidGuides.length, 3);

  const iosGuides = getOrderedInstallGuides('ios');
  assert.equal(iosGuides[0].id, 'ios');
  assert.equal(iosGuides[1].id, 'android');

  const desktopGuides = getOrderedInstallGuides('desktop');
  assert.equal(desktopGuides[0].id, 'android');
  assert.equal(desktopGuides[1].id, 'desktop');
});

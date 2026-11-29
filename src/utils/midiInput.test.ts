import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLE_MIDI_CHARACTERISTIC_UUID,
  BLE_MIDI_SERVICE_UUID,
  parseBleMidiPacket,
  parseStandardMidiMessage,
} from './midiInput';

test('parses standard USB/Web MIDI Note On, Note Off, and ignores Clock/SysEx', () => {
  // Note On ch 1, Middle C (60), vel 96
  const on = parseStandardMidiMessage(new Uint8Array([0x90, 60, 96]), 1234, {
    deviceId: 'usb1',
    deviceName: 'Keystation',
  });
  assert.equal(on.length, 1);
  assert.deepEqual(on[0], {
    type: 'noteon',
    note: 60,
    velocity: 96,
    channel: 1,
    timestamp: 1234,
    deviceId: 'usb1',
    deviceName: 'Keystation',
  });

  // Note On ch 4 with velocity 0 -> Note Off
  const zeroVel = parseStandardMidiMessage(new Uint8Array([0x93, 62, 0]), 1250);
  assert.equal(zeroVel.length, 1);
  assert.equal(zeroVel[0].type, 'noteoff');
  assert.equal(zeroVel[0].channel, 4);
  assert.equal(zeroVel[0].note, 62);

  // Explicit Note Off (0x80)
  const off = parseStandardMidiMessage(new Uint8Array([0x80, 64, 40]), 1300);
  assert.equal(off.length, 1);
  assert.equal(off[0].type, 'noteoff');

  // MIDI Clock (0xF8), Active Sensing (0xFE), SysEx (0xF0) -> ignored
  assert.deepEqual(parseStandardMidiMessage(new Uint8Array([0xf8]), 1400), []);
  assert.deepEqual(parseStandardMidiMessage(new Uint8Array([0xfe]), 1401), []);
  assert.deepEqual(parseStandardMidiMessage(new Uint8Array([0xf0, 0x7e, 0x7f, 0xf7]), 1402), []);
});

test('parses BLE-MIDI 1.0 single note, multi-event, running status, and SysEx packets', () => {
  assert.equal(BLE_MIDI_SERVICE_UUID, '03b80e5a-ede8-4b33-a751-6ce34ec4c700');
  assert.equal(BLE_MIDI_CHARACTERISTIC_UUID, '7772e5db-3868-4112-a1a9-f2669d106bf3');

  // Single Note On packet: header=0x80, timestamp=0x80, status=0x90, note=60, vel=100
  const single = parseBleMidiPacket(new Uint8Array([0x80, 0x80, 0x90, 60, 100]), 500, {
    deviceId: 'ble:1',
    deviceName: 'Korg microKEY Air',
  });
  assert.equal(single.length, 1);
  assert.equal(single[0].type, 'noteon');
  assert.equal(single[0].note, 60);
  assert.equal(single[0].velocity, 100);
  assert.equal(single[0].deviceName, 'Korg microKEY Air');

  // Running status multi-note BLE packet (two Note On events sharing status 0x90)
  // Header 0x81, ts 0x82, 0x90, note 53, vel 88, ts 0x85, note 57, vel 92
  const running = parseBleMidiPacket(
    new Uint8Array([0x81, 0x82, 0x90, 53, 88, 0x85, 57, 92]),
    600
  );
  assert.equal(running.length, 2);
  assert.equal(running[0].note, 53);
  assert.equal(running[1].note, 57);

  // Multi-event packet with Note On + Note Off via velocity 0 + interleaved MIDI Clock (0xF8)
  const mixed = parseBleMidiPacket(
    new Uint8Array([0x80, 0x81, 0x92, 65, 90, 0x82, 0xf8, 0x83, 65, 0]),
    700
  );
  assert.equal(mixed.length, 2);
  assert.equal(mixed[0].type, 'noteon');
  assert.equal(mixed[0].channel, 3);
  assert.equal(mixed[1].type, 'noteoff');
  assert.equal(mixed[1].note, 65);

  // Packet with SysEx followed by Note On
  const withSysEx = parseBleMidiPacket(
    new Uint8Array([0x80, 0x80, 0xf0, 0x01, 0x02, 0x80, 0xf7, 0x81, 0x90, 67, 80]),
    800
  );
  assert.equal(withSysEx.length, 1);
  assert.equal(withSysEx[0].note, 67);

  // Malformed packet without header high bit -> empty
  assert.deepEqual(parseBleMidiPacket(new Uint8Array([0x00, 0x90, 60, 100]), 900), []);
});

export interface MidiNoteEvent {
  type: 'noteon' | 'noteoff';
  note: number; // 0..127 MIDI note number
  velocity: number; // 0..127
  channel: number; // 1..16
  timestamp: number;
  deviceId?: string;
  deviceName?: string;
}

export type MidiTransport = 'usb-webmidi' | 'bluetooth-ble';

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: 'connected' | 'disconnected';
  transport: MidiTransport;
}

export type MidiStatus =
  | 'idle'
  | 'connecting'
  | 'unsupported'
  | 'denied'
  | 'no-devices'
  | 'connected';

export interface MidiStatusUpdate {
  devices: MidiDeviceInfo[];
  status: MidiStatus;
  errorMessage?: string | null;
}

// Official MMA / Apple Bluetooth Low Energy MIDI 1.0 Service & Characteristic UUIDs
export const BLE_MIDI_SERVICE_UUID = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
export const BLE_MIDI_CHARACTERISTIC_UUID = '7772e5db-3868-4112-a1a9-f2669d106bf3';

export function isWebMidiSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

export function isBleMidiSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as Navigator & { bluetooth?: { requestDevice?: unknown } }).bluetooth
      ?.requestDevice === 'function'
  );
}

/**
 * Pure parser for standard Web MIDI channel messages (USB MIDI & OS-bridged Bluetooth MIDI).
 * Filters out System Realtime (Clock 0xF8, Active Sensing 0xFE, etc.) and SysEx (0xF0).
 */
export function parseStandardMidiMessage(
  data: Uint8Array | ArrayLike<number>,
  timestamp: number,
  meta?: { deviceId?: string; deviceName?: string }
): MidiNoteEvent[] {
  if (!data || data.length < 2) return [];

  const status = data[0];
  // Ignore System Common / SysEx / System Realtime (0xF0..0xFF)
  if (status >= 0xf0) return [];

  const command = status & 0xf0;
  const channel = (status & 0x0f) + 1;

  if (command === 0x90 && data.length >= 3) {
    const note = data[1] & 0x7f;
    const velocity = data[2] & 0x7f;
    return [
      {
        type: velocity > 0 ? 'noteon' : 'noteoff',
        note,
        velocity,
        channel,
        timestamp,
        deviceId: meta?.deviceId,
        deviceName: meta?.deviceName,
      },
    ];
  }

  if (command === 0x80 && data.length >= 3) {
    const note = data[1] & 0x7f;
    const velocity = data[2] & 0x7f;
    return [
      {
        type: 'noteoff',
        note,
        velocity,
        channel,
        timestamp,
        deviceId: meta?.deviceId,
        deviceName: meta?.deviceName,
      },
    ];
  }

  return [];
}

function expectedDataBytesForStatus(status: number): number {
  const command = status & 0xf0;
  switch (command) {
    case 0x80: // Note Off
    case 0x90: // Note On
    case 0xa0: // Poly Pressure
    case 0xb0: // Control Change
    case 0xe0: // Pitch Bend
      return 2;
    case 0xc0: // Program Change
    case 0xd0: // Channel Pressure
      return 1;
    default:
      return 0;
  }
}

/**
 * Authentic MMA / Apple BLE-MIDI 1.0 packet parser.
 * Handles header byte (0x80..0xBF), per-event timestamp bytes, running status,
 * multi-event packets, System Realtime interleaving, and SysEx skipping.
 */
export function parseBleMidiPacket(
  input: DataView | Uint8Array,
  fallbackTimestamp: number,
  meta?: { deviceId?: string; deviceName?: string }
): MidiNoteEvent[] {
  const bytes =
    input instanceof Uint8Array
      ? input
      : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);

  if (bytes.length < 3) return [];

  // Header byte must have bit 7 set (10xxxxxx)
  if ((bytes[0] & 0x80) === 0) return [];

  const events: MidiNoteEvent[] = [];
  let i = 1;
  let runningStatus = 0;
  let inSysEx = false;

  while (i < bytes.length) {
    const b = bytes[i];

    // Inside SysEx payload, skip data bytes until EOX (0xF7) or timestamp+EOX
    if (inSysEx) {
      if ((b & 0x80) !== 0) {
        // Could be timestamp before 0xF7 or realtime byte
        if (b === 0xf7) {
          inSysEx = false;
          i += 1;
        } else if (i + 1 < bytes.length && bytes[i + 1] === 0xf7) {
          inSysEx = false;
          i += 2;
        } else {
          i += 1;
        }
      } else {
        i += 1;
      }
      continue;
    }

    // Timestamp byte (bit 7 set) followed by a status byte (bit 7 set) OR running-status data byte (bit 7 clear)
    if ((b & 0x80) !== 0) {
      // Consume timestamp low byte
      i += 1;
      if (i >= bytes.length) break;

      const next = bytes[i];
      if ((next & 0x80) !== 0) {
        // Explicit status byte
        if (next === 0xf0) {
          inSysEx = true;
          runningStatus = 0;
          i += 1;
          continue;
        }
        if (next >= 0xf8) {
          // System Realtime (1 byte, does not clear running status)
          i += 1;
          continue;
        }
        if (next >= 0xf1 && next <= 0xf6) {
          // System Common (clears running status)
          runningStatus = 0;
          if (next === 0xf2) i += 3;
          else if (next === 0xf1 || next === 0xf3) i += 2;
          else i += 1;
          continue;
        }

        runningStatus = next;
        i += 1;
      }
      // If next has bit 7 == 0, fall through using runningStatus
    }

    if (runningStatus === 0) {
      i += 1;
      continue;
    }

    const needed = expectedDataBytesForStatus(runningStatus);
    if (needed === 0) {
      runningStatus = 0;
      continue;
    }

    if (i + needed > bytes.length) break;

    const d1 = bytes[i];
    if ((d1 & 0x80) !== 0) {
      // Unexpected high bit (timestamp or status) — re-evaluate in outer loop
      continue;
    }

    if (needed === 1) {
      i += 1;
      continue;
    }

    const d2 = bytes[i + 1];
    if ((d2 & 0x80) !== 0) {
      i += 1;
      continue;
    }

    const parsed = parseStandardMidiMessage([runningStatus, d1, d2], fallbackTimestamp, meta);
    for (const ev of parsed) {
      events.push(ev);
    }
    i += 2;
  }

  return events;
}

export interface MidiConnectionHandle {
  disconnect: () => void;
  rescan: () => Promise<void>;
  setSelectedDeviceId: (deviceId: string | 'all') => void;
}

/**
 * Connects to all wired USB MIDI and OS-bridged Bluetooth MIDI input ports via Web MIDI API.
 * Explicitly awaits `input.open()` on every connected port, cleanly removes stale event listeners
 * across hot-plug `onstatechange` updates, supports device filtering, and deduplicates mirrored virtual ports.
 */
export async function connectMidiInputs(
  onNoteOn: (evt: MidiNoteEvent) => void,
  onStatusChange: (devices: MidiDeviceInfo[], status: MidiStatus, errorMessage?: string | null) => void,
  options?: {
    selectedDeviceId?: string | 'all';
    onNoteOff?: (evt: MidiNoteEvent) => void;
  }
): Promise<MidiConnectionHandle> {
  let activeDeviceFilter: string | 'all' = options?.selectedDeviceId ?? 'all';
  const noopHandle: MidiConnectionHandle = {
    disconnect: () => {},
    rescan: async () => {},
    setSelectedDeviceId: (id) => {
      activeDeviceFilter = id;
    },
  };

  if (!isWebMidiSupported()) {
    onStatusChange(
      [],
      'unsupported',
      'Web MIDI is not available in this browser. Use Chrome, Edge, or Opera (or try Bluetooth MIDI below).'
    );
    return noopHandle;
  }

  onStatusChange([], 'connecting', null);

  let midiAccess: MIDIAccess;
  try {
    midiAccess = await navigator.requestMIDIAccess({ sysex: false });
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    const errMsg = err instanceof Error ? err.message : '';
    const isPermissionsPolicy =
      errName === 'SecurityError' ||
      /permissions policy|midi|feature policy|blocked/i.test(errMsg);
    const detail = isPermissionsPolicy
      ? 'Browser blocked Web MIDI inside this embedded frame or insecure context. Open the app in its own browser tab (HTTPS) or install it as a PWA to connect USB/Bluetooth MIDI.'
      : 'MIDI access permission was denied. Allow MIDI device access in your browser site settings and try again.';
    onStatusChange([], 'denied', detail);
    return noopHandle;
  }

  let disposed = false;
  // Track active bound listeners so rebinding never leaks or double-fires
  const boundListeners = new Map<MIDIInput, EventListener>();
  // Deduplicate identical note-on triggers arriving from virtual mirror ports within 8ms
  const lastNoteTimestamps = new Map<number, number>();

  const detachAll = () => {
    boundListeners.forEach((listener, input) => {
      input.removeEventListener('midimessage', listener);
    });
    boundListeners.clear();
  };

  const bindInputs = async () => {
    if (disposed) return;
    detachAll();

    const connectedInputs: MIDIInput[] = [];
    const list: MidiDeviceInfo[] = [];

    midiAccess.inputs.forEach((input) => {
      const state: 'connected' | 'disconnected' =
        input.state === 'connected' ? 'connected' : 'disconnected';
      if (state === 'connected') {
        connectedInputs.push(input);
        list.push({
          id: input.id,
          name: input.name || 'MIDI Keyboard',
          manufacturer: input.manufacturer || '',
          state,
          transport: 'usb-webmidi',
        });
      }
    });

    // Explicitly open every connected input port (required on Android Chrome, Windows USB, and macOS BLE bridges)
    await Promise.all(
      connectedInputs.map(async (input) => {
        try {
          if (input.connection !== 'open' && typeof input.open === 'function') {
            await input.open();
          }
        } catch {
          // Some virtual ports throw if already opening; still attach listener below
        }

        if (disposed) return;

        const listener: EventListener = (rawEvent) => {
          if (disposed) return;
          if (activeDeviceFilter !== 'all' && input.id !== activeDeviceFilter) return;

          const msgEvent = rawEvent as MIDIMessageEvent;
          if (!msgEvent.data) return;

          const ts = msgEvent.timeStamp || performance.now();
          const parsed = parseStandardMidiMessage(msgEvent.data, ts, {
            deviceId: input.id,
            deviceName: input.name || 'MIDI Keyboard',
          });

          for (const ev of parsed) {
            if (ev.type === 'noteon') {
              const prevTs = lastNoteTimestamps.get(ev.note) ?? -Infinity;
              if (activeDeviceFilter === 'all' && ts - prevTs < 8) {
                continue; // Suppress duplicate echo from mirrored virtual port
              }
              lastNoteTimestamps.set(ev.note, ts);
              onNoteOn(ev);
            } else if (ev.type === 'noteoff') {
              options?.onNoteOff?.(ev);
            }
          }
        };

        input.addEventListener('midimessage', listener);
        boundListeners.set(input, listener);
      })
    );

    if (disposed) return;

    if (list.length > 0) {
      onStatusChange(list, 'connected', null);
    } else {
      onStatusChange(
        [],
        'no-devices',
        'Web MIDI is active, but no USB or OS-paired MIDI devices were found. Plug in your USB MIDI controller (check OTG/data cable) and click Rescan, or connect directly with Bluetooth MIDI.'
      );
    }
  };

  await bindInputs();

  const onStateChange = () => {
    void bindInputs();
  };
  midiAccess.addEventListener('statechange', onStateChange);

  return {
    disconnect: () => {
      disposed = true;
      midiAccess.removeEventListener('statechange', onStateChange);
      detachAll();
    },
    rescan: async () => {
      await bindInputs();
    },
    setSelectedDeviceId: (deviceId) => {
      activeDeviceFilter = deviceId;
    },
  };
}

// Minimal Web Bluetooth typing so TypeScript compiles cleanly without extra @types packages
interface BleCharacteristicLike extends EventTarget {
  value?: DataView;
  startNotifications: () => Promise<BleCharacteristicLike>;
  stopNotifications: () => Promise<BleCharacteristicLike>;
}

interface BleServiceLike {
  getCharacteristic: (uuid: string) => Promise<BleCharacteristicLike>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<BleServiceLike>;
}

interface BleDeviceLike extends EventTarget {
  id: string;
  name?: string;
  gatt?: BleGattServerLike;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      filters: Array<{ services: string[] }>;
    }) => Promise<BleDeviceLike>;
  };
}

/**
 * Direct Bluetooth LE MIDI connection via Web Bluetooth API (MMA BLE-MIDI 1.0 Service).
 * Works directly with Bluetooth MIDI keyboards/adapters on Chrome (Android, macOS, Windows, ChromeOS)
 * even when the OS does not expose BLE MIDI devices through Web MIDI.
 */
export async function connectBleMidi(
  onNoteOn: (evt: MidiNoteEvent) => void,
  onStatusChange: (device: MidiDeviceInfo | null, status: MidiStatus, errorMessage?: string | null) => void,
  options?: {
    onNoteOff?: (evt: MidiNoteEvent) => void;
  }
): Promise<() => void> {
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithBluetooth) : undefined;
  if (!nav?.bluetooth?.requestDevice) {
    onStatusChange(
      null,
      'unsupported',
      'Direct Bluetooth MIDI requires Web Bluetooth (supported in Chrome on Android, macOS, Windows, and ChromeOS).'
    );
    return () => {};
  }

  onStatusChange(null, 'connecting', null);

  let device: BleDeviceLike;
  try {
    device = await nav.bluetooth.requestDevice({
      filters: [{ services: [BLE_MIDI_SERVICE_UUID] }],
    });
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'NotFoundError') {
      // User dismissed picker
      onStatusChange(null, 'idle', null);
      return () => {};
    }
    const errMsg = err instanceof Error ? err.message : '';
    const isPolicy = errName === 'SecurityError' || /permissions policy|bluetooth/i.test(errMsg);
    onStatusChange(
      null,
      'denied',
      isPolicy
        ? 'Bluetooth MIDI is blocked in this embedded preview frame. Open the app in a standalone Chrome tab or installed PWA to pair Bluetooth MIDI.'
        : `Bluetooth MIDI pairing failed: ${errMsg || 'Unable to access Bluetooth device.'}`
    );
    return () => {};
  }

  if (!device.gatt) {
    onStatusChange(null, 'denied', 'Selected Bluetooth device does not expose a GATT MIDI server.');
    return () => {};
  }

  let disposed = false;
  let characteristic: BleCharacteristicLike | null = null;

  const deviceInfo: MidiDeviceInfo = {
    id: `ble:${device.id}`,
    name: device.name || 'Bluetooth MIDI Device',
    manufacturer: 'Bluetooth LE MIDI',
    state: 'connected',
    transport: 'bluetooth-ble',
  };

  const handleCharacteristicValue: EventListener = (event) => {
    if (disposed) return;
    const target = event.target as BleCharacteristicLike | null;
    const view = target?.value;
    if (!view) return;

    const events = parseBleMidiPacket(view, performance.now(), {
      deviceId: deviceInfo.id,
      deviceName: deviceInfo.name,
    });
    for (const ev of events) {
      if (ev.type === 'noteon') {
        onNoteOn(ev);
      } else if (ev.type === 'noteoff') {
        options?.onNoteOff?.(ev);
      }
    }
  };

  const handleDisconnected: EventListener = () => {
    if (disposed) return;
    onStatusChange(null, 'no-devices', `${deviceInfo.name} disconnected. Reconnect Bluetooth MIDI to resume.`);
  };

  try {
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(BLE_MIDI_SERVICE_UUID);
    characteristic = await service.getCharacteristic(BLE_MIDI_CHARACTERISTIC_UUID);
    characteristic.addEventListener('characteristicvaluechanged', handleCharacteristicValue);
    await characteristic.startNotifications();
    device.addEventListener('gattserverdisconnected', handleDisconnected);

    onStatusChange(deviceInfo, 'connected', null);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to subscribe to BLE MIDI characteristic.';
    onStatusChange(null, 'denied', `Bluetooth MIDI connection failed: ${msg}`);
    try {
      device.gatt.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    return () => {};
  }

  return () => {
    disposed = true;
    device.removeEventListener('gattserverdisconnected', handleDisconnected);
    if (characteristic) {
      characteristic.removeEventListener('characteristicvaluechanged', handleCharacteristicValue);
      void characteristic.stopNotifications().catch(() => {});
    }
    try {
      if (device.gatt?.connected) {
        device.gatt.disconnect();
      }
    } catch {
      // Ignore disconnect errors
    }
  };
}

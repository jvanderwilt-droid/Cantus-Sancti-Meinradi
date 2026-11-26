export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export type MidiStatus = 'idle' | 'unsupported' | 'denied' | 'connected' | 'no-devices';

export interface MidiNoteEvent {
  note: number;
  velocity: number;
  timestamp: number;
}

export function isWebMidiSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

/**
 * Connects to the browser's Web MIDI API and subscribes to incoming Note-On events
 * across all connected MIDI keyboards/controllers.
 */
export async function connectMidiInputs(
  onNoteOn: (event: MidiNoteEvent) => void,
  onDevicesChange: (devices: MidiDeviceInfo[], status: MidiStatus) => void
): Promise<() => void> {
  if (!isWebMidiSupported()) {
    onDevicesChange([], 'unsupported');
    return () => {};
  }

  try {
    const access = await navigator.requestMIDIAccess({ sysex: false });

    const bindInputs = () => {
      const devices: MidiDeviceInfo[] = [];
      access.inputs.forEach((input) => {
        devices.push({
          id: input.id,
          name: input.name || 'MIDI Input Device',
          manufacturer: input.manufacturer || '',
          state: input.state,
        });
        input.onmidimessage = (msg: MIDIMessageEvent) => {
          const data = msg.data;
          if (!data || data.length < 3) return;
          const statusByte = data[0] & 0xf0;
          const note = data[1];
          const velocity = data[2];
          // 0x90 with velocity > 0 = Note On
          if (statusByte === 0x90 && velocity > 0) {
            onNoteOn({ note, velocity, timestamp: msg.timeStamp });
          }
        };
      });
      onDevicesChange(devices, devices.length > 0 ? 'connected' : 'no-devices');
    };

    bindInputs();
    access.onstatechange = () => bindInputs();

    return () => {
      access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      access.onstatechange = null;
    };
  } catch {
    onDevicesChange([], 'denied');
    return () => {};
  }
}

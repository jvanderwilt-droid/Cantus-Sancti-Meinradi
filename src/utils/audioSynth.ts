import type { ChantPiece } from '../types/chant';
import { staffPosToMidi } from './meinradEngine';

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class ChantAudioEngine {
  private ctx: AudioContext | null = null;
  private activeTimers: number[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Plays a warm, monastic portative-organ / vocal-formant tone at the given MIDI pitch.
   */
  public playMidiNote(midi: number, durationSec = 0.42, volume = 0.16): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now); // gentle octave harmonic

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.18, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2200, freq * 3.4), now);
    filter.Q.setValueAtTime(1.2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(volume * 0.72, now + durationSec * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.08);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.1);
    osc2.stop(now + durationSec + 0.1);
  }

  public stopAll(): void {
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers = [];
  }

  public playPiece(
    piece: ChantPiece,
    bpm: number,
    onHighlight: (lineIdx: number, tokenId: string | null) => void,
    onComplete: () => void
  ): void {
    this.stopAll();
    const beatMs = Math.max(180, Math.round((60 / Math.max(40, Math.min(200, bpm))) * 1000));
    let elapsed = 0;

    piece.lines.forEach((line, lineIdx) => {
      line.tokens.forEach((token) => {
        if (token.kind === 'division') {
          const pauseMult =
            token.division === 'finalis'
              ? 1.4
              : token.division === 'maior'
              ? 1.1
              : token.division === 'minor'
              ? 0.85
              : 0.45;
          const timerId = window.setTimeout(() => {
            onHighlight(lineIdx, token.id);
          }, elapsed);
          this.activeTimers.push(timerId);
          elapsed += Math.round(beatMs * pauseMult);
          return;
        }

        if (token.pitches.length === 0) return;

        const baseDurMs = token.episema ? Math.round(beatMs * 1.25) : beatMs;

        token.pitches.forEach((pos, idx) => {
          const isLast = idx === token.pitches.length - 1;
          const noteMs = isLast && token.mora ? Math.round(baseDurMs * 1.75) : baseDurMs;
          const midi = staffPosToMidi(pos, line.clef, Boolean(line.bFlatKey), idx === 0 ? token.accidental : undefined);

          const timerId = window.setTimeout(() => {
            onHighlight(lineIdx, token.id);
            this.playMidiNote(midi, Math.max(0.18, (noteMs * 0.92) / 1000));
          }, elapsed);
          this.activeTimers.push(timerId);

          elapsed += noteMs;
        });
      });

      elapsed += Math.round(beatMs * 0.6);
    });

    const endTimer = window.setTimeout(() => {
      onHighlight(-1, null);
      onComplete();
    }, elapsed + 100);
    this.activeTimers.push(endTimer);
  }

  public playLine(
    piece: ChantPiece,
    lineIndex: number,
    bpm: number,
    onHighlight: (lineIdx: number, tokenId: string | null) => void,
    onComplete: () => void
  ): void {
    const line = piece.lines[lineIndex];
    if (!line) {
      onComplete();
      return;
    }
    const singleLinePiece: ChantPiece = { ...piece, lines: [line] };
    this.playPiece(
      singleLinePiece,
      bpm,
      (_idx, tokId) => onHighlight(lineIndex, tokId),
      onComplete
    );
  }
}

export const chantAudio = new ChantAudioEngine();

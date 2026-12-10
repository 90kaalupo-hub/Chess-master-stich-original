export type ChessSoundType =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'checkmate'
  | 'draw'
  | 'illegal'
  | 'tick';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playChessSound(kind: ChessSoundType, enabled: boolean): void {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'move':
        playTone(220, 0.075, 'triangle', 0.14, 0, 140);
        break;
      case 'capture':
        playTone(320, 0.09, 'sawtooth', 0.12, 0, 110);
        break;
      case 'castle':
        playTone(210, 0.065, 'triangle', 0.13, 0, 150);
        playTone(260, 0.07, 'triangle', 0.13, 0.07, 175);
        break;
      case 'check':
        playTone(540, 0.13, 'sine', 0.16, 0, 440);
        break;
      case 'checkmate':
        // Distinct triumphant/decisive 3-note cadence
        playTone(440, 0.14, 'triangle', 0.16, 0);
        playTone(554.37, 0.14, 'triangle', 0.16, 0.11);
        playTone(659.25, 0.28, 'triangle', 0.18, 0.22);
        break;
      case 'draw':
        // Distinct neutral two-tone interval for stalemate/draw
        playTone(392, 0.14, 'sine', 0.12, 0);
        playTone(392, 0.18, 'sine', 0.1, 0.16);
        break;
      case 'illegal':
        playTone(150, 0.1, 'square', 0.08, 0, 110);
        break;
      case 'tick':
        playTone(760, 0.03, 'sine', 0.05);
        break;
    }
  } catch {
    // Ignore audio context errors in restricted environments
  }
}

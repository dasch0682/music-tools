import type { AudioCoreApi } from '../../core/audio';

/** Samples per analysed block. 4096 covers two periods of a 30 Hz tone at 48 kHz (see pitch.ts). */
export const BLOCK_SIZE = 4096;

export type ListenStart = 'ok' | 'denied' | 'unavailable' | 'error';

export interface Frames {
  request(cb: (timeMs: number) => void): number;
  cancel(id: number): void;
}

const browserFrames: Frames = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
};

export interface Listener {
  readonly listening: boolean;
  /** Unlock audio and open the microphone. Call from a user gesture (click, key). */
  start(): Promise<ListenStart>;
  /** Stop reading and release the microphone. Safe to call at any time. */
  stop(): void;
}

/**
 * Microphone → AnalyserNode → `onBlock` once per animation frame (T15). Uses the shared audio
 * core (T13) for the context and the microphone, without browser voice processing.
 * Nothing is connected to the speakers.
 */
export function createListener(
  audio: AudioCoreApi,
  onBlock: (samples: Float32Array, sampleRate: number, timeMs: number) => void,
  frames: Frames = browserFrames,
): Listener {
  let listening = false;
  let token = 0;
  let frame: number | undefined;
  let source: MediaStreamAudioSourceNode | undefined;

  const stop = () => {
    token++;
    if (frame !== undefined) frames.cancel(frame);
    frame = undefined;
    source?.disconnect();
    source = undefined;
    if (listening) audio.releaseMic();
    listening = false;
  };

  return {
    get listening() {
      return listening;
    },
    async start() {
      stop();
      const mine = ++token;
      const state = await audio.unlock();
      if (mine !== token) return 'ok';
      const ctx = audio.context;
      if (state !== 'running' || !ctx) return 'unavailable';
      const mic = await audio.requestMic({ processing: false });
      if (mine !== token) {
        if (mic.ok) audio.releaseMic();
        return 'ok';
      }
      if (!mic.ok) return mic.reason;
      try {
        source = ctx.createMediaStreamSource(mic.stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = BLOCK_SIZE;
        source.connect(analyser);
        const buffer = new Float32Array(analyser.fftSize);
        listening = true;
        const tick = (timeMs: number) => {
          if (mine !== token) return;
          analyser.getFloatTimeDomainData(buffer);
          onBlock(buffer, ctx.sampleRate, timeMs);
          frame = frames.request(tick);
        };
        frame = frames.request(tick);
        return 'ok';
      } catch {
        listening = true;
        stop();
        return 'error';
      }
    },
    stop,
  };
}

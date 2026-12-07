/** One column of the waveform: lowest and highest sample in its time span (−1…1). */
export interface Peak {
  min: number;
  max: number;
}

/** Number of waveform columns the Player draws. */
export const WAVEFORM_COLUMNS = 200;

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * Split the audio into `columns` equal time spans and return the lowest and highest sample of
 * each, over all channels. Pure; works on decoded PCM (`Float32Array` per channel).
 */
export function computePeaks(channels: readonly Float32Array[], columns: number): Peak[] {
  const count = Math.max(0, Math.floor(columns));
  const length = channels.reduce((n, c) => Math.max(n, c.length), 0);
  const out: Peak[] = [];
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * length) / count));
    let min = Infinity;
    let max = -Infinity;
    for (const ch of channels) {
      for (let s = from; s < Math.min(to, ch.length); s++) {
        const v = ch[s] ?? 0;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    out.push(min === Infinity ? { min: 0, max: 0 } : { min: clamp1(min), max: clamp1(max) });
  }
  return out;
}

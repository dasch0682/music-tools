/**
 * Look-ahead scheduling loop. A timer (imprecise) calls `fill(until)`; `fill` schedules every
 * event with time `< until` on the audio clock with `AudioNode.start(time)`, which is what
 * makes timing sample-accurate. `until` never goes backwards, so windows join without gaps.
 */
export function createLookahead(
  now: () => number,
  fill: (until: number) => void,
  lookahead: number,
  interval: number,
): () => void {
  let last = -Infinity;
  let cancelled = false;
  const tick = () => {
    if (cancelled) return;
    last = Math.max(last, now() + lookahead);
    fill(last);
  };
  tick();
  const id = setInterval(tick, interval);
  return () => {
    cancelled = true;
    clearInterval(id);
  };
}

/**
 * Times of a steady pulse (`start + k * period`, k ≥ 0) that fall in `[from, until)`.
 * Each time is computed from `start`, not by adding up periods, so rounding does not drift.
 */
export function pulseTimes(start: number, period: number, from: number, until: number): number[] {
  if (!(period > 0) || until <= from) return [];
  const times: number[] = [];
  let k = Math.max(0, Math.ceil((from - start) / period));
  for (let t = start + k * period; t < until; t = start + ++k * period) {
    if (t >= from) times.push(t);
  }
  return times;
}

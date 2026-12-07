/**
 * Playwright-only page (built when `MUSTRAIN_E2E_HARNESS=1`, see vite.config.ts): exposes the real storage layer,
 * running on the browser's IndexedDB and the real hash worker, as `window.harness`.
 */
import * as backup from '../../src/core/backup';
import * as storage from '../../src/core/storage';
import { hashPlain } from '../../src/core/storage/contentId';

/** Max gap between main-thread timer ticks while `fn` runs (how long the UI was blocked). */
async function withStallMeter<T>(fn: () => Promise<T>): Promise<{ result: T; maxStallMs: number }> {
  let last = performance.now();
  let maxStallMs = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    maxStallMs = Math.max(maxStallMs, now - last);
    last = now;
  }, 5);
  try {
    const result = await fn();
    return { result, maxStallMs: Math.max(maxStallMs, performance.now() - last) };
  } finally {
    clearInterval(timer);
  }
}

let benchBlob: Blob | undefined;

const harness = {
  ...storage,
  backup,
  hashPlain,
  /** Build a blob of `mb` MiB of pseudo-random bytes. */
  makeBenchBlob(mb: number): number {
    const parts: BlobPart[] = [];
    let x = 12345;
    for (let i = 0; i < mb; i++) {
      const p = new Uint32Array(storage.MB / 4);
      for (let j = 0; j < p.length; j++) {
        x = (Math.imul(x, 1103515245) + 12345 + i) >>> 0;
        p[j] = x;
      }
      parts.push(p);
    }
    benchBlob = new Blob(parts);
    return benchBlob.size;
  },
  /** Use the file picked in `#bench-file` (a disk-backed File, like an import). */
  useBenchFile(): number {
    const file = document.querySelector<HTMLInputElement>('#bench-file')?.files?.[0];
    if (!file) throw new Error('no file picked');
    benchBlob = file;
    return file.size;
  },
  dropBenchBlob() {
    benchBlob = undefined;
  },
  /** Hash the bench blob one way; returns time, longest UI stall and the result. */
  async bench(
    method: 'plain-main' | 'chunked-main' | 'chunked-worker',
    chunkBytesOrNull?: number | null,
  ) {
    const chunkBytes = chunkBytesOrNull ?? undefined;
    const blob = benchBlob;
    if (!blob) throw new Error('no bench blob');
    const hasher =
      method === 'chunked-worker'
        ? storage.createWorkerHasher(undefined, undefined, chunkBytes)
        : undefined;
    if (hasher) await hasher(new Blob(['warm-up'])); // start the worker outside the timing
    const t0 = performance.now();
    const { result, maxStallMs } = await withStallMeter(() =>
      method === 'plain-main'
        ? hashPlain(blob)
        : method === 'chunked-main'
          ? storage.hashChunked(blob, chunkBytes)
          : (hasher as storage.Hasher)(blob),
    );
    return { ms: performance.now() - t0, maxStallMs, result };
  },
};

declare global {
  interface Window {
    harness: typeof harness;
  }
}
window.harness = harness;

// By hand (phone checklist, docs/checklists/T26-phone-data-store.md): pick a file, run all ways.
document.querySelector('#bench-run')?.addEventListener('click', async () => {
  const out = document.querySelector('#bench-out');
  if (!out) return;
  const say = (line: string) => (out.textContent += `${line}\n`);
  out.textContent = '';
  try {
    const size = harness.useBenchFile();
    say(`File: ${(size / storage.MB).toFixed(1)} MiB; ${navigator.userAgent}`);
    const est = await navigator.storage?.estimate?.();
    say(
      `Quota reported: ${est?.quota === undefined ? 'none' : (est.quota / storage.MB).toFixed(0)} MiB`,
    );
    for (const method of ['chunked-worker', 'chunked-main', 'plain-main'] as const) {
      try {
        const r = await harness.bench(method);
        say(`${method}: ${r.ms.toFixed(0)} ms, longest UI stall ${r.maxStallMs.toFixed(0)} ms`);
      } catch (e) {
        say(`${method}: failed: ${String(e)}`);
      }
    }
    say('Done.');
  } catch (e) {
    say(`Failed: ${String(e)}`);
  }
});
document.body.dataset.ready = 'yes';

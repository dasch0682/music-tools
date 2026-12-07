#!/usr/bin/env node
/**
 * Hashing benchmark for T26 (SPEC §13 D13): plain (whole file) vs chunked content-id hashing,
 * on the main thread and in the hash worker, at about 5 MB, 50 MB and 500 MB, in desktop Chromium.
 *
 * Needs the e2e build served (it holds the harness page):
 *   MUSTRAIN_E2E_HARNESS=1 npm run build && npx vite preview --port 4173 --strictPort &
 *   node tools/bench-hash.mjs [--sizes 5,50,500] [--runs 3]
 * Uses PW_CHROMIUM_PATH when set. Linux only for memory (reads /proc).
 *
 * Reported per case: median time, longest main-thread stall (timer gap; how long the UI could
 * not react), and peak extra memory: the highest resident memory (RSS) of all browser processes
 * while hashing minus the value just before (blob already created). RSS is an OS-level number
 * and includes allocator slack; treat it as an order of magnitude.
 */
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeSync } from 'node:fs';
import { randomFillSync } from 'node:crypto';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const SIZES = arg('sizes', '5,50,500').split(',').map(Number);
const RUNS = Number(arg('runs', '3'));
/** `file`: a disk file picked through a file input (like an import); `memory`: a Blob built in the page (like a recording). */
const SOURCE = arg('source', 'file');
const FILE_DIR = arg('dir', 'test-results/bench-files');
const URL = arg('url', 'http://localhost:4173/mustrain/e2e/harness/data.html');
const METHODS = [
  { name: 'plain (main thread)', method: 'plain-main' },
  { name: 'chunked 4 MiB (main thread)', method: 'chunked-main' },
  { name: 'chunked 4 MiB (worker)', method: 'chunked-worker' },
  { name: 'chunked 1 MiB (worker)', method: 'chunked-worker', chunkBytes: 1048576 },
];

/** A file of `mb` MiB of random bytes (made once, reused). */
function benchFile(mb) {
  mkdirSync(FILE_DIR, { recursive: true });
  const path = join(FILE_DIR, `bench-${mb}MiB.bin`);
  if (existsSync(path) && statSync(path).size === mb * 1048576) return path;
  const fd = openSync(path, 'w');
  const buf = Buffer.alloc(1048576);
  for (let i = 0; i < mb; i++) writeSync(fd, randomFillSync(buf));
  closeSync(fd);
  return path;
}

function tree(root) {
  const parent = new Map();
  for (const d of readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const stat = readFileSync(`/proc/${d}/stat`, 'utf8');
      const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
      parent.set(Number(d), ppid);
    } catch {
      // process ended
    }
  }
  const out = [root];
  for (let i = 0; i < out.length; i++) {
    for (const [pid, pp] of parent) if (pp === out[i]) out.push(pid);
  }
  return out;
}
function rssBytes(pids) {
  let total = 0;
  for (const pid of pids) {
    try {
      const m = /VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'));
      if (m) total += Number(m[1]) * 1024;
    } catch {
      // process ended
    }
  }
  return total;
}

const marker = `--bench-hash-marker=${process.pid}`;
/** A fresh browser per run, so blob storage and memory of one case never affect another. */
async function launch() {
  const browser = await chromium.launch({
    ...(process.env.PW_CHROMIUM_PATH && { executablePath: process.env.PW_CHROMIUM_PATH }),
    args: ['--js-flags=--expose-gc', marker],
  });
  // The browser process is the one started with our marker; the others are its descendants.
  const rootPid = readdirSync('/proc')
    .filter((d) => /^\d+$/.test(d))
    .map(Number)
    .sort((x, y) => x - y)
    .find((pid) => {
      try {
        return readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').includes(marker);
      } catch {
        return false;
      }
    });
  if (!rootPid) console.warn('Browser process not found: memory not measured');
  return { browser, rootPid };
}
{
  const { browser } = await launch();
  console.log(`Browser: Chromium ${browser.version()} (headless), ${process.platform}, source: ${SOURCE}`);
  await browser.close();
}
const results = [];

for (const mb of SIZES) {
  for (const { name, method, chunkBytes } of METHODS) {
    const times = [];
    const stalls = [];
    const peaks = [];
    let id;
    let error;
    for (let run = 0; run < RUNS; run++) {
      const { browser, rootPid } = await launch();
      const page = await browser.newPage();
      await page.goto(URL);
      await page.waitForFunction(() => document.body.dataset.ready === 'yes');
      if (SOURCE === 'file') {
        await page.locator('#bench-file').setInputFiles(benchFile(mb));
        await page.evaluate(() => window.harness.useBenchFile());
      } else {
        await page.evaluate((n) => window.harness.makeBenchBlob(n), mb);
      }
      await page.evaluate(() => globalThis.gc?.());
      await new Promise((r) => setTimeout(r, 300));
      const pids = rootPid ? tree(rootPid) : [];
      const base = rssBytes(pids);
      let peak = base;
      const sampler = setInterval(() => {
        peak = Math.max(peak, rssBytes(rootPid ? tree(rootPid) : []));
      }, 20);
      try {
        const r = await page.evaluate(([m, c]) => window.harness.bench(m, c), [method, chunkBytes]);
        times.push(r.ms);
        stalls.push(r.maxStallMs);
        id = r.result;
      } catch (e) {
        error = String(e).split('\n')[0];
      }
      clearInterval(sampler);
      peaks.push(peak - base);
      await browser.close();
      if (error) break;
    }
    const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const row = {
      sizeMB: mb,
      method: name,
      medianMs: times.length ? Math.round(med(times)) : null,
      maxUiStallMs: stalls.length ? Math.round(Math.max(...stalls)) : null,
      peakExtraMemMB: Math.round(Math.max(...peaks) / 1048576),
      runs: times.length,
      ...(error && { error }),
    };
    results.push(row);
    console.log(JSON.stringify(row), id ? `id=${String(id).slice(0, 24)}…` : '');
  }
}
console.log('\n| Size | Method | Median time | Longest UI stall | Peak extra memory |');
console.log('|---|---|---|---|---|');
for (const r of results) {
  console.log(
    `| ${r.sizeMB} MiB | ${r.method} | ${r.error ? `failed: ${r.error}` : `${r.medianMs} ms`} | ${r.maxUiStallMs ?? '-'} ms | ${r.peakExtraMemMB} MB |`,
  );
}

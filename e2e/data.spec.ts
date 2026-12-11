import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openDrawer, startApp } from './helpers';

/**
 * Data store in a real browser (SPEC §7, §13 D9–D14): real IndexedDB, real hash worker.
 * Runs on the e2e-only harness page, which exposes the storage layer as `window.harness`.
 */

/** Content id computed independently in Node (same definition as `contentId.ts`). */
function contentId(bytes: Buffer, chunk = 4 * 1024 * 1024): string {
  const parts: Buffer[] = [];
  for (let i = 0; i < bytes.length; i += chunk) {
    parts.push(
      createHash('sha256')
        .update(bytes.subarray(i, i + chunk))
        .digest(),
    );
  }
  const size = Buffer.alloc(8);
  size.writeBigUInt64BE(BigInt(bytes.length));
  const root = createHash('sha256')
    .update(Buffer.concat([Buffer.from('mustrain-c1'), size, ...parts]))
    .digest('base64url');
  return `c1-${bytes.length}-${root}`;
}

async function openHarness(page: Page) {
  await page.goto('e2e/harness/data.html');
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
}

test.beforeEach(async ({ page }) => openHarness(page));

test('stores data by content id, hashed in a worker, and keeps temporary ids working', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const h = window.harness;
    const st = await h.openStorage({ indexedDB, name: 'e2e-ids' });
    const tmp = await st.putData(new Blob(['hello'], { type: 'audio/webm' }));
    const temporary = (await st.dataInfo(tmp))?.temporary;
    const fin = await st.finalId(tmp);
    const viaTemp = await st.getData(tmp);
    // 6 MB of bytes: two parts of 4 MiB.
    const big = new Uint8Array(6 * 1024 * 1024).map((_, i) => (i * 7) & 0xff);
    const st2 = await h.openStorage({ indexedDB, name: 'e2e-ids-big' });
    st2.setDataLimits({ maxFileBytes: 10 * h.MB });
    const bigId = await st2.finalId(await st2.putData(new Blob([big])));
    return {
      tmp,
      temporary,
      fin,
      text: await viaTemp?.blob.text(),
      info: viaTemp?.info,
      bigId,
      workerLoaded: performance
        .getEntriesByType('resource')
        .some((e) => e.name.includes('hash.worker')),
    };
  });
  expect(r.tmp).toMatch(/^t-/);
  expect(r.temporary).toBe(true);
  expect(r.fin).toBe(contentId(Buffer.from('hello')));
  expect(r.text).toBe('hello');
  expect(r.info).toMatchObject({ id: r.fin, temporary: false, mimeType: 'audio/webm', size: 5 });
  const big = Buffer.alloc(6 * 1024 * 1024);
  for (let i = 0; i < big.length; i++) big[i] = (i * 7) & 0xff;
  expect(r.bigId).toBe(contentId(big));
  expect(r.workerLoaded).toBe(true);
});

test('same bytes are stored once; pointers to temporary ids are re-pointed atomically', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const h = window.harness;
    // Hold the hashing back so the items are written while the ids are still temporary.
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const hasher = async (b: Blob) => {
      const id = await h.hashChunked(b);
      await gate;
      return id;
    };
    const st = await h.openStorage({ indexedDB, name: 'e2e-dedup', hasher });
    const a = await st.putData(new Blob(['same take']));
    const b = await st.putData(new Blob(['same take']));
    await st.put('takes', { id: 't1', dataRefs: { audio: a } });
    await st.put('tracks', { id: 'k1', dataRefs: { audio: b } });
    const before = (await st.listData()).length;
    release();
    await st.whenSettled();
    const all = await st.listData();
    const fin = all[0]?.id ?? '';
    // An item written later with a reconciled temporary id gets the final id.
    await st.put('takes', { id: 't2', dataRefs: { audio: a } });
    return {
      before,
      all,
      fin,
      t1: await st.get('takes', 't1'),
      k1: await st.get('tracks', 'k1'),
      t2: await st.get('takes', 't2'),
      pointers: await st.pointersTo(fin),
      space: await st.dataSpace(),
    };
  });
  expect(r.before).toBe(2);
  expect(r.all).toHaveLength(1);
  expect(r.fin).toBe(contentId(Buffer.from('same take')));
  expect(r.t1).toEqual({ id: 't1', dataRefs: { audio: r.fin } });
  expect(r.k1).toEqual({ id: 'k1', dataRefs: { audio: r.fin } });
  expect(r.t2).toEqual({ id: 't2', dataRefs: { audio: r.fin } });
  expect(r.pointers).toHaveLength(3);
  expect(r.space.totalBytes).toBe(9);
});

test('CRUD with pointers: used/unused, last-pointer date, confirmed delete only', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const h = window.harness;
    let now = 1000;
    const st = await h.openStorage({ indexedDB, name: 'e2e-crud', now: () => now });
    const code = async (p: Promise<unknown>) =>
      p.then(
        () => 'ok',
        (e: unknown) => (h.isDataError(e) ? e.code : String(e)),
      );
    const v1 = await st.finalId(await st.putData(new Blob(['v1'])));
    await st.put('takes', { id: 't1', dataRefs: { audio: v1 } });
    const used = await st.dataInfo(v1);
    // Non-destructive edit: new content, new id; the take moves to it.
    now = 2000;
    const v2 = await st.finalId(await st.putData(new Blob(['v2 edited'])));
    now = 3000;
    await st.put('takes', { id: 't1', dataRefs: { audio: v2 } });
    const afterEdit = await st.dataInfo(v1);
    const refused = await code(st.deleteData([v1, v2], { confirmed: true }));
    const unconfirmed = await code(st.deleteData([v1], {} as never));
    const stillThere = (await st.listData()).length;
    await st.deleteData([v1], { confirmed: true });
    now = 4000;
    await st.delete('takes', 't1');
    const v2Info = await st.dataInfo(v2);
    return {
      used,
      afterEdit,
      refused,
      unconfirmed,
      stillThere,
      v1Gone: await st.getData(v1),
      left: (await st.listData()).map((d) => d.id),
      v2,
      v2Info,
    };
  });
  expect(r.used).toMatchObject({ used: true, pointers: 1 });
  expect(r.afterEdit).toMatchObject({ used: false, pointers: 0, unusedSince: 3000 });
  expect(r.refused).toBe('in-use');
  expect(r.unconfirmed).toBe('not-confirmed');
  expect(r.stillThere).toBe(2);
  expect(r.v1Gone).toBeUndefined();
  expect(r.left).toEqual([r.v2]);
  expect(r.v2Info).toMatchObject({ used: false, unusedSince: 4000 });
});

test('per-file and space limits refuse writes with typed errors and delete nothing', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const h = window.harness;
    const st = await h.openStorage({
      indexedDB,
      name: 'e2e-limits',
      storageManager: navigator.storage,
    });
    const code = async (p: Promise<unknown>) =>
      p.then(
        () => 'ok',
        (e: unknown) => (h.isDataError(e) ? e.code : String(e)),
      );
    const defaults = st.dataLimits();
    const overFile = await code(st.putData(new Blob([new Uint8Array(5 * h.MB + 1)])));
    const atFile = await code(st.putData(new Blob([new Uint8Array(5 * h.MB)])));
    st.setDataLimits({ maxDataBytes: 6 * h.MB });
    const space1 = await st.dataSpace();
    const overSpace = await code(st.putData(new Blob([new Uint8Array(h.MB + 1)])));
    const check = await code(st.checkRoom(h.MB + 1));
    const fits = await code(st.putData(new Blob([new Uint8Array(h.MB)])));
    await st.whenSettled();
    const space2 = await st.dataSpace();
    // Settings never count.
    await st.put('settings', { id: 'big', text: 'x'.repeat(100_000) } as never);
    const space3 = await st.dataSpace();
    return { defaults, overFile, atFile, space1, overSpace, check, fits, space2, space3 };
  });
  expect(r.defaults).toEqual({ maxDataBytes: 1024 * 1024 * 1024, maxFileBytes: 5 * 1024 * 1024 });
  expect(r.overFile).toBe('file-limit');
  expect(r.atFile).toBe('ok');
  expect(r.space1.status).toBe('warn'); // 5 of 6 MB: about 80 % reached
  expect(r.space1.browserRoomBytes).toBeGreaterThan(0); // Chromium reports a quota
  expect(r.overSpace).toBe('space-limit');
  expect(r.check).toBe('space-limit');
  expect(r.fits).toBe('ok');
  expect(r.space2).toMatchObject({ totalBytes: 6 * 1024 * 1024, status: 'full', roomLeftBytes: 0 });
  expect(r.space3.totalBytes).toBe(6 * 1024 * 1024);
});

test('data, pointers and unfinished hashing survive a reload', async ({ page }) => {
  const tmp = await page.evaluate(async () => {
    const h = window.harness;
    const never = () => new Promise<string>(() => undefined); // page closes while hashing
    const st = await h.openStorage({ indexedDB, name: 'e2e-reload', hasher: never });
    const id = await st.putData(new Blob(['unfinished'], { type: 'audio/ogg' }));
    await st.put('takes', { id: 't1', dataRefs: { audio: id } });
    return id;
  });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
  const r = await page.evaluate(async (tmpId) => {
    const st = await window.harness.openStorage({ indexedDB, name: 'e2e-reload' });
    await st.whenSettled();
    return {
      all: await st.listData(),
      take: await st.get('takes', 't1'),
      fin: await st.finalId(tmpId),
      text: await (await st.getData(tmpId))?.blob.text(),
    };
  }, tmp);
  const fin = contentId(Buffer.from('unfinished'));
  expect(r.all.map((d) => d.id)).toEqual([fin]);
  expect(r.all[0]).toMatchObject({ used: true, mimeType: 'audio/ogg' });
  expect(r.take).toEqual({ id: 't1', dataRefs: { audio: fin } });
  expect(r.fin).toBe(fin);
  expect(r.text).toBe('unfinished');
});

test('T05 audio blobs are upgraded to content ids through the layout version', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const h = window.harness;
    const name = 'e2e-upgrade';
    // A v1 (T05) database with two blobs, written with plain IndexedDB.
    const v1 = await h.openStorage({ indexedDB, name, migrations: h.MIGRATIONS.slice(0, 1) });
    const version = v1.schemaVersion;
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const q = indexedDB.open(name, 1);
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    const tx = db.transaction('blobs', 'readwrite');
    for (const id of ['rec-a', 'rec-b']) {
      const blob = new Blob(['old take'], { type: 'audio/webm' });
      tx.objectStore('blobs').put({ id, blob, meta: { mimeType: blob.type, size: blob.size } });
    }
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
    const st = await h.openStorage({ indexedDB, name });
    await st.whenSettled();
    return {
      version,
      upgraded: st.schemaVersion,
      all: await st.listData(),
      a: await st.finalId('rec-a'),
      text: await (await st.getData('rec-b'))?.blob.text(),
    };
  });
  expect(r.version).toBe(1);
  expect(r.upgraded).toBe(3);
  const fin = contentId(Buffer.from('old take'));
  expect(r.all.map((d) => d.id)).toEqual([fin]);
  expect(r.a).toBe(fin);
  expect(r.text).toBe('old take');
});

test('the by-hand benchmark of the phone checklist runs on a picked file', async ({ page }) => {
  await page.locator('#bench-file').setInputFiles({
    name: 'bench.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(1024 * 1024, 7),
  });
  await page.locator('#bench-run').click();
  await expect(page.locator('#bench-out')).toContainText('Done.');
  await expect(page.locator('#bench-out')).toContainText(/chunked-worker: \d+ ms/);
  await expect(page.locator('#bench-out')).not.toContainText('failed');
});

test('settings show the data space, the real room left and both limits', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await openDrawer(page, 'storage');
  await expect(page.getByTestId('data-space')).toBeVisible();
  await expect(page.getByTestId('data-space-summary')).toContainText('Data: 0.0 MB of');
  await expect(page.getByTestId('data-space-room')).toContainText('Room left:');
  await expect(page.getByText('Maximum size per file and per import (MB)')).toBeVisible();
  // Default: the smaller of 1 GB and 50 % of the reported quota (D12).
  const quota = await page.evaluate(async () => (await navigator.storage.estimate()).quota ?? 0);
  const expected = Math.max(1, Math.min(1024, Math.floor((quota * 0.5) / 1048576)));
  const space = page.locator('[data-setting="core.storage.maxDataMb"] input');
  await expect(space).toHaveValue(String(expected));
  await expect(page.locator('[data-setting="core.storage.maxFileMb"] input')).toHaveValue('5');
  // Editable; the data space follows at once and the value is kept after a reload.
  await space.fill('300');
  await space.press('Enter');
  await space.blur();
  await expect(page.getByTestId('data-space-summary')).toContainText('of 300.0 MB');
  // The drawer is in the address: it is open again after a reload.
  await page.reload();
  await expect(page.getByTestId('data-space-summary')).toContainText('of 300.0 MB');
});

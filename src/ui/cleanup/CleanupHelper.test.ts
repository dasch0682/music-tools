import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { MB, createStubStorage, type StorageApi } from '../../core/storage';
import CleanupHelper from './CleanupHelper.svelte';
import SpaceBlocked from './SpaceBlocked.svelte';
import StorageBar from './StorageBar.svelte';

const t = createTranslate(() => 'en', allTables);
const DAY = 24 * 60 * 60 * 1000;
const START = 1_000 * DAY;

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  flushSync();
};
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const qa = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
async function click(el: Element | null | undefined) {
  (el as HTMLElement | null | undefined)?.click();
  flushSync();
  await settle();
}
async function check(el: HTMLElement | undefined, on = true) {
  const input = el as HTMLInputElement;
  input.checked = on;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  await settle();
}
const rowFor = (id: string) => qa('cleanup-row').find((r) => r.dataset.id === id);

interface Fixture {
  st: StorageApi;
  clock: { now: number };
  /** ids */
  oldUnused: string;
  freshUnused: string;
  used: string;
  big: string;
}

/**
 * Four files: one unused for 45 days (freed long ago although stored 200 days ago), one unused
 * for 3 days, one used, one big never-used file stored 2 days ago.
 */
async function fixture(): Promise<Fixture> {
  const clock = { now: START - 200 * DAY };
  const st = createStubStorage({ now: () => clock.now });
  st.setDataLimits({ maxDataBytes: 50 * MB, maxFileBytes: 10 * MB });
  const add = async (text: string, size: number, type = 'audio/webm') =>
    st.finalId(await st.putData(new Blob([text.repeat(size)], { type })));
  const oldUnused = await add('a', MB);
  const used = await add('b', 2 * MB);
  const freshUnused = await add('c', 3 * MB);
  await st.put('takes', { id: 't-old', dataRefs: { audio: oldUnused } });
  await st.put('takes', { id: 't-used', dataRefs: { audio: used } });
  await st.put('takes', { id: 't-fresh', dataRefs: { audio: freshUnused } });
  clock.now = START - 45 * DAY;
  await st.delete('takes', 't-old');
  clock.now = START - 3 * DAY;
  await st.delete('takes', 't-fresh');
  // Never pointed to, stored 2 days ago: counts from when it was stored.
  clock.now = START - 2 * DAY;
  const big = await add('d', 4 * MB, 'application/octet-stream');
  clock.now = START;
  return { st, clock, oldUnused, freshUnused, used, big };
}

function open(st: StorageApi, props: Record<string, unknown> = {}) {
  app = mount(CleanupHelper, {
    target: document.body,
    props: { storage: st, t, onClose: () => undefined, now: () => START, ...props },
  });
  flushSync();
}

describe('storage bar (data only: used / unused / free, limit, real room)', () => {
  it('shows used, unused and free before the limit, the limit and the real room left', async () => {
    const f = await fixture();
    open(f.st);
    await settle();
    expect(q('legend-used')?.textContent).toBe('Used: 2.0 MB');
    expect(q('legend-unused')?.textContent).toBe('Unused: 8.0 MB');
    expect(q('legend-free')?.textContent).toBe('Free before the limit: 40.0 MB');
    expect(q('bar-limit')?.textContent).toContain('50.0 MB');
    expect(q('bar-room')?.textContent).toContain('Real room left:');
    expect(parseFloat(q('bar-used')?.style.flexBasis ?? '')).toBeCloseTo(4);
    expect(parseFloat(q('bar-unused')?.style.flexBasis ?? '')).toBeCloseTo(16);
    expect(parseFloat(q('bar-free')?.style.flexBasis ?? '')).toBeCloseTo(80);
    expect(document.querySelector('[role="img"]')?.getAttribute('aria-label')).toContain(
      'limit of 50.0 MB',
    );
  });

  it('counts only data: settings never change the bar (D11)', async () => {
    const f = await fixture();
    await f.st.put('settings', { id: 'big', text: 'x'.repeat(200_000) } as never);
    await f.st.put('history', { id: 'snap', text: 'y'.repeat(200_000) } as never);
    open(f.st);
    await settle();
    expect(q('legend-used')?.textContent).toBe('Used: 2.0 MB');
    expect(q('legend-unused')?.textContent).toBe('Unused: 8.0 MB');
  });

  it('can be shown without the limit lines', async () => {
    const st = createStubStorage();
    app = mount(StorageBar, {
      target: document.body,
      props: { space: await st.dataSpace(), t, compact: true },
    });
    flushSync();
    expect(q('storage-bar')).not.toBeNull();
    expect(q('bar-limit')).toBeNull();
  });
});

describe("tab 'Unused for over a month'", () => {
  it('lists only data unused for over a month, counted from the last pointer removal, with size and age', async () => {
    const f = await fixture();
    open(f.st);
    await settle();
    const rows = qa('cleanup-row');
    expect(rows.map((r) => r.dataset.id)).toEqual([f.oldUnused]);
    expect(rows[0]?.querySelector('[data-testid="cleanup-size"]')?.textContent).toBe('1.0 MB');
    // Stored 200 days ago, but only unused for 45: the age counts from the pointer removal.
    expect(rows[0]?.querySelector('[data-testid="cleanup-age"]')?.textContent).toBe(
      'Unused for 45 d',
    );
  });

  it('says so when nothing qualifies', async () => {
    const st = createStubStorage();
    open(st);
    await settle();
    expect(q('cleanup-empty')?.textContent).toContain('Nothing has been unused');
  });

  it('listens to a file through an object URL and releases it when stopped', async () => {
    const f = await fixture();
    const createUrl = vi.fn(() => 'blob:test');
    const revokeUrl = vi.fn();
    open(f.st, { createUrl, revokeUrl });
    await settle();
    await click(q('cleanup-listen'));
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(q('cleanup-audio')?.getAttribute('src')).toBe('blob:test');
    await click(q('cleanup-listen'));
    expect(revokeUrl).toHaveBeenCalledWith('blob:test');
    expect(q('cleanup-audio')).toBeNull();
  });

  it('releases a playing file when the dialog closes', async () => {
    const f = await fixture();
    const revokeUrl = vi.fn();
    open(f.st, { createUrl: () => 'blob:x', revokeUrl });
    await settle();
    await click(q('cleanup-listen'));
    if (app) unmount(app);
    app = undefined;
    expect(revokeUrl).toHaveBeenCalledWith('blob:x');
  });
});

describe("tab 'Largest 10 files'", () => {
  it('sorts by size, shows used files without a checkbox and offers unused ones', async () => {
    const f = await fixture();
    open(f.st);
    await settle();
    await click(q('cleanup-tab-largest'));
    expect(qa('cleanup-row').map((r) => r.dataset.id)).toEqual([
      f.big,
      f.freshUnused,
      f.used,
      f.oldUnused,
    ]);
    const used = rowFor(f.used);
    expect(used?.dataset.used).toBe('true');
    expect(used?.querySelector('[data-testid="cleanup-check"]')).toBeNull();
    expect(used?.querySelector('[data-testid="cleanup-used"]')?.textContent).toContain('In use');
    expect(rowFor(f.big)?.querySelector('[data-testid="cleanup-check"]')).not.toBeNull();
    // Not audio: no Listen button.
    expect(rowFor(f.big)?.querySelector('[data-testid="cleanup-listen"]')).toBeNull();
    expect(rowFor(f.used)?.querySelector('[data-testid="cleanup-listen"]')).not.toBeNull();
  });

  it('shows at most ten files', async () => {
    const st = createStubStorage();
    st.setDataLimits({ maxDataBytes: 100 * MB });
    for (let i = 0; i < 12; i++) await st.putData(new Blob([String(i).repeat(100 + i)]));
    await st.whenSettled();
    open(st);
    await settle();
    await click(q('cleanup-tab-largest'));
    expect(qa('cleanup-row')).toHaveLength(10);
  });
});

describe('delete with confirmation', () => {
  it('deletes nothing until the user confirms, and shows the size on the button', async () => {
    const f = await fixture();
    const spy = vi.spyOn(f.st, 'deleteData');
    open(f.st);
    await settle();
    expect(q('cleanup-delete')?.hasAttribute('disabled')).toBe(true);
    await check(rowFor(f.oldUnused)?.querySelector('input') as HTMLElement);
    expect(q('cleanup-delete')?.textContent).toBe('Delete selected (1.0 MB)');
    await click(q('cleanup-delete'));
    expect(q('cleanup-confirm')?.textContent).toContain('1 selected file, 1.0 MB');
    expect(spy).not.toHaveBeenCalled();
    // Cancel keeps everything.
    await click(q('cleanup-confirm-no'));
    expect(spy).not.toHaveBeenCalled();
    expect(q('cleanup-confirm')).toBeNull();
    expect((await f.st.listData()).length).toBe(4);
  });

  it('deletes the selected data after confirmation and refreshes the bar and the list', async () => {
    const f = await fixture();
    const spy = vi.spyOn(f.st, 'deleteData');
    open(f.st);
    await settle();
    await check(rowFor(f.oldUnused)?.querySelector('input') as HTMLElement);
    await click(q('cleanup-delete'));
    await click(q('cleanup-confirm-yes'));
    expect(spy).toHaveBeenCalledWith([f.oldUnused], { confirmed: true });
    expect((await f.st.listData()).map((d) => d.id).sort()).toEqual(
      [f.freshUnused, f.used, f.big].sort(),
    );
    expect(q('cleanup-message')?.textContent).toBe('Deleted 1 file, freed 1.0 MB.');
    expect(qa('cleanup-row')).toHaveLength(0);
    expect(q('legend-unused')?.textContent).toBe('Unused: 7.0 MB');
    expect(q('cleanup-delete')?.textContent).toBe('Delete selected (0.00 MB)');
  });

  it('can delete unused files picked from the Largest tab, in both tabs at once', async () => {
    const f = await fixture();
    open(f.st);
    await settle();
    await check(rowFor(f.oldUnused)?.querySelector('input') as HTMLElement);
    await click(q('cleanup-tab-largest'));
    await check(rowFor(f.big)?.querySelector('input') as HTMLElement);
    expect(q('cleanup-delete')?.textContent).toBe('Delete selected (5.0 MB)');
    await click(q('cleanup-delete'));
    await click(q('cleanup-confirm-yes'));
    expect((await f.st.listData()).map((d) => d.id).sort()).toEqual([f.freshUnused, f.used].sort());
  });

  it('never offers used data, and the store refuses it even if asked', async () => {
    const f = await fixture();
    open(f.st);
    await settle();
    await click(q('cleanup-tab-largest'));
    expect(qa('cleanup-check')).toHaveLength(3); // 4 files, the used one has no checkbox
    expect(rowFor(f.used)?.querySelector('input')).toBeNull();
    await expect(f.st.deleteData([f.used], { confirmed: true })).rejects.toMatchObject({
      code: 'in-use',
    });
  });

  it('deletes nothing and says so when data became used meanwhile', async () => {
    const f = await fixture();
    open(f.st);
    await settle();
    await check(rowFor(f.oldUnused)?.querySelector('input') as HTMLElement);
    await click(q('cleanup-delete'));
    // Something starts using it before the user confirms.
    await f.st.put('takes', { id: 't-new', dataRefs: { audio: f.oldUnused } });
    await click(q('cleanup-confirm-yes'));
    expect((await f.st.listData()).length).toBe(4);
    expect(q('cleanup-message')?.dataset.kind).toBe('error');
    expect(q('cleanup-message')?.textContent).toContain('nothing was deleted');
    // The list was refreshed: it is used now, so it is not offered any more.
    expect(qa('cleanup-row')).toHaveLength(0);
  });

  it('keeps unfinished (temporary id) data out of reach', async () => {
    const st = createStubStorage({
      hasher: () => new Promise<string>(() => undefined),
      now: () => 0,
    });
    await st.putData(new Blob(['pending'], { type: 'audio/webm' }));
    open(st, { now: () => 90 * DAY });
    await settle();
    await click(q('cleanup-tab-largest'));
    expect(qa('cleanup-row')).toHaveLength(1);
    expect(q('cleanup-check')).toBeNull();
    expect(q('cleanup-busy')).not.toBeNull();
  });
});

describe('opening and closing', () => {
  it('closes with the button and with Escape', async () => {
    const onClose = vi.fn();
    open(createStubStorage(), { onClose });
    await settle();
    await click(q('cleanup-close'));
    q('cleanup-helper')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows an error when the data cannot be listed', async () => {
    const st = createStubStorage();
    st.listData = () => Promise.reject(new Error('boom'));
    open(st);
    await settle();
    expect(q('cleanup-load-error')).not.toBeNull();
  });

  it('is available in Spanish and French', async () => {
    const f = await fixture();
    for (const [lang, title] of [
      ['es', 'Liberar espacio'],
      ['fr', 'Libérer de l’espace'],
    ] as const) {
      open(f.st, { t: createTranslate(() => lang, allTables) });
      await settle();
      expect(document.querySelector('#cleanup-title')?.textContent).toBe(title);
      if (app) unmount(app);
      app = undefined;
      document.body.innerHTML = '';
    }
  });
});

describe('space limit notice', () => {
  it('says why nothing was saved and opens the helper', async () => {
    const open = vi.fn();
    app = mount(SpaceBlocked, { target: document.body, props: { t, onCleanup: open } });
    flushSync();
    expect(q('space-blocked')?.textContent).toContain('limit is reached');
    await click(q('space-blocked-open'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('has no button when there is nothing to open', () => {
    app = mount(SpaceBlocked, { target: document.body, props: { t } });
    flushSync();
    expect(q('space-blocked')).not.toBeNull();
    expect(q('space-blocked-open')).toBeNull();
  });
});

describe('cleanup message actions (T44)', () => {
  it('cleanup.bar.limit offers the data space limit', async () => {
    const st = createStubStorage();
    app = mount(StorageBar, { target: document.body, props: { space: await st.dataSpace(), t } });
    flushSync();
    expect(q('bar-limit-action')?.getAttribute('href')).toBe(
      '#/settings/storage/core.storage.maxDataMb',
    );
    expect(q('bar-limit')?.textContent).not.toMatch(/settings/);
  });

  it('cleanup.blocked.message offers the limit and the cleanup helper', () => {
    const open = vi.fn();
    app = mount(SpaceBlocked, { target: document.body, props: { t, onCleanup: open } });
    flushSync();
    expect(q('space-blocked-limit')?.getAttribute('href')).toBe(
      '#/settings/storage/core.storage.maxDataMb',
    );
    q('space-blocked-open')?.click();
    expect(open).toHaveBeenCalledTimes(1);
  });
});

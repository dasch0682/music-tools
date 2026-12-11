import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine } from '../../core/settings';
import { MB, connectDataLimits, createStubStorage, type StorageApi } from '../../core/storage';
import { SettingsScreen } from '../settings';
import DataSpace from './DataSpace.svelte';

const t = createTranslate(() => 'en', allTables);
let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  flushSync();
};

async function storageWith(bytes: number[], limitBytes: number): Promise<StorageApi> {
  const st = createStubStorage();
  st.setDataLimits({ maxDataBytes: limitBytes });
  for (const [i, n] of bytes.entries()) await st.putData(new Blob([String(i).repeat(n)]));
  await st.whenSettled();
  return st;
}

describe('DataSpace', () => {
  it('shows data used, the limit and the real room left, without a notice below 80 %', async () => {
    const st = await storageWith([MB], 10 * MB);
    app = mount(DataSpace, { target: document.body, props: { storage: st, t } });
    await settle();
    expect(q('data-space-summary')?.textContent).toBe('Data: 1.0 MB of 10.0 MB (1.0 MB unused)');
    expect(q('data-space-room')?.textContent).toBe('Room left: 9.0 MB');
    expect(q('data-space-notice')).toBeNull();
  });

  it('shows a notice at about 80 % and when full', async () => {
    const st = await storageWith([8], 10);
    app = mount(DataSpace, { target: document.body, props: { storage: st, t } });
    await settle();
    expect(q('data-space-notice')?.getAttribute('data-status')).toBe('warn');
    unmount(app);
    const full = await storageWith([10], 10);
    app = mount(DataSpace, { target: document.body, props: { storage: full, t } });
    await settle();
    expect(q('data-space-notice')?.getAttribute('data-status')).toBe('full');
    expect(q('data-space-notice')?.textContent).toMatch(/Nothing is deleted automatically/);
  });

  it('is part of the app settings and follows a changed limit', async () => {
    const settings = createSettingsEngine();
    const st = await storageWith([MB], 10 * MB);
    connectDataLimits(settings, st, 400 * MB); // default 200 MB
    app = mount(SettingsScreen, {
      target: document.body,
      props: {
        settings,
        tools: [],
        storage: st,
        t,
        onClose: () => undefined,
        drawer: 'storage' as const,
        onDrawer: () => undefined,
        onBack: () => undefined,
      },
    });
    await settle();
    expect(q('data-space-summary')?.textContent).toContain('of 200.0 MB');
    await settings.set<number>('core.storage.maxDataMb', 'app', 2);
    await settle();
    expect(q('data-space-summary')?.textContent).toContain('of 2.0 MB');
    expect(q('data-space-room')?.textContent).toBe('Room left: 1.0 MB');
    // Both data settings are listed among the app settings.
    const text = document.body.textContent ?? '';
    expect(text).toContain('Maximum space for data');
    expect(text).toContain('Maximum size per file and per import');
  });
  it('shows used, unused and free in the bar and offers the cleanup helper when it can open it', async () => {
    const st = await storageWith([MB], 10 * MB);
    let opened = 0;
    app = mount(DataSpace, {
      target: document.body,
      props: { storage: st, t, onCleanup: () => opened++ },
    });
    await settle();
    expect(q('legend-unused')?.textContent).toBe('Unused: 1.0 MB');
    expect(q('legend-free')?.textContent).toBe('Free before the limit: 9.0 MB');
    (q('open-cleanup') as HTMLElement).click();
    expect(opened).toBe(1);
    unmount(app);
    app = mount(DataSpace, { target: document.body, props: { storage: st, t } });
    await settle();
    expect(q('open-cleanup')).toBeNull();
  });
});

describe('DataSpace message action (T44)', () => {
  it('storage.space.full offers the limit, a partly used space does not', async () => {
    const full = await storageWith([10], 10);
    app = mount(DataSpace, { target: document.body, props: { storage: full, t } });
    await settle();
    expect(q('data-space-limit-action')?.getAttribute('href')).toBe(
      '#/settings/storage/core.storage.maxDataMb',
    );
    unmount(app);
    const warn = await storageWith([8], 10);
    app = mount(DataSpace, { target: document.body, props: { storage: warn, t } });
    await settle();
    expect(q('data-space-limit-action')).toBeNull();
  });
});

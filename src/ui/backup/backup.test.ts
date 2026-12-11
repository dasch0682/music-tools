import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { readBackup } from '../../core/backup';
import { allTables, createTranslate } from '../../core/i18n';
import { createStubStorage, type StorageApi } from '../../core/storage';
import BackupDialog from './BackupDialog.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const t = createTranslate(() => 'en', allTables);
const tick = () => new Promise((r) => setTimeout(r, 30));
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
async function click(el: HTMLElement | null) {
  el?.click();
  flushSync();
  await tick();
  flushSync();
}
async function pick(file: Blob) {
  const input = q('restore-file') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  flushSync();
}
function open(storage: StorageApi, props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(BackupDialog, { target, props: { storage, t, onClose: () => undefined, ...props } });
  flushSync();
}
async function filled() {
  const st = createStubStorage();
  await st.put('tracks', { id: 'k1' });
  await st.put('takes', { id: 't1' });
  await st.putData(new Blob(['abc'], { type: 'audio/webm' }));
  await st.whenSettled();
  return st;
}

describe('BackupDialog', () => {
  it('always warns that clearing browser data erases local data', () => {
    open(createStubStorage());
    expect(q('backup-warning')?.textContent).toMatch(/Clearing the browser's site data/);
    expect(q('backup-warning')?.textContent).toMatch(/erases/);
  });

  it('saves one file with the data and audio', async () => {
    const saveFile = vi.fn();
    open(await filled(), { saveFile });
    await click(q('backup-save'));
    expect(saveFile).toHaveBeenCalledTimes(1);
    const [file, name] = saveFile.mock.calls[0] as [Blob, string];
    expect(name).toMatch(/^mustrain-\d{4}-\d{2}-\d{2}\.mustrain-backup$/);
    const backup = await readBackup(file);
    expect(backup.info.counts).toMatchObject({ tracks: 1, takes: 1, audio: 1 });
    expect(q('backup-saved')).not.toBeNull();
  });

  it('restores chosen parts only and offers a reload', async () => {
    let file: Blob | undefined;
    open(await filled(), { saveFile: (f: Blob) => (file = f) });
    await click(q('backup-save'));
    if (app) unmount(app);
    document.body.innerHTML = '';

    const target = createStubStorage();
    await target.put('takes', { id: 'mine' });
    const onReload = vi.fn();
    open(target, { onReload });
    if (!file) throw new Error('no backup file');
    await pick(file);
    expect(q('restore-info')).not.toBeNull();
    expect(q('restore-replace')?.textContent).toMatch(/only adds/);
    expect(q('restore-replace')?.textContent).not.toMatch(/replaces/);
    (q('restore-part-takes') as HTMLInputElement).click();
    (q('restore-part-audio') as HTMLInputElement).click();
    flushSync();
    await click(q('restore-confirm'));
    expect(q('backup-error')?.textContent ?? '').toBe('');
    expect(q('restore-done')).not.toBeNull();
    expect(q('restore-summary')?.textContent).toMatch(/Added 0 takes, 1 tracks and 0 recordings/);
    expect(q('restore-summary')?.textContent).toMatch(/0 already here/);
    expect((await target.list('tracks')).map((p) => p.id)).toEqual(['k1']);
    expect((await target.list('takes')).map((p) => p.id)).toEqual(['mine']);
    expect(await target.listData()).toEqual([]);
    await click(q('restore-reload'));
    expect(onReload).toHaveBeenCalled();
  });

  it('reports what was added and what was left as it is', async () => {
    let file: Blob | undefined;
    open(await filled(), { saveFile: (f: Blob) => (file = f) });
    await click(q('backup-save'));
    if (app) unmount(app);
    document.body.innerHTML = '';
    const target = createStubStorage();
    await target.put('tracks', { id: 'k1', name: 'mine' } as never);
    open(target);
    if (!file) throw new Error('no backup file');
    await pick(file);
    await click(q('restore-confirm'));
    expect(q('restore-summary')?.textContent).toMatch(
      /Added 1 takes, 0 tracks and 1 recordings\. 1 already here/,
    );
    expect(await target.get('tracks', 'k1')).toEqual({ id: 'k1', name: 'mine' });
  });

  it('shows an error for a file that is not a backup and changes nothing', async () => {
    const target = createStubStorage();
    open(target);
    await pick(new Blob(['not a backup file at all']));
    expect(q('backup-error')?.textContent).toMatch(/not a Music Training backup/);
    expect(q('restore-confirm')).toBeNull();
  });
});

describe('BackupDialog message actions (T44)', () => {
  it('backup.warning and backup.save.hint lead to the Settings file entry', () => {
    open(createStubStorage());
    for (const id of ['backup-warning-action', 'backup-save-hint-action']) {
      expect(q(id)?.getAttribute('href'), id).toBe('#/settings/storage/settingsFile');
      expect(q(id)?.getAttribute('aria-label'), id).toMatch(/^Settings file/);
    }
  });
});

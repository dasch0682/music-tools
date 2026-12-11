import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import StorageEntries from './StorageEntries.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

function render(lang = 'en') {
  const run = {
    onBackup: vi.fn(),
    onRestore: vi.fn(),
    onSettingsFile: vi.fn(),
    onHistory: vi.fn(),
  };
  app = mount(StorageEntries, {
    target: document.body,
    props: { t: createTranslate(() => lang, allTables), ...run },
  });
  flushSync();
  return run;
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('StorageEntries (T43, SPEC §13 D29)', () => {
  it('has a data group and a settings group, each its own headed list, then the footer', () => {
    render();
    const data = q('group-data');
    const settings = q('group-settings');
    expect(data?.querySelector('h3')?.textContent).toBe('Your sounds (data)');
    expect(settings?.querySelector('h3')?.textContent).toBe('Your settings and presets');
    expect(data?.querySelectorAll('ul')).toHaveLength(1);
    expect(settings?.querySelectorAll('ul')).toHaveLength(1);
    const ids = (el: Element | null | undefined) =>
      [...(el?.querySelectorAll('button') ?? [])].map((b) => b.dataset.testid);
    expect(ids(data)).toEqual(['open-backup', 'open-restore']);
    expect(ids(settings)).toEqual(['open-settings-file', 'open-history']);
    // Order: data group, settings group, footer.
    expect(data?.compareDocumentPosition(settings as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(settings?.compareDocumentPosition(q('storage-two-files') as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(q('storage-two-files')?.textContent).toBe(
      'These are two separate files. To change device, you need both.',
    );
  });

  it('keeps the channels apart: data entries never open a settings dialog and the reverse (D8)', () => {
    const run = render();
    for (const id of ['open-backup', 'open-restore']) {
      q(id)?.click();
      expect(run.onSettingsFile).not.toHaveBeenCalled();
      expect(run.onHistory).not.toHaveBeenCalled();
    }
    expect(run.onBackup).toHaveBeenCalledOnce();
    expect(run.onRestore).toHaveBeenCalledOnce();
    for (const id of ['open-settings-file', 'open-history']) q(id)?.click();
    expect(run.onSettingsFile).toHaveBeenCalledOnce();
    expect(run.onHistory).toHaveBeenCalledOnce();
    expect(run.onBackup).toHaveBeenCalledOnce();
    expect(run.onRestore).toHaveBeenCalledOnce();
  });

  it('is labelled in French', () => {
    render('fr');
    expect(q('open-backup')?.textContent).toContain('Sauvegarder prises, pistes et audio');
    expect(q('open-restore')?.textContent).toContain('Restaurer une sauvegarde');
    expect(q('open-history')?.textContent).toContain('Historique des réglages');
  });

  it('leaves out an entry without a handler, and a whole group when empty', () => {
    app = mount(StorageEntries, {
      target: document.body,
      props: { t: createTranslate(() => 'en', allTables), onSettingsFile: () => undefined },
    });
    flushSync();
    expect(q('group-data')).toBeNull();
    expect(q('open-history')).toBeNull();
    expect(q('open-settings-file')).not.toBeNull();
  });
});

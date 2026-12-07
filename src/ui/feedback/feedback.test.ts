import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import {
  buildContext,
  buildSnapshot,
  parseFeedbackFile,
  readEnvironment,
  feedbackPreview,
} from '../../core/feedback';
import FeedbackDialog from './FeedbackDialog.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const t = createTranslate(() => 'en', allTables);
const tick = () => new Promise((r) => setTimeout(r, 30));
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const context = buildContext(
  { view: 'all-tools', tool: 'drone' },
  'en',
  readEnvironment({
    navigator: { userAgent: 'UA' },
    innerWidth: 390,
    innerHeight: 800,
    devicePixelRatio: 2,
  }),
);
const snapshot = buildSnapshot({ entries: [], presets: [] }, new Date(0));

function open(props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(FeedbackDialog, {
    target,
    props: { t, context, snapshot, onClose: () => undefined, ...props },
  });
  flushSync();
}
function type(text: string) {
  const el = q('feedback-text') as HTMLTextAreaElement;
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}
async function pick(file: File) {
  const input = q('feedback-screenshot') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  flushSync();
}
const png = (size = 10) => new File([new Uint8Array(size)], 'shot.png', { type: 'image/png' });

describe('FeedbackDialog', () => {
  it('needs text, then updates the preview live', () => {
    open();
    expect(q('feedback-required')).not.toBeNull();
    expect((q('feedback-send-link') as HTMLButtonElement).disabled).toBe(true);
    expect((q('feedback-send-file') as HTMLButtonElement).disabled).toBe(true);
    type('Hello there');
    expect(q('feedback-required')).toBeNull();
    expect(q('feedback-preview')?.textContent).toContain('Hello there');
    expect(q('feedback-preview')?.textContent).toContain('### Settings snapshot');
    expect((q('feedback-send-link') as HTMLButtonElement).disabled).toBe(false);
    type('Changed');
    expect(q('feedback-preview')?.textContent).toContain('Changed');
    expect(q('feedback-preview')?.textContent).not.toContain('Hello there');
  });

  it('has the snapshot ticked by default and drops it from the preview when unticked', () => {
    open();
    const box = q('feedback-snapshot') as HTMLInputElement;
    expect(box.checked).toBe(true);
    type('x');
    box.click();
    flushSync();
    expect(q('feedback-preview')?.textContent).not.toContain('Settings snapshot');
  });

  it('opens the link given by the preview, only after the user chooses it', () => {
    const openLink = vi.fn();
    open({ openLink });
    type('Needle jumps');
    expect(openLink).not.toHaveBeenCalled();
    q('feedback-send-link')?.click();
    flushSync();
    expect(openLink).toHaveBeenCalledTimes(1);
    const url = new URL(openLink.mock.calls[0]?.[0] as string);
    expect(url.searchParams.get('labels')).toBe('feedback');
    expect(feedbackPreview({ category: 'bug', text: 'Needle jumps', context, snapshot })).toContain(
      url.searchParams.get('body'),
    );
    expect(q('feedback-done')).not.toBeNull();
  });

  it('with a long text offers the file and explains why not the link', () => {
    open();
    type('word '.repeat(600));
    expect((q('feedback-send-link') as HTMLButtonElement).disabled).toBe(true);
    expect(q('feedback-link-why')?.textContent).toMatch(/limit is 2000/);
    expect((q('feedback-send-file') as HTMLButtonElement).disabled).toBe(false);
  });

  it('with a screenshot shows a thumbnail, offers only the file and writes it into the file', async () => {
    const saveFile = vi.fn();
    open({ saveFile });
    type('See picture');
    await pick(png(64));
    expect(q('feedback-thumb')?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect((q('feedback-send-link') as HTMLButtonElement).disabled).toBe(true);
    expect(q('feedback-link-why')?.textContent).toMatch(/screenshot/i);
    expect(q('feedback-preview')?.textContent).toContain('Screenshot: shot.png');
    q('feedback-send-file')?.click();
    flushSync();
    expect(saveFile).toHaveBeenCalledTimes(1);
    const [blob, name] = saveFile.mock.calls[0] as [Blob, string];
    expect(name).toMatch(/\.mustrain-feedback\.json$/);
    const parsed = parseFeedbackFile(await blob.text());
    expect(parsed.screenshot?.name).toBe('shot.png');
    expect(parsed.screenshot?.size).toBe(64);
    expect(parsed.text).toBe('See picture');
    q('feedback-screenshot-remove')?.click();
    flushSync();
    expect(q('feedback-thumb')).toBeNull();
    expect((q('feedback-send-link') as HTMLButtonElement).disabled).toBe(false);
  });

  it('refuses a wrong type and a too large screenshot', async () => {
    open();
    await pick(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
    expect(q('feedback-screenshot-error')?.textContent).toMatch(/PNG, JPEG or WebP/);
    expect(q('feedback-thumb')).toBeNull();
    await pick(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }));
    expect(q('feedback-screenshot-error')?.textContent).toMatch(/larger than 5 MB/);
    expect(q('feedback-thumb')).toBeNull();
  });

  it('makes no network request and writes nothing to storage, with either output', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const beacon = vi.fn();
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const idbOpen = vi.fn();
    vi.stubGlobal('indexedDB', { open: idbOpen });
    document.cookie = '';
    open({ openLink: () => undefined, saveFile: () => undefined });
    type('Privacy check');
    await pick(png());
    q('feedback-screenshot-remove')?.click();
    flushSync();
    q('feedback-send-link')?.click();
    q('feedback-send-file')?.click();
    flushSync();
    await tick();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(idbOpen).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
    vi.unstubAllGlobals();
  });

  it('opens the page in a new tab with noopener by default', () => {
    const win = vi.spyOn(window, 'open').mockReturnValue(null);
    open();
    type('Default open');
    q('feedback-send-link')?.click();
    flushSync();
    expect(win).toHaveBeenCalledTimes(1);
    const [url, target, features] = win.mock.calls[0] as [string, string, string];
    expect(url).toMatch(/^https:\/\/github\.com\/dasch0682\/mustrain\/issues\/new\?/);
    expect(target).toBe('_blank');
    expect(features).toContain('noopener');
  });

  it('hides the snapshot tick when no settings are available', () => {
    open({ snapshot: undefined });
    expect(q('feedback-snapshot')).toBeNull();
    type('x');
    expect(q('feedback-preview')?.textContent).not.toContain('Settings snapshot');
  });
});

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPresets } from '../presets';
import { APP_VERSION, SETTINGS_SCHEMA_VERSION } from '../schema';
import { createSettingsEngine } from '../settings';
import { createStubStorage } from '../storage';
import {
  FEEDBACK_FILE_FORMAT,
  FeedbackFileError,
  MAX_FEEDBACK_LINK_LENGTH,
  MAX_SCREENSHOT_BYTES,
  buildContext,
  buildFeedbackFile,
  buildIssueUrl,
  buildSnapshot,
  checkScreenshot,
  feedbackBody,
  feedbackFileText,
  feedbackPreview,
  feedbackTitle,
  offerLink,
  parseFeedbackFile,
  readEnvironment,
  type FeedbackDraft,
  type FeedbackScreenshot,
} from './index';

const env = readEnvironment({
  navigator: { userAgent: 'TestAgent/1.0 (Phone)' },
  innerWidth: 390,
  innerHeight: 844,
  devicePixelRatio: 3,
});
const context = buildContext({ view: 'preset', tool: 'tuner', mode: 'listen' }, 'es', env);
const draft = (extra: Partial<FeedbackDraft> = {}): FeedbackDraft => ({
  category: 'bug',
  text: 'The tuner needle jumps.',
  context,
  ...extra,
});
const shot: FeedbackScreenshot = { name: 's.png', type: 'image/png', size: 2048, data: 'AAAA' };

describe('context builder', () => {
  it('holds screen, tab, scope, versions, language, browser and screen size', () => {
    expect(context).toEqual({
      view: 'preset',
      tool: 'tuner',
      mode: 'listen',
      appVersion: APP_VERSION,
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      language: 'es',
      userAgent: 'TestAgent/1.0 (Phone)',
      viewportWidth: 390,
      viewportHeight: 844,
      pixelRatio: 3,
      orientation: 'portrait',
    });
  });

  it('reports landscape and rounds the viewport', () => {
    const e = readEnvironment({
      navigator: { userAgent: 'x' },
      innerWidth: 800.4,
      innerHeight: 400,
      devicePixelRatio: 0,
    });
    expect(e).toMatchObject({ viewportWidth: 800, orientation: 'landscape', pixelRatio: 1 });
  });

  it('leaves out tool and mode on the launch screen, and has no name, id or location', () => {
    const c = buildContext({ view: 'launch' }, 'en', env);
    expect('tool' in c).toBe(false);
    expect('mode' in c).toBe(false);
    const keys = Object.keys(context).join(' ');
    expect(keys).not.toMatch(/name|account|user(?!Agent)|location|geo|id$/i);
  });

  it('does not include the preset name: only the scope kind', () => {
    // A preset's name never reaches the builder; the whole text has no trace of it.
    const text = feedbackPreview(draft());
    expect(text).toContain('a preset');
    expect(Object.keys(context)).not.toContain('preset');
  });

  it('reads the plain user-agent string, not userAgentData', () => {
    const e = readEnvironment({
      navigator: { userAgent: 'UA', userAgentData: { brands: [{ brand: 'X' }] } } as never,
      innerWidth: 1,
      innerHeight: 2,
      devicePixelRatio: 1,
    });
    expect(Object.keys(e)).not.toContain('userAgentData');
    expect(e.userAgent).toBe('UA');
  });
});

describe('settings snapshot', () => {
  it('holds only settings and presets, with schema and app versions, none of the data', async () => {
    const storage = createStubStorage();
    // Audio, takes, tracks and a piece's content in the store.
    const audioId = await storage.putData(new Blob(['SECRET-AUDIO-BYTES'], { type: 'audio/webm' }));
    await storage.put('takes', { id: 'take1', dataRefs: { audio: audioId } });
    await storage.put('tracks', { id: 'track1', pieceId: 'piece-content-1' });
    await storage.whenSettled();
    const settings = createSettingsEngine();
    settings.register({
      id: 'a.n',
      type: 'number',
      default: 1,
      levels: ['app', 'preset', 'tool', 'piece'],
      labelKey: 'x',
    });
    await settings.set('a.n', 'app', 5);
    await settings.set('a.n', 'piece', 7, { piece: 'piece-content-1' });
    const presets = createPresets({ storage, settings });
    await presets.saveAs({ name: 'Guitar', toolIds: ['tuner'], source: { kind: 'all' } });

    const snap = buildSnapshot({ entries: settings.entries(), presets: presets.list() });
    expect(snap.schemaVersion).toBe(SETTINGS_SCHEMA_VERSION);
    expect(snap.appVersion).toBe(APP_VERSION);
    expect(Object.keys(snap).sort()).toEqual(
      ['app', 'appVersion', 'createdAt', 'entries', 'format', 'presets', 'schemaVersion'].sort(),
    );
    const json = JSON.stringify(snap);
    expect(json).toContain('"a.n"');
    expect(json).not.toContain('SECRET-AUDIO-BYTES');
    expect(json).not.toContain(audioId);
    expect(json).not.toContain('take1');
    expect(json).not.toContain('track1');
    expect(json).not.toContain('dataRefs');
  });
});

describe('preview text', () => {
  it('has a title with the category and the first line, and a context block', () => {
    expect(feedbackTitle(draft())).toBe('[bug] The tuner needle jumps.');
    const long = feedbackTitle(draft({ text: 'x'.repeat(200) }));
    expect(long.length).toBeLessThan(90);
    const body = feedbackBody(draft());
    expect(body).toContain('The tuner needle jumps.');
    expect(body).toContain('- Browser: TestAgent/1.0 (Phone)');
    expect(body).toContain('- Viewport: 390x844, pixel ratio 3, portrait');
    expect(body).toContain(`- Settings schema version: ${SETTINGS_SCHEMA_VERSION}`);
    expect(body).toContain('tab: tuner');
  });

  it('shows the snapshot only when ticked', () => {
    const snapshot = buildSnapshot({ entries: [], presets: [] }, new Date(0));
    expect(feedbackBody(draft())).not.toContain('Settings snapshot');
    expect(feedbackBody(draft({ snapshot }))).toContain('### Settings snapshot');
  });
});

describe('GitHub link builder', () => {
  it('has the repo, encoded title and body (the preview body) and the label feedback', () => {
    const d = draft({ text: 'Line one & more?\nSecond line' });
    const url = new URL(buildIssueUrl(d));
    expect(url.origin + url.pathname).toBe('https://github.com/dasch0682/mustrain/issues/new');
    expect(url.searchParams.get('title')).toBe(feedbackTitle(d));
    expect(url.searchParams.get('body')).toBe(feedbackBody(d));
    expect(url.searchParams.get('labels')).toBe('feedback');
  });

  it('offers the link up to the limit and not beyond it', () => {
    const small = offerLink(draft());
    expect(small.offered).toBe(true);
    expect(MAX_FEEDBACK_LINK_LENGTH).toBe(2000);
    if (small.offered) expect(small.url.length).toBeLessThanOrEqual(2000);

    const big = offerLink(draft({ text: 'word '.repeat(600) }));
    expect(big).toMatchObject({ offered: false, reason: 'too-long' });
    expect(big.length).toBeGreaterThan(2000);
  });

  it('switches from offered to not offered exactly at the limit', () => {
    const at = (n: number) => offerLink(draft({ text: 'a'.repeat(n) }));
    let n = 0;
    while (at(n + 1).offered) n++;
    expect(at(n).length).toBeLessThanOrEqual(MAX_FEEDBACK_LINK_LENGTH);
    expect(at(n + 1).length).toBeGreaterThan(MAX_FEEDBACK_LINK_LENGTH);
    expect(at(n + 1).offered).toBe(false);
  });

  it('never offers the link with a screenshot', () => {
    expect(offerLink(draft({ screenshot: shot }))).toMatchObject({
      offered: false,
      reason: 'screenshot',
    });
  });
});

describe('feedback file', () => {
  const snapshot = buildSnapshot({ entries: [], presets: [] }, new Date(0));

  it('is versioned and holds category, text, context, snapshot and screenshot', () => {
    const file = buildFeedbackFile(draft({ snapshot, screenshot: shot }), new Date(0));
    expect(file).toMatchObject({
      app: 'mustrain-feedback',
      format: FEEDBACK_FILE_FORMAT,
      category: 'bug',
      text: 'The tuner needle jumps.',
      context,
      snapshot,
      screenshot: shot,
    });
    const bare = buildFeedbackFile(draft(), new Date(0));
    expect('snapshot' in bare).toBe(false);
    expect('screenshot' in bare).toBe(false);
  });

  it('has content equal to the preview', () => {
    for (const d of [draft(), draft({ snapshot }), draft({ snapshot, screenshot: shot })]) {
      const back = parseFeedbackFile(feedbackFileText(buildFeedbackFile(d)));
      expect(feedbackPreview(back)).toBe(feedbackPreview(d));
      expect(back).toEqual(d);
    }
  });

  it('refuses other files and files from a newer format', () => {
    const code = (text: string) => {
      try {
        parseFeedbackFile(text);
      } catch (e) {
        return e instanceof FeedbackFileError ? e.code : 'other';
      }
      return 'ok';
    };
    expect(code('nope')).toBe('format');
    expect(code('{"app":"other","format":1}')).toBe('format');
    expect(
      code('{"app":"mustrain-feedback","format":1,"category":"x","text":"","context":{}}'),
    ).toBe('format');
    const newer = { ...buildFeedbackFile(draft()), format: FEEDBACK_FILE_FORMAT + 1 };
    expect(code(JSON.stringify(newer))).toBe('format-version');
  });

  it('keeps a sample file per format version for the importer (T31)', () => {
    const dir = join(__dirname, 'samples');
    const samples = readdirSync(dir).filter((f) => f.endsWith('.json'));
    for (let v = 1; v <= FEEDBACK_FILE_FORMAT; v++) {
      expect(
        samples.some((f) => f.startsWith(`v${v}-`)),
        `sample for format ${v}`,
      ).toBe(true);
    }
    for (const name of samples) {
      const text = readFileSync(join(dir, name), 'utf8');
      const format = (JSON.parse(text) as { format: number }).format;
      expect(name.startsWith(`v${format}-`)).toBe(true);
      const parsed = parseFeedbackFile(text);
      expect(feedbackPreview(parsed)).toContain(parsed.text.trim());
    }
  });
});

describe('screenshot check', () => {
  it('accepts PNG, JPEG, WebP up to the size limit', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
      expect(checkScreenshot({ type, size: 1000 })).toEqual({ ok: true });
    }
    expect(checkScreenshot({ type: 'image/png', size: MAX_SCREENSHOT_BYTES })).toEqual({
      ok: true,
    });
  });
  it('refuses other types and too large files', () => {
    expect(checkScreenshot({ type: 'application/pdf', size: 10 })).toEqual({
      ok: false,
      reason: 'type',
    });
    expect(checkScreenshot({ type: 'image/svg+xml', size: 10 })).toEqual({
      ok: false,
      reason: 'type',
    });
    expect(checkScreenshot({ type: 'image/png', size: MAX_SCREENSHOT_BYTES + 1 })).toEqual({
      ok: false,
      reason: 'size',
    });
  });
});

describe('no screen capture, no new setting', () => {
  const sources = readdirSync(__dirname)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => readFileSync(join(__dirname, f), 'utf8'));

  it('does not use screen-capture, network or storage APIs', () => {
    const all = sources.join('\n');
    expect(all).not.toMatch(/getDisplayMedia|html2canvas|\bfetch\(|XMLHttpRequest|sendBeacon/);
    expect(all).not.toMatch(/localStorage|sessionStorage|indexedDB|from '\.\.\/storage'/);
  });

  it('registers no setting (schema version unchanged by this ticket)', () => {
    expect(readdirSync(__dirname)).not.toContain('settings.ts');
    expect(sources.join('\n')).not.toMatch(/SettingDef|\.register\(/);
  });
});

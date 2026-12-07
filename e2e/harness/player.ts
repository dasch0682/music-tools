/**
 * Playwright-only page (built when `MUSTRAIN_E2E_HARNESS=1`, see vite.config.ts): mounts the
 * shared Player (T22) on the in-memory store, with the browser's real media element and Web
 * Audio decoder. `window.player` lets the test pick a source and read what happened.
 */
import { mount } from 'svelte';
import '../../src/app.css';
import { allTables, createTranslate } from '../../src/core/i18n';
import { encodeWav, type PlayerSource } from '../../src/core/player';
import { createStubStorage, type DataId } from '../../src/core/storage';
import { Player } from '../../src/ui/player';

const storage = createStubStorage();
const t = createTranslate(() => 'en', allTables);
const saved: DataId[] = [];
const target = document.querySelector('#player') as HTMLElement;
let app: ReturnType<typeof mount> | undefined;

/** `seconds` of a 440 Hz sine, mono 16-bit WAV. */
function sineWav(seconds: number, rate = 8000): Blob {
  const n = Math.round(seconds * rate);
  const ch = new Float32Array(n).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / rate));
  return encodeWav([ch], rate);
}

function show(source: PlayerSource) {
  if (app) target.replaceChildren();
  app = mount(Player, {
    target,
    props: { t, source, storage, onSaved: (id: DataId) => saved.push(id) },
  });
}

const player = {
  storage,
  saved,
  /** Store a sine WAV and show it by id. */
  async showStored(seconds: number): Promise<DataId> {
    const id = await storage.putData(sineWav(seconds));
    show({ kind: 'data', id });
    return id;
  },
  /** Show a sine WAV as a picked file (not stored). */
  showFile(seconds: number): void {
    show({ kind: 'file', file: new File([sineWav(seconds)], 'tone.wav', { type: 'audio/wav' }) });
  },
  media: () => document.querySelector('audio') as HTMLAudioElement,
};

declare global {
  interface Window {
    player: typeof player;
  }
}
window.player = player;
document.body.dataset.ready = 'yes';

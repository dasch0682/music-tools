import { mount } from 'svelte';
import App from './App.svelte';
import { openAppSettings } from './core/settings';
import { openStorage } from './core/storage';

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app element');
const root = target;

/** Load the persisted settings first, so the first screen already uses them. */
async function start() {
  const settings = await openAppSettings(
    () => openStorage(),
    (error) => console.warn('Storage unavailable; settings are not saved.', error),
  );
  mount(App, { target: root, props: { settings } });
}

void start();

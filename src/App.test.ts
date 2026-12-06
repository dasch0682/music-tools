import { describe, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import App from './App.svelte';
import { APP_NAME } from './core/app';

describe('App', () => {
  it('renders the app name', () => {
    const target = document.createElement('div');
    const app = mount(App, { target });
    expect(target.querySelector('h1')?.textContent).toBe(APP_NAME);
    unmount(app);
  });
});

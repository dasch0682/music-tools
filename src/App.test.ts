import { describe, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import App from './App.svelte';

describe('App', () => {
  it('shows the launch screen with All tools', () => {
    const target = document.createElement('div');
    const app = mount(App, { target });
    expect(target.querySelector('[data-testid="launch-all"]')).not.toBeNull();
    unmount(app);
  });
});

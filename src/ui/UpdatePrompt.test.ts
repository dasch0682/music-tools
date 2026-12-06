import { mount, unmount } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import UpdatePrompt from './UpdatePrompt.svelte';

describe('UpdatePrompt', () => {
  it('shows the message and calls back on update and later', () => {
    const onUpdate = vi.fn();
    const onLater = vi.fn();
    const c = mount(UpdatePrompt, {
      target: document.body,
      props: { message: 'New', updateLabel: 'Go', laterLabel: 'Not now', onUpdate, onLater },
    });
    expect(document.body.textContent).toContain('New');
    document.querySelector<HTMLButtonElement>('[data-testid="update-now"]')?.click();
    document.querySelector<HTMLButtonElement>('[data-testid="update-later"]')?.click();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onLater).toHaveBeenCalledTimes(1);
    void unmount(c);
  });
});

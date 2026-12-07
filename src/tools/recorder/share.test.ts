import { describe, expect, it, vi } from 'vitest';
import { canShareFile, shareFile, type ShareEnv } from './share';

const file = () => new File(['abc'], 'Take 1.webm', { type: 'audio/webm' });

describe('export / share', () => {
  it('cannot share without the Web Share API', () => {
    expect(canShareFile({ download: vi.fn() }, file())).toBe(false);
  });

  it('shares the file when the browser can', async () => {
    const env: ShareEnv = {
      canShare: () => true,
      share: vi.fn(async () => undefined),
      download: vi.fn(),
    };
    expect(await shareFile(env, file(), 'Take 1')).toBe('shared');
    expect(env.share).toHaveBeenCalledWith({ files: [expect.any(File)], title: 'Take 1' });
    expect(env.download).not.toHaveBeenCalled();
  });

  it('a dismissed share sheet does nothing else', async () => {
    const env: ShareEnv = {
      canShare: () => true,
      share: () => Promise.reject(new DOMException('no', 'AbortError')),
      download: vi.fn(),
    };
    expect(await shareFile(env, file())).toBe('cancelled');
    expect(env.download).not.toHaveBeenCalled();
  });

  it('downloads when sharing is not possible or fails', async () => {
    const download = vi.fn();
    expect(await shareFile({ canShare: () => false, share: vi.fn(), download }, file())).toBe(
      'downloaded',
    );
    const failing: ShareEnv = {
      canShare: () => true,
      share: () => Promise.reject(new Error('nope')),
      download,
    };
    expect(await shareFile(failing, file())).toBe('downloaded');
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('a throwing canShare counts as "cannot share"', () => {
    const env: ShareEnv = {
      canShare: () => {
        throw new TypeError('bad');
      },
      share: vi.fn(),
      download: vi.fn(),
    };
    expect(canShareFile(env, file())).toBe(false);
  });
});

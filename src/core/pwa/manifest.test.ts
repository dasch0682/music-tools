import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_NAME } from '../app';
import { BASE_PATH, SW_SCOPE } from '../deploy';
import { buildManifest } from './manifest';

describe('manifest', () => {
  const m = buildManifest();

  it('is installable: name, standalone display, start URL inside scope', () => {
    expect(m.name).toBe(APP_NAME);
    expect(m.display).toBe('standalone');
    expect(m.scope).toBe(SW_SCOPE);
    expect(m.start_url).toBe(BASE_PATH);
  });

  it('has 192 and 512 icons plus a maskable one, all under the base path and present on disk', () => {
    const sizes = m.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of m.icons) {
      expect(icon.src.startsWith(BASE_PATH)).toBe(true);
      expect(existsSync(join(process.cwd(), 'public', icon.src.slice(BASE_PATH.length)))).toBe(
        true,
      );
    }
  });
});

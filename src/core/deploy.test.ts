import { describe, expect, it } from 'vitest';
import { BASE_PATH, SW_SCOPE, SW_URL } from './deploy';
import config from '../../vite.config';

describe('deploy paths', () => {
  it('serves the app under /music-tools/', () => {
    expect(BASE_PATH).toBe('/music-tools/');
  });

  it('uses the same path for Vite base and service-worker scope', () => {
    expect(config.base).toBe(BASE_PATH);
    expect(SW_SCOPE).toBe(BASE_PATH);
  });

  it('places the service-worker script inside its scope', () => {
    expect(SW_URL.startsWith(SW_SCOPE)).toBe(true);
  });
});

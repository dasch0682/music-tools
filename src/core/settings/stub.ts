import { createSettingsEngine } from './engine';
import type { SettingsApi } from './types';

/**
 * In-memory settings: the real cascade engine (T06) without persistence. Nothing is stored.
 * Use it in tests and where no storage is available; the app uses `openAppSettings`.
 */
export function createStubSettings(): SettingsApi {
  return createSettingsEngine();
}

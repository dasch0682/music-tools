import { createToolRegistry, type ToolRegistry } from './core/tools';

/**
 * The app's tool registry. Tool tickets register their tools here. It is a separate module so
 * the settings registry (`appSettings.ts`) and its CI check (T27) see the same tools as the app.
 */
export function createAppToolRegistry(): ToolRegistry {
  const registry = createToolRegistry();
  // No tools are registered yet; the tool tickets register theirs here.
  return registry;
}

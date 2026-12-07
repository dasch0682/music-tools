import { createToolRegistry, type ToolRegistry } from './core/tools';
import { droneTool } from './tools/drone';
import { looperTool } from './tools/looper';
import { metronomeTool } from './tools/metronome';
import { recorderTool } from './tools/recorder';
import { tunerTool } from './tools/tuner';

/**
 * The app's tool registry. Tool tickets register their tools here. It is a separate module so
 * the settings registry (`appSettings.ts`) and its CI check (T27) see the same tools as the app.
 */
export function createAppToolRegistry(): ToolRegistry {
  const registry = createToolRegistry();
  // Tool tickets register their tools here, in "All tools" order.
  registry.register(tunerTool);
  registry.register(metronomeTool);
  registry.register(droneTool);
  registry.register(recorderTool);
  registry.register(looperTool);
  return registry;
}

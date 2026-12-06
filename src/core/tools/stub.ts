import type { ToolDefinition, ToolRegistry } from './types';

/** In-memory tool registry. T02 (#2) may extend it; the `ToolRegistry` interface stays. */
export function createToolRegistry(): ToolRegistry {
  const tools = new Map<string, ToolDefinition>();
  return {
    register: (tool) => {
      if (tools.has(tool.id)) throw new Error(`Tool already registered: ${tool.id}`);
      tools.set(tool.id, tool);
    },
    get: (id) => tools.get(id),
    list: () => [...tools.values()],
  };
}

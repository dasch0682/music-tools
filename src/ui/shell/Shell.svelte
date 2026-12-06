<script lang="ts">
  import type { SettingsApi } from '../../core/settings';
  import type { ToolContext, ToolDefinition } from '../../core/tools';
  import { SettingsScreen } from '../settings';
  import LaunchScreen from './LaunchScreen.svelte';
  import TabBar from './TabBar.svelte';
  import TopBar from './TopBar.svelte';
  import type { Translate } from '../../core/i18n';
  import type { PresetSummary, ShellView } from './types';

  interface Props {
    /** All registered tools, in "All tools" order. */
    tools: readonly ToolDefinition[];
    presets: readonly PresetSummary[];
    /** Preset to open at start; skips the launch screen. Ignored if it does not exist. */
    defaultPresetId?: string | undefined;
    languages: readonly string[];
    language: string;
    t: Translate;
    onLanguage: (lang: string) => void;
    /** Called when a tool tab is shown (true) or left for a non-tool screen (false). */
    onToolShown?: (shown: boolean) => void;
    /** Called when a tool's tab is left (other tab, other preset, launch screen): stop its sound. */
    onToolLeft?: (toolId: string) => void;
    /** Settings cascade; when given, the top bar opens the detailed settings menu (SPEC §5). */
    settings?: SettingsApi | undefined;
  }
  let {
    tools,
    presets,
    defaultPresetId,
    languages,
    language,
    t,
    onLanguage,
    onToolShown,
    onToolLeft,
    settings,
  }: Props = $props();

  let settingsOpen = $state(false);
  const currentPreset = $derived.by(() => {
    const v = view;
    return v.kind === 'preset' ? presets.find((p) => p.id === v.id) : undefined;
  });

  function initialView(): ShellView {
    return defaultPresetId && presets.some((p) => p.id === defaultPresetId)
      ? { kind: 'preset', id: defaultPresetId }
      : { kind: 'launch' };
  }

  let view: ShellView = $state(initialView());
  let selectedTool: string | undefined = $state();
  let modes: Record<string, string> = $state({});

  const visibleTools = $derived.by(() => {
    if (view.kind === 'all') return tools;
    if (view.kind === 'preset') {
      const id = view.id;
      const preset = presets.find((p) => p.id === id);
      return (preset?.toolIds ?? [])
        .map((id) => tools.find((tool) => tool.id === id))
        .filter((tool): tool is ToolDefinition => tool !== undefined);
    }
    return [];
  });
  const activeTool = $derived(
    visibleTools.find((tool) => tool.id === selectedTool) ?? visibleTools[0],
  );
  const switcherValue = $derived(
    view.kind === 'preset' ? `preset:${view.id}` : view.kind === 'all' ? 'all' : 'launch',
  );

  $effect(() => {
    onToolShown?.(activeTool !== undefined);
  });

  let shownId: string | undefined;
  let shownKey = '';
  $effect(() => {
    const id = activeTool?.id;
    const key = `${switcherValue}/${id}`;
    if (shownId !== undefined && shownKey !== key) onToolLeft?.(shownId);
    shownId = id;
    shownKey = key;
  });

  function open(next: ShellView) {
    view = next;
    selectedTool = undefined;
  }
  function onSwitch(value: string) {
    if (value === 'all') open({ kind: 'all' });
    else if (value.startsWith('preset:')) open({ kind: 'preset', id: value.slice(7) });
    else open({ kind: 'launch' });
  }

  function contextFor(tool: ToolDefinition): ToolContext {
    let handlers: ((actionId: string) => void)[] = [];
    return {
      toolId: tool.id,
      scope: view.kind === 'preset' ? { preset: view.id, tool: tool.id } : { tool: tool.id },
      get mode() {
        return modes[tool.id] ?? tool.modes?.[0]?.id;
      },
      setMode: (id) => {
        modes[tool.id] = id;
      },
      onAction: (handler) => {
        handlers.push(handler);
        return () => {
          handlers = handlers.filter((h) => h !== handler);
        };
      },
    };
  }
</script>

<div class="shell">
  <TopBar
    {presets}
    value={switcherValue}
    {languages}
    {language}
    {t}
    {onSwitch}
    {onLanguage}
    onSettings={settings ? () => (settingsOpen = true) : undefined}
  />
  <main class="content">
    {#if view.kind === 'launch'}
      <LaunchScreen
        {presets}
        {t}
        onAllTools={() => open({ kind: 'all' })}
        onPreset={(id) => open({ kind: 'preset', id })}
      />
    {:else if activeTool}
      {#key `${switcherValue}/${activeTool.id}`}
        {@const Tool = activeTool.component}
        <div class="tool" role="tabpanel" data-testid="tool-panel">
          <Tool ctx={contextFor(activeTool)} />
        </div>
      {/key}
    {:else}
      <p class="empty">{t('shell.tabs.empty')}</p>
    {/if}
  </main>
  {#if view.kind !== 'launch'}
    <TabBar
      tools={visibleTools}
      activeId={activeTool?.id}
      {t}
      onSelect={(id) => (selectedTool = id)}
    />
  {/if}
</div>

{#if settings && settingsOpen}
  <SettingsScreen
    {settings}
    tools={visibleTools}
    toolIds={tools.map((tool) => tool.id)}
    preset={currentPreset}
    initialTool={activeTool?.id}
    {t}
    onClose={() => (settingsOpen = false)}
  />
{/if}

<style>
  .shell {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    background: var(--shell-bg);
    color: var(--shell-text);
  }
  .content {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }
  .tool {
    max-width: 64rem;
    margin: 0 auto;
    padding: 1rem;
  }
  .empty {
    padding: 1.5rem 1rem;
    text-align: center;
    color: var(--shell-muted);
  }
</style>

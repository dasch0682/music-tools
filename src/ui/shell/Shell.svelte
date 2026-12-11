<script lang="ts">
  import { tick } from 'svelte';
  import type { SettingScope, SettingsApi } from '../../core/settings';
  import { createToolFeatures, type ToolContext, type ToolDefinition } from '../../core/tools';
  import { toolMode, type PresetsApi } from '../../core/presets';
  import { PresetManager } from '../presets';
  import {
    SettingsScreen,
    corePickers,
    createSettingsRouter,
    forgetActionOrigin,
    hasActionOrigin,
    restoreActionFocus,
    type SettingsRoute,
  } from '../settings';
  import { FRAGMENT_KEY, extractShareText } from '../../core/sharing';
  import { ImportDialog } from '../sharing';
  import { HistoryManager, SettingsFileDialog } from '../history';
  import type { SettingsHistoryApi } from '../../core/history';
  import { HandsFreeHelp, TapZone } from '../handsfree';
  import {
    TOGGLE_ACTION,
    isTypingTarget,
    keyboardEnabled,
    pedalEnabled,
    pedalKeys,
    resolveAction,
    tapZoneEnabled,
  } from '../../core/handsfree';
  import type { AudioCoreApi } from '../../core/audio';
  import TabBar from './TabBar.svelte';
  import TopBar from './TopBar.svelte';
  import type { Translate } from '../../core/i18n';

  interface Props {
    /** All registered tools, in tab order. */
    tools: readonly ToolDefinition[];
    languages: readonly string[];
    language: string;
    t: Translate;
    onLanguage: (lang: string) => void;
    /** Called when a tool tab is shown (true) or left for a non-tool screen (false). */
    onToolShown?: (shown: boolean) => void;
    /** Called when a tool's tab is left for another one: stop its sound. */
    onToolLeft?: (toolId: string) => void;
    /** Settings cascade; when given, the top-bar menu opens the detailed settings menu (SPEC §5). */
    settings?: SettingsApi | undefined;
    /** Preset manager (T07); when given with `settings`, the top-bar menu opens it. */
    presetsApi?: PresetsApi | undefined;
    /** Settings file and history (T27); when given, the top-bar menu opens the settings file dialog. */
    settingsHistory?: SettingsHistoryApi | undefined;
    /** Shared audio engine, handed to tools through their context (T13, T15). */
    audio?: AudioCoreApi | undefined;
  }
  let {
    tools,
    languages,
    language,
    t,
    onLanguage,
    onToolShown,
    onToolLeft,
    settings,
    presetsApi,
    settingsHistory,
    audio,
  }: Props = $props();

  // A share link (`#share=…`) opens the import preview at start (T08). The fragment is removed
  // once the dialog closes, so a reload does not ask again.
  const linkText = (): string | undefined =>
    typeof window === 'undefined' ? undefined : extractShareText(window.location.hash);
  let incoming: string | undefined = $state(linkText());
  function closeIncoming() {
    incoming = undefined;
    if (window.location.hash.includes(`${FRAGMENT_KEY}=`)) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
  $effect(() => {
    const onHash = () => {
      const text = linkText();
      if (text) incoming = text;
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  });

  // The settings follow the hash route (SPEC §13 D23): `#/settings[/<drawer>]`.
  let settingsRoute: SettingsRoute | undefined = $state.raw();
  const settingsOpen = $derived(settingsRoute !== undefined);
  const router =
    typeof window === 'undefined'
      ? undefined
      : createSettingsRouter(window, (route) => {
          settingsRoute = route;
          // An action in a message opened (or closed) the settings (T44). Dialogs over the
          // settings make way; closing returns the focus to the action.
          if (!hasActionOrigin()) return;
          if (!route) setTimeout(restoreActionFocus, 0);
          else {
            handsFreeOpen = false;
          }
        });
  // svelte-ignore state_referenced_locally
  if (settings) router?.sync();
  $effect(() => (settings ? router?.listen() : undefined));
  let presetsOpen = $state(false);
  let settingsFileOpen = $state(false);
  /** After a dialog opened from the Storage drawer closes, its entry gets the focus back. */
  function returnFocus(testid: string) {
    void tick().then(() =>
      document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)?.focus(),
    );
  }
  let historyOpen = $state(false);
  let handsFreeOpen = $state(false);
  /** Name of the memory recalled last in this session (SPEC §13 D31), shown in the top bar. */
  let recalled: string | undefined = $state();
  // A recalled memory reloads the tools, so they read its values and modes.
  let generation = $state(0);

  // One view since D31: every tool, as bottom tabs.
  let selectedTool: string | undefined = $state();
  // Modes picked in this session, per tool. Reads fall back to the stored mode, so a tool opens
  // in its last mode (written to `core.toolMode`).
  let modes: Record<string, string> = $state({});

  const visibleTools = $derived(tools);
  const activeTool = $derived(
    visibleTools.find((tool) => tool.id === selectedTool) ?? visibleTools[0],
  );
  const switcherValue = $derived(`v${generation}`);

  $effect(() => {
    onToolShown?.(activeTool !== undefined);
  });

  let shownId: string | undefined;
  $effect(() => {
    const id = activeTool?.id;
    if (shownId !== undefined && shownId !== id) onToolLeft?.(shownId);
    shownId = id;
  });

  function onRecalled(name: string) {
    if (activeTool) onToolLeft?.(activeTool.id);
    modes = {};
    recalled = name;
    generation++;
  }

  // Action handlers per tool. Kept outside `contextFor`, which may run again
  // while the tab stays open; handlers registered on an earlier context must keep working.
  const actionHandlers: Record<string, ((actionId: string) => void)[]> = {};
  const scopeFor = (tool: ToolDefinition): SettingScope => ({ tool: tool.id });

  function runAction(actionId: string): boolean {
    if (!activeTool) return false;
    const list = actionHandlers[activeTool.id];
    if (!list || list.length === 0) return false;
    for (const handler of [...list]) handler(actionId);
    return true;
  }

  // Hands-free (T14, SPEC §8): keyboard and pedal keys trigger the shown tool's `actions`, if the
  // cascade allows it for this tab. The wake lock (App) sees the same key events as input.
  // Keys that fell in a dialog or a text field are left alone.
  let swallowKeyUp: string | undefined;
  $effect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tool = activeTool;
      if (!tool?.actions?.length || e.defaultPrevented || e.repeat || e.isComposing) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (
        settingsOpen ||
        presetsOpen ||
        settingsFileOpen ||
        historyOpen ||
        handsFreeOpen ||
        incoming
      )
        return;
      if (isTypingTarget(e.target)) return;
      // Nor those in a dialog or in the open top-bar menu.
      const target = e.target as Element | null;
      if (target?.closest?.('[role="dialog"], [data-app-menu][data-open="true"]')) return;
      const scope = scopeFor(tool);
      const action = resolveAction(
        {
          actions: tool.actions,
          keyboard: settings ? settings.get(keyboardEnabled, scope) : true,
          pedal: settings ? settings.get(pedalEnabled, scope) : false,
          pedalKeys: settings ? settings.get(pedalKeys, scope) : {},
        },
        e.key,
      );
      if (action === undefined || !runAction(action)) return;
      e.preventDefault();
      // A focused button must not also "click" when the key is released.
      swallowKeyUp = e.key;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (swallowKeyUp !== undefined && e.key === swallowKeyUp) {
        e.preventDefault();
        swallowKeyUp = undefined;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  // Big tap zone: shown when the cascade says so and the tool has a `toggle` action.
  let tapZoneOn = $state(false);
  $effect(() => {
    const tool = activeTool;
    if (!settings || !tool?.actions?.some((a) => a.id === TOGGLE_ACTION)) {
      tapZoneOn = false;
      return;
    }
    return settings.subscribe(tapZoneEnabled, scopeFor(tool), (v) => (tapZoneOn = v));
  });

  function contextFor(tool: ToolDefinition): ToolContext {
    const scope = scopeFor(tool);
    const key = tool.id;
    const valid = (id: string | undefined) =>
      id !== undefined && tool.modes?.some((m) => m.id === id) ? id : undefined;
    const stored = () =>
      settings?.getDef(toolMode.id) ? settings.get(toolMode, scope) : undefined;
    return {
      toolId: tool.id,
      scope,
      get mode() {
        return valid(modes[key]) ?? valid(stored()) ?? tool.modes?.[0]?.id;
      },
      features: createToolFeatures(settings, tool, scope),
      setMode: (id) => {
        if (!valid(id)) return;
        modes[key] = id;
        if (settings?.getDef(toolMode.id)) void settings.set(toolMode, 'tool', id, scope);
      },
      onAction: (handler) => {
        actionHandlers[key] = [...(actionHandlers[key] ?? []), handler];
        return () => {
          actionHandlers[key] = (actionHandlers[key] ?? []).filter((h) => h !== handler);
        };
      },
      t,
      get language() {
        return language;
      },
      settings,
      audio,
      mini: (id) => {
        const other = tools.find((x) => x.id === id);
        if (!other?.mini || other.id === tool.id) return undefined;
        return {
          component: other.mini,
          ctx: {
            toolId: other.id,
            hostId: tool.id,
            scope: { ...scope, tool: other.id },
            t,
            get language() {
              return language;
            },
            settings,
            audio,
          },
        };
      },
    };
  }
</script>

<div class="shell">
  <TopBar
    {languages}
    {language}
    {t}
    title={activeTool ? t(activeTool.nameKey) : undefined}
    memory={recalled}
    {onLanguage}
    onSettings={settings
      ? () => {
          forgetActionOrigin();
          router?.open();
        }
      : undefined}
    onPresets={settings && presetsApi ? () => (presetsOpen = true) : undefined}
    onHandsFree={settings && activeTool ? () => (handsFreeOpen = true) : undefined}
  />
  <main class="content">
    {#if activeTool}
      {#key `${switcherValue}/${activeTool.id}`}
        {@const Tool = activeTool.component}
        <div class="tool" role="tabpanel" data-testid="tool-panel">
          <Tool ctx={contextFor(activeTool)} />
        </div>
        {#if tapZoneOn}
          <div class="tapzone">
            <TapZone label={t('handsfree.tapZone.label')} onTap={() => runAction(TOGGLE_ACTION)} />
          </div>
        {/if}
      {/key}
    {:else}
      <p class="empty">{t('shell.tabs.empty')}</p>
    {/if}
  </main>
  <TabBar
    tools={visibleTools}
    activeId={activeTool?.id}
    {t}
    onSelect={(id) => (selectedTool = id)}
  />
</div>

{#if settings && presetsApi && presetsOpen}
  <PresetManager
    api={presetsApi}
    {settings}
    {tools}
    {t}
    {recalled}
    {onRecalled}
    onClose={() => (presetsOpen = false)}
  />
{/if}

{#if settings && presetsApi && incoming}
  {#key incoming}
    <ImportDialog
      presets={presetsApi}
      {settings}
      {tools}
      {t}
      initialText={incoming}
      history={settingsHistory}
      onClose={closeIncoming}
    />
  {/key}
{/if}

{#if settingsHistory && settingsFileOpen}
  <SettingsFileDialog
    history={settingsHistory}
    {t}
    onClose={() => {
      settingsFileOpen = false;
      returnFocus('open-settings-file');
    }}
    onHistory={() => (historyOpen = true)}
  />
{/if}

{#if settingsHistory && historyOpen}
  <HistoryManager
    history={settingsHistory}
    {t}
    onClose={() => {
      historyOpen = false;
      // Opened from the settings file dialog: that dialog is still there and keeps the focus.
      if (!settingsFileOpen) returnFocus('open-history');
    }}
  />
{/if}

{#if settings && activeTool && handsFreeOpen}
  <HandsFreeHelp
    {settings}
    tool={activeTool}
    scope={scopeFor(activeTool)}
    {t}
    onClose={() => (handsFreeOpen = false)}
  />
{/if}

{#if settings && settingsRoute}
  <SettingsScreen
    drawer={settingsRoute.drawer}
    focusId={settingsRoute.id}
    onDrawer={(id) => router?.openDrawer(id)}
    onHandsFreeHelp={activeTool
      ? () => {
          router?.close();
          handsFreeOpen = true;
        }
      : undefined}
    onBack={() => router?.back()}
    {settings}
    tools={visibleTools}
    onSettingsFile={settingsHistory ? () => (settingsFileOpen = true) : undefined}
    onHistory={settingsHistory ? () => (historyOpen = true) : undefined}
    {t}
    pickers={corePickers()}
    onClose={() => router?.close()}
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
  .tapzone {
    max-width: 64rem;
    margin: 0 auto;
    padding: 0 1rem 1rem;
  }
  .empty {
    padding: 1.5rem 1rem;
    text-align: center;
    color: var(--shell-muted);
  }
</style>

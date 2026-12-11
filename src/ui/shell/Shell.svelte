<script lang="ts">
  import { tick } from 'svelte';
  import type { SettingScope, SettingsApi } from '../../core/settings';
  import {
    createToolFeatures,
    type ToolContext,
    type ToolDefinition,
    type ToolHandoff,
  } from '../../core/tools';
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
  import { BackupDialog } from '../backup';
  import { CleanupHelper, provideCleanup } from '../cleanup';
  import { HistoryManager, SettingsFileDialog } from '../history';
  import type { SettingsHistoryApi } from '../../core/history';
  import { HandsFreeHelp, TapZone } from '../handsfree';
  import { FeedbackDialog } from '../feedback';
  import {
    buildContext,
    buildSnapshot,
    readEnvironment,
    type FeedbackContext,
    type FeedbackSnapshot,
  } from '../../core/feedback';
  import {
    TOGGLE_ACTION,
    isTypingTarget,
    keyboardEnabled,
    pedalEnabled,
    pedalKeys,
    resolveAction,
    tapZoneEnabled,
  } from '../../core/handsfree';
  import type { StorageApi } from '../../core/storage';
  import type { AudioCoreApi } from '../../core/audio';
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
    /** Scope of the view on screen: `{ preset }` for a preset, else app-level (theme, T10). */
    onScope?: (scope: SettingScope) => void;
    /** Called when a tool's tab is left (other tab, other preset, launch screen): stop its sound. */
    onToolLeft?: (toolId: string) => void;
    /** Settings cascade; when given, the top-bar menu opens the detailed settings menu (SPEC §5). */
    settings?: SettingsApi | undefined;
    /** Preset manager (T07); when given with `settings`, the top-bar menu opens it. */
    presetsApi?: PresetsApi | undefined;
    /** Storage for backup and restore (T09); when given, the top-bar menu opens the backup dialog. */
    storage?: StorageApi | undefined;
    /** Settings file and history (T27); when given, the top-bar menu opens the settings file dialog. */
    settingsHistory?: SettingsHistoryApi | undefined;
    /** Shared audio engine, handed to tools through their context (T13, T15). */
    audio?: AudioCoreApi | undefined;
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
    onScope,
    onToolLeft,
    settings,
    presetsApi,
    storage,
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
            cleanupOpen = false;
            backupOpen = false;
            handsFreeOpen = false;
          }
        });
  // svelte-ignore state_referenced_locally
  if (settings) router?.sync();
  $effect(() => (settings ? router?.listen() : undefined));
  let presetsOpen = $state(false);
  let backupOpen = $state(false);
  /** The backup dialog was opened by "Restore a backup": focus its restore part. */
  let backupRestore = $state(false);
  let cleanupOpen = $state(false);
  // Anything below (a tool whose recording the space limit blocked) can open the helper.
  // svelte-ignore state_referenced_locally
  if (storage) provideCleanup(() => (cleanupOpen = true));
  let settingsFileOpen = $state(false);
  /** After a dialog opened from the Storage drawer closes, its entry gets the focus back. */
  function returnFocus(testid: string) {
    void tick().then(() =>
      document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)?.focus(),
    );
  }
  let historyOpen = $state(false);
  let handsFreeOpen = $state(false);
  // Feedback form (T30): the context and the settings snapshot are captured from the screen the
  // user came from, at the moment the form opens. Nothing is stored.
  let feedback: { context: FeedbackContext; snapshot: FeedbackSnapshot | undefined } | undefined =
    $state.raw();
  function openFeedback() {
    const tool = activeTool;
    const mode = tool ? contextFor(tool).mode : undefined;
    const context = buildContext(
      {
        view: view.kind === 'launch' ? 'launch' : view.kind === 'all' ? 'all-tools' : 'preset',
        tool: tool?.id,
        mode,
      },
      language,
      readEnvironment(window),
    );
    const snapshot = settings
      ? buildSnapshot({
          entries: settings.entries(),
          presets: presetsApi ? presetsApi.list() : [],
        })
      : undefined;
    feedback = { context, snapshot };
  }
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
  // Modes picked in this session, per view and tool. Reads fall back to the stored mode, so a
  // tool in All tools or in a preset opens in its last mode (written to `core.toolMode`).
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

  $effect(() => {
    onScope?.(view.kind === 'preset' ? { preset: view.id } : {});
  });

  // The preset in use was deleted: back to the launch screen.
  $effect(() => {
    if (view.kind === 'preset' && !currentPreset) open({ kind: 'launch' });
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

  // Action handlers per tab (`<view>/<tool>`). Kept outside `contextFor`, which may run again
  // while the tab stays open; handlers registered on an earlier context must keep working.
  const actionHandlers: Record<string, ((actionId: string) => void)[]> = {};
  const scopeFor = (tool: ToolDefinition): SettingScope =>
    view.kind === 'preset' ? { preset: view.id, tool: tool.id } : { tool: tool.id };

  function runAction(actionId: string): boolean {
    if (!activeTool) return false;
    const list = actionHandlers[`${switcherValue}/${activeTool.id}`];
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
        backupOpen ||
        cleanupOpen ||
        settingsFileOpen ||
        historyOpen ||
        handsFreeOpen ||
        feedback ||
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

  // Hand-offs between tools (T23 "Open in looper"): waiting per receiving tool until its tab
  // registers a handler. Kept outside `contextFor`, like the action handlers.
  const pendingHandoffs: Record<string, ToolHandoff[]> = {};
  const handoffHandlers: Record<string, ((h: ToolHandoff) => void)[]> = {};

  function openIn(from: string, toolId: string, handoff: ToolHandoff): boolean {
    if (toolId === from || !tools.some((x) => x.id === toolId)) return false;
    const listeners = handoffHandlers[toolId] ?? [];
    if (listeners.length > 0) for (const h of [...listeners]) h(handoff);
    else pendingHandoffs[toolId] = [...(pendingHandoffs[toolId] ?? []), handoff];
    // Its tab in this view when it is there, otherwise in All tools.
    if (!visibleTools.some((x) => x.id === toolId)) open({ kind: 'all' });
    selectedTool = toolId;
    return true;
  }

  function onHandoff(toolId: string, handler: (h: ToolHandoff) => void): () => void {
    handoffHandlers[toolId] = [...(handoffHandlers[toolId] ?? []), handler];
    const waiting = pendingHandoffs[toolId] ?? [];
    pendingHandoffs[toolId] = [];
    for (const h of waiting) handler(h);
    return () => {
      handoffHandlers[toolId] = (handoffHandlers[toolId] ?? []).filter((x) => x !== handler);
    };
  }

  function contextFor(tool: ToolDefinition): ToolContext {
    const scope = scopeFor(tool);
    const key = `${switcherValue}/${tool.id}`;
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
      storage,
      canOpen: (id) => id !== tool.id && tools.some((x) => x.id === id),
      openIn: (id, handoff) => openIn(tool.id, id, handoff),
      onHandoff: (handler) => onHandoff(tool.id, handler),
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
    {presets}
    value={switcherValue}
    {languages}
    {language}
    {t}
    title={activeTool ? t(activeTool.nameKey) : undefined}
    {onSwitch}
    {onLanguage}
    onSettings={settings
      ? () => {
          forgetActionOrigin();
          router?.open();
        }
      : undefined}
    onPresets={settings && presetsApi ? () => (presetsOpen = true) : undefined}
    onHandsFree={settings && activeTool ? () => (handsFreeOpen = true) : undefined}
    onFeedback={openFeedback}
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
  {#if view.kind !== 'launch'}
    <TabBar
      tools={visibleTools}
      activeId={activeTool?.id}
      {t}
      onSelect={(id) => (selectedTool = id)}
    />
  {/if}
</div>

{#if settings && presetsApi && presetsOpen}
  <PresetManager
    api={presetsApi}
    {settings}
    {tools}
    source={view.kind === 'preset' ? { kind: 'preset', id: view.id } : { kind: 'all' }}
    currentToolIds={view.kind === 'launch'
      ? tools.map((tool) => tool.id)
      : visibleTools.map((tool) => tool.id)}
    {t}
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

{#if storage && backupOpen}
  <BackupDialog
    {storage}
    {t}
    focusRestore={backupRestore}
    onClose={() => {
      const entry = backupRestore ? 'open-restore' : 'open-backup';
      backupOpen = false;
      backupRestore = false;
      returnFocus(entry);
    }}
  />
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
    preset={currentPreset}
    {presets}
    {storage}
    onCleanup={storage ? () => (cleanupOpen = true) : undefined}
    onBackup={storage ? () => (backupOpen = true) : undefined}
    onRestore={storage
      ? () => {
          backupRestore = true;
          backupOpen = true;
        }
      : undefined}
    onSettingsFile={settingsHistory ? () => (settingsFileOpen = true) : undefined}
    onHistory={settingsHistory ? () => (historyOpen = true) : undefined}
    onFeedback={openFeedback}
    {t}
    pickers={corePickers({ presets, t })}
    onClose={() => router?.close()}
  />
{/if}

{#if storage && cleanupOpen}
  <CleanupHelper {storage} {t} onClose={() => (cleanupOpen = false)} />
{/if}

{#if feedback}
  <FeedbackDialog
    {t}
    context={feedback.context}
    snapshot={feedback.snapshot}
    onClose={() => (feedback = undefined)}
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

<script lang="ts">
  import type { SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import type { StorageApi } from '../../core/storage';
  import { DataSpace } from '../storage';
  import SettingsPanel from './SettingsPanel.svelte';
  import { defsForTarget, type SettingsTarget } from './select';
  import type { Pickers } from './pickers';

  interface Props {
    settings: SettingsApi;
    /** Tools of the current view (preset or All tools), offered as per-tool targets. */
    tools: readonly { id: string; nameKey: string }[];
    /** Ids of every registered tool (to tell tool settings from shared ones). */
    toolIds: readonly string[];
    /** Current preset; omitted in "All tools" or on the launch screen. */
    preset?: { id: string; name: string } | undefined;
    /** Tool shown first; else the whole app. */
    initialTool?: string | undefined;
    /** Shows the data space and the real room left with the app settings (SPEC §13 D12). */
    storage?: Pick<StorageApi, 'dataSpace'> | undefined;
    /** Opens the cleanup helper (T29) from the data space section. */
    onCleanup?: (() => void) | undefined;
    /** Opens the feedback form (T30); no entry when omitted. */
    onFeedback?: (() => void) | undefined;
    t: Translate;
    onClose: () => void;
    /** Choices for settings whose values are not in their definition (`corePickers`). */
    pickers?: Pickers;
  }
  let {
    settings,
    tools,
    toolIds,
    preset,
    initialTool,
    storage,
    onCleanup,
    onFeedback,
    t,
    onClose,
    pickers = {},
  }: Props = $props();

  // Picker value: `app`, `preset`, or `tool:<id>`.
  let choice = $state(
    // svelte-ignore state_referenced_locally
    initialTool !== undefined && tools.some((tool) => tool.id === initialTool)
      ? `tool:${initialTool}`
      : 'app',
  );
  const target: SettingsTarget = $derived.by(() => {
    if (choice === 'preset' && preset) return { kind: 'preset', preset: preset.id };
    if (choice.startsWith('tool:')) {
      const tool = choice.slice(5);
      return preset ? { kind: 'tool', tool, preset: preset.id } : { kind: 'tool', tool };
    }
    return { kind: 'app' };
  });
  const defs = $derived(defsForTarget(settings.listDefs(), target, toolIds, pickers));

  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="settings-title"
    tabindex="-1"
    data-testid="settings-screen"
    bind:this={dialog}
    onkeydown={onKey}
  >
    <header>
      <h2 id="settings-title">{t('settings.title')}</h2>
      <button type="button" data-testid="settings-close" onclick={onClose}
        >{t('settings.close')}</button
      >
    </header>
    <label class="target">
      <span>{t('settings.target')}</span>
      <select data-testid="settings-target" bind:value={choice}>
        <option value="app">{t('settings.target.app')}</option>
        {#if preset}
          <option value="preset">{t('settings.target.preset', { name: preset.name })}</option>
        {/if}
        {#each tools as tool (tool.id)}
          <option value={`tool:${tool.id}`}>{t(tool.nameKey)}</option>
        {/each}
      </select>
    </label>
    <p class="hint">
      {t(
        target.kind === 'app'
          ? 'settings.hint.app'
          : target.kind === 'preset'
            ? 'settings.hint.preset'
            : preset
              ? 'settings.hint.toolInPreset'
              : 'settings.hint.toolInAll',
      )}
    </p>
    {#key choice}
      <SettingsPanel {settings} {defs} {target} {t} {pickers} />
    {/key}
    {#if storage && target.kind === 'app'}
      <DataSpace {storage} {settings} {t} {onCleanup} />
    {/if}
    {#if onFeedback}
      <button type="button" class="feedback" data-testid="settings-feedback" onclick={onFeedback}>
        {t('core.feedback.open')}
      </button>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    overflow-y: auto;
    background: color-mix(in srgb, var(--shell-text) 35%, transparent);
    padding: 1rem;
  }
  .dialog {
    width: 100%;
    max-width: 40rem;
    background: var(--shell-surface);
    color: var(--shell-text);
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .dialog:focus-visible {
    outline: 2px solid var(--shell-accent);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  .target {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  select,
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
    max-width: 100%;
  }
  button {
    cursor: pointer;
  }
  select:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .feedback {
    align-self: flex-start;
  }
  .hint {
    margin: 0;
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
</style>

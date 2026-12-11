<script lang="ts">
  import type { SettingScope, SettingsApi } from '../../core/settings';
  import type { ToolDefinition } from '../../core/tools';
  import type { Translate } from '../../core/i18n';
  import { ACTIONS } from '../settings/actions';
  import MessageAction from '../settings/MessageAction.svelte';
  import {
    keyLabel,
    keyboardEnabled,
    pedalEnabled,
    pedalKeys,
    shortcutKeys,
    tapZoneEnabled,
    TOGGLE_ACTION,
    type PedalMap,
  } from '../../core/handsfree';
  import { wakeLockTimeoutMinutes } from '../../core/wakelock';

  interface Props {
    settings: SettingsApi;
    tool: ToolDefinition;
    /** Scope of the tool's tab: `{ preset?, tool }`. */
    scope: SettingScope;
    t: Translate;
    onClose: () => void;
  }
  let { settings, tool, scope, t, onClose }: Props = $props();

  const actions = $derived(tool.actions ?? []);

  // Mirror of the cascade values for this scope, kept fresh by subscriptions.
  let keyboard = $state(true);
  let pedal = $state(true);
  let tapZone = $state(false);
  let map: PedalMap = $state({});
  let minutes = $state(10);
  $effect(() => {
    const offs = [
      settings.subscribe(keyboardEnabled, scope, (v) => (keyboard = v)),
      settings.subscribe(pedalEnabled, scope, (v) => (pedal = v)),
      settings.subscribe(tapZoneEnabled, scope, (v) => (tapZone = v)),
      settings.subscribe(pedalKeys, scope, (v) => (map = v)),
      settings.subscribe(wakeLockTimeoutMinutes, {}, (v) => (minutes = v)),
    ];
    return () => offs.forEach((off) => off());
  });

  let learning: string | undefined = $state();
  const hasToggle = $derived(actions.some((a) => a.id === TOGGLE_ACTION));

  function save(next: PedalMap) {
    void settings.set(pedalKeys, 'tool', next, scope);
  }
  function assign(actionId: string, key: string) {
    // One action per pedal key: take it away from any other action of this tool.
    const next: Record<string, readonly string[]> = {};
    for (const [id, keys] of Object.entries(map)) {
      const rest = keys.filter((k) => k !== key);
      if (id !== actionId && rest.length > 0) next[id] = rest;
    }
    next[actionId] = [key];
    save(next);
  }
  function clear(actionId: string) {
    save(Object.fromEntries(Object.entries(map).filter(([id]) => id !== actionId)));
  }

  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
  function onKey(e: KeyboardEvent) {
    if (learning !== undefined) {
      e.preventDefault();
      e.stopPropagation();
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      if (e.key !== 'Escape') assign(learning, e.key);
      learning = undefined;
      return;
    }
    if (e.key === 'Escape') onClose();
  }
  const keysText = (keys: readonly string[]) => keys.map(keyLabel).join(', ');
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="hf-title"
    tabindex="-1"
    data-testid="handsfree-help"
    bind:this={dialog}
    onkeydown={onKey}
  >
    <header>
      <h2 id="hf-title">{t('handsfree.title', { tool: t(tool.nameKey) })}</h2>
      <button type="button" data-testid="handsfree-close" onclick={onClose}
        >{t('handsfree.close')}</button
      >
    </header>

    {#if actions.length === 0}
      <p data-testid="handsfree-none">{t('handsfree.noActions')}</p>
    {:else}
      <section>
        <h3>{t('handsfree.keyboard')}</h3>
        {#if !keyboard}<p class="off" data-testid="handsfree-keyboard-off">
            {t('handsfree.off')}
          </p>
          <MessageAction
            {t}
            action={ACTIONS.handsfree}
            testid="handsfree-keyboard-off-action"
          />{/if}
        <ul data-testid="handsfree-shortcuts">
          {#each actions as action (action.id)}
            <li data-testid={`shortcut-${action.id}`}>
              <span>{t(action.labelKey)}</span>
              <kbd>{shortcutKeys(action).length > 0 ? keysText(shortcutKeys(action)) : '-'}</kbd>
            </li>
          {/each}
        </ul>
      </section>

      <section>
        <h3>{t('handsfree.pedal')}</h3>
        <p class="hint">{t('handsfree.pedalHint')}</p>
        {#if !pedal}<p class="off" data-testid="handsfree-pedal-off">{t('handsfree.off')}</p>
          <MessageAction {t} action={ACTIONS.handsfree} testid="handsfree-pedal-off-action" />{/if}
        <ul data-testid="handsfree-pedal-list">
          {#each actions as action (action.id)}
            <li data-testid={`pedal-${action.id}`}>
              <span>{t(action.labelKey)}</span>
              <kbd data-testid={`pedal-key-${action.id}`}>
                {learning === action.id
                  ? t('handsfree.pressKey')
                  : (map[action.id]?.length ?? 0) > 0
                    ? keysText(map[action.id] ?? [])
                    : t('handsfree.unmapped')}
              </kbd>
              <button
                type="button"
                data-testid={`pedal-learn-${action.id}`}
                onclick={() => (learning = learning === action.id ? undefined : action.id)}
                >{t('handsfree.learn')}</button
              >
              <button
                type="button"
                data-testid={`pedal-clear-${action.id}`}
                disabled={(map[action.id]?.length ?? 0) === 0}
                onclick={() => clear(action.id)}>{t('handsfree.clear')}</button
              >
            </li>
          {/each}
        </ul>
      </section>

      <section>
        <h3>{t('handsfree.tapZone')}</h3>
        <p data-testid="handsfree-tapzone">
          {hasToggle
            ? tapZone
              ? t('handsfree.tapZone.on')
              : t('handsfree.tapZone.off')
            : t('handsfree.tapZone.none')}
        </p>
        {#if hasToggle && !tapZone}
          <MessageAction {t} action={ACTIONS.tapZone} testid="handsfree-tapzone-action" />
        {/if}
      </section>
    {/if}

    <section>
      <h3>{t('handsfree.wakeLock')}</h3>
      <p data-testid="handsfree-wakelock">{t('handsfree.wakeLock.text', { minutes })}</p>
    </section>
    <p class="hint">{t('handsfree.availability')}</p>
    <MessageAction {t} action={ACTIONS.handsfree} testid="handsfree-availability-action" />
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
  h2,
  h3,
  p {
    margin: 0;
  }
  h2 {
    font-size: 1.25rem;
  }
  h3 {
    font-size: 1rem;
    margin-bottom: 0.25rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  li > span {
    flex: 1 1 8rem;
  }
  kbd {
    min-width: 5rem;
    padding: 0.2rem 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.4rem;
    background: var(--shell-bg);
    font: inherit;
  }
  .hint,
  .off {
    color: var(--shell-muted);
    font-size: 0.9rem;
  }
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.75rem;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
</style>

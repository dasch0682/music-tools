<script lang="ts">
  import { untrack } from 'svelte';
  import { isValidValue, type SettingDef, type SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import { overridesBelow, targetLevel, targetScope, type SettingsTarget } from './select';

  interface Props {
    settings: SettingsApi;
    /** Settings to show (see `defsForTarget`). */
    defs: readonly SettingDef[];
    target: SettingsTarget;
    t: Translate;
  }
  let { settings, defs, target, t }: Props = $props();

  const level = $derived(targetLevel(target));
  const scope = $derived(targetScope(target));

  // Bumped whenever a shown setting changes, so the rows re-read the cascade.
  let version = $state(0);
  $effect(() => {
    const offs = defs.map((d) => settings.subscribe(d, scope, () => untrack(() => version++)));
    return () => offs.forEach((off) => off());
  });

  let invalid: string | undefined = $state();
  let failed = $state(false);

  const read = (def: SettingDef) => {
    void version;
    return {
      value: settings.get(def, scope),
      source: settings.source(def, scope),
      overrides: overridesBelow(settings, def, target),
    };
  };

  function saved(p: Promise<void>) {
    // Own writes can change the override counts without changing the resolved value.
    version++;
    failed = false;
    p.catch(() => (failed = true));
  }
  function write(def: SettingDef, value: unknown, input?: HTMLInputElement) {
    if (!isValidValue(def, value)) {
      invalid = def.id;
      if (input) input.value = String(settings.get(def, scope));
      return;
    }
    invalid = undefined;
    saved(settings.set(def, level, value, scope));
  }
  const fieldId = (def: SettingDef) => `setting-${def.id.replaceAll('.', '-')}`;
  const sourceText = (source: string) =>
    source === level ? t('settings.source.here') : t(`settings.source.${source}`);
</script>

<div class="panel" data-testid="settings-panel">
  {#if defs.length === 0}
    <p class="empty">{t('settings.empty')}</p>
  {/if}
  {#each defs as def (def.id)}
    {@const row = read(def)}
    {@const id = fieldId(def)}
    <div class="row" data-setting={def.id}>
      <div class="main">
        {#if def.type === 'boolean'}
          <label class="check">
            <input
              {id}
              type="checkbox"
              checked={row.value === true}
              onchange={(e) => write(def, e.currentTarget.checked)}
            />
            <span>{t(def.labelKey)}</span>
          </label>
        {:else}
          <label for={id}>{t(def.labelKey)}</label>
          {#if def.options}
            <select
              {id}
              value={String(
                def.options.findIndex((o) => JSON.stringify(o.value) === JSON.stringify(row.value)),
              )}
              onchange={(e) => write(def, def.options?.[Number(e.currentTarget.value)]?.value)}
            >
              {#each def.options as option, i (i)}
                <option value={String(i)}>{t(option.labelKey)}</option>
              {/each}
            </select>
          {:else if def.type === 'number'}
            <input
              {id}
              type="number"
              inputmode="decimal"
              min={def.min}
              max={def.max}
              step={def.step ?? 'any'}
              value={row.value}
              aria-invalid={invalid === def.id}
              aria-describedby={invalid === def.id ? `${id}-error` : undefined}
              onchange={(e) => write(def, e.currentTarget.valueAsNumber, e.currentTarget)}
            />
          {/if}
        {/if}
      </div>
      {#if invalid === def.id}
        <p class="error" id={`${id}-error`} role="alert">{t('settings.invalid')}</p>
      {/if}
      <div class="meta">
        <span class="source" data-testid="setting-source">{sourceText(row.source)}</span>
        {#if row.source === level}
          <button
            type="button"
            data-testid="setting-reset"
            onclick={() => saved(settings.clear(def, level, scope))}>{t('settings.reset')}</button
          >
        {/if}
        {#if row.overrides > 0}
          <button
            type="button"
            data-testid="setting-set-for-all"
            onclick={() => saved(settings.setForAll(def, level, row.value, scope))}
            >{t('settings.setForAll', { count: row.overrides })}</button
          >
        {/if}
      </div>
    </div>
  {/each}
  {#if failed}
    <p class="error" role="alert">{t('settings.saveFailed')}</p>
  {/if}
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .row {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.75rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    background: var(--shell-bg);
  }
  .main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
  }
  select,
  input[type='number'],
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
    max-width: 100%;
  }
  input[type='number'] {
    width: 8rem;
  }
  button {
    cursor: pointer;
  }
  input[aria-invalid='true'] {
    border-width: 2px;
  }
  select:focus-visible,
  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
  }
  .source {
    color: var(--shell-muted);
    margin-right: auto;
  }
  .error {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .empty {
    color: var(--shell-muted);
  }
</style>

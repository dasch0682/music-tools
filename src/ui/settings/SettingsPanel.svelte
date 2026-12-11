<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { isValidValue, type SettingDef, type SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import { overridesBelow, targetLevel, targetScope, type SettingsTarget } from './select';
  import { pickerAllows, type Picker, type Pickers } from './pickers';
  import { fallbackOf, replacedBySetForAll, toolsWithOwnValue } from './origin';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import { HINTS, UNITS, type DrawerId } from './drawers';

  interface Props {
    settings: SettingsApi;
    /** Settings to show (see `drawerRows` in `scope.ts`). */
    defs: readonly SettingDef[];
    target: SettingsTarget;
    t: Translate;
    /** Choices for settings whose values are not in their definition (SPEC §13 D6). */
    pickers?: Pickers;
    /** Setting id → i18n key of the unit of a number field (settings without `unitKey`). */
    units?: Readonly<Record<string, string>>;
    /** Setting id → i18n key of the hint under a row (settings without `hintKey`). */
    hints?: Readonly<Record<string, string>>;
    /** Name of the open preset: a tool row at "Preset X" whose value is stored at preset level. */
    presetName?: string | undefined;
    /** Note shown on every row (e.g. "Applies to the whole app", SPEC §13 D25). */
    note?: string | undefined;
    /** Presets by id, to name the ones "Use everywhere" would replace. */
    presets?: readonly { id: string; name: string }[];
    /** Tools of the view: names for the "own value" lines (T39). */
    tools?: readonly { id: string; nameKey: string }[];
    /** Opens another drawer (the "own value" and "only changes" links). */
    onDrawer?: ((id: DrawerId) => void) | undefined;
  }
  let {
    settings,
    defs,
    target,
    t,
    pickers = {},
    units = UNITS,
    hints = HINTS,
    presetName,
    note,
    presets = [],
    tools = [],
    onDrawer,
  }: Props = $props();

  const level = $derived(targetLevel(target));
  const scope = $derived(targetScope(target));

  // Bumped whenever a shown setting changes, so the rows re-read the cascade.
  let version = $state(0);
  $effect(() => {
    const bump = () => untrack(() => version++);
    const offs = defs.map((d) => settings.subscribe(d, scope, bump));
    // A marker (e.g. the default language) lives in another setting: follow it too.
    for (const d of defs) {
      const marker = pickers[d.id]?.marker;
      if (marker) offs.push(settings.subscribe(marker.setting, scope, bump));
    }
    return () => offs.forEach((off) => off());
  });

  let invalid: string | undefined = $state();
  let failed = $state(false);

  /**
   * A tool at "Preset X" whose value comes from the preset level (stored by the old settings
   * menu, or set in a common drawer): shown as such, removable or copied here (SPEC §13 D25).
   */
  const presetOf = $derived(
    target.kind === 'tool' && target.preset !== undefined ? target.preset : undefined,
  );
  /** Where a row writes: `data-slot` (level and scope), for tests. */
  const slot = $derived(`${level}:${JSON.stringify(scope)}`);

  const read = (def: SettingDef) => {
    void version;
    return {
      value: settings.get(def, scope),
      source: settings.source(def, scope),
      overrides: overridesBelow(settings, def, target),
      own: settings.source(def, scope) === level,
    };
  };

  function saved(p: Promise<void>) {
    // Own writes can change the override counts without changing the resolved value.
    version++;
    failed = false;
    p.catch(() => (failed = true));
  }
  function write(def: SettingDef, value: unknown, input?: HTMLInputElement) {
    const picker = pickers[def.id];
    if (!isValidValue(def, value) || (picker && !pickerAllows(picker, value))) {
      invalid = def.id;
      if (input) input.value = String(settings.get(def, scope));
      return;
    }
    invalid = undefined;
    saved(settings.set(def, level, value, scope));
  }
  /** Tick or untick one value of a multiple picker: added at the end, others keep their order. */
  function toggle(def: SettingDef, picker: Picker, current: unknown, value: string, on: boolean) {
    const had = Array.isArray(current) ? (current as unknown[]) : [];
    if (!on && picker.marker && markedValue(picker) === value) return;
    const next = on
      ? had.includes(value)
        ? had
        : [...had, value]
      : had.filter((v) => v !== value);
    write(def, next);
  }
  /** Value marked in the marker setting (e.g. the default language). */
  const markedValue = (picker: Picker) => {
    void version;
    return picker.marker ? settings.get(picker.marker.setting, scope) : undefined;
  };
  /** Mark `value` (ticking it first if needed). */
  function mark(def: SettingDef, picker: Picker, current: unknown, value: string) {
    const marker = picker.marker;
    if (!marker) return;
    const had = Array.isArray(current) ? (current as unknown[]) : [];
    if (!had.includes(value)) write(def, [...had, value]);
    if (!isValidValue(marker.setting as SettingDef, value)) return;
    saved(settings.set(marker.setting, level, value, scope));
  }
  /** Current value of a single picker; an unknown value (e.g. deleted preset) shows the first. */
  const pickedValue = (picker: Picker, value: unknown) =>
    picker.options.some((o) => o.value === value)
      ? String(value)
      : (picker.options[0]?.value ?? '');
  const fieldId = (def: SettingDef) => `setting-${def.id.replaceAll('.', '-')}`;
  const toolName = (id: string) => {
    const tool = tools.find((x) => x.id === id);
    return tool ? t(tool.nameKey) : id;
  };
  const presetLabel = (id: string) => presets.find((p) => p.id === id)?.name ?? id;
  /** "the Tuner" with a capital first letter, for the start of a sentence. */
  const theTool = (id: string) => {
    const key = `settings.the.${id}`;
    const text = t(key);
    return text === key ? toolName(id) : text;
  };
  const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
  /** Where a value that is not at this scope comes from, as a name ("Whole app", "Preset X"). */
  const originName = (source: string) =>
    source === 'preset'
      ? t('settings.scope.preset', { name: presetName ?? '' })
      : source === 'app'
        ? t('settings.scope.app')
        : t('settings.scope.all');
  /** The same, inside a sentence ("whole app", "preset X", "original value"). */
  const fromName = (source: string) =>
    source === 'preset'
      ? t('settings.from.preset', { name: presetName ?? '' })
      : t(`settings.from.${source}`);
  const unitOf = (def: SettingDef) => def.unitKey ?? units[def.id];
  /** Number settings with a 0–100 range get a slider next to the number field (T41). */
  const isPercentRange = (def: SettingDef) => def.min === 0 && def.max === 100;
  const hintOf = (def: SettingDef) => def.hintKey ?? hints[def.id];
  function shown(def: SettingDef, value: unknown): string {
    const picker = pickers[def.id];
    const option = picker?.options.find((o) => o.value === value);
    if (option) return option.label;
    const defined = def.options?.find((o) => JSON.stringify(o.value) === JSON.stringify(value));
    if (defined) return t(defined.labelKey);
    if (typeof value === 'boolean') return t(value ? 'settings.value.on' : 'settings.value.off');
    const unit = unitOf(def);
    return unit ? `${String(value)} ${t(unit)}` : String(value);
  }
  const ownLine = (def: SettingDef) => {
    const fb = fallbackOf(settings, def, target);
    const params = { value: shown(def, fb.value), source: fromName(fb.source) };
    if (target.kind === 'app') return t('settings.own.app', params);
    if (target.kind === 'preset')
      return t('settings.own.preset', { ...params, preset: presetName ?? '' });
    return target.preset === undefined
      ? t('settings.own.toolAll', { ...params, tool: toolName(target.tool) })
      : t('settings.own.toolPreset', {
          ...params,
          tool: toolName(target.tool),
          preset: presetName ?? '',
        });
  };
  const confirmText = (def: SettingDef, value: unknown) => {
    const r = replacedBySetForAll(settings, def);
    const params = {
      value: shown(def, value),
      names: r.presets.map(presetLabel).join(', '),
    };
    const count = r.presets.length;
    if (count > 0 && r.allTools) return t('settings.confirm.presetsAll', { ...params, count });
    if (count > 0) return t('settings.confirm.presets', { ...params, count });
    if (r.allTools) return t('settings.confirm.allTools', params);
    return t('settings.confirm.plain', params);
  };

  // "Use everywhere" asks first; the button that opened the question gets the focus back.
  let confirming: string | undefined = $state();
  let opener: HTMLElement | undefined;
  async function closeConfirm(defId: string) {
    confirming = undefined;
    await tick();
    const back =
      opener && opener.isConnected
        ? opener
        : document.querySelector<HTMLElement>(
            `[data-setting="${defId}"] input, [data-setting="${defId}"] select`,
          );
    back?.focus();
  }
</script>

<div class="panel" data-testid="settings-panel">
  {#if defs.length === 0}
    <p class="empty">{t('settings.empty')}</p>
  {/if}
  {#each defs as def (def.id)}
    {@const row = read(def)}
    {@const id = fieldId(def)}
    {@const picker = pickers[def.id]}
    {@const hintKey = hintOf(def)}
    {@const hinted = hintKey ? `${id}-hint` : undefined}
    <div class="row" data-setting={def.id} data-slot={slot}>
      <div class="main">
        {#if picker?.multiple}
          <fieldset class="multi">
            <legend>{t(def.labelKey)}</legend>
            {#each picker.options as option (option.value)}
              {@const marked = picker.marker && markedValue(picker) === option.value}
              <span class="option">
                <label class="check">
                  <input
                    type="checkbox"
                    value={option.value}
                    checked={Array.isArray(row.value) && row.value.includes(option.value)}
                    disabled={marked}
                    onchange={(e) =>
                      toggle(def, picker, row.value, option.value, e.currentTarget.checked)}
                  />
                  <span>{option.label}</span>
                </label>
                {#if picker.marker}
                  <label class="check marker">
                    <input
                      type="radio"
                      name={`${id}-marker`}
                      value={option.value}
                      checked={marked}
                      aria-label={t('settings.picker.markerFor', {
                        marker: t(picker.marker.labelKey),
                        option: option.label,
                      })}
                      onchange={() => mark(def, picker, row.value, option.value)}
                    />
                    <span aria-hidden="true">{t(picker.marker.labelKey)}</span>
                  </label>
                {/if}
              </span>
            {/each}
          </fieldset>
        {:else if picker}
          <label for={id}>{t(def.labelKey)}</label>
          <select
            {id}
            aria-describedby={hinted}
            value={pickedValue(picker, row.value)}
            onchange={(e) => write(def, e.currentTarget.value)}
          >
            {#each picker.options as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        {:else if def.type === 'boolean'}
          <label class="check">
            <input
              {id}
              aria-describedby={hinted}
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
              aria-describedby={hinted}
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
            {@const unit = unitOf(def)}
            {@const described = [
              hinted ?? '',
              unit ? `${id}-unit` : '',
              invalid === def.id ? `${id}-error` : '',
            ]
              .join(' ')
              .trim()}
            <span class="field">
              {#if isPercentRange(def)}
                <input
                  id={`${id}-slider`}
                  class="slider"
                  type="range"
                  min={def.min}
                  max={def.max}
                  step={def.step ?? 1}
                  value={row.value}
                  aria-label={t(def.labelKey)}
                  aria-describedby={hinted}
                  oninput={(e) => write(def, e.currentTarget.valueAsNumber)}
                />
              {/if}
              <input
                {id}
                type="number"
                inputmode="decimal"
                min={def.min}
                max={def.max}
                step={def.step ?? 'any'}
                value={row.value}
                aria-invalid={invalid === def.id}
                aria-describedby={described || undefined}
                onchange={(e) => write(def, e.currentTarget.valueAsNumber, e.currentTarget)}
              />
              {#if unit}
                <span id={`${id}-unit`} class="unit">{t(unit)}</span>
              {/if}
            </span>
          {/if}
        {/if}
      </div>
      {#if hintKey}
        <p class="hint" id={`${id}-hint`} data-testid="setting-hint">{t(hintKey)}</p>
      {/if}
      {#if invalid === def.id}
        <p class="error" id={`${id}-error`} role="alert">{t('settings.invalid')}</p>
      {/if}
      {#if note}
        <p class="note" data-testid="setting-app-wide">{note}</p>
      {/if}
      <div class="meta">
        {#if presetOf !== undefined && row.source === 'preset'}
          <span class="source" data-testid="setting-source"
            >{t('settings.source.fromPreset', { name: presetName ?? '' })}</span
          >
          <button
            type="button"
            data-testid="setting-clear-preset"
            onclick={() => saved(settings.clear(def, 'preset', { preset: presetOf }))}
            >{t('settings.clearPreset')}</button
          >
          <button
            type="button"
            data-testid="setting-use-here"
            onclick={() => saved(settings.set(def, level, row.value, scope))}
            >{t('settings.useHere')}</button
          >
        {:else if row.own}
          {@const fb = fallbackOf(settings, def, target)}
          <span class="chip" data-testid="setting-marker">{t('settings.changedHere')}</span>
          <span class="source" data-testid="setting-fallback">{ownLine(def)}</span>
          <button
            type="button"
            data-testid="setting-reset"
            onclick={() => saved(settings.clear(def, level, scope))}
            >{t('settings.revert', {
              value: shown(def, fb.value),
              source: fromName(fb.source),
            })}</button
          >
          {#if def.levels.includes('app') && (level !== 'app' || row.overrides > 0)}
            <button
              type="button"
              data-testid="setting-set-for-all"
              onclick={(e) => {
                opener = e.currentTarget;
                confirming = def.id;
              }}>{t('settings.useEverywhere', { value: shown(def, row.value) })}</button
            >
          {/if}
        {:else if row.source !== 'default'}
          <span class="source" data-testid="setting-source"
            >{t('settings.comesFrom', { source: originName(row.source) })}</span
          >
        {/if}
      </div>
      {#each toolsWithOwnValue(settings, def, target) as toolId (toolId)}
        {#if onDrawer}
          <p class="own-tool" data-testid="setting-tool-own" data-tool={toolId}>
            <span>{capital(t('settings.toolOwn', { tool: theTool(toolId) }))}</span>
            <button
              type="button"
              data-testid={`setting-tool-link-${toolId}`}
              onclick={() => onDrawer(toolId as DrawerId)}
              >{t('settings.toolOwn.open', { tool: toolName(toolId) })}</button
            >
          </p>
        {/if}
      {/each}
      {#if confirming === def.id}
        <ConfirmDialog
          message={confirmText(def, row.value)}
          confirmLabel={t('settings.confirm.ok')}
          cancelLabel={t('settings.confirm.cancel')}
          onCancel={() => closeConfirm(def.id)}
          onConfirm={() => {
            saved(settings.setForAll(def, 'app', row.value, {}));
            void closeConfirm(def.id);
          }}
        />
      {/if}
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
  /* The row a message pointed at (T44): a thicker frame, not only a colour. */
  .row:global([data-target='true']) {
    border: 3px solid var(--shell-accent);
    padding: calc(0.75rem - 2px);
    background: var(--shell-surface);
  }
  .main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .multi {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .option {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .marker {
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
  .multi legend {
    padding: 0;
    margin-bottom: 0.35rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  /* Touch targets: every control of a row is at least 44x44 px (T41). */
  .check input {
    width: 44px;
    height: 44px;
    min-width: 44px;
    margin: 0;
  }
  .slider {
    width: min(12rem, 100%);
    min-width: 8rem;
    height: 44px;
    margin: 0;
    accent-color: var(--shell-accent);
  }
  select,
  input[type='number'],
  button {
    min-height: 44px;
    min-width: 44px;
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
  .chip {
    font-weight: 600;
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 1rem;
  }
  .own-tool {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
  .hint,
  .note {
    margin: 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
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

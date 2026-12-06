<script lang="ts">
  import type { PresetSummary } from './types';
  import type { Translate } from '../../core/i18n';

  interface Props {
    presets: readonly PresetSummary[];
    t: Translate;
    onAllTools: () => void;
    onPreset: (id: string) => void;
  }
  let { presets, t, onAllTools, onPreset }: Props = $props();
</script>

<section class="launch" aria-labelledby="launch-title">
  <h2 id="launch-title">{t('shell.launch.title')}</h2>
  <ul class="cards">
    <li>
      <button type="button" class="card" data-testid="launch-all" onclick={onAllTools}>
        <strong>{t('shell.launch.allTools')}</strong>
        <span>{t('shell.launch.allToolsHint')}</span>
      </button>
    </li>
  </ul>
  <h3>{t('shell.launch.presets')}</h3>
  {#if presets.length === 0}
    <p class="empty">{t('shell.launch.noPresets')}</p>
  {:else}
    <ul class="cards">
      {#each presets as preset (preset.id)}
        <li>
          <button
            type="button"
            class="card"
            data-testid={`launch-preset-${preset.id}`}
            onclick={() => onPreset(preset.id)}
          >
            <strong>{preset.name}</strong>
            <span>{t('shell.launch.toolCount', { count: preset.toolIds.length })}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .launch {
    max-width: 48rem;
    margin: 0 auto;
    padding: 1.5rem 1rem;
  }
  h2 {
    margin: 0 0 1rem;
    font-size: 1.4rem;
  }
  h3 {
    margin: 1.5rem 0 0.5rem;
    font-size: 1rem;
    color: var(--shell-muted);
  }
  .cards {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: 0.75rem;
  }
  .card {
    width: 100%;
    min-height: 4.5rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 0.2rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
    background: var(--shell-surface);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .card span {
    color: var(--shell-muted);
    font-size: 0.85rem;
  }
  .card:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  .empty {
    color: var(--shell-muted);
  }
</style>

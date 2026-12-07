<script lang="ts">
  import { untrack } from 'svelte';
  import type { Translate } from '../../core/i18n';
  import type { SettingsApi } from '../../core/settings';
  import { maxDataMbSetting, maxFileMb, type DataSpace, type StorageApi } from '../../core/storage';

  interface Props {
    storage: Pick<StorageApi, 'dataSpace'>;
    /** Refreshes when the data limits change. */
    settings?: SettingsApi | undefined;
    t: Translate;
  }
  let { storage, settings, t }: Props = $props();

  let space: DataSpace | undefined = $state();
  let version = $state(0);
  const mb = (bytes: number) => (bytes / 1_048_576).toFixed(1);

  $effect(() => {
    void version;
    let live = true;
    void storage.dataSpace().then(
      (s) => live && (space = s),
      () => undefined,
    );
    return () => {
      live = false;
    };
  });
  $effect(() => {
    if (!settings) return;
    const offs = [maxDataMbSetting(undefined).id, maxFileMb.id]
      .filter((id) => settings.getDef(id))
      .map((id) => settings.subscribe(id, {}, () => untrack(() => version++)));
    return () => offs.forEach((off) => off());
  });
</script>

<section class="space" data-testid="data-space" aria-labelledby="data-space-title">
  <h3 id="data-space-title">{t('storage.space.title')}</h3>
  {#if space}
    <p data-testid="data-space-summary">
      {t('storage.space.summary', {
        total: mb(space.totalBytes),
        limit: mb(space.limits.maxDataBytes),
        unused: mb(space.unusedBytes),
      })}
    </p>
    <p data-testid="data-space-room">
      {t('storage.space.room', { room: mb(space.roomLeftBytes) })}
    </p>
    <meter
      min="0"
      max={space.limits.maxDataBytes}
      low={space.limits.maxDataBytes * 0.8}
      high={space.limits.maxDataBytes * 0.8}
      optimum="0"
      value={Math.min(space.totalBytes, space.limits.maxDataBytes)}
      aria-label={t('storage.space.title')}
    ></meter>
    {#if space.status !== 'ok'}
      <p class="notice" role="status" data-testid="data-space-notice" data-status={space.status}>
        {t(space.status === 'full' ? 'storage.space.full' : 'storage.space.warn')}
      </p>
    {/if}
    <p class="hint">{t('storage.space.hint')}</p>
  {/if}
</section>

<style>
  .space {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.75rem;
  }
  h3 {
    margin: 0;
    font-size: 1rem;
  }
  p {
    margin: 0;
  }
  meter {
    width: 100%;
  }
  .notice {
    font-weight: 600;
  }
  .hint {
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
</style>

<script lang="ts">
  import { onMount } from 'svelte';
  import { createStubAudio } from './core/audio';
  import { createStubSettings } from './core/settings';
  import { createToolRegistry } from './core/tools';
  import { createStubWakeLockPort, createWakeLockController } from './core/wakelock';
  import { Shell, createTranslate, defaultPreset } from './ui/shell';
  import './app.css';

  // Stub implementations until T05/T06/T07/T13/T14/T04 replace them. No tools or presets
  // are registered yet; the tool tickets register theirs in the registry.
  const registry = createToolRegistry();
  const settings = createStubSettings();
  settings.register(defaultPreset);
  const audio = createStubAudio();
  const wakeLock = createWakeLockController(createStubWakeLockPort());

  // Languages and the current one come from T04; until then all three are offered.
  const languages = ['en', 'es', 'fr'];
  let language = $state('en');
  const t = createTranslate(() => language);

  onMount(() => {
    const onInput = () => wakeLock.userInput();
    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, onInput, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, onInput);
      wakeLock.dispose();
    };
  });
</script>

<Shell
  tools={registry.list()}
  presets={[]}
  defaultPresetId={settings.get(defaultPreset) || undefined}
  {languages}
  {language}
  {t}
  onLanguage={(lang) => (language = lang)}
  onToolShown={(shown) => wakeLock.setToolShown(shown)}
  onToolLeft={(id) => audio.stop(id)}
/>

import type { ToolDefinition } from '../../core/tools';
import Metronome from './Metronome.svelte';
import MetronomeIcon from './MetronomeIcon.svelte';
import { metronomeSettings } from './settings';

/**
 * Metronome tool (SPEC §9). T18: look-ahead scheduled clicks, tempo + tap tempo, time
 * signatures incl. odd meters, accent per beat, count-in. Subdivisions, sounds, visual beat
 * and vibration come with T19.
 */
export const metronomeTool: ToolDefinition = {
  id: 'metronome',
  nameKey: 'metronome.name',
  icon: MetronomeIcon,
  features: [
    { id: 'tempo', labelKey: 'metronome.feature.tempo', level: 'basic' },
    { id: 'tap', labelKey: 'metronome.feature.tap', level: 'basic' },
    { id: 'meter', labelKey: 'metronome.feature.meter', level: 'basic' },
    { id: 'accents', labelKey: 'metronome.feature.accents', level: 'basic' },
    { id: 'countIn', labelKey: 'metronome.feature.countIn', level: 'advanced' },
  ],
  actions: [
    { id: 'toggle', labelKey: 'metronome.action.toggle', defaultKeys: [' '] },
    { id: 'tempoUp', labelKey: 'metronome.action.tempoUp', defaultKeys: ['ArrowUp'] },
    { id: 'tempoDown', labelKey: 'metronome.action.tempoDown', defaultKeys: ['ArrowDown'] },
    { id: 'tap', labelKey: 'metronome.action.tap', defaultKeys: ['t'] },
  ],
  settings: metronomeSettings,
  component: Metronome,
};

export { createBeatClock, type Click, type ClockPlan } from './clock';
export { createMetronome, CLICK_SOUNDS } from './player';
export { ACCENTS, accentsFor, nextAccent, type Accent } from './meter';
export { createTapTempo, clampTempo, beatSeconds } from './tempo';
export {
  accentsSetting,
  beatsSetting,
  countInSetting,
  tempoSetting,
  unitSetting,
} from './settings';

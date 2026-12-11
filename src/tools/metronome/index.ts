import type { ToolDefinition } from '../../core/tools';
import Metronome from './Metronome.svelte';
import MetronomeIcon from './MetronomeIcon.svelte';
import MiniClick from './mini/MiniClick.svelte';
import { metronomeSettings } from './settings';

/**
 * Metronome tool (SPEC §9). T18: look-ahead scheduled clicks, tempo + tap tempo, time
 * signatures incl. odd meters, accent per beat, count-in. T19: subdivisions and swing, click
 * sounds, visual beat, vibration and silent mode. T21: mini drone strip (Drone's) in this tab;
 * this tool's mini click strip for others. T34: the advanced features and the drone strip sit in
 * the tool's Advanced settings panel (SPEC §13 D21).
 */
export const metronomeTool: ToolDefinition = {
  id: 'metronome',
  nameKey: 'metronome.name',
  icon: MetronomeIcon,
  features: [
    { id: 'tempo', labelKey: 'metronome.feature.tempo', level: 'basic' },
    { id: 'tap', labelKey: 'metronome.feature.tap', level: 'basic' },
    { id: 'meter', labelKey: 'metronome.feature.meter', level: 'basic' },
    { id: 'accents', labelKey: 'metronome.feature.accents', level: 'advanced' },
    { id: 'subdivisions', labelKey: 'metronome.feature.subdivisions', level: 'advanced' },
    { id: 'silent', labelKey: 'metronome.feature.silent', level: 'advanced' },
    { id: 'countIn', labelKey: 'metronome.feature.countIn', level: 'advanced' },
    { id: 'sound', labelKey: 'metronome.feature.sound', level: 'advanced' },
  ],
  actions: [
    { id: 'toggle', labelKey: 'metronome.action.toggle', defaultKeys: [' '] },
    { id: 'tempoUp', labelKey: 'metronome.action.tempoUp', defaultKeys: ['ArrowUp'] },
    { id: 'tempoDown', labelKey: 'metronome.action.tempoDown', defaultKeys: ['ArrowDown'] },
    { id: 'tap', labelKey: 'metronome.action.tap', defaultKeys: ['t'] },
  ],
  settings: metronomeSettings,
  component: Metronome,
  mini: MiniClick,
};

export { createBeatClock, type Click, type ClockPlan } from './clock';
export { createMetronome, CLICK_SOUNDS, SOUNDS, type ClickSound } from './player';
export { SUBDIVISIONS, subdivisionOffsets, type Subdivision } from './subdivision';
export { ACCENTS, accentsFor, nextAccent, type Accent } from './meter';
export { createTapTempo, clampTempo, beatSeconds } from './tempo';
export {
  accentsSetting,
  beatsSetting,
  countInSetting,
  silentSetting,
  soundSetting,
  subdivisionSetting,
  swingSetting,
  tempoSetting,
  unitSetting,
  vibrateSetting,
} from './settings';

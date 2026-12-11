import type { ToolDefinition } from '../../core/tools';
import Tuner from './Tuner.svelte';
import TunerIcon from './TunerIcon.svelte';
import { tunerSettings } from './settings';

/**
 * Tuner tool (SPEC §9). T15: Listen mode, chromatic tuner from the microphone. T16: string
 * presets (target strings, detected string). T17: Play mode, a reference note
 * (separate from Listen: switching mode stops the other). Basic: note, needle, cents and strings;
 * sensitivity and A4 sit in the tool's Advanced settings panel (T34, SPEC §13 D21) and are not
 * features: they cannot be hidden (D27).
 */
export const tunerTool: ToolDefinition = {
  id: 'tuner',
  nameKey: 'tuner.name',
  icon: TunerIcon,
  features: [
    { id: 'note', labelKey: 'tuner.feature.note', hintKey: 'tuner.feature.note.hint', level: 'basic' },
    { id: 'needle', labelKey: 'tuner.feature.needle', hintKey: 'tuner.feature.needle.hint', level: 'basic' },
    { id: 'strings', labelKey: 'tuner.feature.strings', hintKey: 'tuner.feature.strings.hint', level: 'basic' },
    { id: 'cents', labelKey: 'tuner.feature.cents', hintKey: 'tuner.feature.cents.hint', level: 'basic' },
  ],
  modes: [
    { id: 'listen', labelKey: 'tuner.mode.listen' },
    { id: 'play', labelKey: 'tuner.mode.play' },
  ],
  actions: [{ id: 'toggle', labelKey: 'tuner.action.toggle', defaultKeys: [' '] }],
  settings: tunerSettings,
  component: Tuner,
};

export { detectPitch, levelDb, nsdf, rms } from './pitch';
export { createPitchTracker } from './tracker';
export {
  createTonePlayer,
  playFrequency,
  writtenMidi,
  PLAY_OCTAVES,
} from './player';
export { readingFor, IN_TUNE_CENTS } from './reading';
export { sensitivitySetting, thresholdDbFor, tuningSetting } from './settings';
export { CHROMATIC, TUNINGS, nearestString, tuningById } from './tunings';

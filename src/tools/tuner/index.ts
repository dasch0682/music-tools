import type { ToolDefinition } from '../../core/tools';
import Tuner from './Tuner.svelte';
import TunerIcon from './TunerIcon.svelte';
import { tunerSettings } from './settings';

/**
 * Tuner tool (SPEC §9). T15: Listen mode, chromatic tuner from the microphone. T16: string
 * presets (target strings, detected string). Play mode (T17) comes later. Basic: note, needle and
 * strings; the rest is under More (T11).
 */
export const tunerTool: ToolDefinition = {
  id: 'tuner',
  nameKey: 'tuner.name',
  icon: TunerIcon,
  features: [
    { id: 'note', labelKey: 'tuner.feature.note', level: 'basic' },
    { id: 'needle', labelKey: 'tuner.feature.needle', level: 'basic' },
    { id: 'strings', labelKey: 'tuner.feature.strings', level: 'basic' },
    { id: 'cents', labelKey: 'tuner.feature.cents', level: 'advanced' },
    { id: 'sensitivity', labelKey: 'tuner.feature.sensitivity', level: 'advanced' },
    { id: 'reference', labelKey: 'tuner.feature.reference', level: 'advanced' },
  ],
  modes: [{ id: 'listen', labelKey: 'tuner.mode.listen' }],
  actions: [{ id: 'toggle', labelKey: 'tuner.action.toggle', defaultKeys: [' '] }],
  settings: tunerSettings,
  component: Tuner,
};

export { detectPitch, levelDb, nsdf, rms } from './pitch';
export { createPitchTracker } from './tracker';
export { readingFor, IN_TUNE_CENTS } from './reading';
export { sensitivitySetting, thresholdDbFor, tuningSetting } from './settings';
export { CHROMATIC, TUNINGS, nearestString, tuningById } from './tunings';

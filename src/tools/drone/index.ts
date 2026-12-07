import type { ToolDefinition } from '../../core/tools';
import Drone from './Drone.svelte';
import DroneIcon from './DroneIcon.svelte';
import MiniDrone from './mini/MiniDrone.svelte';
import { droneSettings } from './settings';

/**
 * Drone tool (SPEC §9). T20: sustained reference tone; note + octave picker that follows the
 * transposition, sound types (sine, organ, strings, reed), shared A4 + temperament from the
 * cascade, volume and fade in/out. Basic: note, sound, volume; fades and reference under More.
 * T21: mini click strip (Metronome's) in this tab; this tool's mini drone strip for others.
 */
export const droneTool: ToolDefinition = {
  id: 'drone',
  nameKey: 'drone.name',
  icon: DroneIcon,
  features: [
    { id: 'note', labelKey: 'drone.feature.note', level: 'basic' },
    { id: 'sound', labelKey: 'drone.feature.sound', level: 'basic' },
    { id: 'volume', labelKey: 'drone.feature.volume', level: 'basic' },
    { id: 'fade', labelKey: 'drone.feature.fade', level: 'advanced' },
    { id: 'reference', labelKey: 'drone.feature.reference', level: 'advanced' },
  ],
  actions: [{ id: 'toggle', labelKey: 'drone.action.toggle', defaultKeys: [' '] }],
  settings: droneSettings,
  component: Drone,
  mini: MiniDrone,
};

export { createDronePlayer, volumeGain, fadeTime, type DronePlayer } from './player';
export { DRONE_OCTAVES, droneFrequency, droneMidi, writtenMidi } from './pitch';
export { DRONE_SOUNDS, VOICES, type DroneSound } from './voices';
export {
  fadeInSetting,
  fadeOutSetting,
  noteSetting,
  octaveSetting,
  soundSetting,
  volumeSetting,
} from './settings';

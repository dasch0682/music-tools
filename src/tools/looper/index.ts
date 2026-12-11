import type { ToolDefinition } from '../../core/tools';
import Looper from './Looper.svelte';
import LooperIcon from './LooperIcon.svelte';

/**
 * Looper tool (SPEC §9, T24): practise along with a track. Import an audio or video file (its
 * audio is used), a simple track list, and the shared Player for the A–B loop and slowing down
 * with the pitch kept. Tracks are items pointing to their audio by data id (SPEC §13 D9); imports
 * respect the per-file and data space limits (D12, D14). Receives "Open in looper" hand-offs
 * (from a recorder take) by pointer. The tool declares no settings of its own (only a feature
 * switch for the track list).
 */
export const looperTool: ToolDefinition = {
  id: 'looper',
  nameKey: 'looper.name',
  icon: LooperIcon,
  features: [{ id: 'tracks', labelKey: 'looper.feature.tracks', hintKey: 'looper.feature.tracks.hint', level: 'basic' }],
  settings: [],
  component: Looper,
};

export {
  AUDIO_SLOT,
  TRACKS_STORE,
  importTrack,
  isImportable,
  listTracks,
  nameFromFile,
  toTrack,
  trackForData,
  type Track,
} from './tracks';

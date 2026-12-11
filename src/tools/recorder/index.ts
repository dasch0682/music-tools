import type { ToolDefinition } from '../../core/tools';
import Recorder from './Recorder.svelte';
import RecorderIcon from './RecorderIcon.svelte';

/**
 * Recorder tool (SPEC §9, T23): record yourself and listen back with the shared Player (waveform,
 * seek, speed with pitch kept, A–B loop). Takes are items pointing to their audio by data id
 * (SPEC §13 D9); the format is chosen by feature detection and recordings respect the per-file
 * and data space limits (D12, D14). Basic: takes, export/share, open in looper; storage meter
 * under More. The tool declares no settings of its own (only feature switches).
 */
export const recorderTool: ToolDefinition = {
  id: 'recorder',
  nameKey: 'recorder.name',
  icon: RecorderIcon,
  features: [
    { id: 'takes', labelKey: 'recorder.feature.takes', hintKey: 'recorder.feature.takes.hint', level: 'basic' },
    { id: 'export', labelKey: 'recorder.feature.export', hintKey: 'recorder.feature.export.hint', level: 'basic' },
    { id: 'looper', labelKey: 'recorder.feature.looper', hintKey: 'recorder.feature.looper.hint', level: 'basic' },
    { id: 'meter', labelKey: 'recorder.feature.meter', hintKey: 'recorder.feature.meter.hint', level: 'advanced' },
  ],
  actions: [{ id: 'toggle', labelKey: 'recorder.action.toggle', defaultKeys: [' '] }],
  settings: [],
  component: Recorder,
};

export {
  DEFAULT_FORMAT,
  FORMAT_CANDIDATES,
  RECORDING_BITRATE,
  chooseFormat,
  extensionFor,
  supportedTypes,
  type RecordingFormat,
} from './format';
export { recordingCap, shouldAutoStop, minutesFor, SLICE_MS } from './limits';
export { AUDIO_SLOT, TAKES_STORE, listTakes, toTake, type Take } from './takes';

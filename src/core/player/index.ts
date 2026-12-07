/**
 * Shared Player logic (T22), used by Recorder (T23) and Looper (T24); the component is
 * `src/ui/player`. No UI here.
 */
export { WAVEFORM_COLUMNS, computePeaks, type Peak } from './peaks';
export {
  MIN_LOOP_SECONDS,
  SEEK_STEP_SECONDS,
  SPEED_DEFAULT,
  SPEED_MAX,
  SPEED_MIN,
  SPEED_STEP,
  clampSpeed,
  clampTime,
  formatTime,
  loopJump,
  loopRange,
  ratioAtTime,
  startTime,
  timeAtRatio,
  type LoopRange,
} from './loop';
export {
  applySpeed,
  createPlayerControl,
  keepsPitch,
  type PlayerControl,
  type PlayerMedia,
} from './media';
export {
  encodeWav,
  openSource,
  saveLoopAsNew,
  sliceChannels,
  storeNew,
  wavSize,
  type OpenedSource,
  type PlayerSource,
} from './data';
export { DECODE_SAMPLE_RATE, browserDecoder, type Decoded, type Decoder } from './decode';

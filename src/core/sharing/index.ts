export * from './types';
export { FRAGMENT_KEY, buildLink, decodePayload, encodePayload, extractShareText } from './codec';
export {
  MAX_LINK_LENGTH,
  SHARE_FILE_EXTENSION,
  SHARE_FILE_TYPE,
  applyShare,
  buildPayload,
  buildPresetPayload,
  checkPayload,
  makeLink,
  payloadToFileText,
  previewShare,
  readShareText,
} from './share';
export type { CheckOptions, CheckedShare } from './share';

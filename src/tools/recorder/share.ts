/**
 * Export / share a recording as an audio file (SPEC §9 Recorder). Uses the Web Share API with a
 * file where the browser can share files (`navigator.canShare({ files })`), otherwise a download.
 * Which browsers can share audio files is not verified; the download always works as fallback.
 */

export interface ShareEnv {
  canShare?: (data: { files: File[] }) => boolean;
  share?: (data: { files: File[]; title?: string }) => Promise<void>;
  /** Save the file through a download link. */
  download(file: File): void;
}

export type ExportResult = 'shared' | 'downloaded' | 'cancelled';

export function browserShareEnv(): ShareEnv {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const env: ShareEnv = {
    download: (file) => {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.rel = 'noopener';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  };
  if (nav && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
    env.canShare = (data) => nav.canShare(data);
    env.share = (data) => nav.share(data);
  }
  return env;
}

/** Whether the browser can share this file (the Share button is shown only then). */
export function canShareFile(env: ShareEnv, file: File): boolean {
  try {
    return !!env.share && !!env.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Share the file; a dismissed share sheet is `cancelled`. When sharing is not possible or fails
 * for another reason, the file is downloaded instead.
 */
export async function shareFile(env: ShareEnv, file: File, title?: string): Promise<ExportResult> {
  if (canShareFile(env, file) && env.share) {
    try {
      await env.share({ files: [file], ...(title ? { title } : {}) });
      return 'shared';
    } catch (e) {
      if ((e as { name?: unknown } | null)?.name === 'AbortError') return 'cancelled';
    }
  }
  env.download(file);
  return 'downloaded';
}

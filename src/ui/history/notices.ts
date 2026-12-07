import type { Translate } from '../../core/i18n';
import type { LoadNotice } from '../../core/schema';

/** The text of one load notice (upgraded, newer, ignored settings, ignored pieces). */
export function noticeText(t: Translate, n: LoadNotice): string {
  switch (n.kind) {
    case 'upgraded':
      return t('history.notice.upgraded', { from: n.from, to: n.to });
    case 'newer':
      return t('history.notice.newer', { from: n.fileVersion, to: n.appVersion });
    case 'unknown-settings':
      return t('history.notice.unknown', { count: n.count });
    case 'invalid-values':
      return t('history.notice.invalid', { count: n.count });
    case 'unknown-pieces':
      return t('history.notice.pieces', { count: n.count });
  }
}

/** File text; falls back to `FileReader` where `Blob.text` is missing. */
export function readText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

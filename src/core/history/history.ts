import type { PresetsApi } from '../presets';
import {
  buildSettingsFile,
  currentStamp,
  prepareLoad,
  type PreparedLoad,
  type PrepareOptions,
  type SettingsDoc,
  type SettingsFile,
  type SettingsState,
} from '../schema';
import { entryKey, toStored, type SettingsApi } from '../settings';
import type { StorageApi, StorageOp } from '../storage';
import {
  HistoryError,
  MAX_SAFETY_SNAPSHOTS,
  type HistoryItem,
  type HistoryRecord,
  type SnapshotReason,
} from './types';

/**
 * Settings history (SPEC §7, §13 D8, D11): safety snapshots and named entries of the settings
 * and presets, kept in the `history` store. Settings, not data: never counted in the data space.
 * The list is cached in memory (sync reads); every write is stored through `storage`, together
 * in one transaction where it changes more than one record.
 */

export interface SettingsHistoryApi {
  /** Named entries and safety snapshots, newest first. Sync. */
  list(): HistoryItem[];
  /** The settings and presets as they are now. */
  current(): SettingsState;
  /**
   * Check and migrate a loaded payload for this app (`prepareLoad`, with the app's pieces).
   * Throws `NewerVersionError` for a newer one unless `allowNewer`.
   */
  prepare(doc: SettingsDoc, options?: PrepareOptions): PreparedLoad;
  /** The settings file for the current settings and presets (no data). */
  exportFile(now?: Date): SettingsFile;
  /**
   * Safety snapshot of the current settings and presets, taken before anything is applied. Keeps
   * the last 10, removing the oldest first. Named entries are never removed here.
   */
  snapshot(reason: SnapshotReason): Promise<HistoryItem>;
  /** "Accept as is": snapshot, then replace the current settings. No named entry. */
  accept(load: PreparedLoad): Promise<void>;
  /**
   * "Keep in history": snapshot, store the loaded settings as a dated named entry, replace the
   * current settings. Throws `HistoryError('name')` on an empty name.
   */
  keep(load: PreparedLoad, input: { name: string; comment?: string }): Promise<HistoryItem>;
  /** The safety snapshot that undoes the last "Accept as is", until the next one. */
  undoable(): HistoryItem | undefined;
  /** Go back to the state before the last "Accept as is" (after a safety snapshot). */
  undo(): Promise<void>;
  /**
   * Go back to a named entry or safety snapshot, after a safety snapshot of the current state.
   * An older entry is migrated first. Resolves with the notices of that migration.
   */
  goBack(id: string, options?: PrepareOptions): Promise<PreparedLoad>;
  /** Edit the name and comment of a named entry. */
  edit(id: string, input: { name: string; comment?: string }): Promise<void>;
  /** Delete a named entry or a safety snapshot. */
  remove(id: string): Promise<void>;
  /** Called at once and after every change. */
  subscribe(listener: (items: HistoryItem[]) => void): () => void;
}

export interface SettingsHistoryOptions {
  settings: SettingsApi;
  presets: PresetsApi;
  storage: StorageApi;
  /** Records already stored (loaded by `openHistory`). */
  records?: readonly HistoryRecord[];
  /** Clock (ms since epoch). */
  now?: () => number;
  /** New id; default: random UUID. */
  newId?: () => string;
  /** Whether the app has this piece (see `prepareLoad`). */
  hasPiece?: (pieceId: string) => boolean;
}

const summary = (r: HistoryRecord): HistoryItem => {
  const { entries, presets, ...rest } = r;
  return { ...rest, entryCount: entries.length, presetCount: presets.length };
};

export function isHistoryRecord(v: unknown): v is HistoryRecord {
  if (v === null || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    (r.kind === 'safety' || r.kind === 'named') &&
    typeof r.createdAt === 'number' &&
    Number.isSafeInteger(r.schemaVersion) &&
    (r.schemaVersion as number) >= 0 &&
    typeof r.appVersion === 'string' &&
    Array.isArray(r.entries) &&
    Array.isArray(r.presets)
  );
}

const cleanName = (name: string) => {
  const n = name.trim();
  if (n === '') throw new HistoryError('name', 'Name is empty');
  return n;
};

export function createSettingsHistory(options: SettingsHistoryOptions): SettingsHistoryApi {
  const { settings, presets, storage } = options;
  const now = options.now ?? Date.now;
  const newId = options.newId ?? (() => crypto.randomUUID());
  const records = new Map<string, HistoryRecord>();
  for (const r of options.records ?? []) records.set(r.id, r);
  const listeners = new Set<(items: HistoryItem[]) => void>();
  const sorted = () => [...records.values()].sort((a, b) => b.createdAt - a.createdAt);
  const items = () => sorted().map(summary);
  const emit = () => listeners.forEach((l) => l(items()));
  // Writes are done one after the other, so two quick calls cannot mix their snapshots.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn);
    queue = run.catch(() => undefined);
    return run;
  };

  const current = (): SettingsState => ({
    entries: settings.entries(),
    presets: presets.list(),
  });

  const find = (id: string) => {
    const r = records.get(id);
    if (!r) throw new HistoryError('unknown', `Unknown history entry: ${id}`);
    return r;
  };

  const write = async (ops: StorageOp[]) => {
    try {
      await storage.bulk(ops);
    } catch (e) {
      throw new HistoryError('save', e instanceof Error ? e.message : 'Could not save');
    }
  };
  const putOp = (r: HistoryRecord): StorageOp => ({ op: 'put', store: 'history', item: r });

  /** Store `fresh`, then trim safety snapshots to the last 10 (oldest first), in one write. */
  const store = async (fresh: HistoryRecord[], changed: HistoryRecord[] = []) => {
    const next = new Map(records);
    for (const r of [...fresh, ...changed]) next.set(r.id, r);
    const snaps = [...next.values()]
      .filter((r) => r.kind === 'safety')
      .sort((a, b) => b.createdAt - a.createdAt);
    const drop = snaps.slice(MAX_SAFETY_SNAPSHOTS);
    const ops: StorageOp[] = [...fresh, ...changed].map(putOp);
    for (const r of drop) {
      next.delete(r.id);
      ops.push({ op: 'delete', store: 'history', id: r.id });
    }
    await write(ops);
    records.clear();
    for (const [id, r] of next) records.set(id, r);
    emit();
  };

  // Newer timestamps even inside one millisecond, so "newest first" stays stable.
  let lastStamp = 0;
  const stamp = () => (lastStamp = Math.max(now(), lastStamp + 1));

  const makeSnapshot = (reason: SnapshotReason): HistoryRecord => {
    const state = current();
    return {
      id: newId(),
      kind: 'safety',
      createdAt: stamp(),
      reason,
      ...currentStamp(),
      entries: state.entries,
      presets: state.presets,
    };
  };

  /** Replace the current settings and presets with `state`; one write, then the caches. */
  const apply = async (state: SettingsState, extra: HistoryRecord[] = []) => {
    const ops: StorageOp[] = [];
    const keep = new Set(state.entries.map(entryKey));
    for (const e of settings.entries()) {
      if (!keep.has(entryKey(e))) ops.push({ op: 'delete', store: 'settings', id: entryKey(e) });
    }
    for (const e of state.entries) {
      ops.push({ op: 'put', store: 'settings', item: toStored(e) });
    }
    const ids = new Set(state.presets.map((p) => p.id));
    for (const p of presets.list()) {
      if (!ids.has(p.id)) ops.push({ op: 'delete', store: 'presets', id: p.id });
    }
    for (const p of state.presets) ops.push({ op: 'put', store: 'presets', item: p });
    for (const r of extra) ops.push(putOp(r));
    await write(ops);
    settings.reload(state.entries);
    presets.reload(state.presets);
  };

  const applySnapshot = async (reason: SnapshotReason, state: SettingsState) => {
    await store([makeSnapshot(reason)]);
    await apply(state);
  };

  const withPieces = (opts: PrepareOptions = {}): PrepareOptions => ({
    ...(options.hasPiece && { hasPiece: options.hasPiece }),
    ...opts,
  });
  const prepared = (r: HistoryRecord, opts?: PrepareOptions): PreparedLoad =>
    prepareLoad(r, settings, withPieces(opts));

  const latestAccept = () => sorted().find((r) => r.kind === 'safety' && r.reason === 'accept');

  return {
    list: items,
    current,
    prepare: (doc, opts) => prepareLoad(doc, settings, withPieces(opts)),
    exportFile: (at) => buildSettingsFile(current(), at),
    snapshot: (reason) =>
      serial(async () => {
        const r = makeSnapshot(reason);
        await store([r]);
        return summary(r);
      }),
    accept: (load) => serial(() => applySnapshot('accept', load.state)),
    keep: (load, input) =>
      serial(async () => {
        const name = cleanName(input.name);
        const snap = makeSnapshot('keep');
        const entry: HistoryRecord = {
          id: newId(),
          kind: 'named',
          createdAt: stamp(),
          name,
          ...(input.comment?.trim() && { comment: input.comment.trim() }),
          ...currentStamp(),
          entries: load.state.entries,
          presets: load.state.presets,
        };
        await store([snap, entry]);
        await apply(load.state);
        return summary(entry);
      }),
    undoable: () => {
      const r = latestAccept();
      return r && !r.undone ? summary(r) : undefined;
    },
    undo: () =>
      serial(async () => {
        const r = latestAccept();
        if (!r || r.undone) throw new HistoryError('nothing-to-undo', 'Nothing to undo');
        const load = prepared(r);
        await store([makeSnapshot('undo')], [{ ...r, undone: true }]);
        await apply(load.state);
      }),
    goBack: (id, opts) =>
      serial(async () => {
        const load = prepared(find(id), opts);
        await applySnapshot('goBack', load.state);
        return load;
      }),
    edit: (id, input) =>
      serial(async () => {
        const r = find(id);
        if (r.kind !== 'named') throw new HistoryError('unknown', 'Only named entries have a name');
        const comment = input.comment?.trim();
        const edited: HistoryRecord = { ...r, name: cleanName(input.name) };
        if (comment) edited.comment = comment;
        else delete edited.comment;
        await store([], [edited]);
      }),
    remove: (id) =>
      serial(async () => {
        find(id);
        await write([{ op: 'delete', store: 'history', id }]);
        records.delete(id);
        emit();
      }),
    subscribe: (listener) => {
      listeners.add(listener);
      listener(items());
      return () => void listeners.delete(listener);
    },
  };
}

/** Load the stored history and return an API that stores every change through `storage`. */
export async function openHistory(
  storage: StorageApi,
  settings: SettingsApi,
  presets: PresetsApi,
  extra: Pick<SettingsHistoryOptions, 'now' | 'newId' | 'hasPiece'> = {},
): Promise<SettingsHistoryApi> {
  const stored = await storage.list<HistoryRecord>('history');
  return createSettingsHistory({
    settings,
    presets,
    storage,
    records: stored.filter(isHistoryRecord),
    ...extra,
  });
}

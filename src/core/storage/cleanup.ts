/**
 * Pure rules of the cleanup helper (SPEC §7, §13 D9–D11; ticket T29). No UI, no storage access:
 * the helper lists `StorageApi.listData()` through these functions and only ever deletes through
 * `StorageApi.deleteData(ids, { confirmed: true })` after the user confirmed.
 */
import type { DataInfo, DataSpace } from './types';

/** "Unused for over a month": 30 days (a calendar month varies; this is the fixed reading). */
export const UNUSED_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
/** How many files the "Largest" tab shows. */
export const LARGEST_COUNT = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When the data became unused: the last pointer's removal (D10); never-pointed data: stored time. */
export function unusedSince(info: DataInfo): number {
  return info.unusedSince ?? info.createdAt;
}

/** Whole days since the data became unused (0 for used data and for future dates). */
export function unusedDays(info: DataInfo, now: number): number {
  if (info.used) return 0;
  return Math.max(0, Math.floor((now - unusedSince(info)) / DAY_MS));
}

/** Whole days since the data was stored. */
export function ageDays(info: DataInfo, now: number): number {
  return Math.max(0, Math.floor((now - info.createdAt) / DAY_MS));
}

/**
 * Data that may be offered for deletion: nothing points to it, and its content id is final (a
 * temporary id means hashing is still running, D13).
 */
export function isDeletable(info: DataInfo): boolean {
  return !info.used && !info.temporary && info.pointers === 0;
}

/**
 * Unused for over a month, counted from when the last pointer was removed (D10). Oldest first;
 * ties by size, largest first, then id (stable).
 */
export function unusedOverMonth(list: readonly DataInfo[], now: number): DataInfo[] {
  return list
    .filter((d) => isDeletable(d) && now - unusedSince(d) > UNUSED_AFTER_MS)
    .sort((a, b) => unusedSince(a) - unusedSince(b) || b.size - a.size || a.id.localeCompare(b.id));
}

/** The `count` largest files, used ones included (they are shown, not deletable). */
export function largest(list: readonly DataInfo[], count = LARGEST_COUNT): DataInfo[] {
  return [...list]
    .sort((a, b) => b.size - a.size || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, count));
}

/** Total bytes of the chosen ids among the deletable data (anything else is ignored). */
export function selectedBytes(list: readonly DataInfo[], chosen: ReadonlySet<string>): number {
  return list.reduce((sum, d) => (chosen.has(d.id) && isDeletable(d) ? sum + d.size : sum), 0);
}

/** Chosen ids that are still deletable, in list order (what a confirmed delete sends). */
export function deletableChosen(list: readonly DataInfo[], chosen: ReadonlySet<string>): string[] {
  return list.filter((d) => chosen.has(d.id) && isDeletable(d)).map((d) => d.id);
}

/** Segments of the storage bar as fractions (0..1) of the space limit; they add up to at most 1. */
export interface BarSegments {
  used: number;
  unused: number;
  free: number;
}

/**
 * Used / unused / free before the space limit (D11, D12). Data over the limit (the limit was
 * lowered) is clipped: used first, then unused, nothing free.
 */
export function barSegments(space: DataSpace): BarSegments {
  const max = space.limits.maxDataBytes;
  if (max <= 0) return { used: 0, unused: 0, free: 0 };
  const used = Math.min(space.usedBytes, max);
  const unused = Math.min(space.unusedBytes, max - used);
  return { used: used / max, unused: unused / max, free: (max - used - unused) / max };
}

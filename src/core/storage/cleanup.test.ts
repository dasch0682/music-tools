import { describe, expect, it } from 'vitest';
import {
  LARGEST_COUNT,
  UNUSED_AFTER_MS,
  ageDays,
  barSegments,
  deletableChosen,
  isDeletable,
  largest,
  selectedBytes,
  unusedDays,
  unusedOverMonth,
} from './cleanup';
import { MB } from './data';
import { createStubStorage } from './stub';
import type { DataInfo, DataSpace } from './types';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_000 * DAY;
const info = (
  id: string,
  over: { [K in keyof DataInfo]?: DataInfo[K] | undefined } = {},
): DataInfo => {
  const base: DataInfo = {
    id,
    temporary: false,
    mimeType: 'audio/webm',
    size: 100,
    createdAt: NOW - 100 * DAY,
    pointers: 0,
    used: false,
    unusedSince: NOW - 40 * DAY,
  };
  const out = { ...base, ...over } as DataInfo;
  if (out.unusedSince === undefined) delete (out as { unusedSince?: number }).unusedSince;
  return out;
};

describe('unusedOverMonth', () => {
  it('counts from the last pointer removal, not from creation (D10)', () => {
    const oldButJustFreed = info('a', { createdAt: NOW - 300 * DAY, unusedSince: NOW - 2 * DAY });
    const youngButLongFree = info('b', { createdAt: NOW - 50 * DAY, unusedSince: NOW - 45 * DAY });
    expect(unusedOverMonth([oldButJustFreed, youngButLongFree], NOW).map((d) => d.id)).toEqual([
      'b',
    ]);
  });

  it('uses the stored time for data that never had a pointer', () => {
    const never = info('n', { unusedSince: undefined, createdAt: NOW - 31 * DAY });
    const fresh = info('f', { unusedSince: undefined, createdAt: NOW - 5 * DAY });
    expect(unusedOverMonth([never, fresh], NOW).map((d) => d.id)).toEqual(['n']);
  });

  it('is strictly over 30 days and never includes used or temporary data', () => {
    const exactly = info('e', { unusedSince: NOW - UNUSED_AFTER_MS });
    const over = info('o', { unusedSince: NOW - UNUSED_AFTER_MS - 1 });
    const used = info('u', { used: true, pointers: 2, unusedSince: undefined });
    const temp = info('t-1', { temporary: true });
    expect(unusedOverMonth([exactly, over, used, temp], NOW).map((d) => d.id)).toEqual(['o']);
  });

  it('lists the longest unused first', () => {
    const a = info('a', { unusedSince: NOW - 40 * DAY });
    const b = info('b', { unusedSince: NOW - 90 * DAY });
    expect(unusedOverMonth([a, b], NOW).map((d) => d.id)).toEqual(['b', 'a']);
  });
});

describe('largest', () => {
  it('sorts by size, keeps used files, and stops at 10', () => {
    const list = Array.from({ length: 12 }, (_, i) =>
      info(`d${String(i).padStart(2, '0')}`, {
        size: (i + 1) * 10,
        used: i === 11,
        pointers: +(i === 11),
      }),
    );
    const top = largest(list);
    expect(top).toHaveLength(LARGEST_COUNT);
    expect(top[0]?.id).toBe('d11');
    expect(top[0]?.used).toBe(true);
    expect(top.map((d) => d.size)).toEqual([...top.map((d) => d.size)].sort((a, b) => b - a));
    expect(top.some((d) => d.id === 'd00')).toBe(false);
  });

  it('does not change the input order', () => {
    const list = [info('a', { size: 1 }), info('b', { size: 2 })];
    largest(list);
    expect(list.map((d) => d.id)).toEqual(['a', 'b']);
  });
});

describe('deletion helpers', () => {
  const unused = info('a', { size: 3 * MB });
  const used = info('b', { used: true, pointers: 1, size: 9 * MB });
  const temp = info('t-x', { temporary: true, size: 5 * MB });

  it('offers only unused data with a final id', () => {
    expect(isDeletable(unused)).toBe(true);
    expect(isDeletable(used)).toBe(false);
    expect(isDeletable(temp)).toBe(false);
  });

  it('sums and sends only deletable chosen ids', () => {
    const chosen = new Set(['a', 'b', 't-x', 'ghost']);
    expect(selectedBytes([unused, used, temp], chosen)).toBe(3 * MB);
    expect(deletableChosen([unused, used, temp], chosen)).toEqual(['a']);
  });

  it('computes ages in whole days', () => {
    expect(unusedDays(info('a', { unusedSince: NOW - 40.9 * DAY }), NOW)).toBe(40);
    expect(unusedDays(used, NOW)).toBe(0);
    expect(ageDays(info('a', { createdAt: NOW - 3 * DAY }), NOW)).toBe(3);
    expect(ageDays(info('a', { createdAt: NOW + DAY }), NOW)).toBe(0);
  });
});

describe('barSegments', () => {
  const space = (used: number, unused: number, max: number): DataSpace => ({
    usedBytes: used,
    unusedBytes: unused,
    totalBytes: used + unused,
    limits: { maxDataBytes: max, maxFileBytes: 1 },
    limitRoomBytes: Math.max(0, max - used - unused),
    roomLeftBytes: 0,
    status: 'ok',
  });

  it('splits the limit into used, unused and free', () => {
    expect(barSegments(space(20, 30, 100))).toEqual({ used: 0.2, unused: 0.3, free: 0.5 });
  });

  it('clips data over a lowered limit and never goes negative', () => {
    expect(barSegments(space(80, 50, 100))).toEqual({ used: 0.8, unused: 0.2, free: 0 });
    expect(barSegments(space(150, 10, 100))).toEqual({ used: 1, unused: 0, free: 0 });
    expect(barSegments(space(0, 0, 0))).toEqual({ used: 0, unused: 0, free: 0 });
  });

  it('matches what the store reports', async () => {
    const st = createStubStorage();
    st.setDataLimits({ maxDataBytes: 10 * MB });
    const a = await st.finalId(await st.putData(new Blob(['a'.repeat(MB)])));
    await st.finalId(await st.putData(new Blob(['b'.repeat(2 * MB)])));
    await st.put('takes', { id: 't', dataRefs: { audio: a } });
    const seg = barSegments(await st.dataSpace());
    expect(seg.used).toBeCloseTo(0.1);
    expect(seg.unused).toBeCloseTo(0.2);
    expect(seg.free).toBeCloseTo(0.7);
  });
});

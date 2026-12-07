import { describe, expect, it } from 'vitest';
import { createStubStorage, isTempId, isDataError, MB } from '../../core/storage';
import {
  AUDIO_SLOT,
  TAKES_STORE,
  addTake,
  deleteTake,
  exportFileName,
  listTakes,
  newTakeId,
  saveRecording,
  sortTakes,
  toTake,
  updateTake,
  type Take,
} from './takes';

const storage = () => createStubStorage();
const audio = (bytes: number, fill = 1) =>
  new Blob([new Uint8Array(bytes).fill(fill)], { type: 'audio/webm;codecs=opus' });

describe('takes (SPEC §13 D9)', () => {
  it('a saved recording is a take that points to its audio by id; it holds no bytes', async () => {
    const st = storage();
    const take = await saveRecording(st, audio(1000), {
      name: 'Take 1',
      note: 'slow',
      createdAt: 5,
      durationSeconds: 3,
    });
    expect(take).toMatchObject({ name: 'Take 1', note: 'slow', createdAt: 5, durationSeconds: 3 });
    expect(take.mimeType).toBe('audio/webm;codecs=opus');
    const stored = await st.get<Take>(TAKES_STORE, take.id);
    expect(Object.keys(stored?.dataRefs ?? {})).toEqual([AUDIO_SLOT]);
    expect(JSON.stringify(stored)).not.toContain('Blob');
    expect(Object.values(stored ?? {}).some((v) => v instanceof Blob)).toBe(false);
    // Temporary id at once, reconciled to the content id (D13).
    expect(isTempId(take.dataRefs.audio)).toBe(true);
    const final = await st.finalId(take.dataRefs.audio);
    await st.whenSettled();
    const [listed] = await listTakes(st);
    expect(listed?.dataRefs.audio).toBe(final);
    expect((await st.dataInfo(final))?.used).toBe(true);
  });

  it('the same bytes recorded twice are stored once (content id)', async () => {
    const st = storage();
    const a = await saveRecording(st, audio(500, 7), { name: 'A' });
    const b = await saveRecording(st, audio(500, 7), { name: 'B' });
    await st.whenSettled();
    expect(await st.finalId(a.dataRefs.audio)).toBe(await st.finalId(b.dataRefs.audio));
    expect(await st.listData()).toHaveLength(1);
  });

  it('editing name and note keeps the audio pointer', async () => {
    const st = storage();
    const take = await saveRecording(st, audio(100), { name: 'Take 1' });
    await st.whenSettled();
    const before = (await listTakes(st))[0]?.dataRefs.audio;
    const updated = await updateTake(st, take.id, { name: 'Scales', note: 'B♭ major' });
    expect(updated).toMatchObject({ name: 'Scales', note: 'B♭ major' });
    expect((await listTakes(st))[0]?.dataRefs.audio).toBe(before);
    expect(await updateTake(st, 'missing', { name: 'x' })).toBeUndefined();
  });

  it('an audio edit is a NEW take pointing to NEW data; the original stays (non-destructive)', async () => {
    const st = storage();
    const original = await saveRecording(st, audio(100, 1), { name: 'Take 1' });
    const edited = await st.putData(audio(50, 2));
    const clip = await addTake(st, edited, { name: 'Take 1 (clip)', fromTakeId: original.id });
    await st.whenSettled();
    const list = await listTakes(st);
    expect(list.map((x) => x.id).sort()).toEqual([original.id, clip.id].sort());
    const ids = new Set(list.map((x) => x.dataRefs.audio));
    expect(ids.size).toBe(2);
    expect((await st.getData(original.dataRefs.audio))?.blob.size).toBe(100);
  });

  it('removing a take keeps its audio (unused, never deleted automatically)', async () => {
    const st = storage();
    const take = await saveRecording(st, audio(100), { name: 'Take 1' });
    await st.whenSettled();
    await deleteTake(st, take.id);
    expect(await listTakes(st)).toEqual([]);
    const data = await st.listData();
    expect(data).toHaveLength(1);
    expect(data[0]?.used).toBe(false);
  });

  it('respects the per-file and data space limits: nothing is stored when refused', async () => {
    const st = storage();
    st.setDataLimits({ maxFileBytes: 1000, maxDataBytes: 10 * MB });
    await expect(saveRecording(st, audio(2000), { name: 'big' })).rejects.toSatisfy((e) =>
      isDataError(e, 'file-limit'),
    );
    st.setDataLimits({ maxFileBytes: 5 * MB, maxDataBytes: 1500 });
    await saveRecording(st, audio(1000), { name: 'fits' });
    await expect(saveRecording(st, audio(1000, 3), { name: 'no room' })).rejects.toSatisfy((e) =>
      isDataError(e, 'space-limit'),
    );
    expect((await listTakes(st)).map((x) => x.name)).toEqual(['fits']);
    expect(await st.listData()).toHaveLength(1);
  });

  it('reads incomplete items safely and skips items without audio', () => {
    expect(toTake({ id: 'x', dataRefs: { audio: 'c1-abc' } })).toEqual({
      id: 'x',
      name: '',
      note: '',
      createdAt: 0,
      dataRefs: { audio: 'c1-abc' },
    });
    expect(toTake({ id: 'y' })).toBeUndefined();
  });

  it('lists newest first', () => {
    const mk = (id: string, createdAt: number) =>
      ({ id, name: id, note: '', createdAt, dataRefs: { audio: 'a' } }) as Take;
    expect(sortTakes([mk('a', 1), mk('b', 3), mk('c', 2)]).map((x) => x.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
  });

  it('makes unique item ids and safe export file names', () => {
    expect(newTakeId(1, () => 0.5)).toMatch(/^take-1-[0-9a-z]{6}$/);
    expect(newTakeId()).not.toBe(newTakeId());
    expect(exportFileName('Take 1', 'audio/webm;codecs=opus')).toBe('Take 1.webm');
    expect(exportFileName('a/b:c?', 'audio/mp4')).toBe('a b c.m4a');
    expect(exportFileName('  ', 'audio/ogg')).toBe('recording.ogg');
    expect(exportFileName('..hidden', 'audio/wav')).toBe('hidden.wav');
  });
});

import { describe, expect, it } from 'vitest';
import { MB, createStubStorage, isDataError, isTempId } from '../../core/storage';
import {
  AUDIO_SLOT,
  TRACKS_STORE,
  addTrack,
  deleteTrack,
  importTrack,
  isImportable,
  listTracks,
  nameFromFile,
  newTrackId,
  sortTracks,
  toTrack,
  trackForData,
  type Track,
} from './tracks';

const file = (bytes: number, type = 'audio/mpeg', fill = 1) =>
  new Blob([new Uint8Array(bytes).fill(fill)], { type });

describe('looper tracks (SPEC §13 D9, D13, D14)', () => {
  it('an import is stored as data; the track points to it by content id and holds no bytes', async () => {
    const st = createStubStorage();
    const { track, existing } = await importTrack(st, file(1000), { name: 'Song', createdAt: 5 });
    expect(existing).toBe(false);
    expect(track).toMatchObject({ name: 'Song', createdAt: 5, mimeType: 'audio/mpeg' });
    const stored = await st.get<Track>(TRACKS_STORE, track.id);
    expect(Object.keys(stored?.dataRefs ?? {})).toEqual([AUDIO_SLOT]);
    expect(Object.values(stored ?? {}).some((v) => v instanceof Blob)).toBe(false);
    expect(isTempId(track.dataRefs.audio)).toBe(false);
    const data = await st.getData(track.dataRefs.audio);
    expect(data?.blob.size).toBe(1000);
    expect(data?.info.used).toBe(true);
  });

  it('the same file imported twice is stored once and listed once', async () => {
    const st = createStubStorage();
    const first = await importTrack(st, file(800), { name: 'Song', createdAt: 1 });
    const again = await importTrack(st, file(800), { name: 'Song copy', createdAt: 2 });
    expect(again.existing).toBe(true);
    expect(again.track.id).toBe(first.track.id);
    await st.whenSettled();
    expect(await st.listData()).toHaveLength(1);
    expect(await listTracks(st)).toHaveLength(1);
    // Different bytes are a different track.
    await importTrack(st, file(800, 'audio/mpeg', 2), { name: 'Other' });
    expect(await listTracks(st)).toHaveLength(2);
  });

  it('a file over the per-file limit is refused before it is read; nothing is stored', async () => {
    const st = createStubStorage();
    st.setDataLimits({ maxFileBytes: 1000, maxDataBytes: 10 * MB });
    const big = file(1001);
    let read = false;
    big.arrayBuffer = async () => ((read = true), new ArrayBuffer(0));
    const err = await importTrack(st, big, { name: 'Big' }).catch((e: unknown) => e);
    expect(isDataError(err, 'file-limit')).toBe(true);
    expect(read).toBe(false);
    expect(await st.listData()).toEqual([]);
    expect(await listTracks(st)).toEqual([]);
  });

  it('an import past the data space limit is refused; nothing is stored or deleted', async () => {
    const st = createStubStorage();
    await st.putData(file(900, 'audio/wav', 3));
    st.setDataLimits({ maxFileBytes: 5 * MB, maxDataBytes: 1000 });
    const err = await importTrack(st, file(200), { name: 'Late' }).catch((e: unknown) => e);
    expect(isDataError(err, 'space-limit')).toBe(true);
    expect(await st.listData()).toHaveLength(1);
    expect(await listTracks(st)).toEqual([]);
  });

  it('a hand-off points a track to the same data (no copy); twice gives the same track', async () => {
    const st = createStubStorage();
    const id = await st.putData(file(500, 'audio/webm'), { mimeType: 'audio/webm' });
    const a = await trackForData(st, id, { name: 'Take 1', mimeType: 'audio/webm' });
    expect(a.existing).toBe(false);
    expect(a.track.dataRefs.audio).toBe(await st.finalId(id));
    const b = await trackForData(st, id, { name: 'Take 1' });
    expect(b).toMatchObject({ existing: true, track: { id: a.track.id } });
    expect(await st.listData()).toHaveLength(1);
  });

  it('removing a track keeps its audio, unused (never deleted automatically)', async () => {
    const st = createStubStorage();
    const { track } = await importTrack(st, file(300), { name: 'Song' });
    await deleteTrack(st, track.id);
    expect(await listTracks(st)).toEqual([]);
    const info = await st.dataInfo(track.dataRefs.audio);
    expect(info).toMatchObject({ used: false, size: 300 });
  });

  it('a loop edit is a new track pointing to new data; the original is unchanged', async () => {
    const st = createStubStorage();
    const { track } = await importTrack(st, file(400), { name: 'Song' });
    const edit = await st.putData(file(100, 'audio/wav', 9), { mimeType: 'audio/wav' });
    const loop = await addTrack(st, edit, { name: 'Song (loop)', fromTrackId: track.id });
    expect(loop.dataRefs.audio).not.toBe(track.dataRefs.audio);
    expect((await st.getData(track.dataRefs.audio))?.blob.size).toBe(400);
    expect(await listTracks(st)).toHaveLength(2);
  });

  it('accepts audio and video files (and untyped ones), refuses others', () => {
    expect(isImportable({ type: 'audio/mpeg' })).toBe(true);
    expect(isImportable({ type: 'video/mp4' })).toBe(true);
    expect(isImportable({ type: '' })).toBe(true);
    expect(isImportable({ type: 'image/png' })).toBe(false);
    expect(isImportable({ type: 'application/pdf' })).toBe(false);
  });

  it('names a track after its file', () => {
    expect(nameFromFile('Autumn_Leaves backing.mp3')).toBe('Autumn Leaves backing');
    expect(nameFromFile('C:\\music\\song.v2.m4a')).toBe('song.v2');
    expect(nameFromFile('.hidden')).toBe('.hidden');
    expect(nameFromFile('')).toBe('');
  });

  it('reads stored items safely and lists newest first', () => {
    expect(toTrack({ id: 'x' })).toBeUndefined();
    expect(toTrack({ id: 'x', dataRefs: { audio: 'c1' }, name: 3 })).toEqual({
      id: 'x',
      name: '',
      createdAt: 0,
      dataRefs: { audio: 'c1' },
    });
    const t = (id: string, createdAt: number): Track => ({
      id,
      name: id,
      createdAt,
      dataRefs: { audio: id },
    });
    expect(sortTracks([t('a', 1), t('c', 2), t('b', 2)]).map((x) => x.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(newTrackId(0, () => 0)).toBe('track-0-000000');
  });
});

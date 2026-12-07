import { describe, expect, it } from 'vitest';
import { midiToFrequency, noteName } from '../../core/music';
import { CHROMATIC, TUNINGS, nearestString, tuningById, type Tuning } from './tunings';

function get(id: string): Tuning {
  const t = tuningById(id);
  if (!t) throw new Error(`no tuning ${id}`);
  return t;
}

const names = (id: string) =>
  (tuningById(id)?.strings ?? []).map((m) => noteName(m, { language: 'en', octave: true }));

describe('string presets', () => {
  it('has guitar standard and common alternates', () => {
    expect(names('guitar.standard')).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(names('guitar.dropD')).toEqual(['D2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(names('guitar.halfDown')).toEqual(['D♯2', 'G♯2', 'C♯3', 'F♯3', 'A♯3', 'D♯4']);
    expect(names('guitar.dadgad')).toEqual(['D2', 'A2', 'D3', 'G3', 'A3', 'D4']);
    expect(names('guitar.openG')).toEqual(['D2', 'G2', 'D3', 'G3', 'B3', 'D4']);
    expect(names('guitar.openD')).toEqual(['D2', 'A2', 'D3', 'F♯3', 'A3', 'D4']);
  });

  it('has bass and ukulele', () => {
    expect(names('bass.4')).toEqual(['E1', 'A1', 'D2', 'G2']);
    expect(names('bass.5')).toEqual(['B0', 'E1', 'A1', 'D2', 'G2']);
    expect(names('ukulele.standard')).toEqual(['G4', 'C4', 'E4', 'A4']);
    expect(names('ukulele.baritone')).toEqual(['D3', 'G3', 'B3', 'E4']);
  });

  it('has the violin family', () => {
    expect(names('violin')).toEqual(['G3', 'D4', 'A4', 'E5']);
    expect(names('viola')).toEqual(['C3', 'G3', 'D4', 'A4']);
    expect(names('cello')).toEqual(['C2', 'G2', 'D3', 'A3']);
    expect(names('doubleBass')).toEqual(['E1', 'A1', 'D2', 'G2']);
  });

  it('ids are unique and chromatic is not a preset', () => {
    const ids = TUNINGS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(tuningById(CHROMATIC)).toBeUndefined();
    expect(tuningById('nope')).toBeUndefined();
  });

  it('standard guitar strings sound at the usual frequencies with A4 = 440 Hz', () => {
    const hz = (tuningById('guitar.standard')?.strings ?? []).map((m) => midiToFrequency(m, 440));
    expect(hz.map((f) => Math.round(f * 100) / 100)).toEqual([
      82.41, 110, 146.83, 196, 246.94, 329.63,
    ]);
  });
});

describe('nearestString', () => {
  const guitar = get('guitar.standard');

  it('finds the nearest target string and its offset in cents', () => {
    const r = nearestString(110 * 2 ** (-15 / 1200), guitar, 440);
    expect(r.index).toBe(1);
    expect(r.midi).toBe(45);
    expect(r.target).toBeCloseTo(110, 6);
    expect(r.cents).toBeCloseTo(-15, 6);
  });

  it('reports offsets beyond a semitone (string far out of tune)', () => {
    const r = nearestString(midiToFrequency(42, 440), guitar, 440); // F♯2: 2 semitones above E2
    expect(r.index).toBe(0);
    expect(r.cents).toBeCloseTo(200, 6);
  });

  it('follows the A4 reference', () => {
    const r = nearestString(442, get('violin'), 442);
    expect(r.index).toBe(2);
    expect(r.cents).toBeCloseTo(0, 6);
    expect(nearestString(440, get('violin'), 442).cents).toBeCloseTo(-7.85, 1);
  });

  it('handles the re-entrant ukulele by pitch, not by position', () => {
    const uke = get('ukulele.standard');
    expect(nearestString(392, uke, 440).index).toBe(0); // G4
    expect(nearestString(261.63, uke, 440).index).toBe(1); // C4
  });
});

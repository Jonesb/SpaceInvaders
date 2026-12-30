import { describe, expect, it } from 'vitest';
import { arrange, chordPitchesHz, noteHz } from './arrange';
import type { Tune } from './tunes';

const melody: Tune = {
  beatsPerMinute: 120,
  isLoop: true,
  peak: 0.3,
  hasLead: true,
  arpeggio: 'none',
  bass: 'none',
  bars: [['Am', 'A4 - - . C5 D5 - -']],
};

describe('notes', () => {
  it.each([
    ['A4', 440],
    ['D5', 587.33],
    ['C#5', 554.37],
    ['Bb4', 466.16],
    ['C6', 1046.5],
  ])('%s sounds at %f Hz', (name, hz) => {
    expect(noteHz(name)).toBeCloseTo(hz, 1);
  });

  it.each(['H4', 'A', 'a4', 'A##4', ''])('"%s" is refused', (name) => {
    expect(() => noteHz(name)).toThrow('is not a note');
  });

  it('build major and minor chords', () => {
    const near = (names: string[]): unknown[] => names.map((name): unknown => expect.closeTo(noteHz(name), 5));
    expect(chordPitchesHz('Dm', 3)).toEqual(near(['D3', 'F3', 'A3']));
    expect(chordPitchesHz('Bb', 3)).toEqual(near(['Bb3', 'D4', 'F4']));
  });
});

describe('a melody', () => {
  it('starts each note on its eighth and holds it through the dashes', () => {
    const lead = arrange(melody).voices.filter((voice) => voice.kind === 'tone' && voice.wave === 'pulse25');
    // At 120 beats a minute, an eighth note takes 0.25 s.
    expect(lead.map(({ startSeconds }) => startSeconds)).toEqual([0, 1, 1.25]);
    const [first, second, third] = lead.map(({ seconds }) => seconds);
    expect((first ?? NaN) - (second ?? NaN)).toBeCloseTo(0.5);
    expect(third).toBeCloseTo(first ?? NaN);
  });

  it('is refused when it holds a rest', () => {
    expect(() => arrange({ ...melody, bars: [['Am', 'A4 . - - C5 D5 - -']] })).toThrow('holds nothing');
  });

  it('gets time to die away unless it loops', () => {
    expect(arrange(melody).seconds).toBe(2);
    expect(arrange({ ...melody, isLoop: false }).seconds).toBeGreaterThan(2);
  });
});

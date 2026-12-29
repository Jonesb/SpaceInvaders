import type { Voice } from './synth';
import type { Drums, Tune } from './tunes';

const BEATS_PER_BAR = 4;
const EIGHTHS_PER_BAR = 8;
/** Time for the last notes of a tune that plays once to die away. */
const ENDING_SECONDS = 0.6;

const SEMITONE_BY_LETTER: ReadonlyMap<string, number> = new Map([
  ['C', 0],
  ['D', 2],
  ['E', 4],
  ['F', 5],
  ['G', 7],
  ['A', 9],
  ['B', 11],
]);
const SEMITONES_BY_ACCIDENTAL: ReadonlyMap<string, number> = new Map([
  ['', 0],
  ['#', 1],
  ['b', -1],
]);

const BASS_OCTAVE = 2;
const PAD_OCTAVE = 3;
const ARPEGGIO_OCTAVE = 4;
/** Which chord note each arpeggio note plays, over and over. 3 is the root an octave up. */
const ARPEGGIO_PATTERN = [0, 1, 2, 3, 2, 1, 2, 1] as const;

export interface Arrangement {
  readonly voices: readonly Voice[];
  readonly seconds: number;
}

/** Works out every note that a tune plays, and when. */
export function arrange(tune: Tune): Arrangement {
  const barSeconds = (BEATS_PER_BAR * 60) / tune.beatsPerMinute;
  const eighthSeconds = barSeconds / EIGHTHS_PER_BAR;
  const barVoices = tune.bars.flatMap(([chord], barIndex) => {
    const startSeconds = barIndex * barSeconds;
    return [
      ...padVoices(chord, startSeconds, barSeconds),
      ...bassVoices(tune.bass, chord, startSeconds, barSeconds),
      ...arpeggioVoices(tune.arpeggio, chord, startSeconds, barSeconds),
      ...(tune.drums === undefined ? [] : drumVoices(tune.drums, startSeconds, barSeconds)),
    ];
  });
  return {
    voices: [...(tune.hasLead ? leadVoices(tune, eighthSeconds) : []), ...barVoices],
    seconds: tune.bars.length * barSeconds + (tune.isLoop ? 0 : ENDING_SECONDS),
  };
}

function leadVoices(tune: Tune, eighthSeconds: number): Voice[] {
  const notes: { pitchHz: number; start: number; eighths: number }[] = [];
  const tokens = tune.bars.flatMap(([, lead]) => lead.split(' '));
  tokens.forEach((token, i) => {
    if (token === '.') return;
    if (token !== '-') {
      notes.push({ pitchHz: noteHz(token), start: i, eighths: 1 });
      return;
    }
    const held = notes.at(-1);
    if (held === undefined || held.start + held.eighths !== i) {
      throw new Error(`Eighth note ${i} of a melody holds nothing`);
    }
    held.eighths += 1;
  });
  return notes.map(({ pitchHz, start, eighths }) => ({
    kind: 'tone',
    wave: 'pulse25',
    pitchesHz: [pitchHz],
    startSeconds: start * eighthSeconds,
    seconds: eighths * eighthSeconds + 0.04,
    level: 0.34,
    attackSeconds: 0.006,
    releaseSeconds: 0.07,
    decayPerSecond: 1.8,
  }));
}

function padVoices(chord: string, startSeconds: number, barSeconds: number): Voice[] {
  return chordPitchesHz(chord, PAD_OCTAVE).map((pitchHz) => ({
    kind: 'tone',
    wave: 'softSquare',
    pitchesHz: [pitchHz],
    startSeconds,
    seconds: barSeconds + 0.15,
    level: 0.07,
    attackSeconds: 0.15,
    releaseSeconds: 0.25,
  }));
}

function bassVoices(bass: Tune['bass'], chord: string, startSeconds: number, barSeconds: number): Voice[] {
  if (bass === 'none') return [];
  const [rootHz] = chordPitchesHz(chord, BASS_OCTAVE);
  const count = bass === 'eighths' ? EIGHTHS_PER_BAR : 1;
  const noteSeconds = barSeconds / count;
  return Array.from({ length: count }, (_, i) => ({
    kind: 'tone',
    wave: 'saw',
    pitchesHz: [rootHz],
    startSeconds: startSeconds + i * noteSeconds,
    seconds: noteSeconds,
    level: bass === 'eighths' ? 0.3 : 0.2,
    releaseSeconds: noteSeconds * 0.3,
    decayPerSecond: bass === 'eighths' ? 5 : 1,
  }));
}

function arpeggioVoices(
  arpeggio: Tune['arpeggio'],
  chord: string,
  startSeconds: number,
  barSeconds: number,
): Voice[] {
  if (arpeggio === 'none') return [];
  const [rootHz, thirdHz, fifthHz] = chordPitchesHz(chord, ARPEGGIO_OCTAVE);
  const pitchesHz = [rootHz, thirdHz, fifthHz, rootHz * 2] as const;
  const count = arpeggio === 'sixteenths' ? EIGHTHS_PER_BAR * 2 : EIGHTHS_PER_BAR;
  const noteSeconds = barSeconds / count;
  return Array.from({ length: count }, (_, i) => ({
    kind: 'tone',
    wave: 'softSquare',
    pitchesHz: [pitchesHz[ARPEGGIO_PATTERN[i % ARPEGGIO_PATTERN.length] ?? 0]],
    startSeconds: startSeconds + i * noteSeconds,
    seconds: noteSeconds + 0.05,
    level: 0.12,
    releaseSeconds: 0.05,
    decayPerSecond: 7,
  }));
}

function drumVoices({ kickBeats, snareBeats }: Drums, startSeconds: number, barSeconds: number): Voice[] {
  const beatSeconds = barSeconds / BEATS_PER_BAR;
  const at = (beat: number): number => startSeconds + (beat - 1) * beatSeconds;
  return [
    ...kickBeats.map((beat): Voice => ({
      kind: 'tone',
      wave: 'sine',
      pitchesHz: [150, 45],
      startSeconds: at(beat),
      seconds: 0.16,
      level: 0.5,
      decayPerSecond: 12,
    })),
    ...snareBeats.flatMap((beat): Voice[] => [
      { kind: 'noise', keeps: 'low', cutoffsHz: [7000, 3000], startSeconds: at(beat), seconds: 0.14, level: 0.26, decayPerSecond: 22 },
      { kind: 'tone', wave: 'sine', pitchesHz: [220, 160], startSeconds: at(beat), seconds: 0.08, level: 0.16, decayPerSecond: 25 },
    ]),
    ...Array.from({ length: EIGHTHS_PER_BAR }, (_, i): Voice => ({
      kind: 'noise',
      keeps: 'high',
      cutoffsHz: [7000],
      startSeconds: startSeconds + (i * barSeconds) / EIGHTHS_PER_BAR,
      seconds: 0.035,
      level: 0.06,
      decayPerSecond: 80,
    })),
  ];
}

/** The pitch of a note such as `C#5`, with A4 at 440 Hz. */
export function noteHz(name: string): number {
  const [, letter = '', accidental = '', octave] = /^([A-G])([#b]?)([1-7])$/.exec(name) ?? [];
  const semitone = SEMITONE_BY_LETTER.get(letter);
  const shift = SEMITONES_BY_ACCIDENTAL.get(accidental);
  if (semitone === undefined || shift === undefined || octave === undefined) {
    throw new Error(`"${name}" is not a note`);
  }
  const semitonesFromA4 = semitone + shift - 9 + (Number(octave) - 4) * 12;
  return 440 * 2 ** (semitonesFromA4 / 12);
}

/** The root, third and fifth of a chord such as `Dm` (minor) or `Bb` (major). */
export function chordPitchesHz(
  chord: string,
  octave: number,
): readonly [rootHz: number, thirdHz: number, fifthHz: number] {
  const isMinor = chord.endsWith('m');
  const rootHz = noteHz(`${isMinor ? chord.slice(0, -1) : chord}${octave}`);
  return [rootHz, rootHz * 2 ** ((isMinor ? 3 : 4) / 12), rootHz * 2 ** (7 / 12)];
}

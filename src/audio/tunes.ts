/** What a tune's drums play. Hats play on every eighth note. */
export interface Drums {
  /** Counted from 1. */
  readonly kickBeats: readonly number[];
  readonly snareBeats: readonly number[];
}

/**
 * One bar of four beats: its chord, then its melody in eight eighth notes.
 * A note name starts a note, `-` holds it for longer, and `.` is a rest.
 */
export type Bar = readonly [chord: string, lead: string];

export interface Tune {
  readonly beatsPerMinute: number;
  /** A tune that doesn't loop plays once, and gets time for its last notes to die away. */
  readonly isLoop: boolean;
  /** The largest sample. */
  readonly peak: number;
  readonly hasLead: boolean;
  readonly arpeggio: 'none' | 'eighths' | 'sixteenths';
  readonly bass: 'none' | 'eighths' | 'bars';
  readonly drums?: Drums;
  readonly bars: readonly Bar[];
}

const WAVES_BARS: readonly Bar[] = [
  ['Dm', 'D5 - - A4 D5 - F5 -'],
  ['Bb', 'E5 - D5 - Bb4 - - .'],
  ['F', 'C5 - - A4 C5 - F5 -'],
  ['C', 'G5 - E5 - C5 - - .'],
  ['Dm', 'A5 - - G5 F5 - E5 F5'],
  ['Bb', 'D5 - - - F5 - D5 -'],
  ['Gm', 'Bb4 - D5 - G5 - F5 D5'],
  ['A', 'E5 - - C#5 E5 - - .'],
  ['Bb', 'F5 - D5 F5 Bb5 - A5 -'],
  ['C', 'G5 - E5 G5 C6 - Bb5 -'],
  ['Am', 'A5 - - - E5 - C5 -'],
  ['Dm', 'D5 - F5 - A5 - - .'],
  ['Bb', 'Bb5 - A5 F5 D5 - F5 -'],
  ['C', 'G5 - - E5 C5 - E5 -'],
  ['Dm', 'D5 - - - A4 - D5 -'],
  ['A', 'C#5 - E5 - A4 - - .'],
];

const BOSS_BARS: readonly Bar[] = [
  ['Em', 'E5 - - . E5 F5 E5 -'],
  ['Em', 'B4 - - - . . B4 D5'],
  ['F', 'F5 - - . F5 G5 F5 -'],
  ['F', 'C5 - - - . . C5 E5'],
  ['Em', 'G5 - F5 E5 - - B4 -'],
  ['Em', 'E5 - - - G5 - B5 -'],
  ['C', 'C6 - B5 - G5 - E5 -'],
  ['B', 'D#5 - - - F#5 - B4 -'],
  ['Am', 'A5 - - E5 A5 - C6 -'],
  ['Am', 'B5 - A5 - E5 - - -'],
  ['Em', 'G5 - - E5 G5 - B5 -'],
  ['Em', 'A5 - G5 - E5 - - -'],
  ['F', 'F5 - A5 - C6 - A5 -'],
  ['F', 'F5 - - - C5 - F5 -'],
  ['B', 'F#5 - - D#5 F#5 - A5 -'],
  ['B', 'B5 - - - D#5 - B4 -'],
];

/** In the order that they are made, so the title screen's music is ready first. */
export const TUNES = {
  calm: {
    beatsPerMinute: 100,
    isLoop: true,
    peak: 0.2,
    hasLead: false,
    arpeggio: 'eighths',
    bass: 'bars',
    bars: WAVES_BARS.slice(0, 8),
  },
  waves: {
    beatsPerMinute: 150,
    isLoop: true,
    peak: 0.3,
    hasLead: true,
    arpeggio: 'sixteenths',
    bass: 'eighths',
    drums: { kickBeats: [1, 3], snareBeats: [2, 4] },
    bars: WAVES_BARS,
  },
  boss: {
    beatsPerMinute: 168,
    isLoop: true,
    peak: 0.3,
    hasLead: true,
    arpeggio: 'sixteenths',
    bass: 'eighths',
    drums: { kickBeats: [1, 2, 3, 4], snareBeats: [2, 4] },
    bars: BOSS_BARS,
  },
  victory: {
    beatsPerMinute: 150,
    isLoop: false,
    peak: 0.3,
    hasLead: true,
    arpeggio: 'none',
    bass: 'eighths',
    bars: [
      ['D', 'D5 - F#5 - A5 - D6 -'],
      ['D', 'B5 - C#6 - D6 - - -'],
    ],
  },
  gameOver: {
    beatsPerMinute: 80,
    isLoop: false,
    peak: 0.25,
    hasLead: true,
    arpeggio: 'none',
    bass: 'none',
    bars: [['Dm', 'A4 - F4 - E4 - D4 -']],
  },
} as const satisfies Record<string, Tune>;

export type TrackName = keyof typeof TUNES;

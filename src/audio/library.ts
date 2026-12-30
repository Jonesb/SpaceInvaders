import { arrange } from './arrange';
import { EFFECTS } from './effects';
import type { EffectName } from './effects';
import { mix } from './synth';
import { TUNES } from './tunes';
import type { TrackName } from './tunes';

export type SoundName = EffectName | TrackName;

function namesOf<Sounds extends object>(sounds: Sounds): readonly Extract<keyof Sounds, string>[] {
  const names: Extract<keyof Sounds, string>[] = [];
  for (const name in sounds) names.push(name);
  return names;
}

export const EFFECT_NAMES = namesOf(EFFECTS);
export const TRACK_NAMES = namesOf(TUNES);

/** Makes the samples of one sound. The same name always gives the same samples. */
export function render(name: SoundName): Float32Array<ArrayBuffer> {
  if (isTrack(name)) {
    const { peak, isLoop } = TUNES[name];
    const { voices, seconds } = arrange(TUNES[name]);
    return mix(voices, { seconds, peak, isLoop });
  }
  const { voices, seconds, peak } = EFFECTS[name];
  return mix(voices, { seconds, peak, isLoop: false });
}

export function isSoundName(value: unknown): value is SoundName {
  return typeof value === 'string' && (Object.hasOwn(EFFECTS, value) || Object.hasOwn(TUNES, value));
}

function isTrack(name: SoundName): name is TrackName {
  return name in TUNES;
}

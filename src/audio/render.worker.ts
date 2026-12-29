import { EFFECT_NAMES, render, TRACK_NAMES } from './library';
import type { SoundName } from './library';

export interface RenderedSound {
  readonly name: SoundName;
  readonly samples: Float32Array<ArrayBuffer>;
}

// Effects are quick to make and are needed first, so they don't wait for the music.
for (const name of [...EFFECT_NAMES, ...TRACK_NAMES]) {
  const samples = render(name);
  self.postMessage({ name, samples } satisfies RenderedSound, { transfer: [samples.buffer] });
}
self.close();

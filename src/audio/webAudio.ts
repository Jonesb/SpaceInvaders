import { HUM_PEAK } from './jukebox';
import type { SoundOutput } from './jukebox';
import { isSoundName } from './library';
import type { SoundName } from './library';
import type { RenderedSound } from './render.worker';
import type { SoundSettings } from './settings';
import { SAMPLE_RATE_HZ } from './synth';

const MUSIC_FADE_SECONDS = 0.3;
/** Volume and pitch changes ease in this quickly, because a sudden one clicks. */
const EASE_SECONDS = 0.01;

/** Everything that exists only once the browser has given us an audio context. */
interface Graph {
  readonly context: AudioContext;
  readonly musicGain: GainNode;
  readonly effectsGain: GainNode;
  readonly hum: OscillatorNode;
  readonly humGain: GainNode;
}

interface PlayingMusic {
  readonly gain: GainNode;
  readonly sources: readonly AudioBufferSourceNode[];
}

export interface WebAudioOutput extends SoundOutput {
  /** Cuts off the effects that are playing. */
  stopEffects(): void;
}

/**
 * Plays sound through the browser, and starts making the sounds straight away.
 * If anything goes wrong it calls `onFailure` once and stays silent from then on.
 */
export function createWebAudioOutput(startingSettings: SoundSettings, onFailure: () => void): WebAudioOutput {
  const buffers = new Map<SoundName, AudioBuffer>();
  const playingEffects = new Set<AudioBufferSourceNode>();
  let settings = startingSettings;
  let worker: Worker | undefined;
  let graph: Graph | undefined;
  let playingMusic: PlayingMusic | undefined;
  let hasFailed = false;

  const fail = (): void => {
    if (hasFailed) return;
    hasFailed = true;
    worker?.terminate();
    // Nothing is left to do if even closing fails, because the output is already given up.
    graph?.context.close().catch(() => undefined);
    graph = undefined;
    buffers.clear();
    onFailure();
  };

  const attempt = (action: () => void): void => {
    if (hasFailed) return;
    try {
      action();
    } catch {
      fail();
    }
  };

  const withGraph = (action: (graph: Graph) => void): void => {
    attempt(() => {
      if (graph !== undefined) action(graph);
    });
  };

  const sourceOf = (context: AudioContext, name: SoundName): AudioBufferSourceNode => {
    const buffer = buffers.get(name);
    if (buffer === undefined) throw new Error(`The sound ${name} is not ready`);
    return new AudioBufferSourceNode(context, { buffer });
  };

  attempt(() => {
    if (!('AudioContext' in window)) throw new Error('This browser has no Web Audio');
    worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('error', fail);
    worker.addEventListener('messageerror', fail);
    worker.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
      attempt(() => {
        if (!isRenderedSound(data)) throw new Error('The worker sent something other than a sound');
        const buffer = new AudioBuffer({ length: data.samples.length, sampleRate: SAMPLE_RATE_HZ });
        buffer.copyToChannel(data.samples, 0);
        buffers.set(data.name, buffer);
      });
    });
  });

  return {
    start() {
      attempt(() => {
        graph ??= createGraph(settings);
      });
    },

    isRunning: () => graph?.context.state === 'running',

    isReady: (name) => graph !== undefined && buffers.has(name),

    playEffect({ name, playbackRate }) {
      withGraph(({ context, effectsGain }) => {
        const source = sourceOf(context, name);
        source.playbackRate.value = playbackRate;
        source.connect(effectsGain);
        source.addEventListener('ended', () => playingEffects.delete(source));
        playingEffects.add(source);
        source.start();
      });
    },

    stopEffects() {
      withGraph(() => {
        for (const source of playingEffects) source.stop();
        playingEffects.clear();
      });
    },

    playMusic(music) {
      withGraph(({ context, musicGain }) => {
        const now = context.currentTime;
        let startSeconds = now + (music?.delaySeconds ?? 0);
        if (playingMusic !== undefined) {
          const endSeconds = now + MUSIC_FADE_SECONDS;
          playingMusic.gain.gain.setValueAtTime(1, now);
          playingMusic.gain.gain.linearRampToValueAtTime(0, endSeconds);
          for (const source of playingMusic.sources) source.stop(endSeconds);
          startSeconds = Math.max(startSeconds, endSeconds);
          playingMusic = undefined;
        }
        if (music === undefined) return;

        const gain = new GainNode(context);
        gain.connect(musicGain);
        const first = sourceOf(context, music.track);
        first.loop = music.followedBy === undefined;
        first.start(startSeconds);
        const sources = [first];
        if (music.followedBy !== undefined) {
          const next = sourceOf(context, music.followedBy);
          next.loop = true;
          next.start(startSeconds + (first.buffer?.duration ?? 0));
          sources.push(next);
        }
        for (const source of sources) source.connect(gain);
        playingMusic = { gain, sources };
      });
    },

    setHum(pitchHz) {
      withGraph(({ context, hum, humGain }) => {
        if (pitchHz !== undefined) ease(context, hum.frequency, pitchHz);
        ease(context, humGain.gain, pitchHz === undefined ? 0 : HUM_PEAK);
      });
    },

    hold() {
      withGraph(({ context }) => {
        context.suspend().catch(fail);
      });
    },

    resume() {
      withGraph(({ context }) => {
        // Not skipped while the state is still `running`, because a `suspend` may be on its way.
        context.resume().catch((error: unknown) => {
          // The browser didn't accept this key as permission. The next key press asks again.
          if (error instanceof DOMException && error.name === 'NotAllowedError') return;
          fail();
        });
      });
    },

    setSettings(next) {
      settings = next;
      withGraph(({ context, musicGain, effectsGain }) => {
        ease(context, musicGain.gain, volumeOf(next.music));
        ease(context, effectsGain.gain, volumeOf(next.effects));
      });
    },
  };
}

function createGraph(settings: SoundSettings): Graph {
  const context = new AudioContext();
  const musicGain = new GainNode(context, { gain: volumeOf(settings.music) });
  const effectsGain = new GainNode(context, { gain: volumeOf(settings.effects) });
  const hum = new OscillatorNode(context, { type: 'triangle' });
  const humGain = new GainNode(context, { gain: 0 });
  musicGain.connect(context.destination);
  effectsGain.connect(context.destination);
  hum.connect(humGain).connect(effectsGain);
  hum.start();
  return { context, musicGain, effectsGain, hum, humGain };
}

function volumeOf(isOn: boolean): number {
  return isOn ? 1 : 0;
}

function ease(context: AudioContext, param: AudioParam, value: number): void {
  if (context.state === 'running') {
    param.setTargetAtTime(value, context.currentTime, EASE_SECONDS);
  } else {
    // Nothing can be heard, so there is no click to avoid. Easing would be heard after a pause.
    param.setValueAtTime(value, context.currentTime);
  }
}

function isRenderedSound(data: unknown): data is RenderedSound {
  return (
    typeof data === 'object' &&
    data !== null &&
    'name' in data &&
    isSoundName(data.name) &&
    'samples' in data &&
    data.samples instanceof Float32Array
  );
}

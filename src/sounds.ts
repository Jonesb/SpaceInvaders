import { createJukebox } from './audio/jukebox';
import type { Jukebox } from './audio/jukebox';
import { EFFECT_NAMES, TRACK_NAMES } from './audio/library';
import { createWebAudioOutput } from './audio/webAudio';
import { createBoss } from './game/boss';
import { BOSSES, STEP_SECONDS } from './game/config';
import { createRun, step } from './game/step';
import type { GameState, Input } from './game/types';
import { startLoop } from './loop';

const FIRE: Input = {
  moveX: 0,
  moveY: 0,
  fire: true,
  charge: false,
  confirm: false,
  pause: false,
  nextWeapon: false,
  previousWeapon: false,
};

/** A busy moment, played through the real rules, that shows how the sounds fit together. */
interface Scene {
  readonly name: string;
  readonly start: GameState;
  readonly seconds: number;
  /** The scene goes back to its start when this becomes true. */
  readonly isOver: (state: GameState) => boolean;
}

const run = createRun(7);
const scenes: readonly Scene[] = [
  {
    name: 'Wave 4, holding fire',
    start: {
      kind: 'playing',
      // Spare lives keep it going, because nobody is dodging.
      run: {
        ...run,
        lives: 99,
        phase: { kind: 'intermission', secondsLeft: STEP_SECONDS, next: { kind: 'wave', waveIndex: 3 } },
      },
    },
    // Long enough to judge whether rapid fire gets tiring. The wave itself is cleared sooner.
    seconds: 30,
    isOver: (state) => state.kind === 'playing' && state.run.phase.kind === 'intermission',
  },
  {
    name: 'Boss, final hit',
    start: {
      kind: 'playing',
      run: {
        ...run,
        player: { ...run.player, x: 400 },
        phase: { kind: 'boss', boss: { ...createBoss('carrier'), x: BOSSES.carrier.holdXPx, y: 258, health: 1 } },
      },
    },
    // Long enough for the explosion, the whole victory tune and the start of the calm one.
    seconds: 12,
    isOver: () => false,
  },
];

interface PlayingScene {
  readonly scene: Scene;
  readonly jukebox: Jukebox;
  readonly state: GameState;
  readonly stepsLeft: number;
}

const allNames = [...EFFECT_NAMES, ...TRACK_NAMES];

function showStatus(text: string): void {
  const status = document.querySelector('#status');
  if (status !== null) status.textContent = text;
}

const output = createWebAudioOutput({ music: true, effects: true }, () => {
  showStatus('Sound is unavailable');
});

let playingScene: PlayingScene | undefined;
/** What was asked for last, until the browser and the worker are ready for it. */
let waiting: { readonly isReady: () => boolean; readonly play: () => void } | undefined;

function stop(): void {
  waiting = undefined;
  playingScene = undefined;
  output.playMusic(undefined);
  output.stopEffects();
  output.setHum(undefined);
}

function playWhenReady(isReady: () => boolean, play: () => void): void {
  stop();
  output.start();
  output.resume();
  waiting = { isReady: () => output.isRunning() && isReady(), play };
}

function addSection(heading: string): (name: string, onPlay: () => void) => void {
  const section = document.createElement('section');
  const title = document.createElement('h2');
  title.textContent = heading;
  section.append(title);
  document.body.append(section);
  return (name, onPlay) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `Play ${name}`;
    button.addEventListener('click', onPlay);
    section.append(button);
  };
}

const addScene = addSection('Scenes');
for (const scene of scenes) {
  addScene(scene.name, () => {
    playWhenReady(
      () => allNames.every((sound) => output.isReady(sound)),
      () => {
        playingScene = {
          scene,
          jukebox: createJukebox(output),
          state: scene.start,
          stepsLeft: Math.round(scene.seconds / STEP_SECONDS),
        };
      },
    );
  });
}

const addTrack = addSection('Music');
for (const track of TRACK_NAMES) {
  addTrack(track, () => {
    playWhenReady(
      () => output.isReady(track),
      () => {
        output.playMusic({ track, delaySeconds: 0, followedBy: undefined });
      },
    );
  });
}

const addEffect = addSection('Sound effects');
for (const name of EFFECT_NAMES) {
  addEffect(name, () => {
    playWhenReady(
      () => output.isReady(name),
      () => {
        output.playEffect({ name, playbackRate: 1 });
      },
    );
  });
}

document.querySelector('#stop')?.addEventListener('click', stop);

startLoop(
  () => {
    if (playingScene === undefined) return;
    if (playingScene.stepsLeft === 0) {
      stop();
      return;
    }
    const { scene, jukebox, stepsLeft } = playingScene;
    const result = step(playingScene.state, FIRE);
    const state = scene.isOver(result.state) ? scene.start : result.state;
    jukebox.advance(state, result.events);
    playingScene = { scene, jukebox, state, stepsLeft: stepsLeft - 1 };
  },
  () => {
    if (waiting?.isReady() !== true) return;
    const { play } = waiting;
    waiting = undefined;
    play();
  },
);

import { createBoss } from './game/boss';
import { BOSS, SHIELD, STEP_SECONDS, WEAPON_ORDER } from './game/config';
import { createPlayer } from './game/player';
import { createRun, createTitle, pause, step } from './game/step';
import type { GameState, Input, NextPhase, Player, Run, WeaponKind } from './game/types';
import { WAVES } from './game/waves';
import { startLoop } from './loop';
import { advanceView, createView, drawScene, fitCanvas } from './render/scene';
import type { View } from './render/scene';

interface Screen {
  readonly name: string;
  readonly state: GameState;
  readonly view: View;
}

/** A moment that is too quick to judge from a still image. */
interface Moment {
  readonly name: string;
  readonly start: GameState;
  readonly input: Input;
  /** The step that the still image shows. */
  readonly stillStep: number;
}

interface Replay {
  readonly context: CanvasRenderingContext2D;
  readonly still: Screen;
  readonly input: Input;
  readonly state: GameState;
  readonly view: View;
  readonly stepsLeft: number;
}

const IDLE: Input = {
  moveX: 0,
  moveY: 0,
  fire: false,
  charge: false,
  confirm: false,
  pause: false,
  nextWeapon: false,
  previousWeapon: false,
};
const FIRE: Input = { ...IDLE, fire: true };
const CHARGE: Input = { ...IDLE, charge: true };
const REPLAY_SECONDS = 2;

/** Plays the real rules from a fixed start, so that a screen looks the same on every visit. */
function playFrom(name: string, start: GameState, input: Input, seconds: number): Screen {
  let state = start;
  let view = createView();
  for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i++) {
    const result = step(state, input);
    state = result.state;
    view = advanceView(view, state, result.events);
  }
  return { name, state, view };
}

/** A run that is about to enter a phase. Spare lives keep it going for as long as a screen needs. */
function runBefore(next: NextPhase, changes: Partial<Run> = {}): GameState {
  const run: Run = {
    ...createRun(7),
    phase: { kind: 'intermission', secondsLeft: STEP_SECONDS, next },
    ...changes,
  };
  return { kind: 'playing', run };
}

/** How long each weapon fires before its still, so that the still shows its shots. */
const FIRING_SECONDS: Readonly<Record<WeaponKind, number>> = {
  pulse: 2.4,
  trident: 2.4,
  rail: 1.95,
  seeker: 2.4,
  burst: 2.7,
  arc: 2.4,
};

/** The arc reaches only 200 px, so its ship starts close to the formation. */
function firing(selected: WeaponKind): Screen {
  const start = runBefore(
    { kind: 'wave', waveIndex: 3 },
    {
      arsenal: { owned: WEAPON_ORDER, selected },
      player: { ...createPlayer(), x: selected === 'arc' ? 420 : 140 },
    },
  );
  return playFrom(`Weapon: ${selected}`, start, FIRE, FIRING_SECONDS[selected]);
}

const allPickups = runBefore(
  { kind: 'wave', waveIndex: 1 },
  {
    pickups: WEAPON_ORDER.filter((weapon) => weapon !== 'pulse').map((weapon, i) => ({
      kind: 'weapon',
      weapon,
      x: 560 + (i % 2) * 90,
      y: 120 + i * 84,
    })),
  },
);

/** A shield beside a weapon, so that the two are easy to compare. */
const shieldPickup = runBefore(
  { kind: 'wave', waveIndex: 1 },
  {
    pickups: [
      { kind: 'shield', x: 560, y: 240 },
      { kind: 'weapon', weapon: 'arc', x: 560, y: 320 },
    ],
  },
);

const shielded = runBefore(
  { kind: 'wave', waveIndex: 1 },
  { player: { ...createPlayer(), shieldSeconds: SHIELD.activeSeconds } },
);

/** A boss fight with the player in line with the core, so that the first shot or beam hits it. */
function bossFight(health: number, player: Partial<Player> = {}): GameState {
  const run = createRun(7);
  return {
    kind: 'playing',
    run: {
      ...run,
      player: { ...run.player, x: 400, y: 288, ...player },
      phase: { kind: 'boss', boss: { ...createBoss(), x: BOSS.arrivalXPx, y: 258, health } },
    },
  };
}

const toBoss = runBefore({ kind: 'boss' });
const paused = playFrom('Paused', runBefore({ kind: 'wave', waveIndex: 1 }), FIRE, 3);

const screens: readonly Screen[] = [
  playFrom('Title', createTitle(1), IDLE, 1),
  playFrom('Intermission', { kind: 'playing', run: createRun(7) }, IDLE, 1),
  ...WAVES.map((_, waveIndex) =>
    playFrom(`Wave ${waveIndex + 1}`, runBefore({ kind: 'wave', waveIndex }), FIRE, 2.4),
  ),
  playFrom('Full charge', runBefore({ kind: 'wave', waveIndex: 0 }), CHARGE, 1.8),
  ...WEAPON_ORDER.map(firing),
  playFrom('All pickups', allPickups, IDLE, 2),
  playFrom('Shield pickup', shieldPickup, IDLE, 2),
  playFrom('Shield', shielded, FIRE, 2.4),
  // 0.6 s before the end, which is between two gaps in the blinking.
  playFrom('Shield running out', shielded, FIRE, 5.4),
  playFrom('Boss cut-in', toBoss, IDLE, 0.9),
  playFrom('Boss', toBoss, FIRE, 4.6),
  playFrom(
    'Boss with every weapon',
    runBefore({ kind: 'boss' }, { arsenal: { owned: WEAPON_ORDER, selected: 'seeker' } }),
    FIRE,
    4.6,
  ),
  { ...paused, state: pause(paused.state) },
  playFrom('Game over', { kind: 'gameOver', score: 4200, seed: 1 }, IDLE, 1),
  playFrom('Victory', { kind: 'victory', score: 15250, seed: 1 }, IDLE, 1),
];

const moments: readonly Moment[] = [
  { name: 'Core: rapid fire', start: bossFight(BOSS.health), input: FIRE, stillStep: 53 },
  {
    name: 'Core: beam',
    start: bossFight(BOSS.health, { chargedSeconds: 1 }),
    input: IDLE,
    stillStep: 12,
  },
  { name: 'Core: half health', start: bossFight(BOSS.health / 2 + 1), input: FIRE, stillStep: 29 },
  { name: 'Core: final hit', start: bossFight(1), input: FIRE, stillStep: 48 },
];

function addFigure(screen: Screen): { figure: HTMLElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  const caption = document.createElement('figcaption');
  caption.textContent = screen.name;
  const figure = document.createElement('figure');
  figure.append(canvas, caption);
  document.body.append(figure);

  const context = canvas.getContext('2d');
  if (context === null) throw new Error('This browser has no Canvas 2D support');
  fitCanvas(canvas, window.devicePixelRatio);
  drawScene(context, screen.state, screen.view);
  return { figure, context };
}

for (const screen of screens) addFigure(screen);

let replay: Replay | undefined;

/** Goes back to the still image, so that nothing on the page moves without a click. */
function stopReplay(): void {
  if (replay !== undefined) drawScene(replay.context, replay.still.state, replay.still.view);
  replay = undefined;
}

for (const { name, start, input, stillStep } of moments) {
  const still = playFrom(name, start, input, stillStep * STEP_SECONDS);
  const { figure, context } = addFigure(still);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Replay';
  button.setAttribute('aria-label', `Replay ${name}`);
  button.addEventListener('click', () => {
    stopReplay();
    replay = {
      context,
      still,
      input,
      state: start,
      view: createView(),
      stepsLeft: Math.round(REPLAY_SECONDS / STEP_SECONDS),
    };
  });
  figure.append(button);
}

startLoop(
  () => {
    if (replay === undefined) return;
    if (replay.stepsLeft === 0) {
      stopReplay();
      return;
    }
    const { state, events } = step(replay.state, replay.input);
    replay = {
      ...replay,
      state,
      view: advanceView(replay.view, state, events),
      stepsLeft: replay.stepsLeft - 1,
    };
  },
  () => {
    if (replay !== undefined) drawScene(replay.context, replay.state, replay.view);
  },
);

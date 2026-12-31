import { createBoss } from './game/boss';
import { BOSSES, SHIELD, STEP_SECONDS, WEAPON_ORDER } from './game/config';
import { enemyCountAt, LEVELS } from './game/levels';
import type { Level } from './game/levels';
import { createPlayer } from './game/player';
import { createRun, createTitle, pause, step } from './game/step';
import type { Boss, GameState, Input, NextPhase, Player, Run, WeaponKind } from './game/types';
import { createWave } from './game/waves';
import type { Wave } from './game/waves';
import { startLoop } from './loop';
import { advanceView, createView, drawScene, fitCanvas } from './render/scene';
import type { View } from './render/scene';

type InputAt = (stepIndex: number) => Input;

interface Screen {
  readonly name: string;
  readonly state: GameState;
  readonly view: View;
}

/** A moment that is too quick to judge from a still image. */
interface Moment {
  readonly name: string;
  readonly start: GameState;
  readonly inputAt: InputAt;
  /** The step that the still image shows. */
  readonly stillStep: number;
  /** For a replay that takes longer than most. */
  readonly replaySteps?: number;
}

interface Replay {
  readonly context: CanvasRenderingContext2D;
  readonly still: Screen;
  readonly inputAt: InputAt;
  readonly state: GameState;
  readonly view: View;
  readonly stepIndex: number;
  readonly lastStep: number;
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
const CLIMB: Input = { ...IDLE, moveY: -1 };
const DIVE: Input = { ...IDLE, moveY: 1 };
const REPLAY_STEPS = toSteps(2);

function toSteps(seconds: number): number {
  return Math.round(seconds / STEP_SECONDS);
}

/** Plays the real rules from a fixed start, so that a screen looks the same on every visit. */
function playFrom(name: string, start: GameState, input: Input, seconds: number): Screen {
  return playSteps(name, start, () => input, toSteps(seconds));
}

function playSteps(name: string, start: GameState, inputAt: InputAt, stepCount: number): Screen {
  let state = start;
  let view = createView();
  for (let i = 0; i < stepCount; i++) {
    const result = step(state, inputAt(i));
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

/** Fires at the plain block that opens the game. The arc needs its ship close, as it reaches only 200 px. */
function firing(selected: WeaponKind): Screen {
  const start = runBefore(
    { kind: 'wave', waveIndex: 0 },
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

/** A fight with a boss that is in its place already. */
function bossFight(boss: Boss, player: Partial<Player>, changes: Partial<Run> = {}): GameState {
  const run = createRun(7);
  return {
    kind: 'playing',
    run: {
      ...run,
      player: { ...run.player, ...player },
      phase: { kind: 'boss', boss: { ...boss, x: BOSSES[boss.kind].holdXPx } },
      ...changes,
    },
  };
}

/** A carrier with the player in line with its core, so that the first shot or beam hits it. */
function carrierFight(
  health: number,
  player: Partial<Player> = {},
  changes: Partial<Run> = {},
): GameState {
  return bossFight({ ...createBoss('carrier'), y: 258, health }, { x: 400, y: 288, ...player }, changes);
}

/** Spare lives keep a fight going, because nobody is dodging. */
const queenFight = { levelIndex: 0, lives: 99 };
const stingerFight = { levelIndex: 1, lives: 99 };
const ramFight = { levelIndex: 2, lives: 99 };
const reaperFight = { levelIndex: 3, lives: 99 };
const coilFight = { levelIndex: 4, lives: 99 };

/** Leaves the band of the ram for its charge, and comes back to fire at its core. */
function sidestepRam(stepIndex: number): Input {
  if (stepIndex >= 70 && stepIndex < 95) return CLIMB;
  if (stepIndex >= 270 && stepIndex < 286) return DIVE;
  return stepIndex >= 300 ? FIRE : IDLE;
}

/** Fires at the core of a ram that is resting, and leaves the band before the charge that follows. */
function angerRam(stepIndex: number): Input {
  if (stepIndex < 60) return FIRE;
  return stepIndex >= 220 && stepIndex < 245 ? CLIMB : IDLE;
}

/** Drifts down with the upper arm of a reaper and fires at it, and then goes for the core. */
function breakArm(stepIndex: number): Input {
  const isMoving = stepIndex % 8 === 0 || (stepIndex >= 270 && stepIndex < 279);
  return isMoving ? { ...FIRE, moveY: 1 } : FIRE;
}

/** A wave with every kind of ship as it starts to march, with a diver about to launch. */
function marchingFormation(): GameState {
  let state = runBefore({ kind: 'wave', waveIndex: 3 }, { levelIndex: 1 });
  while (state.kind === 'playing') {
    const { run } = state;
    if (run.phase.kind === 'wave' && run.phase.formation.motion.kind === 'marching') {
      const formation = { ...run.phase.formation, diveCooldownSeconds: 0.5 };
      return {
        kind: 'playing',
        run: { ...run, projectiles: [], phase: { ...run.phase, formation } },
      };
    }
    state = step(state, IDLE).state;
  }
  throw new Error('The run ended before the formation started to march');
}

/** Climbs, dives and charges, so that one replay shows everything the player's ship does. */
function showManoeuvres(stepIndex: number): Input {
  if (stepIndex < 20) return IDLE;
  if (stepIndex < 50) return CLIMB;
  if (stepIndex < 90) return DIVE;
  return CHARGE;
}

/** Long enough for the first flying group, or else the first turret, to be well on screen. */
function secondsToShow({ flights, turretDelaysSeconds }: Wave): number {
  const [flight] = flights;
  if (flight !== undefined) return flight.delaySeconds + 3;
  const [turretDelaySeconds] = turretDelaysSeconds;
  return turretDelaySeconds === undefined ? 2.4 : turretDelaySeconds + 4;
}

function screensOfLevel(level: Level, levelIndex: number): Screen[] {
  const name = `Level ${levelIndex + 1}`;
  return [
    playFrom(`${name}, opening card`, { kind: 'playing', run: createRun(7, levelIndex) }, IDLE, 1),
    ...level.waves.map((wave, waveIndex) =>
      playFrom(
        `${name}, wave ${waveIndex + 1}`,
        runBefore({ kind: 'wave', waveIndex }, { levelIndex, lives: 99 }),
        // Shots would clear most of the formation before the still.
        IDLE,
        secondsToShow(wave),
      ),
    ),
    playFrom(
      `${name}, ${level.boss}`,
      runBefore({ kind: 'boss' }, { levelIndex }),
      FIRE,
      // A ram shows its band then. Later it would be on top of the ship.
      level.boss === 'ram' ? 3 : 4.6,
    ),
  ];
}

/** What an average player might have done by the end of a level. */
function typicalResults(levelIndex: number): Pick<Run, 'levelIndex' | 'score' | 'tally'> {
  return {
    levelIndex,
    score: 17_300 * (levelIndex + 1),
    tally: {
      stepCount: toSteps(84),
      hitVolleyCount: 96,
      missedVolleyCount: 41,
      destroyedCount: enemyCountAt(levelIndex) - 2,
      releasedCount: 0,
    },
  };
}

function levelComplete(levelIndex: number): GameState {
  return { kind: 'levelComplete', run: { ...createRun(7), ...typicalResults(levelIndex) } };
}

/** A wave made for the preview. By default the ship starts low on the left, out of the way of most paths. */
function customWave(changes: Partial<Wave>, playerYPx = 480): GameState {
  const run = createRun(7);
  const { enemies, waiting, formation, nextEnemyId } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1.2,
    ...changes,
  });
  return {
    kind: 'playing',
    run: {
      ...run,
      player: { ...run.player, y: playerYPx },
      enemies,
      nextEnemyId,
      phase: { kind: 'wave', waveIndex: 0, formation, waiting },
    },
  };
}

const everyPath = customWave({
  flights: [
    { path: 'ribbon', isMirrored: false, kinds: ['drone', 'drone', 'drone'], delaySeconds: 0 },
    { path: 'loop', isMirrored: false, kinds: ['drone', 'gunner', 'drone'], delaySeconds: 0.5 },
    { path: 'hook', isMirrored: false, kinds: ['gunner', 'drone', 'gunner'], delaySeconds: 1 },
    { path: 'crescent', isMirrored: false, kinds: ['diver', 'diver', 'diver'], delaySeconds: 2 },
  ],
});

/** Goes up and down for a second each, so that the barrel of a turret has something to follow. */
function climbAndDive(stepIndex: number): Input {
  return Math.floor(stepIndex / 60) % 2 === 0 ? CLIMB : DIVE;
}

/** Waits for the line of a needle, or for a sniper to lock its aim, and then steps aside. */
function stepAside(stepIndex: number): Input {
  return stepIndex >= 125 && stepIndex < 140 ? CLIMB : IDLE;
}

/** Flies towards something that comes in from the right, and then waits for it. */
function flyAhead(stepIndex: number): Input {
  return stepIndex < 60 ? { ...IDLE, moveX: 1 } : IDLE;
}

/** Leaves every ship that has entered with one hit of health, to give a mender some work. */
function damaged(state: GameState): GameState {
  if (state.kind !== 'playing') return state;
  const enemies = state.run.enemies.map((enemy) => ({ ...enemy, health: 1 }));
  return { kind: 'playing', run: { ...state.run, enemies } };
}

const betweenWaves: GameState = {
  kind: 'playing',
  run: {
    ...createRun(7),
    phase: { kind: 'intermission', secondsLeft: 2, next: { kind: 'wave', waveIndex: 1 } },
  },
};
const toBoss = runBefore({ kind: 'boss' });
const paused = playFrom('Paused', runBefore({ kind: 'wave', waveIndex: 1 }), FIRE, 3);

const screens: readonly Screen[] = [
  playFrom('Title', createTitle(1), IDLE, 1),
  ...LEVELS.flatMap(screensOfLevel),
  playFrom('Between waves', betweenWaves, IDLE, 1),
  playFrom('Full charge', runBefore({ kind: 'wave', waveIndex: 0 }), CHARGE, 1.8),
  ...WEAPON_ORDER.map(firing),
  playFrom('All pickups', allPickups, IDLE, 2),
  playFrom('Shield pickup', shieldPickup, IDLE, 2),
  playFrom('Shield', shielded, FIRE, 2.4),
  // 0.6 s before the end, which is between two gaps in the blinking.
  playFrom('Shield running out', shielded, FIRE, 5.4),
  playFrom('Boss cut-in', toBoss, IDLE, 0.9),
  playFrom(
    'Boss with every weapon',
    runBefore({ kind: 'boss' }, { arsenal: { owned: WEAPON_ORDER, selected: 'seeker' } }),
    FIRE,
    4.6,
  ),
  { ...paused, state: pause(paused.state) },
  playFrom('Level complete', levelComplete(1), IDLE, 1),
  playFrom('Last level complete', levelComplete(LEVELS.length - 1), IDLE, 1),
  playFrom('Game over', { kind: 'gameOver', score: 4200, seed: 1, levelIndex: 2 }, IDLE, 1),
  playFrom('Victory', { kind: 'victory', score: 98_450, seed: 1 }, IDLE, 1),
];

const moments: readonly Moment[] = [
  { name: 'Ships in motion', start: marchingFormation(), inputAt: showManoeuvres, stillStep: 40 },
  { name: 'Core: rapid fire', start: carrierFight(BOSSES.carrier.health), inputAt: () => FIRE, stillStep: 53 },
  {
    name: 'Core: beam',
    start: carrierFight(BOSSES.carrier.health, { chargedSeconds: 1 }),
    inputAt: () => IDLE,
    stillStep: 12,
  },
  {
    name: 'Core: half health',
    start: carrierFight(BOSSES.carrier.health / 2 + 1),
    inputAt: () => FIRE,
    stillStep: 29,
  },
  {
    name: 'Core: final hit',
    start: carrierFight(1, {}, typicalResults(3)),
    inputAt: () => FIRE,
    stillStep: 48,
  },
  {
    name: 'Flying groups',
    start: everyPath,
    inputAt: () => IDLE,
    stillStep: toSteps(4),
    replaySteps: toSteps(10),
  },
  {
    name: 'Turret',
    start: customWave({ turretDelaysSeconds: [0, 2] }),
    inputAt: climbAndDive,
    stillStep: toSteps(4.3),
    replaySteps: toSteps(8),
  },
  {
    name: 'Needle',
    start: customWave({ solos: [{ kind: 'needle', delaySeconds: 0, yPx: 150 }] }, 288),
    inputAt: stepAside,
    stillStep: toSteps(2.1),
    replaySteps: toSteps(6),
  },
  {
    name: 'Bombardier',
    start: customWave({ rows: [['bombardier', 'gap', 'gap', 'gap']] }),
    inputAt: () => IDLE,
    stillStep: toSteps(3.9),
    replaySteps: toSteps(7),
  },
  {
    name: 'Brood',
    // It arrives in the line of fire, so that its eggs hatch at once.
    start: customWave({ rows: [['brood', 'gap', 'gap', 'gap']] }, 288),
    inputAt: () => FIRE,
    stillStep: toSteps(1.4),
    replaySteps: toSteps(5),
  },
  {
    name: 'Mite',
    start: customWave({ solos: [{ kind: 'mite', delaySeconds: 0, yPx: 240 }] }),
    // Each mite flies at where the ship was, so a ship that keeps moving shows the most.
    inputAt: climbAndDive,
    stillStep: toSteps(4.4),
    replaySteps: toSteps(10),
  },
  {
    name: 'Skipper',
    start: customWave({ solos: [{ kind: 'skipper', delaySeconds: 0, yPx: 270 }] }),
    inputAt: () => IDLE,
    // In the middle of the third jump, with the bullet of the second still in flight.
    stillStep: 178,
    replaySteps: toSteps(8),
  },
  {
    name: 'Pinwheel',
    start: customWave({ solos: [{ kind: 'pinwheel', delaySeconds: 0, yPx: 240 }] }),
    inputAt: () => IDLE,
    stillStep: toSteps(4.5),
    replaySteps: toSteps(9),
  },
  {
    name: 'Layer',
    start: customWave({ solos: [{ kind: 'layer', delaySeconds: 0, yPx: 250 }] }),
    inputAt: () => IDLE,
    // Just after the first mine has burst, while the second is about to.
    stillStep: toSteps(6.7),
    replaySteps: toSteps(12),
  },
  {
    name: 'Phantom',
    start: customWave({ solos: [{ kind: 'phantom', delaySeconds: 0, yPx: 200 }] }),
    inputAt: () => IDLE,
    stillStep: toSteps(1.3),
    replaySteps: toSteps(8),
  },
  {
    name: 'Bulwark',
    start: customWave({ rows: [['bulwark', 'gap', 'gap', 'gap']] }, 288),
    inputAt: () => FIRE,
    stillStep: toSteps(4.4),
    replaySteps: toSteps(8),
  },
  {
    name: 'Lobber',
    start: customWave({ rows: [['lobber', 'gap', 'gap', 'gap']] }),
    inputAt: () => IDLE,
    // The first shell is on its way down.
    stillStep: toSteps(4.7),
    replaySteps: toSteps(9),
  },
  {
    name: 'Dodger',
    start: customWave({ solos: [{ kind: 'dodger', delaySeconds: 0, yPx: 288 }] }, 288),
    // One shot at a time, so that it can jump away from each.
    inputAt: (stepIndex) => (stepIndex % 100 === 60 ? FIRE : IDLE),
    stillStep: 109,
    replaySteps: toSteps(8),
  },
  {
    name: 'Snare',
    start: customWave({ solos: [{ kind: 'snare', delaySeconds: 0, yPx: 200 }] }, 288),
    inputAt: () => IDLE,
    // A web has caught the ship, and the next one is on its way.
    stillStep: toSteps(6.6),
    replaySteps: toSteps(10),
  },
  {
    name: 'Sniper',
    start: customWave({ solos: [{ kind: 'sniper', delaySeconds: 0, yPx: 200 }] }, 288),
    inputAt: stepAside,
    stillStep: toSteps(2.6),
    replaySteps: toSteps(7),
  },
  {
    name: 'Mirror',
    start: customWave({ rows: [['mirror', 'gap', 'gap', 'gap']] }, 288),
    // It waits for its first shots to come back, and fires again once the shell opens.
    inputAt: (stepIndex) => (stepIndex < 90 || stepIndex >= 240 ? FIRE : IDLE),
    stillStep: toSteps(1.6),
    replaySteps: toSteps(8),
  },
  {
    name: 'Warden',
    start: customWave(
      {
        rows: [
          ['drone', 'gap', 'gap', 'drone'],
          ['gap', 'gap', 'warden', 'gap'],
          ['drone', 'gap', 'gap', 'drone'],
        ],
      },
      288,
    ),
    // The shots reach the warden through the gap in front of it, and then all the shields are gone.
    inputAt: (stepIndex) => (stepIndex < 25 ? IDLE : FIRE),
    stillStep: toSteps(1.25),
    replaySteps: toSteps(5),
  },
  {
    name: 'Mender',
    start: damaged(
      customWave({
        rows: [['bulwark', 'gap', 'gap', 'gap'], ['bulwark', 'gap', 'gap', 'gap']],
        solos: [{ kind: 'mender', delaySeconds: 0, yPx: 200 }],
      }),
    ),
    inputAt: () => IDLE,
    stillStep: toSteps(4.4),
    replaySteps: toSteps(10),
  },
  {
    name: 'Mimic',
    start: customWave({ solos: [{ kind: 'mimic', delaySeconds: 0, yPx: 260 }] }, 288),
    inputAt: flyAhead,
    // It has noticed the ship, and is about to lunge.
    stillStep: toSteps(3.5),
    replaySteps: toSteps(6),
  },
  {
    name: 'Nest',
    start: customWave({ solos: [{ kind: 'nest', delaySeconds: 0, yPx: 240 }] }),
    inputAt: () => IDLE,
    // The hatch is open, and all three drones are out.
    stillStep: toSteps(4),
    replaySteps: toSteps(10),
  },
  {
    name: 'Chain',
    start: customWave({ solos: [{ kind: 'chain', delaySeconds: 0, yPx: 200 }] }, 288),
    // A shot now and then, which can split it.
    inputAt: (stepIndex) => (stepIndex >= 200 && stepIndex % 40 === 0 ? FIRE : IDLE),
    stillStep: toSteps(6),
    replaySteps: toSteps(11),
  },
  {
    name: 'Twins',
    start: customWave({ solos: [{ kind: 'twin', delaySeconds: 0, yPx: 272 }] }, 338),
    // It waits for a look at the arc, and then fires until one twin is gone and the other charges.
    inputAt: (stepIndex) => (stepIndex < 150 ? IDLE : FIRE),
    stillStep: toSteps(2.4),
    replaySteps: toSteps(10),
  },
  {
    name: 'Queen',
    start: bossFight(createBoss('queen'), { y: 340 }, queenFight),
    inputAt: () => FIRE,
    // She has laid all three mites, and her second fan is still in flight.
    stillStep: toSteps(4),
    replaySteps: toSteps(9),
  },
  {
    name: 'Queen: half health',
    start: bossFight({ ...createBoss('queen'), health: BOSSES.queen.health / 2 + 1 }, { x: 400 }, queenFight),
    inputAt: () => FIRE,
    stillStep: toSteps(2.2),
    replaySteps: toSteps(8),
  },
  {
    name: 'Stinger',
    start: bossFight(createBoss('stinger'), { y: 330 }, stingerFight),
    inputAt: () => FIRE,
    // Its claws have just opened, and its last shell is about to come down.
    stillStep: toSteps(3),
    replaySteps: toSteps(9),
  },
  {
    name: 'Stinger: half health',
    start: bossFight(
      {
        ...createBoss('stinger'),
        health: BOSSES.stinger.health / 2 + 1,
        act: { step: 'waiting', seconds: 2.4 },
      },
      { y: 330 },
      stingerFight,
    ),
    inputAt: () => FIRE,
    // At the end of its lunge.
    stillStep: toSteps(2),
    replaySteps: toSteps(9),
  },
  {
    name: 'Ram',
    start: bossFight(createBoss('ram'), { y: 288 }, ramFight),
    inputAt: sidestepRam,
    stillStep: toSteps(1.4),
    replaySteps: toSteps(9.5),
  },
  {
    name: 'Ram: half health',
    start: bossFight(
      {
        ...createBoss('ram'),
        health: BOSSES.ram.health / 2 + 1,
        act: { step: 'resting', seconds: 0.5 },
      },
      { y: 234 },
      ramFight,
    ),
    inputAt: angerRam,
    stillStep: toSteps(1.4),
    replaySteps: toSteps(9.5),
  },
  {
    name: 'Reaper',
    start: bossFight({ ...createBoss('reaper'), y: 230 }, { x: 300, y: 184 }, reaperFight),
    inputAt: breakArm,
    // The first arm has slashed, and the second one is up.
    stillStep: toSteps(2.6),
    replaySteps: toSteps(9),
  },
  {
    name: 'Reaper: half health',
    start: bossFight(
      {
        ...createBoss('reaper'),
        health: BOSSES.reaper.health / 2 + 1,
        armHealth: { upper: 0, lower: 25 },
        activeArm: 'lower',
      },
      { y: 335 },
      reaperFight,
    ),
    inputAt: () => FIRE,
    // Its burst has just followed a slash.
    stillStep: toSteps(1.75),
    replaySteps: toSteps(9),
  },
  {
    name: 'Coil',
    start: bossFight({ ...createBoss('coil'), y: 260, gapRadians: 2 }, { y: 290 }, coilFight),
    inputAt: () => FIRE,
    // The gap faces the ship, and shots go through it.
    stillStep: toSteps(1.6),
    replaySteps: toSteps(10),
  },
  {
    name: 'Coil: half health',
    start: bossFight(
      { ...createBoss('coil'), y: 260, health: BOSSES.coil.health / 2 + 1, gapRadians: Math.PI },
      { y: 285 },
      coilFight,
    ),
    inputAt: () => FIRE,
    // The ring has loosened, and turns the other way.
    stillStep: toSteps(2.7),
    replaySteps: toSteps(10),
  },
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

for (const { name, start, inputAt, stillStep, replaySteps = REPLAY_STEPS } of moments) {
  const still = playSteps(name, start, inputAt, stillStep);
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
      inputAt,
      state: start,
      view: createView(),
      stepIndex: 0,
      lastStep: replaySteps,
    };
  });
  figure.append(button);
}

startLoop(
  () => {
    if (replay === undefined) return;
    if (replay.stepIndex === replay.lastStep) {
      stopReplay();
      return;
    }
    const { state, events } = step(replay.state, replay.inputAt(replay.stepIndex));
    replay = {
      ...replay,
      state,
      view: advanceView(replay.view, state, events),
      stepIndex: replay.stepIndex + 1,
    };
  },
  () => {
    if (replay !== undefined) drawScene(replay.context, replay.state, replay.view);
  },
);

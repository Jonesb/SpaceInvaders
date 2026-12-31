import { describe, expect, it } from 'vitest';
import { createBoss } from '../game/boss';
import { STEP_SECONDS } from '../game/config';
import { LEVELS } from '../game/levels';
import { createRun } from '../game/step';
import { inputWith, playSteps } from '../game/testHelpers';
import type { Act, GameState, Input, Point, Reaper, Run } from '../game/types';
import { createWave } from '../game/waves';
import {
  advanceFlight,
  bombardierPose,
  broodPose,
  bulwarkPose,
  carrierPose,
  chainPose,
  coilSpikesTurn,
  dodgerPose,
  enemyPose,
  glintShiftPx,
  isMimicPeeking,
  layerPose,
  LEVEL_FLIGHT,
  lobberPose,
  minePose,
  menderPose,
  mimicPose,
  mirrorPose,
  mitePose,
  needlePose,
  nestPose,
  phantomPose,
  pinwheelPose,
  playerPose,
  poseFrame,
  queenPose,
  ramPose,
  reaperArmTurn,
  REST,
  skipperPose,
  stingerPose,
  snareLegShiftsPx,
  sniperPose,
  twinSparkRadiusPx,
  wardenPose,
  warningBeat,
  webPose,
} from './poses';
import type { EnemyPose, Flight, PartPose } from './poses';

/** Long enough for every cycle, the calm carrier's jaws included, to come back to its start. */
const FRAMES = Array.from({ length: 48 }, (_, frame) => frame);

/** Leaves out the parts of a pose that none of these ships use. */
function posed(tip: Point, { scaleX, scaleY, pivotYPx, shiftXPx, skewX }: PartPose): Point {
  return {
    x: tip.x * scaleX + skewX * tip.y + shiftXPx,
    y: pivotYPx + (tip.y - pivotYPx) * scaleY,
  };
}

/** The furthest that a tip gets from any of its other positions. */
function travelPx(tip: Point, poseAt: (frame: number) => PartPose): number {
  const tips = FRAMES.map((frame) => posed(tip, poseAt(frame)));
  return Math.max(...tips.flatMap((a) => tips.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
}

type PoseOf<Kind extends EnemyPose['kind']> = Extract<EnemyPose, { kind: Kind }>;

function drone(frame: number): PoseOf<'drone'> {
  const pose = enemyPose('drone', false, frame);
  if (pose.kind !== 'drone') throw new Error(`Expected a drone, but got a ${pose.kind}`);
  return pose;
}

function gunner(frame: number): PoseOf<'gunner'> {
  const pose = enemyPose('gunner', false, frame);
  if (pose.kind !== 'gunner') throw new Error(`Expected a gunner, but got a ${pose.kind}`);
  return pose;
}

function turret(frame: number): PoseOf<'turret'> {
  const pose = enemyPose('turret', false, frame);
  if (pose.kind !== 'turret') throw new Error(`Expected a turret, but got a ${pose.kind}`);
  return pose;
}

function diver(frame: number, isDiving: boolean): PoseOf<'diver'> {
  const pose = enemyPose('diver', isDiving, frame);
  if (pose.kind !== 'diver') throw new Error(`Expected a diver, but got a ${pose.kind}`);
  return pose;
}

const WAITING: Act = { step: 'waiting', seconds: 0 };
const LINING = { step: 'lining', seconds: 0.5 } as const;
const SPITTING = { step: 'spitting', seconds: 0 } as const;

describe('every ship animates in its own body', () => {
  // The tips are the outermost points of the outlines in ships.ts and boss.ts.
  it.each([
    ['player upper wing', 2.5, { x: -14, y: -16 }, (f: number) => playerPose(f, 0, false).upperWing],
    ['player lower wing', 2.5, { x: -13, y: 16 }, (f: number) => playerPose(f, 0, false).lowerWing],
    ['drone jaws', 3, { x: -13, y: -17 }, (f: number) => drone(f).jaws],
    ['gunner barrel', 3, { x: -22, y: -5.5 }, (f: number) => gunner(f).barrel],
    ['gunner armour', 3, { x: 6, y: -18 }, (f: number) => gunner(f).armour],
    ['turret barrel', 3, { x: -27, y: -5 }, (f: number) => turret(f).barrel],
    ['diver wings in formation', 4, { x: 10, y: -14 }, (f: number) => diver(f, false).wings],
    ['diver wings in a dive', 1.5, { x: 10, y: -14 }, (f: number) => diver(f, true).wings],
    ['calm carrier wing plates', 5, { x: 20, y: -100 }, (f: number) => carrierPose(f, false).wings],
    ['angry carrier wing plates', 5, { x: 20, y: -100 }, (f: number) => carrierPose(f, true).wings],
    ['queen wings', 25, { x: 60, y: -118 }, (f: number) => queenPose(SPITTING, f).wings],
    ['tail of a stinger', 4, { x: 48, y: -104 }, (f: number) => stingerPose(WAITING, 0, f).tail],
    ['legs of a ram', 5, { x: 27, y: 82 }, (f: number) => ramPose(LINING, 0, f).legs],
    ['bulwark plate', 3, { x: 0, y: -31 }, (f: number) => bulwarkPose(0, f).upperPlate],
    ['mite legs', 5, { x: -6, y: 11 }, (f: number) => mitePose(f).legs],
    ['needle wings', 5, { x: -6, y: -25 }, (f: number) => needlePose(WAITING, f).wings],
    ['skipper legs', 2.5, { x: 8, y: 22 }, (f: number) => skipperPose(WAITING, f).legs],
    ['layer wings', 2.5, { x: 8, y: -21 }, (f: number) => layerPose(WAITING, f).wings],
    ['phantom wings', 5, { x: -14, y: -31 }, (f: number) => phantomPose(f).wings],
    ['lobber legs', 3, { x: -2, y: 21 }, (f: number) => lobberPose(WAITING, f).legs],
    ['sniper legs', 1, { x: -6, y: -20 }, (f: number) => sniperPose(WAITING, f).legs],
    ['warden prongs', 1, { x: -24, y: -20 }, (f: number) => wardenPose(f).prongs],
    ['mender wings', 1, { x: 12, y: -25 }, (f: number) => menderPose(f).wings],
    ['nest horns', 3, { x: -12, y: -50 }, (f: number) => nestPose(0, f).horns],
    ['jaws of a chain', 2.5, { x: -14, y: -15 }, (f: number) => chainPose(f).jaws],
    ['legs of a chain', 3, { x: -10, y: -19 }, (f: number) => chainPose(f).legs],
    ['dodger wings', 1, { x: 20, y: -24 }, (f: number) => dodgerPose(f).wings],
    ['bombardier legs', 3, { x: 0, y: 22 }, (f: number) => bombardierPose(WAITING, f).legs],
    ['bombardier body', 1, { x: 24, y: 0 }, (f: number) => bombardierPose(WAITING, f).body],
  ])('%s: at least %d px', (_, leastPx, tip, poseAt) => {
    expect(travelPx(tip, poseAt)).toBeGreaterThanOrEqual(leastPx);
  });

  it('starts from the resting drawing', () => {
    const { upperWing, lowerWing, canopy, nozzle } = playerPose(0, 0, false);
    // At a scale of 1, the height of the pivot makes no difference.
    expect(upperWing).toEqual({ ...REST, pivotYPx: -4 });
    expect(lowerWing).toEqual({ ...REST, pivotYPx: 4 });
    expect([canopy, nozzle]).toEqual([REST, REST]);
    expect(enemyPose('drone', false, 0)).toEqual({ kind: 'drone', legs: REST, jaws: REST });
    expect(enemyPose('gunner', false, 0)).toEqual({ kind: 'gunner', barrel: REST, armour: REST });
    expect(enemyPose('diver', false, 0)).toEqual({ kind: 'diver', wings: REST, antennae: REST });
    expect(enemyPose('turret', false, 0)).toEqual({ kind: 'turret', barrel: REST });
    expect(bulwarkPose(0, 0)).toEqual({ upperPlate: REST });
    expect(mitePose(0)).toEqual({ legs: REST });
    expect(needlePose(WAITING, 0)).toEqual({ wings: REST });
    expect(skipperPose(WAITING, 0)).toEqual({ legs: REST });
    expect(layerPose(WAITING, 0)).toEqual({ wings: REST, tail: REST });
    expect(pinwheelPose(WAITING, 0).blades[0]).toEqual(REST);
    expect(lobberPose(WAITING, 0)).toEqual({ legs: REST, mortar: REST });
    expect(minePose(0)).toEqual({ shell: REST });
    expect(dodgerPose(0)).toEqual({ wings: REST });
    expect(mirrorPose(0)).toEqual({ upperShell: REST });
    expect(wardenPose(0)).toEqual({ prongs: REST, coreGrowthPx: 0 });
    expect(menderPose(0)).toEqual({ wings: REST });
    expect(sniperPose(WAITING, 0)).toEqual({ legs: REST, barrel: REST });
    expect(webPose(0)).toEqual({ threads: REST });
    expect(phantomPose(0)).toEqual({ wings: REST });
    expect(chainPose(0)).toEqual({ jaws: REST, legs: REST });
    expect(nestPose(0, 0)).toEqual({ horns: REST, upperDoor: REST, hatch: 0 });
    expect(bombardierPose(WAITING, 0)).toEqual({ legs: REST, body: REST, horn: REST });
    expect(carrierPose(0, false)).toEqual({ wings: REST, jaws: REST });
    expect(stingerPose(WAITING, 0, 0)).toEqual({ claw: REST, tail: REST, sting: REST, openness: 0 });
    expect(ramPose(LINING, 0, 0)).toEqual({ legs: REST, wingCase: REST, head: REST, openness: 0 });
    expect(queenPose(SPITTING, 0)).toEqual({ wings: REST, sting: REST, jaws: REST });
  });
});

describe('poseFrame', () => {
  it('holds each pose for 5 game steps', () => {
    let seconds = 0;
    for (let stepIndex = 0; stepIndex < 600; stepIndex++) {
      expect(poseFrame(seconds)).toBe(Math.floor(stepIndex / 5));
      seconds += STEP_SECONDS;
    }
  });

  it('keeps neighbours in every wave out of step', () => {
    // The shortest cycle of a ship in formation. Every longer one is a multiple of it.
    const cycleFrames = 4;
    LEVELS.flatMap(({ waves }) => waves).forEach((wave) => {
      const { enemies } = createWave(wave);
      const phases = wave.rows.map((cells, row) =>
        cells.map((_, column) => {
          const ship = enemies.find((enemy) => enemy.id === row * cells.length + column);
          return ship && poseFrame(0, ship.id + ship.row) % cycleFrames;
        }),
      );
      phases.forEach((phasesInRow, row) => {
        phasesInRow.forEach((phase, column) => {
          // A gap has no phase, and there is nothing to be in step with.
          if (phase === undefined) return;
          expect(phase).not.toBe(phasesInRow[column + 1]);
          expect(phase).not.toBe(phases[row + 1]?.[column]);
        });
      });
    });
  });
});

describe('the player', () => {
  it('folds the upper wing in a climb and the lower wing in a dive', () => {
    const climbing = playerPose(0, -1, false);
    const diving = playerPose(0, 1, false);
    expect(climbing.upperWing.scaleY).toBeCloseTo(0.55);
    expect(climbing.lowerWing.scaleY).toBeCloseTo(1.15);
    expect(climbing.canopy.scaleY).toBeCloseTo(0.85);
    expect(diving.upperWing.scaleY).toBeCloseTo(1.15);
    expect(diving.lowerWing.scaleY).toBeCloseTo(0.55);
    expect(diving.canopy.scaleY).toBeCloseTo(1.15);
  });

  it('tilts in half steps', () => {
    expect(playerPose(0, -0.2, false)).toEqual(playerPose(0, 0, false));
    expect(playerPose(0, -0.4, false)).toEqual(playerPose(0, -0.5, false));
    expect(playerPose(0, 0.8, false)).toEqual(playerPose(0, 1, false));
  });

  it('spreads both wings while it charges, up to a limit', () => {
    for (const frame of FRAMES) {
      const charging = playerPose(frame, 0, true);
      expect(charging.upperWing.scaleY).toBeGreaterThan(1);
      expect(charging.lowerWing.scaleY).toBeGreaterThan(1);
      expect(playerPose(frame, -1, true).lowerWing.scaleY).toBeLessThanOrEqual(1.2);
      expect(playerPose(frame, 1, true).upperWing.scaleY).toBeLessThanOrEqual(1.2);
    }
  });
});

describe('advanceFlight', () => {
  const start = createRun(1);

  /** Follows a run that repeats one input. */
  function fly(run: Run, flight: Flight, input: Input, steps: number): { run: Run; flight: Flight } {
    let current = { run, flight };
    for (let i = 0; i < steps; i++) {
      const { state } = playSteps(current.run, input, 1);
      if (state.kind !== 'playing') throw new Error('The run ended');
      current = { run: state.run, flight: advanceFlight(current.flight, state) };
    }
    return current;
  }

  const level = fly(start, LEVEL_FLIGHT, inputWith(), 1);
  const climb = fly(level.run, level.flight, inputWith({ moveY: -1 }), 10);
  const dive = fly(level.run, level.flight, inputWith({ moveY: 1 }), 10);

  it('banks in opposite directions, over 0.15 seconds', () => {
    expect(level.flight.bank).toBe(0);
    expect(fly(level.run, level.flight, inputWith({ moveY: -1 }), 1).flight.bank).toBeCloseTo(-1 / 9);
    expect(climb.flight.bank).toBe(-1);
    expect(dive.flight.bank).toBe(1);
  });

  it('levels out when the ship stops', () => {
    expect(fly(climb.run, climb.flight, inputWith(), 10).flight.bank).toBe(0);
    expect(fly(dive.run, dive.flight, inputWith(), 10).flight.bank).toBe(0);
  });

  it('levels out at the edge, even with the key held down', () => {
    expect(fly(climb.run, climb.flight, inputWith({ moveY: -1 }), 60).flight.bank).toBe(0);
    expect(fly(dive.run, dive.flight, inputWith({ moveY: 1 }), 60).flight.bank).toBe(0);
  });

  it('ignores a change too small to see', () => {
    const nudged: GameState = {
      kind: 'playing',
      run: { ...start, player: { ...start.player, y: start.player.y + 0.005 } },
    };
    expect(advanceFlight(level.flight, nudged).bank).toBe(0);
  });

  it('is level outside a run', () => {
    expect(advanceFlight(climb.flight, { kind: 'title', seed: 1 })).toEqual(LEVEL_FLIGHT);
  });
});

describe('a diver that dives', () => {
  it('folds its wings back', () => {
    for (const frame of FRAMES) {
      const { wings, antennae } = diver(frame, true);
      expect(wings.shiftXPx).toBe(3);
      expect(wings.scaleY).toBeLessThanOrEqual(0.7);
      expect(antennae.scaleY).toBe(0.7);
    }
  });

  it('beats its wings twice as fast', () => {
    const cycleFrames = (isDiving: boolean): number =>
      FRAMES.slice(1).find(
        (frame) => diver(frame, isDiving).wings.scaleY === diver(0, isDiving).wings.scaleY,
      ) ?? Infinity;
    expect(cycleFrames(false)).toBe(4);
    expect(cycleFrames(true)).toBe(2);
  });
});

describe('warnings', () => {
  it('change at most 3 times a second', () => {
    const beats = Array.from({ length: 12 }, (_, frame) => warningBeat(frame));
    expect(beats).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0]);
  });

  it('swell a bombardier until it fires, and then throw it back for 0.25 s', () => {
    const swollen = bombardierPose({ step: 'warning', seconds: 0.1 }, 0);
    expect(swollen).toMatchObject({ body: { scaleX: 1.14, scaleY: 1.14 }, horn: { scaleY: 0.75 } });
    const fired = bombardierPose({ step: 'resting', seconds: 0.1 }, 0);
    expect(fired).toMatchObject({ body: { scaleX: 1, shiftXPx: 4 }, horn: { scaleY: 1.25 } });
    const resting = bombardierPose({ step: 'resting', seconds: 0.25 }, 0);
    expect(resting).toEqual(bombardierPose(WAITING, 0));
  });

  it('swell the eggs of a brood when one more hit would hatch them', () => {
    const calm = broodPose(false, 0).eggs;
    const ready = broodPose(true, 0).eggs;
    expect(calm).toHaveLength(3);
    calm.forEach(({ scaleX, scaleY }, i) => {
      expect(ready[i]?.scaleX).toBeCloseTo(scaleX * 1.15);
      expect(ready[i]?.scaleY).toBeCloseTo(scaleY * 1.15);
    });
  });

  it('fold the wings of a needle once it charges', () => {
    for (const frame of FRAMES) {
      const { wings } = needlePose({ step: 'attacking', seconds: 0 }, frame);
      expect(wings).toEqual({ ...REST, scaleY: 0.55, shiftXPx: 8 });
    }
  });
});

describe('a skipper', () => {
  it('stretches its legs for as long as it jumps', () => {
    for (const frame of FRAMES) {
      const { legs } = skipperPose({ step: 'attacking', seconds: 0 }, frame);
      expect(legs).toEqual({ ...REST, scaleY: 1.35, shiftXPx: 3 });
    }
  });
});

describe('a pinwheel', () => {
  const turnsAt = (step: Act['step'], frame: number): number[] =>
    pinwheelPose({ step, seconds: 0 }, frame).blades.map(({ turnRadians }) => turnRadians);
  const quarters = [0, 1, 2, 3].map((quarter) => (quarter * Math.PI) / 2);

  it('turns its four blades by 15 degrees a pose, and holds them still while it rests', () => {
    for (const frame of FRAMES) {
      expect(turnsAt('waiting', frame)).toEqual(quarters);
      turnsAt('attacking', frame).forEach((turn, blade) => {
        expect(turn).toBeCloseTo((quarters[blade] ?? NaN) + (frame * Math.PI) / 12);
      });
    }
  });
});

describe('a layer', () => {
  it('spreads its tail for 0.2 s after each mine', () => {
    const tailAt = (step: Act['step'], seconds: number): number =>
      layerPose({ step, seconds }, 0).tail.scaleY;
    expect(tailAt('waiting', 0)).toBe(1);
    expect(tailAt('attacking', 0)).toBe(1.2);
    expect(tailAt('attacking', 0.19)).toBe(1.2);
    expect(tailAt('attacking', 0.2)).toBe(1);
  });
});

describe('a lobber', () => {
  it('is thrown back by each shell for 0.25 s', () => {
    const mortarAt = (seconds: number): PartPose =>
      lobberPose({ step: 'attacking', seconds }, 0).mortar;
    expect(mortarAt(0.24)).toEqual({ ...REST, shiftXPx: 3, shiftYPx: 6 });
    expect(mortarAt(0.25)).toEqual(REST);
  });
});

it('a snare stretches its four pairs of legs one after another', () => {
  expect([0, 1, 2, 3, 4].map(snareLegShiftsPx)).toEqual([
    [0, 2, 3, 2],
    [2, 3, 2, 0],
    [3, 2, 0, 2],
    [2, 0, 2, 3],
    [0, 2, 3, 2],
  ]);
});

it('a sniper throws its barrel back for 0.3 s after each shot, which is longer than its beam', () => {
  const recoilAt = (step: Act['step'], seconds: number): number =>
    sniperPose({ step, seconds }, 0).barrel.shiftXPx;
  expect([recoilAt('warning', 0.4), recoilAt('attacking', 0), recoilAt('attacking', 0.2)]).toEqual([0, 6, 6]);
  expect([recoilAt('resting', 0.07), recoilAt('resting', 0.09)]).toEqual([6, 0]);
});

describe('a mirror', () => {
  it('opens its shell in steps, and looks more than half open exactly when it is', () => {
    const liftAt = (openness: number): number => -mirrorPose(openness).upperShell.shiftYPx;
    expect(liftAt(1)).toBe(10);
    expect(liftAt(0.51)).toBeGreaterThan(5);
    expect(liftAt(0.49)).toBeLessThan(5);
  });

  it('sends a glint along its shell every 2 s', () => {
    expect([glintShiftPx(0), glintShiftPx(23), glintShiftPx(24)]).toEqual([0, expect.closeTo(55.2), 0]);
  });
});

it('the spark of a twin grows and shrinks', () => {
  expect([0, 1, 2, 3, 4].map(twinSparkRadiusPx)).toEqual([4, 5.5, 4.5, 6, 4]);
});

it('a nest swings the doors of its hatch apart in three steps', () => {
  const doors = [0, 0.34, 0.67, 1].map((openness) => nestPose(openness, 0));
  expect(doors.map(({ upperDoor }) => (0 - upperDoor.shiftYPx).toFixed(1))).toEqual(['0.0', '4.3', '8.7', '13.0']);
  expect(doors.map(({ upperDoor }) => upperDoor.turnRadians.toFixed(2))).toEqual(['0.00', '0.08', '0.17', '0.25']);
  expect(doors.map(({ hatch }) => hatch.toFixed(2))).toEqual(['0.00', '0.33', '0.67', '1.00']);
});

describe('a mimic', () => {
  it('shows its eye for 4 poses in every 30', () => {
    const peeking = Array.from({ length: 60 }, (_, frame) => frame).filter(isMimicPeeking);
    expect(peeking).toEqual([26, 27, 28, 29, 56, 57, 58, 59]);
  });

  it('splits in three steps and unfolds its claws, which keep moving', () => {
    const [shut, ajar, open] = [0, 0.34, 1].map((openness) => mimicPose(openness, 0));
    expect(shut).toEqual({ claws: { ...REST, scaleY: 0 }, upperHalf: REST });
    expect(ajar?.upperHalf.shiftYPx).toBeCloseTo(-10 / 3);
    expect(open).toEqual({ claws: REST, upperHalf: { ...REST, shiftYPx: -10 } });
    expect(mimicPose(1, 1).claws.scaleY).toBe(0.92);
  });
});

describe('a bulwark', () => {
  it('swings its plate open in three steps, and looks more than half open only when it is', () => {
    const liftAt = (openness: number): number => -bulwarkPose(openness, 0).upperPlate.shiftYPx;
    expect([0, 0.34, 0.67, 1].map(liftAt).map((px) => px.toFixed(1))).toEqual(['0.0', '3.7', '7.3', '11.0']);
    expect(liftAt(0.49)).toBeLessThan(5.5);
    expect(liftAt(0.51)).toBeGreaterThan(5.5);
    expect(bulwarkPose(1, 0).upperPlate.turnRadians).toBeCloseTo(0.3);
  });
});

describe('the carrier', () => {
  it('moves twice as fast once it is angry', () => {
    for (const frame of FRAMES) {
      expect(carrierPose(frame * 2, false)).toEqual(carrierPose(frame, true));
      expect(carrierPose(frame * 2 + 1, false)).toEqual(carrierPose(frame, true));
    }
  });

  it('never closes its jaws over the core', () => {
    for (const frame of FRAMES) {
      expect(carrierPose(frame, true).jaws.scaleY).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('a queen', () => {
  it('drops her jaws for 0.2 s after each fan', () => {
    const jawsAt = (seconds: number): number => queenPose({ step: 'spitting', seconds }, 0).jaws.shiftYPx;
    expect([0.55, 0.6, 0.79, 0.81, 1.65, 1.7, 1.89, 1.91].map(jawsAt)).toEqual([0, 4, 4, 0, 0, 4, 4, 0]);
  });
});

describe('a stinger', () => {
  it('swings its claws apart in three steps, past half exactly when its core opens', () => {
    const swingAt = (openness: number): number => stingerPose(WAITING, openness, 0).openness;
    expect([0, 0.16, 0.17, 0.49, 0.51, 0.84, 1].map(swingAt)).toEqual([0, 0, 1 / 3, 1 / 3, 2 / 3, 1, 1]);
    expect(stingerPose(WAITING, 1, 0).claw).toMatchObject({ shiftXPx: 8, shiftYPx: -24 });
  });

  it('bends its tail for 0.25 s after each shell', () => {
    const bendAt = (seconds: number): number => stingerPose({ step: 'waiting', seconds }, 0, 0).sting.shiftYPx;
    expect([0.29, 0.3, 0.54, 0.56, 1.05, 1.29, 1.31, 1.8, 2.06].map(bendAt)).toEqual([0, 8, 8, 0, 8, 8, 0, 8, 0]);
    expect(stingerPose({ step: 'attacking', seconds: 0.3 }, 1, 0).sting).toEqual(REST);
  });
});

describe('a ram', () => {
  it('lifts its wing cases around the back of its body', () => {
    const { wingCase } = ramPose(LINING, 1, 0);
    const turned = ({ x, y }: Point): Point => {
      const [cos, sin] = [Math.cos(wingCase.turnRadians), Math.sin(wingCase.turnRadians)];
      return {
        x: x * cos - y * sin + wingCase.shiftXPx,
        y: x * sin + y * cos + wingCase.shiftYPx,
      };
    };
    const placed = turned({ x: 104, y: 4 });
    expect(placed.x).toBeCloseTo(104);
    expect(placed.y).toBeCloseTo(4);
    // The front end goes up by about 70 px.
    expect(turned({ x: -20, y: 6 }).y).toBeLessThan(-60);
  });

  it('shakes its head while it warns, and its legs trail in a charge', () => {
    const warning = { step: 'warning', seconds: 0 } as const;
    expect([0, 1].map((frame) => ramPose(warning, 0, frame).head.shiftXPx)).toEqual([6, 9]);
    expect(ramPose({ step: 'charging', seconds: 0 }, 0, 0).legs.skewX).toBe(0.3);
  });
});

describe('an arm of a reaper', () => {
  const reaper = createBoss('reaper');
  const turnAt = (act: Reaper['act'], side: 'upper' | 'lower' = 'upper'): number =>
    reaperArmTurn({ ...reaper, act }, side, 0);
  const raising = (seconds: number): number => turnAt({ step: 'raising', seconds });
  const recovering = (seconds: number): number => turnAt({ step: 'recovering', seconds });

  it('goes up in steps before the slash, and stays there until just before it', () => {
    expect([0, 0.05, 1 / 12, 2 / 12, 4 / 12, 0.8].map((at) => raising(at).toFixed(4))).toEqual([
      '0.0000',
      '0.0000',
      '0.1875',
      '0.3750',
      '0.7500',
      '0.7500',
    ]);
  });

  it('comes down past its place in the slash, and drifts back to it', () => {
    expect(recovering(0)).toBeLessThan(raising(0.8));
    expect(recovering(0)).toBeGreaterThan(0);
    expect(recovering(1 / 12)).toBeLessThan(-0.3);
    expect(recovering(0.3)).toBeGreaterThan(recovering(1 / 6));
    expect(recovering(0.5)).toBe(0);
  });

  it('is almost still while it is the turn of the other one', () => {
    expect(turnAt({ step: 'raising', seconds: 0.5 }, 'lower')).toBe(0);
    const idle = FRAMES.map((frame) => reaperArmTurn(reaper, 'lower', frame));
    expect([Math.min(...idle), Math.max(...idle)]).toEqual([0, 0.06]);
  });
});

it('the spikes of a coil turn by 7.5 degrees every two poses', () => {
  const degrees = [0, 1, 2, 3, 4].map((frame) => (coilSpikesTurn(frame) * 180) / Math.PI);
  expect(degrees.map((turn) => turn.toFixed(1))).toEqual(['0.0', '0.0', '7.5', '7.5', '15.0']);
});

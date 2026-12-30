import { describe, expect, it } from 'vitest';
import { defenceOf, openness } from './defenders';
import { createRun } from './step';
import { enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Act, Enemy, Run } from './types';
import { createWave } from './waves';

function bulwarkWith(act: Act, changes: Partial<Enemy> = {}): Enemy {
  return enemyWith({ kind: 'bulwark', x: 700, y: 200, act, ...changes });
}

const START: Act = { step: 'waiting', seconds: 0 };
const SHUT_STEPS = 132;
const OPEN_STEPS = 108;
const CLOSING_STEPS = 12;

/** A wave that has arrived, with these enemies in its formation. */
function waveWith(enemies: readonly Enemy[], changes: Partial<Run> = {}): Run {
  const { formation } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 60,
  });
  return {
    ...createRun(1),
    enemies,
    phase: {
      kind: 'wave',
      waveIndex: 0,
      formation: { ...formation, motion: { kind: 'marching', direction: 1 } },
      waiting: [],
    },
    ...changes,
  };
}

describe('the plate of a bulwark', () => {
  it('stays shut, opens for 1.8 s, closes and starts again', () => {
    const { path } = follow(bulwarkWith(START), SHUT_STEPS + OPEN_STEPS + CLOSING_STEPS + 60);
    const steps = path.map(({ act }) => act.step);
    expect(steps.indexOf('attacking')).toBe(SHUT_STEPS - 1);
    expect(steps.indexOf('resting')).toBe(SHUT_STEPS + OPEN_STEPS - 1);
    expect(steps.indexOf('waiting', SHUT_STEPS + OPEN_STEPS)).toBe(SHUT_STEPS + OPEN_STEPS + CLOSING_STEPS - 1);
  });

  it('swings open in 0.25 s and shut in 0.2 s', () => {
    expect(openness({ step: 'waiting', seconds: 0 })).toBe(0);
    expect(openness({ step: 'attacking', seconds: 0 })).toBe(0);
    expect(openness({ step: 'attacking', seconds: 0.125 })).toBeCloseTo(0.5);
    expect(openness({ step: 'attacking', seconds: 0.25 })).toBe(1);
    expect(openness({ step: 'attacking', seconds: 1.7 })).toBe(1);
    expect(openness({ step: 'resting', seconds: 0 })).toBe(1);
    expect(openness({ step: 'resting', seconds: 0.1 })).toBeCloseTo(0.5);
    expect(openness({ step: 'resting', seconds: 0.2 })).toBe(0);
  });

  it('blocks shots until it is more than half open, and no other kind of ship blocks any', () => {
    const defenceAt = (step: Act['step'], seconds: number): string =>
      defenceOf(bulwarkWith({ step, seconds }));
    expect(defenceAt('waiting', 1)).toBe('blocks');
    expect(defenceAt('attacking', 0.12)).toBe('blocks');
    expect(defenceAt('attacking', 0.13)).toBe('open');
    expect(defenceAt('resting', 0.09)).toBe('open');
    expect(defenceAt('resting', 0.11)).toBe('blocks');
    expect(defenceOf(enemyWith({ kind: 'gunner' }))).toBe('open');
  });
});

describe('the fire of a bulwark', () => {
  it('is three bullets aimed at the player, once the plate is open', () => {
    const player = { x: 140, y: 400 };
    const { shots } = follow(bulwarkWith(START), SHUT_STEPS + OPEN_STEPS + CLOSING_STEPS, player);
    const opened = SHUT_STEPS - 1;
    expect(shots.map(({ stepIndex }) => stepIndex - opened)).toEqual([27, 38, 49]);
    for (const { bullet } of shots) {
      const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } = bullet;
      expect({ x, y }).toEqual({ x: 676, y: 200 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(240);
      expect(velocityYPxPerSecond / velocityXPxPerSecond).toBeCloseTo((400 - 200) / (140 - 676));
    }
  });
});

describe('beating a bulwark', () => {
  /** Fires three shots that arrive while the plate is in this step of its cycle. */
  function fireAt(act: Act): Run {
    // They start right in front of it, because it marches out of their way.
    const projectiles = [0, 1, 2].map((i) => shotWith({ volleyId: i, x: 670 - i * 24, y: 288 }));
    const start = waveWith([bulwarkWith(act, { x: 700, y: 280 })], { projectiles });
    return runOf(playSteps(start, inputWith(), 8).state);
  }

  it('takes three hits while it is open', () => {
    expect(fireAt({ step: 'attacking', seconds: 1 })).toMatchObject({ enemies: [], score: 350 });
  });

  it('is impossible while it is shut, and those shots count as misses', () => {
    const run = fireAt({ step: 'waiting', seconds: 1 });
    expect(run).toMatchObject({ enemies: [{ health: 3 }], projectiles: [], score: 0 });
  });

  it('counts blocked shots as misses', () => {
    const { player } = createRun(1);
    const start = waveWith([bulwarkWith({ step: 'waiting', seconds: 0 }, { x: 230, y: player.y })]);
    const fired = runOf(playSteps(start, inputWith({ fire: true }), 1).state);
    const { tally } = runOf(playSteps(fired, inputWith(), 20).state);
    expect(tally).toMatchObject({ hitVolleyCount: 0, missedVolleyCount: 1 });
  });
});

describe('a seeker', () => {
  const seeker = shotWith({ weapon: 'seeker', x: 400, y: 288 });
  /** The height of the shot after flying for a third of a second towards a bulwark above it. */
  const heightAfter = (act: Act): number | undefined =>
    runOf(
      playSteps(
        waveWith([bulwarkWith(act, { y: 150 })], { projectiles: [seeker] }),
        inputWith(),
        20,
      ).state,
    ).projectiles[0]?.y;

  it('turns towards an open bulwark, but not towards a shut one', () => {
    expect(heightAfter({ step: 'attacking', seconds: 0.5 })).toBeLessThan(280);
    expect(heightAfter({ step: 'waiting', seconds: 0 })).toBe(288);
  });
});

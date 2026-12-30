import { describe, expect, it } from 'vitest';
import { DIVE, FIELD, FORMATION, STEP_SECONDS } from './config';
import { marchSpeedPxPerSecond, updateFormation } from './formation';
import type { FormationScene, FormationUpdate } from './formation';
import { waveAt } from './levels';
import { createRun, step } from './step';
import { enemyWith, inputWith } from './testHelpers';
import type { Enemy, Formation, FormationMotion, GameState } from './types';
import { createWave } from './waves';

const PLAYER_POSITION = { x: 140, y: 288 };

function formationWith(motion: FormationMotion, changes: Partial<Formation> = {}): Formation {
  return { motion, startingCount: 2, fireCooldownSeconds: 1, diveCooldownSeconds: 1, ...changes };
}

function sceneWith(changes: Partial<FormationScene> = {}): FormationScene {
  return {
    formation: formationWith({ kind: 'marching', direction: 1 }),
    enemies: [enemyWith({ id: 1 }), enemyWith({ id: 2, x: 664 })],
    player: PLAYER_POSITION,
    seed: 1,
    fireIntervalSeconds: 1,
    marchSpeedScale: 1,
    ...changes,
  };
}

function advance(scene: FormationScene, steps: number): FormationUpdate[] {
  const updates: FormationUpdate[] = [];
  let current = scene;
  for (let i = 0; i < steps; i++) {
    const update = updateFormation(current);
    updates.push(update);
    current = { ...current, ...update };
  }
  return updates;
}

function firstShip(update: FormationUpdate | undefined): Enemy {
  const ship = update?.enemies[0];
  if (ship === undefined) throw new Error('Expected a ship');
  return ship;
}

describe('arrival', () => {
  it('slides in until the first column is at x = 620, then marches', () => {
    const { enemies, formation } = createWave(waveAt(0, 0));
    const updates = advance(sceneWith({ enemies, formation }), 120);
    const arrived = updates.find((update) => update.formation.motion.kind === 'marching');
    expect(Math.min(...(arrived?.enemies ?? []).map((ship) => ship.x))).toBeCloseTo(
      FORMATION.arrivalXPx,
    );
  });

  it('holds its fire on the way in', () => {
    const { enemies, formation } = createWave(waveAt(0, 0));
    const ready = { ...formation, fireCooldownSeconds: 0 };
    expect(updateFormation(sceneWith({ enemies, formation: ready })).bullets).toEqual([]);
  });
});

describe('march', () => {
  it('moves vertically and keeps its x position', () => {
    const [update] = advance(sceneWith(), 1);
    expect(firstShip(update).y).toBeCloseTo(288 + 60 * STEP_SECONDS);
    expect(firstShip(update).x).toBe(600);
  });

  it.each([
    { edge: 'bottom', direction: 1, y: 500, next: -1 },
    { edge: 'top', direction: -1, y: 76, next: 1 },
  ] as const)('steps 28 px left at the $edge edge and turns back', ({ direction, y, next }) => {
    const start = sceneWith({
      formation: formationWith({ kind: 'marching', direction }),
      enemies: [enemyWith({ y })],
    });
    const updates = advance(start, 60);
    const ys = updates.map((update) => firstShip(update).y);
    expect(Math.max(...ys)).toBeLessThanOrEqual(FIELD.playBottomPx - FORMATION.edgeMarginPx);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(FIELD.playTopPx + FORMATION.edgeMarginPx);

    const last = updates.at(-1);
    expect(firstShip(last).x).toBeCloseTo(600 - FORMATION.stepLeftPx);
    expect(last?.formation.motion).toEqual({ kind: 'marching', direction: next });
  });

  it('speeds up from 60 to 180 px/s as ships are lost', () => {
    expect(marchSpeedPxPerSecond(20, 20)).toBe(60);
    expect(marchSpeedPxPerSecond(10, 20)).toBeGreaterThan(marchSpeedPxPerSecond(15, 20));
    expect(marchSpeedPxPerSecond(1, 20)).toBe(180);

    const survivor = sceneWith({ enemies: [enemyWith()] });
    expect(firstShip(advance(survivor, 1)[0]).y).toBeCloseTo(288 + 180 * STEP_SECONDS);
  });

  it('is faster in a level with a higher march speed', () => {
    const distancePx = (marchSpeedScale: number): number =>
      firstShip(updateFormation(sceneWith({ marchSpeedScale }))).y - 288;
    expect(distancePx(1.2)).toBeCloseTo(distancePx(1) * 1.2);
  });
});

describe('defence line', () => {
  function runWithShipAt(changes: Partial<Enemy>): GameState {
    return {
      kind: 'playing',
      run: {
        ...createRun(1),
        score: 300,
        enemies: [enemyWith({ y: 100, ...changes })],
        phase: {
          kind: 'wave',
          waveIndex: 0,
          formation: formationWith({
            kind: 'steppingLeft',
            distanceLeftPx: 20,
            nextDirection: 1,
          }),
        },
      },
    };
  }

  it('ends the run at once when the formation reaches it, whatever lives remain', () => {
    const { state } = step(runWithShipAt({ x: FIELD.defenceLineXPx + 1 }), inputWith());
    expect(state).toMatchObject({ kind: 'gameOver', score: 300 });
  });

  it('is safe while the formation is short of it, and from divers', () => {
    expect(step(runWithShipAt({ x: 90 }), inputWith()).state.kind).toBe('playing');
    const diver = runWithShipAt({ x: 60, kind: 'diver', isDiving: true });
    expect(step(diver, inputWith()).state.kind).toBe('playing');
  });
});

describe('fire', () => {
  const readyToFire = formationWith(
    { kind: 'marching', direction: 1 },
    { fireCooldownSeconds: STEP_SECONDS },
  );

  it('comes from the leftmost armed ship of a row', () => {
    const enemies = [
      enemyWith({ id: 1, x: 700 }),
      enemyWith({ id: 2, x: 636 }),
      enemyWith({ id: 3, x: 572, kind: 'diver' }),
    ];
    const { bullets } = updateFormation(sceneWith({ formation: readyToFire, enemies }));
    expect(bullets).toMatchObject([
      { x: 636, velocityXPxPerSecond: -220, velocityYPxPerSecond: 0 },
    ]);
  });

  it('comes from different rows over time', () => {
    const enemies = [0, 1, 2].map((row) => enemyWith({ id: row, row, y: 200 + row * 56 }));
    const updates = advance(sceneWith({ enemies, fireIntervalSeconds: 0.1 }), 300);
    const rows = updates.flatMap(({ bullets, enemies: ships }) =>
      bullets.map((bullet) => ships.find((ship) => ship.y === bullet.y)?.row),
    );
    expect(new Set(rows)).toEqual(new Set([0, 1, 2]));
  });

  it('from a gunner is aimed at the player', () => {
    const gunner = enemyWith({ kind: 'gunner', x: 540, y: 100 });
    const player = { x: 140, y: 400 };
    const [bullet] = updateFormation(
      sceneWith({ formation: readyToFire, enemies: [gunner], player }),
    ).bullets;
    if (bullet === undefined) throw new Error('Expected a bullet');
    expect(Math.hypot(bullet.velocityXPxPerSecond, bullet.velocityYPxPerSecond)).toBeCloseTo(240);
    expect(bullet.velocityYPxPerSecond / bullet.velocityXPxPerSecond).toBeCloseTo(
      (player.y - bullet.y) / (player.x - bullet.x),
    );
  });
});

describe('divers', () => {
  it('leave the formation one at a time', () => {
    const enemies = [1, 2].map((id) => enemyWith({ id, kind: 'diver' }));
    const formation = formationWith(
      { kind: 'marching', direction: 1 },
      { diveCooldownSeconds: STEP_SECONDS },
    );
    const divingCounts = advance(sceneWith({ enemies, formation }), 5).map(
      (update) => update.enemies.filter((enemy) => enemy.isDiving).length,
    );
    expect(divingCounts).toEqual([1, 1, 1, 1, 1]);
  });

  it('fly left and close in on the player\'s height', () => {
    const diver = enemyWith({ kind: 'diver', isDiving: true, y: 180 });
    const last = firstShip(advance(sceneWith({ enemies: [diver] }), 60).at(-1));
    expect(last.x).toBeCloseTo(600 - DIVE.speedPxPerSecond);
    expect(last.y).toBeCloseTo(PLAYER_POSITION.y);
  });

  it('are removed without points when they leave on the left', () => {
    const run = {
      ...createRun(1),
      player: { ...createRun(1).player, y: 480 },
      enemies: [enemyWith({ id: 1, kind: 'diver', isDiving: true, x: -20, y: 100 }), enemyWith({ id: 2 })],
      phase: {
        kind: 'wave',
        waveIndex: 0,
        formation: formationWith({ kind: 'marching', direction: 1 }),
      },
    } as const;
    const { state, events } = step({ kind: 'playing', run }, inputWith());
    expect(state).toMatchObject({ kind: 'playing', run: { score: 0, enemies: [{ id: 2 }] } });
    expect(events).toEqual([]);
  });
});

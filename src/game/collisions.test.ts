import { describe, expect, it } from 'vitest';
import { hitEnemies, isPlayerHit, overlaps } from './collisions';
import { PLAYER, WEAPON_ORDER, WEAPONS } from './config';
import { createPlayer } from './player';
import { createRun } from './step';
import { bulletAt, enemyWith, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Act, Beam, Enemy, Run, Shot } from './types';

const shotAt = (x: number, y: number): Shot => shotWith({ x, y });
const beamAt = (x: number, y: number): Beam => ({ kind: 'beam', volleyId: 0, x, y, hitEnemyIds: [] });

describe('overlaps', () => {
  it('ignores boxes that only share an edge', () => {
    const size = { widthPx: 10, heightPx: 10 };
    expect(overlaps({ x: 0, y: 0 }, size, { x: 9, y: 0 }, size)).toBe(true);
    expect(overlaps({ x: 0, y: 0 }, size, { x: 10, y: 0 }, size)).toBe(false);
    expect(overlaps({ x: 0, y: 0 }, size, { x: 0, y: 10 }, size)).toBe(false);
  });
});

describe('shots', () => {
  it('destroy a drone for its points and are used up', () => {
    const result = hitEnemies([enemyWith()], [shotAt(600, 288)]);
    expect(result).toMatchObject({ enemies: [], projectiles: [], points: 100 });
    expect(result.events).toEqual([{ kind: 'explosion', x: 600, y: 288, sizePx: 36 }]);
  });

  it('hurt a gunner without destroying it', () => {
    const result = hitEnemies([enemyWith({ kind: 'gunner' })], [shotAt(600, 288)]);
    expect(result.enemies).toMatchObject([{ health: 1 }]);
    expect(result.points).toBe(0);
    expect(result.events).toMatchObject([{ kind: 'hit' }]);
  });

  it('hit only the leftmost of two overlapping enemies', () => {
    const enemies = [enemyWith({ id: 1, x: 610 }), enemyWith({ id: 2, x: 595 })];
    expect(hitEnemies(enemies, [shotAt(600, 288)]).enemies).toMatchObject([{ id: 1 }]);
  });

  it('fly past an enemy in another row', () => {
    const result = hitEnemies([enemyWith()], [shotAt(600, 340)]);
    expect(result.enemies).toHaveLength(1);
    expect(result.projectiles).toHaveLength(1);
  });
});

describe('a report of the hits', () => {
  it('lists the enemies destroyed and the volleys that hit, but not the ones that missed', () => {
    const enemies = [
      enemyWith({ id: 1, x: 400 }),
      enemyWith({ id: 2, x: 600, kind: 'gunner' }),
      enemyWith({ id: 3, x: 800 }),
    ];
    const result = hitEnemies(enemies, [
      shotWith({ volleyId: 5, x: 400 }),
      shotWith({ volleyId: 6, x: 600 }),
      shotWith({ volleyId: 7, x: 700 }),
      { ...beamAt(800, 288), volleyId: 8 },
    ]);
    expect(result.destroyed.map((enemy) => enemy.id)).toEqual([1, 3]);
    expect(result.hitVolleyIds).toEqual([5, 6, 8]);
  });

  it('counts enemies destroyed by splash', () => {
    const enemies = [enemyWith({ id: 1 }), enemyWith({ id: 2, y: 344 })];
    const { destroyed } = hitEnemies(enemies, [shotWith({ weapon: 'burst' })]);
    expect(destroyed.map((enemy) => enemy.id)).toEqual([1, 2]);
  });
});

describe('rail gun', () => {
  it('goes through every enemy in its path and hits each once', () => {
    const enemies = [
      enemyWith({ id: 1, x: 400 }),
      enemyWith({ id: 2, x: 464, health: 20 }),
      enemyWith({ id: 3, x: 700, kind: 'gunner' }),
    ];
    const { state } = playSteps(
      { ...createRun(1), enemies, projectiles: [shotWith({ weapon: 'rail', x: 250 })] },
      inputWith(),
      30,
    );
    expect(runOf(state).enemies).toMatchObject([{ id: 2, health: 13 }]);
  });
});

describe('burst', () => {
  const shell = shotWith({ weapon: 'burst', x: 600, y: 288 });

  it('does 4 to the enemy it hits and 1 to the others within 72 px', () => {
    const enemies = [
      enemyWith({ id: 1, x: 600, health: 10 }),
      enemyWith({ id: 2, x: 672, health: 10 }),
      enemyWith({ id: 3, x: 673, health: 10 }),
      enemyWith({ id: 4, x: 600, y: 344, health: 10 }),
      enemyWith({ id: 5, x: 660, y: 344, health: 10 }),
    ];
    const result = hitEnemies(enemies, [shell]);
    expect(result.enemies.map((enemy) => enemy.health)).toEqual([6, 9, 10, 9, 10]);
    expect(result.projectiles).toEqual([]);
    expect(result.events).toContainEqual({ kind: 'shellBurst', x: 600, y: 288, radiusPx: 72 });
  });

  it('scores the enemies that its splash destroys', () => {
    const enemies = [enemyWith({ id: 1 }), enemyWith({ id: 2, y: 344 })];
    expect(hitEnemies(enemies, [shell])).toMatchObject({ enemies: [], points: 200 });
  });
});

describe('beam', () => {
  it('pierces every enemy in its path', () => {
    const enemies = [
      enemyWith({ id: 1, x: 500 }),
      enemyWith({ id: 2, x: 564, kind: 'gunner' }),
      enemyWith({ id: 3, x: 628 }),
      enemyWith({ id: 4, x: 564, y: 344 }),
    ];
    const { state } = playSteps(
      { ...createRun(1), enemies, projectiles: [beamAt(300, 288)] },
      inputWith(),
      30,
    );
    expect(runOf(state).enemies.map((enemy) => enemy.id)).toEqual([4]);
    expect(runOf(state).score).toBe(400);
  });

  it('hits each enemy once, however long it overlaps', () => {
    const tough = enemyWith({ health: 20 });
    const { state, events } = playSteps(
      { ...createRun(1), enemies: [tough], projectiles: [beamAt(450, 288)] },
      inputWith(),
      30,
    );
    expect(runOf(state).enemies).toMatchObject([{ health: 12 }]);
    expect(events.filter((event) => event.kind === 'hit')).toHaveLength(1);
  });
});

describe('a bulwark', () => {
  const SHUT: Act = { step: 'waiting', seconds: 1 };
  const OPEN: Act = { step: 'attacking', seconds: 1 };
  const bulwarkWith = (act: Act, changes: Partial<Enemy> = {}): Enemy =>
    enemyWith({ id: 1, kind: 'bulwark', health: 10, act, ...changes });
  const blocked = { kind: 'shotBlocked', x: 578, y: 280 };

  it.each(WEAPON_ORDER)('takes no damage from %s while it is shut', (weapon) => {
    const result = hitEnemies([bulwarkWith(SHUT)], [shotWith({ weapon, y: 280, volleyId: 5 })]);
    expect(result).toMatchObject({ enemies: [{ health: 10 }], destroyed: [], hitVolleyIds: [] });
    expect(result.events).toContainEqual(blocked);
    expect(result.projectiles).toHaveLength(WEAPONS[weapon].isPiercing ? 1 : 0);
  });

  it.each(WEAPON_ORDER)('takes the full damage of %s while it is open', (weapon) => {
    const result = hitEnemies([bulwarkWith(OPEN)], [shotWith({ weapon, y: 280, volleyId: 5 })]);
    expect(result.enemies).toMatchObject([{ health: 10 - WEAPONS[weapon].damage }]);
    expect(result.hitVolleyIds).toEqual([5]);
    expect(result.events).not.toContainEqual(blocked);
  });

  it.each([
    ['shut', SHUT, 10],
    ['open', OPEN, 2],
  ] as const)('that is %s lets a beam fly on to what is behind', (_, act, health) => {
    const behind = enemyWith({ id: 2, x: 640 });
    const result = hitEnemies([bulwarkWith(act), behind], [{ ...beamAt(600, 280), volleyId: 5 }]);
    expect(result.enemies).toMatchObject([{ id: 1, health }]);
    expect(result.destroyed).toMatchObject([{ id: 2 }]);
    expect(result.projectiles).toMatchObject([{ kind: 'beam', hitEnemyIds: [1, 2] }]);
    expect(result.hitVolleyIds).toContain(5);
  });

  it('is judged only once by a piercing shot, even if it opens while the shot goes through', () => {
    const rail = shotWith({ weapon: 'rail', y: 280 });
    const { projectiles } = hitEnemies([bulwarkWith(SHUT)], [rail]);
    const later = hitEnemies([bulwarkWith(OPEN)], projectiles);
    expect(later).toMatchObject({ enemies: [{ health: 10 }], events: [] });
  });

  it('that is shut stops a shell, whose splash still reaches unguarded neighbours', () => {
    const neighbour = enemyWith({ id: 2, y: 344 });
    const guarded = bulwarkWith(SHUT, { id: 3, y: 232 });
    const shell = shotWith({ weapon: 'burst', y: 280, volleyId: 5 });
    const result = hitEnemies([bulwarkWith(SHUT), neighbour, guarded], [shell]);
    expect(result.enemies).toMatchObject([{ id: 1, health: 10 }, { id: 3, health: 10 }]);
    expect(result.destroyed).toMatchObject([{ id: 2 }]);
    // The splash did damage, so the shell counts as a hit after all.
    expect(result.hitVolleyIds).toEqual([5]);
    expect(result.events.filter(({ kind }) => kind === 'shotBlocked')).toHaveLength(1);
  });

  it('costs a life to touch, open or shut', () => {
    const player = createPlayer();
    for (const act of [SHUT, OPEN]) {
      const touching = bulwarkWith(act, { x: player.x, y: player.y });
      expect(isPlayerHit(player, [touching], [])).toBe(true);
    }
  });
});

describe('player hits', () => {
  const player = createPlayer();

  it('come from bullets and enemies, but not from the player\'s own shots', () => {
    expect(isPlayerHit(player, [], [bulletAt(player.x, player.y)])).toBe(true);
    expect(isPlayerHit(player, [enemyWith({ x: player.x, y: player.y })], [])).toBe(true);
    expect(isPlayerHit(player, [], [shotAt(player.x, player.y)])).toBe(false);
  });

  it('use the small hitbox, not the whole drawing', () => {
    expect(isPlayerHit(player, [], [bulletAt(player.x, player.y - 14)])).toBe(false);
  });

  const hitRun: Run = {
    ...createRun(1),
    player: { ...createPlayer(), x: 400, y: 200, chargedSeconds: 0.5 },
    projectiles: [bulletAt(400, 200), bulletAt(700, 400), shotAt(500, 100)],
  };

  it('cost one life, reset the ship and clear enemy bullets', () => {
    const { state, events } = playSteps(hitRun, inputWith(), 1);
    const run = runOf(state);
    expect(run.lives).toBe(2);
    expect(run.player).toEqual(createPlayer(PLAYER.invulnerableSeconds));
    expect(run.projectiles.map((projectile) => projectile.kind)).toEqual(['shot']);
    expect(events).toEqual([{ kind: 'playerLost', x: 400, y: 200 }]);
  });

  it('are ignored for 2 s after losing a life', () => {
    const run = runOf(playSteps(hitRun, inputWith(), 1).state);
    const underFire: Run = {
      ...run,
      projectiles: [bulletAt(PLAYER.startXPx, PLAYER.startYPx)],
    };
    expect(runOf(playSteps(underFire, inputWith(), 119).state).lives).toBe(2);
    expect(runOf(playSteps(underFire, inputWith(), 120).state).lives).toBe(1);
  });
});

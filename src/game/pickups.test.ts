import { describe, expect, it } from 'vitest';
import { createArsenal } from './arsenal';
import { FIELD, PLAYER, SHIELD, WEAPON_ORDER } from './config';
import { waveAt } from './levels';
import { createPerformance } from './performance';
import { collectPickups, dropChance, movePickups, rollForPickup, rollForShield } from './pickups';
import { createPlayer } from './player';
import { createRun } from './step';
import { bulletAt, enemyWith, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Performance, Pickup, Run, WeaponKind, WeaponPickup } from './types';
import { createWave } from './waves';

const performanceOf = (hitRate: number, killSpeed: number): Performance => ({
  ...createPerformance(),
  hitRate,
  killSpeed,
});
const best = performanceOf(1, 1);
const pickupAt = (x: number, y: number, weapon: WeaponKind = 'arc'): WeaponPickup => ({
  kind: 'weapon',
  x,
  y,
  weapon,
});
const weaponsIn = (pickups: readonly Pickup[]): readonly WeaponPickup[] =>
  pickups.filter((pickup) => pickup.kind === 'weapon');

describe('drop chance', () => {
  it('is 0 at a hit rate of 35% or below, and for slow kills', () => {
    expect(dropChance(performanceOf(0.35, 1))).toBe(0);
    expect(dropChance(performanceOf(0.1, 1))).toBe(0);
    expect(dropChance(performanceOf(1, 0))).toBe(0);
  });

  it('peaks at 8%, from a hit rate of 85%', () => {
    expect(dropChance(performanceOf(0.85, 1))).toBeCloseTo(0.08);
    expect(dropChance(best)).toBeCloseTo(0.08);
  });

  it('needs both accuracy and speed', () => {
    expect(dropChance(performanceOf(0.6, 0.5))).toBeCloseTo(0.02);
  });

  it('never falls when either score improves', () => {
    const scores = Array.from({ length: 21 }, (_, i) => i / 20);
    for (const fixed of scores) {
      const byAccuracy = scores.map((score) => dropChance(performanceOf(score, fixed)));
      const bySpeed = scores.map((score) => dropChance(performanceOf(fixed, score)));
      expect(byAccuracy).toEqual([...byAccuracy].sort((a, b) => a - b));
      expect(bySpeed).toEqual([...bySpeed].sort((a, b) => a - b));
    }
  });
});

describe('a roll', () => {
  const destroyed = [enemyWith({ x: 500, y: 200 })];
  const roll = (seed: number, owned: readonly WeaponKind[] = ['pulse']) =>
    rollForPickup({ pickups: [], seed, owned, destroyed, performance: best });
  const seeds = Array.from({ length: 4000 }, (_, i) => i * 7919);

  it('drops as often as the chance says, where the enemy was, and evenly between missing weapons', () => {
    const drops = seeds.flatMap((seed) => weaponsIn(roll(seed, ['pulse', 'rail']).pickups));
    expect(drops.length / seeds.length).toBeGreaterThan(0.065);
    expect(drops.length / seeds.length).toBeLessThan(0.095);
    expect(drops.every(({ x, y }) => x === 500 && y === 200)).toBe(true);
    for (const weapon of ['trident', 'seeker', 'burst', 'arc']) {
      const share = drops.filter((drop) => drop.weapon === weapon).length / drops.length;
      expect(share).toBeGreaterThan(0.17);
      expect(share).toBeLessThan(0.33);
    }
  });

  it('never drops a weapon the player holds', () => {
    const drops = seeds.flatMap((seed) =>
      weaponsIn(roll(seed, ['pulse', 'trident', 'rail', 'seeker']).pickups),
    );
    expect(new Set(drops.map((drop) => drop.weapon))).toEqual(new Set(['burst', 'arc']));
  });

  it('moves the seed on even when nothing drops', () => {
    const empty = seeds.map((seed) => ({ seed, result: roll(seed) })).find(({ result }) => result.pickups.length === 0);
    expect(empty?.result.seed).not.toBe(empty?.seed);
  });

  it('is skipped when a weapon is on the field or every weapon is held', () => {
    const pickups = [pickupAt(300, 300)];
    for (const seed of seeds.slice(0, 200)) {
      expect(rollForPickup({ pickups, seed, owned: ['pulse'], destroyed, performance: best })).toEqual({ pickups, seed });
      expect(roll(seed, WEAPON_ORDER)).toEqual({ pickups: [], seed });
    }
  });

  it('goes ahead beside a shield, and leaves the shield on the field', () => {
    const shield: Pickup = { kind: 'shield', x: 300, y: 300 };
    for (const seed of seeds.slice(0, 200)) {
      const alone = roll(seed);
      expect(
        rollForPickup({ pickups: [shield], seed, owned: ['pulse'], destroyed, performance: best }),
      ).toEqual({ pickups: [shield, ...alone.pickups], seed: alone.seed });
    }
  });

  it('leaves at most one weapon, however many enemies are destroyed at once', () => {
    const crowd = Array.from({ length: 200 }, (_, id) => enemyWith({ id }));
    const { pickups } = rollForPickup({ pickups: [], seed: 1, owned: ['pulse'], destroyed: crowd, performance: best });
    expect(pickups).toHaveLength(1);
  });
});

describe('a shield roll', () => {
  const destroyed = [enemyWith({ x: 500, y: 200 })];
  const seeds = Array.from({ length: 10_000 }, (_, i) => i * 7919);
  const roll = (seed: number, pickups: readonly Pickup[] = [], isShielded = false) =>
    rollForShield({ pickups, seed, destroyed, isShielded });

  it('drops one for 4% of destroyed enemies, where the enemy was', () => {
    const drops = seeds.flatMap((seed) => roll(seed).pickups);
    expect(drops.length / seeds.length).toBeGreaterThan(0.034);
    expect(drops.length / seeds.length).toBeLessThan(0.046);
    expect(new Set(drops.map((drop) => JSON.stringify(drop)))).toEqual(
      new Set([JSON.stringify({ kind: 'shield', x: 500, y: 200 })]),
    );
  });

  it('gives every destroyed enemy its own chance, but leaves at most one shield', () => {
    const crowd = Array.from({ length: 200 }, (_, id) => enemyWith({ id }));
    const { pickups } = rollForShield({ pickups: [], seed: 1, destroyed: crowd, isShielded: false });
    expect(pickups).toHaveLength(1);
  });

  it('goes ahead beside a weapon, and leaves the weapon on the field', () => {
    const weapon = pickupAt(300, 300);
    for (const seed of seeds.slice(0, 200)) {
      const alone = roll(seed);
      expect(roll(seed, [weapon])).toEqual({
        pickups: [weapon, ...alone.pickups],
        seed: alone.seed,
      });
    }
  });

  it('is skipped while a shield is active or on the field', () => {
    const shield: Pickup = { kind: 'shield', x: 300, y: 300 };
    for (const seed of seeds.slice(0, 200)) {
      expect(roll(seed, [], true)).toEqual({ pickups: [], seed });
      expect(roll(seed, [shield])).toEqual({ pickups: [shield], seed });
    }
  });
});

describe('movement', () => {
  it('drifts left at 110 px/s, and off the left edge if nobody catches it', () => {
    let pickups: Pickup[] = [pickupAt(500, 200)];
    for (let i = 0; i < 60; i++) pickups = movePickups(pickups);
    expect(pickups[0]?.x).toBeCloseTo(390);
    for (let i = 0; i < 240; i++) pickups = movePickups(pickups);
    expect(pickups).toEqual([]);
  });
});

describe('collecting', () => {
  const player = createPlayer();

  it('takes any touch of the drawn ship, and leaves the selected weapon alone', () => {
    // The pickup reaches the ship's drawing but not its hitbox.
    const pickup = pickupAt(player.x, player.y + 33);
    expect(collectPickups({ pickups: [pickup], player, arsenal: createArsenal() })).toEqual({
      pickups: [],
      player,
      arsenal: { owned: ['pulse', 'arc'], selected: 'pulse' },
      events: [{ kind: 'weaponCollected', x: pickup.x, y: pickup.y, weapon: 'arc' }],
    });
  });

  it('needs a touch', () => {
    const pickups = [pickupAt(player.x, player.y + 34)];
    const arsenal = createArsenal();
    expect(collectPickups({ pickups, player, arsenal })).toEqual({ pickups, player, arsenal, events: [] });
  });
});

describe('in a run', () => {
  /** A skilled player's run with one enemy about to be destroyed. */
  function aboutToKill(seed: number): Run {
    const { formation } = createWave(waveAt(0, 0));
    return {
      ...createRun(seed),
      performance: best,
      enemies: [enemyWith({ id: 1 }), enemyWith({ id: 2, y: 400 })],
      projectiles: [shotWith()],
      phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
    };
  }
  const dropFor = (seed: number): readonly WeaponPickup[] =>
    weaponsIn(runOf(playSteps(aboutToKill(seed), inputWith(), 1).state).pickups);

  it('drops the same weapon for the same seed, and not always the same one', () => {
    const seeds = Array.from({ length: 400 }, (_, i) => i);
    const drops = seeds.map(dropFor);
    expect(seeds.map(dropFor)).toEqual(drops);
    expect(new Set(drops.flat().map((drop) => drop.weapon)).size).toBe(5);
  });

  /** The drops of a player who has not hit much yet, over many seeds. */
  function poorPlayerDrops(changes: Partial<Run> = {}): readonly Pickup[] {
    return Array.from({ length: 400 }, (_, i) => i).flatMap((seed) => {
      const run = { ...aboutToKill(seed), performance: createPerformance(), ...changes };
      return runOf(playSteps(run, inputWith(), 1).state).pickups;
    });
  }

  it('drops no weapon for a player who has not hit much yet', () => {
    expect(weaponsIn(poorPlayerDrops())).toEqual([]);
  });

  it('drops shields for a player who has not hit much yet, and the same ones for the same seeds', () => {
    const drops = poorPlayerDrops();
    expect(drops.some(({ kind }) => kind === 'shield')).toBe(true);
    expect(poorPlayerDrops()).toEqual(drops);
  });

  it('drops no shield while one is active', () => {
    const player = { ...createPlayer(), shieldSeconds: SHIELD.activeSeconds };
    expect(poorPlayerDrops({ player })).toEqual([]);
  });

  it('drops no shield on the step that collects one', () => {
    const { x, y } = createPlayer();
    expect(poorPlayerDrops({ pickups: [{ kind: 'shield', x, y }] })).toEqual([]);
  });

  it('is caught between waves too, and reports it', () => {
    const run: Run = { ...createRun(1), pickups: [pickupAt(PLAYER.startXPx + 60, PLAYER.startYPx)] };
    const { state, events } = playSteps(run, inputWith(), 30);
    expect(runOf(state)).toMatchObject({
      pickups: [],
      arsenal: { owned: ['pulse', 'arc'], selected: 'pulse' },
    });
    expect(events).toMatchObject([{ kind: 'weaponCollected', weapon: 'arc' }]);
  });

  it('stays on the field when a life is lost', () => {
    const run = createRun(1);
    const hit: Run = {
      ...run,
      pickups: [pickupAt(FIELD.widthPx / 2, 100)],
      projectiles: [bulletAt(run.player.x, run.player.y)],
    };
    expect(runOf(playSteps(hit, inputWith(), 1).state)).toMatchObject({
      lives: 2,
      pickups: [{ weapon: 'arc' }],
    });
  });
});

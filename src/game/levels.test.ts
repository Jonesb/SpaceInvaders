import { describe, expect, it } from 'vitest';
import { BOSS_POINTS, BOSSES, ENEMIES, FIELD, FORMATION } from './config';
import { enemyCountAt, levelAt, LEVELS, waveAt } from './levels';
import { createWave } from './waves';
import type { Wave } from './waves';

const waves = LEVELS.flatMap((level, levelIndex) =>
  level.waves.map((wave, waveIndex) => ({
    name: `level ${levelIndex + 1}, wave ${waveIndex + 1}`,
    wave,
  })),
);
const [openingWave, ...laterWaves] = waves;

function shipCount(wave: Wave): number {
  const { enemies, waiting } = createWave(wave);
  return [...enemies, ...waiting].filter(({ kind }) => kind !== 'turret').length;
}

describe('the enemies', () => {
  // The figures of the design, written out so that tuning one by accident is noticed.
  it.each([
    ['mite', 1, 50, 20, 16],
    ['brood', 3, 200, 44, 36],
    ['skipper', 1, 120, 36, 32],
    ['needle', 1, 180, 60, 14],
    ['bombardier', 3, 250, 46, 36],
    ['pinwheel', 4, 350, 40, 40],
    ['layer', 2, 250, 50, 32],
    ['phantom', 2, 250, 40, 44],
    ['bulwark', 3, 350, 44, 44],
    ['lobber', 3, 280, 44, 36],
    ['dodger', 1, 250, 38, 36],
    ['snare', 2, 300, 40, 36],
    ['sniper', 2, 300, 50, 28],
    ['mirror', 3, 400, 48, 42],
    ['warden', 3, 400, 46, 44],
    ['mender', 1, 300, 44, 34],
    ['mimic', 2, 350, 40, 38],
    ['nest', 14, 1200, 84, 76],
    ['chain', 1, 100, 30, 28],
    ['twin', 4, 300, 44, 32],
  ] as const)('give a %s %i health, %i points and a hit area of %i x %i px', (kind, health, points, widthPx, heightPx) => {
    expect(ENEMIES[kind]).toEqual({ health, points, size: { widthPx, heightPx } });
  });
});

describe('the bosses', () => {
  it.each([
    ['queen', 120],
    ['stinger', 140],
    ['ram', 120],
    ['reaper', 150],
    ['coil', 200],
  ] as const)('give a %s %i health and a core of 34 x 46 px', (kind, health) => {
    expect(BOSSES[kind]).toMatchObject({ health, core: { widthPx: 34, heightPx: 46 } });
  });

  it('end the levels in this order', () => {
    expect(LEVELS.map(({ boss }) => boss)).toEqual(['queen', 'stinger', 'ram', 'carrier', 'carrier']);
  });

  it('are worth 5,000 points each', () => {
    expect(BOSS_POINTS).toBe(5000);
  });
});

describe('the levels', () => {
  it('are five, with four waves each', () => {
    expect(LEVELS.map((level) => level.waves.length)).toEqual([4, 4, 4, 4, 4]);
  });

  it('all differ in place, march speed, carrier attack and waves', () => {
    const count = LEVELS.length;
    expect(new Set(LEVELS.map(({ place }) => place)).size).toBe(count);
    expect(new Set(LEVELS.map(({ marchSpeedScale }) => marchSpeedScale)).size).toBe(count);
    expect(new Set(LEVELS.map(({ bossAttack }) => String(bossAttack.fanAnglesDegrees))).size).toBe(count);
    expect(new Set(waves.map(({ wave }) => JSON.stringify(wave))).size).toBe(waves.length);
  });

  it('are looked up by index, and only the ones that exist', () => {
    expect(levelAt(1)).toBe(LEVELS[1]);
    expect(waveAt(1, 2)).toBe(LEVELS[1]?.waves[2]);
    expect(() => levelAt(5)).toThrow('There is no level 5');
    expect(() => waveAt(1, 4)).toThrow('There is no wave 4 in level 1');
  });

  it.each([
    ['mite', 1],
    ['skipper', 1],
    ['needle', 1],
    ['bombardier', 1],
    ['brood', 2],
    ['pinwheel', 2],
    ['layer', 2],
    ['phantom', 2],
    ['bulwark', 3],
    ['lobber', 3],
    ['dodger', 3],
    ['snare', 3],
    ['sniper', 4],
    ['mirror', 4],
    ['warden', 4],
    ['mender', 4],
    ['mimic', 5],
    ['nest', 5],
    ['chain', 5],
    ['twin', 5],
  ] as const)('first show a %s in level %i', (kind, levelNumber) => {
    const isInLevel = LEVELS.map((level) =>
      level.waves.some((wave) => {
        const { enemies, waiting } = createWave(wave);
        return [...enemies, ...waiting].some((enemy) => enemy.kind === kind);
      }),
    );
    expect(isInLevel.indexOf(true) + 1).toBe(levelNumber);
  });

  it('have the planned number of ships in the waves of levels 3 to 5', () => {
    expect(LEVELS.slice(2).map((level) => level.waves.map(shipCount))).toEqual([
      [10, 17, 13, 20],
      [19, 17, 16, 20],
      [15, 23, 11, 22],
    ]);
  });

  it('count formation ships, flying ships, ships on their own and turrets as enemies', () => {
    const [ships, turrets] = [20 + 22 + 15 + 16, 5];
    expect(enemyCountAt(0)).toBe(ships + turrets);
  });
});

describe.each(LEVELS.map((level, i) => ({ number: i + 1, level })))('level $number', ({ level }) => {
  it('has a different number of ships in every wave', () => {
    expect(new Set(level.waves.map(shipCount)).size).toBe(level.waves.length);
  });

  it('has flying groups and turrets', () => {
    expect(level.waves.some(({ flights }) => flights.length > 0)).toBe(true);
    expect(level.waves.some(({ turretDelaysSeconds }) => turretDelaysSeconds.length > 0)).toBe(true);
  });
});

describe('flying groups', () => {
  const groups = waves.flatMap(({ wave }) => wave.flights);

  it('use all four paths between them', () => {
    expect(new Set(groups.map(({ path }) => path))).toEqual(
      new Set(['ribbon', 'loop', 'hook', 'crescent']),
    );
  });

  it('never fly the hook upside down, because that would start in the ground', () => {
    expect(groups.filter(({ path, isMirrored }) => path === 'hook' && isMirrored)).toEqual([]);
  });
});

it('the game opens with a plain block of drones', () => {
  expect(openingWave?.wave).toMatchObject({
    rows: Array(5).fill(Array(4).fill('drone')),
    flights: [],
    turretDelaysSeconds: [],
  });
});

it.each(laterWaves)('$name has gaps or flying groups', ({ wave }) => {
  expect(wave.flights.length > 0 || wave.rows.flat().includes('gap')).toBe(true);
});

describe.each(waves)('$name', ({ wave }) => {
  const { enemies, waiting } = createWave(wave);

  it('has rows of one length, which is 4 or 5', () => {
    const lengths = new Set(wave.rows.map((row) => row.length));
    expect(lengths.size).toBeLessThanOrEqual(1);
    for (const length of lengths) expect([4, 5]).toContain(length);
  });

  it('gives every enemy an id of its own', () => {
    const ids = [...enemies, ...waiting].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('places its formation inside the play area', () => {
    for (const { x, y } of enemies) {
      expect(x - (FORMATION.spawnXPx - FORMATION.arrivalXPx)).toBeLessThan(FIELD.widthPx - 32);
      expect(y).toBeGreaterThan(FIELD.playTopPx + FORMATION.edgeMarginPx);
      expect(y).toBeLessThan(FIELD.playBottomPx - FORMATION.groundMarginPx);
    }
  });
});

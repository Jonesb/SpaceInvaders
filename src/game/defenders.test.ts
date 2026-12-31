import { describe, expect, it } from 'vitest';
import { hitEnemies } from './collisions';
import { BULWARK, WEAPON_ORDER } from './config';
import { defenceOf, openness } from './defenders';
import { updateFormation } from './formation';
import { createRun } from './step';
import { enemyWith, follow, inputWith, playSteps, runOf, shotWith, turretWith } from './testHelpers';
import type { Act, Beam, Enemy, GameEvent, Run } from './types';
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
    expect(openness({ step: 'waiting', seconds: 0 }, BULWARK)).toBe(0);
    expect(openness({ step: 'attacking', seconds: 0 }, BULWARK)).toBe(0);
    expect(openness({ step: 'attacking', seconds: 0.125 }, BULWARK)).toBeCloseTo(0.5);
    expect(openness({ step: 'attacking', seconds: 0.25 }, BULWARK)).toBe(1);
    expect(openness({ step: 'attacking', seconds: 1.7 }, BULWARK)).toBe(1);
    expect(openness({ step: 'resting', seconds: 0 }, BULWARK)).toBe(1);
    expect(openness({ step: 'resting', seconds: 0.1 }, BULWARK)).toBeCloseTo(0.5);
    expect(openness({ step: 'resting', seconds: 0.2 }, BULWARK)).toBe(0);
  });

  it('blocks shots until it is more than half open, and no other kind of ship blocks any', () => {
    const defenceAt = (step: Act['step'], seconds: number): string =>
      defenceOf(bulwarkWith({ step, seconds }), []);
    expect(defenceAt('waiting', 1)).toBe('blocks');
    expect(defenceAt('attacking', 0.12)).toBe('blocks');
    expect(defenceAt('attacking', 0.13)).toBe('open');
    expect(defenceAt('resting', 0.09)).toBe('open');
    expect(defenceAt('resting', 0.11)).toBe('blocks');
    expect(defenceOf(enemyWith({ kind: 'gunner' }), [])).toBe('open');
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

describe('a mirror', () => {
  const SHUT: Act = { step: 'waiting', seconds: 1 };
  const OPEN: Act = { step: 'attacking', seconds: 1 };

  function mirrorWith(act: Act, changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({ kind: 'mirror', x: 700, y: 200, act, ...changes });
  }

  it('stays shut for 2.8 s, opens for 1.5 s, and never fires', () => {
    const { path, shots, hazards } = follow(mirrorWith(START), 156 + 90 + 12 + 60);
    const steps = path.map(({ act }) => act.step);
    expect(steps.indexOf('attacking')).toBe(156 - 1);
    expect(steps.indexOf('resting')).toBe(156 + 90 - 1);
    expect(steps.indexOf('waiting', 156 + 90)).toBe(156 + 90 + 12 - 1);
    expect([...shots, ...hazards]).toEqual([]);
  });

  it('returns shots until its shell is more than half open', () => {
    const defenceAt = (step: Act['step'], seconds: number): string =>
      defenceOf(mirrorWith({ step, seconds }), []);
    expect(defenceAt('waiting', 1)).toBe('returns');
    expect(defenceAt('attacking', 0.09)).toBe('returns');
    expect(defenceAt('attacking', 0.11)).toBe('open');
    expect(defenceAt('resting', 0.09)).toBe('open');
    expect(defenceAt('resting', 0.11)).toBe('returns');
  });

  it.each(WEAPON_ORDER)('sends back one bullet for each shot of a %s, and takes no damage', (weapon) => {
    const mirror = mirrorWith(SHUT);
    const shot = shotWith({ weapon, x: 690, y: 210 });
    const result = hitEnemies([mirror], [shot]);
    expect(result).toMatchObject({ enemies: [mirror], hitVolleyIds: [], points: 0 });
    expect(result.events[0]).toEqual({ kind: 'shotBlocked', x: 676, y: 210 });
    const bullets = result.projectiles.filter(({ kind }) => kind === 'bullet');
    expect(bullets).toEqual([
      {
        kind: 'bullet',
        x: 674,
        y: 210,
        velocityXPxPerSecond: expect.closeTo(-260 * Math.cos(0.08)) as number,
        velocityYPxPerSecond: expect.closeTo(260 * Math.sin(0.08)) as number,
      },
    ]);
    // Only a rail shot goes on, and it isn't sent back again while it passes through.
    const flownOn = result.projectiles.filter(({ kind }) => kind === 'shot');
    expect(flownOn).toHaveLength(weapon === 'rail' ? 1 : 0);
    expect(hitEnemies([mirror], flownOn).projectiles).toEqual(flownOn);
  });

  it('sends back one bullet for a beam, which flies on to what is behind', () => {
    const behind = enemyWith({ id: 1, kind: 'gunner', x: 740, y: 200 });
    const beam: Beam = { kind: 'beam', volleyId: 0, x: 700, y: 200, hitEnemyIds: [] };
    const result = hitEnemies([mirrorWith(SHUT), behind], [beam]);
    expect(result).toMatchObject({ enemies: [{ kind: 'mirror', health: 3 }], destroyed: [behind] });
    expect(result.projectiles).toMatchObject([
      { kind: 'beam', hitEnemyIds: [0, 1] },
      { kind: 'bullet', y: 200 },
    ]);
  });

  it('is not hurt by the splash of a shell while it is shut, and does not return it', () => {
    const drone = enemyWith({ id: 1, x: 690, y: 160 });
    const result = hitEnemies([mirrorWith(SHUT), drone], [shotWith({ weapon: 'burst', x: 690, y: 150 })]);
    expect(result).toMatchObject({ enemies: [{ kind: 'mirror', health: 3 }], projectiles: [] });
  });

  it('is beaten by three hits while it is open', () => {
    const shots = [0, 1, 2].map((i) => shotWith({ volleyId: i, x: 690, y: 200 }));
    const result = hitEnemies([mirrorWith(OPEN)], shots);
    expect(result).toMatchObject({ enemies: [], projectiles: [], points: 400 });
  });

  it('returns shots even behind the shield of a warden', () => {
    const warden = enemyWith({ id: 9, kind: 'warden' });
    const mirror = mirrorWith(SHUT, { wardenId: 9 });
    expect(defenceOf(mirror, [mirror, warden])).toBe('returns');
    expect(defenceOf({ ...mirror, act: OPEN }, [mirror, warden])).toBe('blocks');
  });

  it('can hit the player with what it returns', () => {
    const { player } = createRun(1);
    const start = waveWith([mirrorWith(SHUT, { x: 400, y: player.y })], {
      projectiles: [shotWith({ x: 370, y: player.y })],
    });
    const { events } = playSteps(start, inputWith(), 75);
    expect(events.map(({ kind }) => kind)).toEqual(['shotBlocked', 'playerLost']);
  });
});

describe('a warden', () => {
  /** A row of ships that stand in the way of a warden, which are in its care. */
  const warden = enemyWith({ id: 9, kind: 'warden', x: 700, y: 288 });
  const escorts = [0, 1].map((i) => enemyWith({ id: i, x: 600 + i * 48, y: 288, wardenId: 9 }));

  it('is linked to its four nearest neighbours when the wave is created, and has no shield itself', () => {
    const { enemies, waiting } = createWave({
      rows: [
        ['gunner', 'drone', 'gap', 'drone', 'diver'],
        ['gap', 'gap', 'gap', 'warden', 'gap'],
        ['gunner', 'drone', 'gap', 'drone', 'diver'],
      ],
      flights: [{ path: 'hook', isMirrored: false, kinds: ['drone'], delaySeconds: 0 }],
      turretDelaysSeconds: [1],
      solos: [{ kind: 'needle', delaySeconds: 1, yPx: 200 }],
      fireIntervalSeconds: 1,
    });
    const linked = enemies.filter(({ wardenId }) => wardenId !== undefined);
    expect(linked.map(({ id, wardenId }) => [id, wardenId])).toEqual([[3, 8], [4, 8], [13, 8], [14, 8]]);
    expect(enemies.find(({ id }) => id === 8)).toMatchObject({ kind: 'warden' });
    for (const enemy of waiting) expect(enemy.wardenId).toBeUndefined();
  });

  it('keeps its ships from harm for as long as it is there', () => {
    const [first] = escorts;
    if (first === undefined) throw new Error('Expected an escort');
    const shots = [shotWith({ x: 590, y: 288 })];
    const blocked = hitEnemies([...escorts, warden], shots);
    expect(blocked.events).toEqual([{ kind: 'shotBlocked', x: first.x - 18, y: 288 }]);
    expect(blocked).toMatchObject({ enemies: [...escorts, warden], projectiles: [], hitVolleyIds: [] });
    expect(hitEnemies(escorts, shots).destroyed).toEqual([first]);
  });

  it('drops every shield when it is destroyed', () => {
    const shots = [0, 1, 2].map((i) => shotWith({ volleyId: i, x: 690, y: 288 }));
    const { enemies, destroyed } = hitEnemies([...escorts, warden], shots);
    expect(destroyed).toMatchObject([{ kind: 'warden' }]);
    expect(enemies).toHaveLength(2);
    expect(enemies.map((enemy) => defenceOf(enemy, enemies))).toEqual(['open', 'open']);
  });

  it('is reached by a rail shot through the ships that it shields', () => {
    const rail = shotWith({ weapon: 'rail', x: 500, y: 288 });
    const start = waveWith([...escorts, warden], { projectiles: [rail] });
    const { enemies, score } = runOf(playSteps(start, inputWith(), 10).state);
    expect(enemies).toMatchObject([{ id: 0, health: 1 }, { id: 1, health: 1 }]);
    expect(score).toBe(400);
  });

  it('marches with the formation, and does nothing else', () => {
    const { path, shots } = follow(warden, 300);
    expect(path.at(-1)).toEqual(warden);
    expect(shots).toEqual([]);
  });
});

describe('a mender', () => {
  function menderWith(changes: Partial<Enemy> = {}): Enemy {
    const { x = 785, y = 176 } = changes;
    return enemyWith({
      id: 7,
      kind: 'mender',
      x,
      y,
      course: {
        kind: 'holding',
        holdPoint: { x, y },
        stayedSeconds: 0,
        extra: { kind: 'repair', homeYPx: 200, targetId: undefined },
      },
      ...changes,
    });
  }

  const bystander = enemyWith({ id: 1, kind: 'gunner', x: 500, y: 100 });

  /** Runs the whole step for the enemies, with a formation that stands still. */
  function advance(
    start: readonly Enemy[],
    steps: number,
    startWaiting: readonly Enemy[] = [],
  ): { enemies: readonly Enemy[]; events: GameEvent[] } {
    const run = waveWith(start);
    if (run.phase.kind !== 'wave') throw new Error('Expected a wave');
    let { formation } = run.phase;
    let enemies = start;
    let waiting = startWaiting;
    const events: GameEvent[] = [];
    for (let i = 0; i < steps; i++) {
      const update = updateFormation({
        formation,
        enemies,
        waiting,
        player: { x: 140, y: 288 },
        shots: [],
        seed: 1,
        fireIntervalSeconds: 60,
        marchSpeedScale: 0,
      });
      ({ formation, enemies, waiting } = update);
      events.push(...update.events);
    }
    return { enemies, events };
  }

  const healthOf = (enemies: readonly Enemy[], id: number): number | undefined =>
    enemies.find((enemy) => enemy.id === id)?.health;

  it('gives a ship one hit a second, up to the full health of its kind', () => {
    const bulwark = bulwarkWith(START, { id: 2, health: 1 });
    const start = [bulwark, menderWith()];
    // It links in the first step.
    expect(healthOf(advance(start, 60).enemies, 2)).toBe(1);
    const { enemies, events } = advance(start, 61);
    expect(healthOf(enemies, 2)).toBe(2);
    expect(events).toEqual([{ kind: 'enemyMended', x: 700, y: 200 }]);
    expect(healthOf(advance(start, 121).enemies, 2)).toBe(3);
    const later = advance(start, 400);
    expect(healthOf(later.enemies, 2)).toBe(3);
    expect(later.events).toHaveLength(2);
  });

  it('gives no ship more than its full health, even when another mender works on it too', () => {
    const bulwark = bulwarkWith(START, { id: 2, health: 2 });
    const { enemies, events } = advance([bulwark, menderWith(), menderWith({ id: 8 })], 61);
    expect(events).toHaveLength(2);
    expect(healthOf(enemies, 2)).toBe(3);
  });

  it('flies at 150 px/s to the ship with the least health, and starts within 30 px of its place', () => {
    const start = [
      bulwarkWith(START, { id: 2, health: 2, x: 600, y: 100 }),
      bulwarkWith(START, { id: 3, health: 1, x: 600, y: 300 }),
      menderWith({ x: 685 + 180, y: 276 }),
    ];
    const at = (steps: number): Enemy | undefined => advance(start, steps).enemies.find(({ id }) => id === 7);
    expect(at(30)).toMatchObject({ x: expect.closeTo(790) as number, y: 276, act: { step: 'waiting' } });
    // It has 150 px to go until the link, which takes a second.
    expect(at(59)).toMatchObject({ act: { step: 'waiting' } });
    expect(at(62)).toMatchObject({ act: { step: 'attacking' }, course: { extra: { targetId: 3 } } });
  });

  it('never repairs a mender or a turret', () => {
    const start = [
      menderWith({ id: 8, health: 0.5 }),
      turretWith(60, { id: 9, health: 0.5 }),
      bystander,
      menderWith(),
    ];
    // Long enough to reach either of them and to work for a second.
    const { enemies, events } = advance(start, 400);
    expect([healthOf(enemies, 8), healthOf(enemies, 9)]).toEqual([0.5, 0.5]);
    expect(events).toEqual([]);
  });

  it('sways 60 px around its own height while nothing is damaged', () => {
    const { enemies } = advance([menderWith({ x: 1020, y: 200 }), bystander], 240);
    expect(enemies.find(({ id }) => id === 7)?.x).toBe(840);
    const heights = Array.from({ length: 200 }, (_, i) =>
      advance([menderWith({ x: 840, y: 200 }), bystander], 60 + i).enemies.find(({ id }) => id === 7),
    ).map((mender) => mender?.y ?? NaN);
    expect(Math.min(...heights)).toBeCloseTo(140, 0);
    expect(Math.max(...heights)).toBeCloseTo(260, 0);
  });

  it('leaves once no other ship is there or still to come, and after 24 s at the latest', () => {
    const courseAfter = (start: readonly Enemy[], steps: number, waiting?: readonly Enemy[]): string | undefined =>
      advance(start, steps, waiting).enemies.find(({ id }) => id === 7)?.course.kind;
    const late = enemyWith({ id: 5, kind: 'needle', x: 1020, act: { step: 'waiting', seconds: -1 } });
    expect(courseAfter([menderWith()], 1)).toBe('leaving');
    expect(courseAfter([menderWith(), menderWith({ id: 8 })], 1)).toBe('leaving');
    expect(courseAfter([menderWith()], 1, [late])).toBe('holding');
    expect(courseAfter([menderWith(), bystander], 24 * 60 - 1)).toBe('holding');
    expect(courseAfter([menderWith(), bystander], 24 * 60)).toBe('leaving');
  });

  it('is beaten by one hit, which stops the repair', () => {
    const shot = shotWith({ x: 775, y: 176 });
    const start = waveWith([bulwarkWith(START, { id: 2, health: 1 }), menderWith()], { projectiles: [shot] });
    const after = runOf(playSteps(start, inputWith(), 120).state);
    expect(after).toMatchObject({ score: 300, enemies: [{ id: 2, health: 1 }] });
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

import { describe, expect, it } from 'vitest';
import { BEAM, FIELD, PLAYER, WEAPON_ORDER } from './config';
import { createPlayer, isFullyCharged, updatePlayer } from './player';
import { inputWith } from './testHelpers';
import type { GameEvent, Input, Player, Projectile, WeaponKind } from './types';

const FULL_CHARGE_STEPS = 60;

function update(
  start: Player,
  input: Input,
  steps: number,
  weapon: WeaponKind = 'pulse',
): { player: Player; fired: Projectile[]; events: GameEvent[] } {
  let player = start;
  const fired: Projectile[] = [];
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    const result = updatePlayer(player, input, { weapon, volleyId: 7 });
    player = result.player;
    fired.push(...result.fired);
    events.push(...result.events);
  }
  return { player, fired, events };
}

describe('movement', () => {
  it('moves at 320 px/s', () => {
    const { player } = update(createPlayer(), inputWith({ moveX: 1 }), 60);
    expect(player.x - PLAYER.startXPx).toBeCloseTo(320);
    expect(player.y).toBe(PLAYER.startYPx);
  });

  it('moves no faster along a diagonal', () => {
    const { player } = update(createPlayer(), inputWith({ moveX: 1, moveY: -1 }), 30);
    const distancePx = Math.hypot(player.x - PLAYER.startXPx, player.y - PLAYER.startYPx);
    expect(distancePx).toBeCloseTo(160);
  });

  it('keeps the whole ship in the play area and ahead of the defence line', () => {
    const topLeft = update(createPlayer(), inputWith({ moveX: -1, moveY: -1 }), 600).player;
    expect(topLeft).toMatchObject({ x: FIELD.defenceLineXPx + 32, y: FIELD.playTopPx + 16 });

    const bottomRight = update(createPlayer(), inputWith({ moveX: 1, moveY: 1 }), 600).player;
    expect(bottomRight).toMatchObject({ x: FIELD.widthPx - 32, y: FIELD.playBottomPx - 16 });
  });
});

describe('rapid fire', () => {
  it('fires at once and then every 0.15 s while held', () => {
    expect(update(createPlayer(), inputWith({ fire: true }), 9).fired).toHaveLength(1);
    expect(update(createPlayer(), inputWith({ fire: true }), 10).fired).toHaveLength(2);
    expect(update(createPlayer(), inputWith({ fire: true }), 90).fired).toHaveLength(10);
  });

  it('stops while charge is held', () => {
    const { fired } = update(createPlayer(), inputWith({ fire: true, charge: true }), 90);
    expect(fired).toEqual([]);
  });
});

describe('weapons', () => {
  it.each([
    ['pulse', 9],
    ['trident', 12],
    ['rail', 54],
    ['seeker', 18],
    ['burst', 33],
    ['arc', 15],
  ] as const)('%s fires again after %i steps and no sooner', (weapon, intervalSteps) => {
    const shotsPerPull = update(createPlayer(), inputWith({ fire: true }), 1, weapon).fired.length;
    const { fired } = update(createPlayer(), inputWith({ fire: true }), intervalSteps, weapon);
    expect(fired).toHaveLength(shotsPerPull);
    const { fired: later } = update(createPlayer(), inputWith({ fire: true }), intervalSteps + 1, weapon);
    expect(later).toHaveLength(shotsPerPull * 2);
  });

  it('trident fires three darts at -12, 0 and 12 degrees as one volley', () => {
    const { fired } = update(createPlayer(), inputWith({ fire: true }), 1, 'trident');
    const angles = fired.map((dart) =>
      dart.kind === 'shot'
        ? (Math.atan2(dart.velocityYPxPerSecond, dart.velocityXPxPerSecond) * 180) / Math.PI
        : undefined,
    );
    expect(angles).toEqual([expect.closeTo(-12), 0, expect.closeTo(12)]);
    expect(fired).toMatchObject([{ volleyId: 7 }, { volleyId: 7 }, { volleyId: 7 }]);
  });

  it.each(WEAPON_ORDER)('%s is named in the event for its shot', (weapon) => {
    const { events } = update(createPlayer(), inputWith({ fire: true }), 1, weapon);
    expect(events).toMatchObject([{ kind: 'shotFired', weapon }]);
  });

  it.each(WEAPON_ORDER)('%s still charges and fires the beam', (weapon) => {
    const charged = update(createPlayer(), inputWith({ charge: true }), FULL_CHARGE_STEPS, weapon);
    const { fired } = update(charged.player, inputWith(), 1, weapon);
    expect(fired).toMatchObject([{ kind: 'beam', volleyId: 7 }]);
  });
});

describe('charged beam', () => {
  it('fires one beam when a full charge is released', () => {
    const charged = update(createPlayer(), inputWith({ charge: true }), FULL_CHARGE_STEPS);
    expect(charged.fired).toEqual([]);
    expect(isFullyCharged(charged.player)).toBe(true);

    const released = update(charged.player, inputWith(), 30);
    expect(released.fired.map((projectile) => projectile.kind)).toEqual(['beam']);
    expect(released.player.chargedSeconds).toBe(0);
  });

  it('fires nothing when released early, and starts the next charge from zero', () => {
    const early = update(createPlayer(), inputWith({ charge: true }), FULL_CHARGE_STEPS - 1);
    const released = update(early.player, inputWith(), 1);
    expect(released.fired).toEqual([]);

    const again = update(released.player, inputWith({ charge: true }), FULL_CHARGE_STEPS - 1);
    expect(isFullyCharged(again.player)).toBe(false);
  });

  it('holds a full charge for as long as the key is held', () => {
    const { player } = update(createPlayer(), inputWith({ charge: true }), 300);
    expect(player.chargedSeconds).toBe(BEAM.chargeSeconds);
  });

  it('announces a full charge once, at the nose of the ship, on the step that completes it', () => {
    const early = update(createPlayer(), inputWith({ charge: true }), FULL_CHARGE_STEPS - 1);
    expect(early.events).toEqual([]);

    const { events } = update(early.player, inputWith({ charge: true }), 300);
    const noseX = PLAYER.startXPx + PLAYER.drawing.widthPx / 2;
    expect(events).toEqual([{ kind: 'beamReady', x: noseX, y: PLAYER.startYPx }]);
  });

  it('announces the next full charge as well, but never one that is released early', () => {
    const charged = update(createPlayer(), inputWith({ charge: true }), FULL_CHARGE_STEPS);
    const released = update(charged.player, inputWith(), 1);
    const early = update(released.player, inputWith({ charge: true }), FULL_CHARGE_STEPS - 1);
    const dropped = update(early.player, inputWith(), 1);
    expect([...early.events, ...dropped.events]).toEqual([]);

    const again = update(dropped.player, inputWith({ charge: true }), FULL_CHARGE_STEPS);
    expect(again.events).toMatchObject([{ kind: 'beamReady' }]);
  });
});

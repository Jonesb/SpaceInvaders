import { describe, expect, it } from 'vitest';
import { createBoss } from './boss';
import { BOSSES, FIELD, PLAYER, SHIELD } from './config';
import { waveAt } from './levels';
import { createRun, step } from './step';
import { arrived, bulletAt, enemyWith, inputWith, playSteps, runOf } from './testHelpers';
import type { Run, ShieldPickup } from './types';
import { createWave } from './waves';

const SHIELD_STEPS = 360;
const { startXPx: x, startYPx: y } = PLAYER;

const shieldAt = (atX: number, atY: number): ShieldPickup => ({ kind: 'shield', x: atX, y: atY });

/** A quiet moment that lasts longer than any shield, so that only the danger under test is about. */
function quietRun(changes: Partial<Run> = {}): Run {
  return {
    ...createRun(1),
    phase: { kind: 'intermission', secondsLeft: 60, next: { kind: 'wave', waveIndex: 0 } },
    ...changes,
  };
}

/** The coil fires only outwards. In 360 steps it moves 72 px down to its lowest place, and back again. */
const coil = { ...arrived(createBoss('coil')), y: BOSSES.coil.maxYPx - 72 };
const insideCoil: Partial<Run> = {
  player: { ...createRun(1).player, x: coil.x, y: coil.y },
  phase: { kind: 'boss', boss: coil },
};

describe('a shield', () => {
  it.each([
    ['a bullet', { projectiles: [bulletAt(x, y)] }],
    ['an enemy', { enemies: [enemyWith({ x, y })] }],
    ['a boss', insideCoil],
  ] as const)('stops %s for 360 steps, from the step that collects it, and no longer', (_, danger) => {
    const unshielded = quietRun(danger);
    expect(playSteps(unshielded, inputWith(), 1).events).toMatchObject([{ kind: 'playerLost' }]);

    const at = unshielded.player;
    const shielded: Run = { ...unshielded, pickups: [shieldAt(at.x, at.y)] };
    const { state, events } = playSteps(shielded, inputWith(), SHIELD_STEPS);
    expect(events).toMatchObject([{ kind: 'shieldCollected' }]);
    expect(runOf(state)).toMatchObject({ lives: PLAYER.lives, pickups: [] });

    const after = playSteps(runOf(state), inputWith(), 1);
    expect(after.events).toMatchObject([{ kind: 'playerLost' }]);
    expect(runOf(after.state).lives).toBe(PLAYER.lives - 1);
  });

  it('is caught by any touch of the drawn ship, and leaves the weapons alone', () => {
    const run = quietRun({ pickups: [shieldAt(x, y + 33)] });
    const { state, events } = playSteps(run, inputWith(), 1);
    expect(events).toMatchObject([{ kind: 'shieldCollected', y: y + 33 }]);
    expect(runOf(state)).toMatchObject({
      player: { shieldSeconds: SHIELD.activeSeconds, invulnerableSeconds: 0 },
      arsenal: run.arsenal,
    });
  });

  it.each([0.5, 5.5])('collected with %f s left on another resets the time to 6 s', (shieldSeconds) => {
    const run = quietRun();
    const again: Run = {
      ...run,
      player: { ...run.player, shieldSeconds },
      pickups: [shieldAt(x, y)],
    };
    expect(runOf(playSteps(again, inputWith(), 1).state).player.shieldSeconds).toBe(6);
  });
});

describe('while shielded', () => {
  const { player } = createRun(1);
  const shielded = { ...player, shieldSeconds: SHIELD.activeSeconds };

  it('the player can fire, charge and release the beam', () => {
    const run = quietRun({ player: shielded });
    expect(playSteps(run, inputWith({ fire: true }), 1).events).toMatchObject([{ kind: 'shotFired' }]);

    const charged = playSteps(run, inputWith({ charge: true }), 60);
    const released = playSteps(runOf(charged.state), inputWith(), 1);
    expect(released.events).toMatchObject([{ kind: 'beamFired' }]);
  });

  it('touching an enemy does not damage it', () => {
    const enemies = [enemyWith({ x, y }), enemyWith({ id: 1, kind: 'gunner', x, y })];
    const { state, events } = playSteps(quietRun({ player: shielded, enemies }), inputWith(), 60);
    expect(events).toEqual([]);
    expect(runOf(state)).toMatchObject({ enemies, score: 0 });
  });

  it('a formation that reaches the defence line still ends the run', () => {
    const { formation } = createWave(waveAt(0, 0));
    const run = quietRun({
      player: shielded,
      enemies: [enemyWith({ x: FIELD.defenceLineXPx, y: 100 })],
      phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
    });
    expect(step({ kind: 'playing', run }, inputWith()).state.kind).toBe('gameOver');
  });
});

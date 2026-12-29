import { describe, expect, it, vi } from 'vitest';
import { createBoss } from '../game/boss';
import { BOSS } from '../game/config';
import { createRun, pause, step } from '../game/step';
import { enemyWith, inputWith } from '../game/testHelpers';
import type { GameState, Input, Run } from '../game/types';
import type { View } from './scene';
import { createRecorder } from './testHelpers';
import type { Transform } from './testHelpers';

// The renderer builds its paths when it is imported, and Node has no Path2D.
vi.stubGlobal('Path2D', vi.fn());
const { advanceView, createView, drawScene } = await import('./scene');

function play(input: Input, steps: number): { state: GameState; view: View } {
  let state: GameState = { kind: 'playing', run: createRun(1) };
  let view = createView();
  for (let i = 0; i < steps; i++) {
    const result = step(state, input);
    state = result.state;
    view = advanceView(view, state, result.events);
  }
  return { state, view };
}

describe('advanceView', () => {
  it('banks the ship while the player climbs', () => {
    expect(play(inputWith(), 10).view.flight.bank).toBe(0);
    expect(play(inputWith({ moveY: -1 }), 10).view.flight.bank).toBe(-1);
  });

  it('holds everything still while a run is paused', () => {
    const { state, view } = play(inputWith({ moveY: -1 }), 10);
    expect(advanceView(view, pause(state), [])).toBe(view);
  });
});

describe('drawScene', () => {
  const run = createRun(1);

  function posesIn(shown: Run, view: View = createView()): Transform[] {
    const { context, takePoses } = createRecorder();
    drawScene(context, { kind: 'playing', run: shown }, view);
    return takePoses();
  }

  it('shows the bank and the charge of the player', () => {
    const level = posesIn(run);
    const view = createView();
    expect(posesIn(run, { ...view, flight: { ...view.flight, bank: -1 } })).not.toEqual(level);
    expect(posesIn({ ...run, player: { ...run.player, chargedSeconds: 0.1 } })).not.toEqual(level);
  });

  it.each([
    ['drone', 2],
    ['gunner', 3],
    ['diver', 2],
  ] as const)('moves the parts of a %s as time passes', (kind, partCount) => {
    // The player is drawn after the enemies, so its poses come last.
    const enemyPosesAt = (seconds: number): Transform[] => {
      const view = { ...createView(), seconds };
      const poses = posesIn({ ...run, enemies: [enemyWith({ kind })] }, view);
      return poses.slice(0, poses.length - posesIn(run, view).length);
    };
    const resting = enemyPosesAt(0);
    const later = enemyPosesAt(5 / 12);
    expect(later).toHaveLength(partCount);
    later.forEach((pose, part) => {
      expect(pose).not.toEqual(resting[part]);
    });
  });

  it('draws two ships of a kind out of step', () => {
    const first = posesIn({ ...run, enemies: [enemyWith({ kind: 'diver' })] });
    const neighbour = posesIn({ ...run, enemies: [enemyWith({ kind: 'diver', id: 1 })] });
    const below = posesIn({ ...run, enemies: [enemyWith({ kind: 'diver', row: 1 })] });
    expect(neighbour).not.toEqual(first);
    expect(below).not.toEqual(first);
  });

  it('moves the wings and jaws of the carrier, and the damage on its wings', () => {
    const carrierPosesAt = (seconds: number, health: number): Transform[] => {
      const view = { ...createView(), seconds };
      const phase = { kind: 'boss', boss: { ...createBoss(), health } } as const;
      const poses = posesIn({ ...run, phase }, view);
      return poses.slice(0, poses.length - posesIn(run, view).length);
    };
    const [restingWings, restingJaws] = carrierPosesAt(0, BOSS.health);
    const [wings, jaws, ...others] = carrierPosesAt(0.5, BOSS.health);
    expect(wings).not.toEqual(restingWings);
    expect(jaws).not.toEqual(restingJaws);
    expect(others).toEqual([]);

    const [angryWings, angryJaws, ...damage] = carrierPosesAt(0.25, BOSS.health / 2);
    expect(angryWings).toEqual(wings);
    expect(angryJaws).toEqual(jaws);
    expect(damage).toEqual([wings]);
  });
});

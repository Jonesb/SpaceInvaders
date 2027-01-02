import { describe, expect, it, vi } from 'vitest';
import { createBoss } from '../game/boss';
import { coilLinks } from '../game/coil';
import { BOSSES, FIELD, LOBBER } from '../game/config';
import { lobShell } from '../game/hazards';
import { enemyCountAt, LEVELS } from '../game/levels';
import { createRun, pause, step } from '../game/step';
import { arrived, enemyWith, flyerWith, followBoss, inputWith, turretWith } from '../game/testHelpers';
import type { Act, ArmSide, Boss, Coil, Course, Enemy, GameState, Input, NextPhase, Queen, Ram, Reaper, Run } from '../game/types';
import { PALETTE } from './palette';
import type { View } from './scene';
import { createRecorder, FakePath2D, outlinedHeights } from './testHelpers';
import type { Transform } from './testHelpers';

vi.stubGlobal('Path2D', FakePath2D);
const { advanceView, createView, drawScene } = await import('./scene');
const { drawCoil } = await import('./coil');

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

function textsIn(state: GameState, view: View = createView()): string[] {
  const { context, takeTexts } = createRecorder();
  drawScene(context, state, view);
  return takeTexts();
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
    ['turret', 1],
    ['needle', 1],
    ['mite', 1],
    ['skipper', 1],
    ['phantom', 1],
    ['brood', 3],
    ['bulwark', 2],
    ['dodger', 1],
    ['warden', 1],
    ['mender', 1],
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

  it('moves the legs and the body of a bombardier, and its horn only when it fires', () => {
    const posesAt = (act: Act, seconds: number): Transform[] =>
      posesIn({ ...run, enemies: [enemyWith({ kind: 'bombardier', act })] }, { ...createView(), seconds });
    const waiting: Act = { step: 'waiting', seconds: 0 };
    const [legs, body, horn] = posesAt(waiting, 0);
    const later = posesAt(waiting, 5 / 12);
    expect(later[0]).not.toEqual(legs);
    expect(later[1]).not.toEqual(body);
    expect(later[2]).toEqual(horn);
    for (const step of ['warning', 'resting'] as const) {
      expect(posesAt({ step, seconds: 0 }, 0)[2]).not.toEqual(horn);
    }
  });

  it('moves the legs and the mortar of a lobber, and throws the mortar back when it fires', () => {
    const posesAt = (act: Act, seconds: number): Transform[] =>
      posesIn({ ...run, enemies: [enemyWith({ kind: 'lobber', act })] }, { ...createView(), seconds }).slice(0, 3);
    const waiting: Act = { step: 'waiting', seconds: 0 };
    const [legs, barrel, muzzle] = posesAt(waiting, 0);
    expect(posesAt(waiting, 1 / 12)[0]).not.toEqual(legs);
    expect(posesAt(waiting, 2 / 12)[1]).not.toEqual(barrel);
    const [firingLegs, firingBarrel, firingMuzzle] = posesAt({ step: 'attacking', seconds: 0 }, 0);
    expect(firingLegs).toEqual(legs);
    expect(firingBarrel).not.toEqual(barrel);
    expect(firingMuzzle).not.toEqual(muzzle);
    expect(firingMuzzle).toEqual(firingBarrel);
  });

  it('turns the blades of a pinwheel only while it fires', () => {
    const posesAt = (step: Act['step'], seconds: number): Transform[] =>
      posesIn({ ...run, enemies: [enemyWith({ kind: 'pinwheel', act: { step, seconds: 0 } })] }, { ...createView(), seconds });
    expect(posesAt('waiting', 5 / 12).slice(0, 4)).toEqual(posesAt('waiting', 0).slice(0, 4));
    posesAt('attacking', 5 / 12)
      .slice(0, 4)
      .forEach((pose, blade) => {
        expect(pose).not.toEqual(posesAt('attacking', 0)[blade]);
      });
  });

  it('moves the wings of a layer, and its tail only after a mine', () => {
    const posesAt = (step: Act['step'], seconds: number): Transform[] =>
      posesIn({ ...run, enemies: [enemyWith({ kind: 'layer', act: { step, seconds: 0 } })] }, { ...createView(), seconds });
    const [wings, tail] = posesAt('waiting', 0);
    expect(posesAt('waiting', 5 / 12)[0]).not.toEqual(wings);
    expect(posesAt('waiting', 5 / 12)[1]).toEqual(tail);
    expect(posesAt('attacking', 0)[1]).not.toEqual(tail);
  });

  it('draws a hidden phantom as a faint shimmer, and a visible one in full', () => {
    const opacitiesFor = (act: Act): unknown[] => {
      const { context, takeOpacities } = createRecorder();
      const enemies = [enemyWith({ kind: 'phantom', act })];
      drawScene(context, { kind: 'playing', run: { ...run, enemies } }, createView());
      return takeOpacities();
    };
    // Other things on the screen have opacities of their own.
    expect(opacitiesFor({ step: 'attacking', seconds: 0 })).not.toContain(0.13);
    expect(opacitiesFor({ step: 'resting', seconds: 1 })).toContain(0.13);
  });

  it('lights a mine only once it blinks', () => {
    const coloursFor = (armedSeconds: number | undefined): unknown[] => {
      const { context, takeFillColours } = createRecorder();
      const projectiles = [{ kind: 'mine', x: 600, y: 200, ageSeconds: 0, armedSeconds } as const];
      drawScene(context, { kind: 'playing', run: { ...run, projectiles } }, createView());
      return takeFillColours();
    };
    expect(coloursFor(undefined)).not.toContain(PALETTE.bulletCore);
    expect(coloursFor(0)).toContain(PALETTE.bulletCore);
    expect(coloursFor(0.4)).not.toContain(PALETTE.bulletCore);
  });

  it('shows the path of a needle only while it warns of its charge', () => {
    const linesFor = (step: Act['step']): readonly unknown[] => {
      const { context, takeDashedLines } = createRecorder();
      const enemies = [enemyWith({ kind: 'needle', x: 860, y: 200, act: { step, seconds: 0 } })];
      drawScene(context, { kind: 'playing', run: { ...run, enemies } }, createView());
      return takeDashedLines();
    };
    // The defence line is dashed too.
    const others = linesFor('waiting');
    expect(linesFor('warning')).toEqual([...others, [[0, 200], [822, 200]]]);
    expect(linesFor('attacking')).toEqual(others);
  });

  /** Every path that a run strokes, as path data. */
  function pathsStrokedIn(shown: Run, seconds = 0): string[] {
    const { context, takeStrokedPaths } = createRecorder();
    drawScene(context, { kind: 'playing', run: shown }, { ...createView(), seconds });
    return takeStrokedPaths();
  }

  it('moves the legs of a snare', () => {
    const snared = { ...run, enemies: [enemyWith({ kind: 'snare' })] };
    expect(pathsStrokedIn(snared, 1 / 12)).not.toEqual(pathsStrokedIn(snared));
  });

  it('wraps a web around a ship for as long as it is slowed', () => {
    const slowed = { ...run, player: { ...run.player, slowSeconds: 0.1 } };
    const web = { kind: 'web', x: 600, y: 200, velocityXPxPerSecond: 0, velocityYPxPerSecond: 0 } as const;
    const added = pathsStrokedIn(slowed).filter((path) => !pathsStrokedIn(run).includes(path));
    expect(added).toHaveLength(2);
    expect(pathsStrokedIn({ ...run, projectiles: [web] })).toEqual(expect.arrayContaining(added));
  });

  it('shows the jet of a dodger only during a jump, on the far side of its body', () => {
    const jetFor = (jumpedSeconds: number, direction: 1 | -1): number[] => {
      const { context, takeFilledTips } = createRecorder();
      const extra = { kind: 'jets', jumpedSeconds, direction } as const;
      const course = { kind: 'holding', holdPoint: { x: 0, y: 0 }, stayedSeconds: 0, extra } as const;
      drawScene(
        context,
        { kind: 'playing', run: { ...run, enemies: [enemyWith({ kind: 'dodger', course })] } },
        createView(),
      );
      return takeFilledTips(PALETTE.plumLight);
    };
    expect(jetFor(1.2, 1)).toEqual([]);
    expect(jetFor(0.15, 1)).toEqual([]);
    expect(jetFor(0, 1)).toEqual([-20, -38, -20]);
    expect(jetFor(0.1, -1)).toEqual([20, 38, 20]);
  });

  it('marks where a shell is only while the status bar hides it, just below the bar', () => {
    const marksFor = (y: number): (readonly (readonly number[])[])[] => {
      const { context, takeFilledPolygons } = createRecorder();
      const shell = { ...lobShell({ x: 600, y }, { x: 140, y: 288 }, LOBBER.burst), y };
      drawScene(context, { kind: 'playing', run: { ...run, projectiles: [shell] } }, createView());
      return takeFilledPolygons(PALETTE.bulletRing).filter((corners) => corners.length > 0);
    };
    expect(marksFor(60)).toEqual([]);
    expect(marksFor(40)).toEqual([]);
    for (const y of [38, -60]) {
      const [mark = [], ...others] = marksFor(y);
      expect(others).toEqual([]);
      expect(mark.map(([x = NaN]) => x).reduce((sum, x) => sum + x, 0) / mark.length).toBeCloseTo(600);
      for (const [, markY = NaN] of mark) {
        expect(markY).toBeGreaterThan(48);
        expect(markY).toBeLessThan(68);
      }
    }
  });

  it('hangs a snare on a thread from the top of the play area', () => {
    const enemies = [enemyWith({ kind: 'snare', x: 780, y: 200 })];
    expect(linesIn({ ...run, enemies })).toContainEqual([[796, 48], [796, 200]]);
  });

  function linesIn(shown: Run): (readonly [readonly number[], readonly number[]])[] {
    const { context, takeLines } = createRecorder();
    drawScene(context, { kind: 'playing', run: shown }, createView());
    return takeLines();
  }

  it('opens the shell of a mirror, and shows a glint on it only while it is shut', () => {
    const glintsIn = (act: Act): number[] => {
      const { context, takeFilledTips } = createRecorder();
      const enemies = [enemyWith({ kind: 'mirror', act })];
      drawScene(context, { kind: 'playing', run: { ...run, enemies } }, createView());
      return takeFilledTips(PALETTE.hullLight).filter((y) => y === -24);
    };
    const [shut, open]: Act[] = [
      { step: 'waiting', seconds: 0 },
      { step: 'attacking', seconds: 1 },
    ];
    if (shut === undefined || open === undefined) throw new Error('Expected two acts');
    // Two corners at the top of the glint, on each half of the shell.
    expect(glintsIn(shut)).toHaveLength(4);
    expect(glintsIn(open)).toHaveLength(0);
    const posesOf = (act: Act): Transform[] =>
      posesIn({ ...run, enemies: [enemyWith({ kind: 'mirror', act })] }).slice(0, 2);
    expect(posesOf(open)).not.toEqual(posesOf(shut));
  });

  it('opens the hatch of a nest in time with its cycle', () => {
    const doorsAt = (act: Act): Transform[] =>
      posesIn({ ...run, enemies: [enemyWith({ kind: 'nest', act })] }).slice(1, 3);
    const shut = doorsAt({ step: 'waiting', seconds: 1 });
    const open = doorsAt({ step: 'attacking', seconds: 1 });
    expect(shut.map((pose) => pose.at(-1))).toEqual([0, 0]);
    expect(open.map((pose) => pose.at(-1))).toEqual([-13, -13]);
  });

  describe('a chain', () => {
    const linkAt = (id: number, x: number, y: number, leaderId?: number): Enemy =>
      enemyWith({
        id,
        kind: 'chain',
        x,
        y,
        course: { kind: 'linked', leaderId, direction: 1, velocityYPxPerSecond: 95 },
      });

    it('turns each link towards the one before it, and the head along its way', () => {
      const links = [linkAt(4, 600, 200), linkAt(5, 600, 225, 4)];
      const [head, follower] = enemyRotationsIn({ ...run, enemies: links });
      // The drawings face left. The head flies down to the left, and the other points straight up.
      expect(head).toBeCloseTo(-Math.PI / 4);
      expect(Math.sin(follower ?? NaN)).toBeCloseTo(1);
    });

    it('draws a link as a head once its leader is gone', () => {
      const eyesIn = (enemies: readonly Enemy[]): number => {
        const { context, takeFillColours } = createRecorder();
        drawScene(context, { kind: 'playing', run: { ...run, enemies } }, createView());
        return takeFillColours().filter((colour) => colour === PALETTE.coral).length;
      };
      const [head, second] = [linkAt(4, 600, 200), linkAt(5, 625, 200, 4)];
      expect(eyesIn([head, second])).toBe(eyesIn([]) + 2);
      expect(eyesIn([second])).toBe(eyesIn([]) + 2);
    });
  });

  describe('the twins', () => {
    const twinAt = (id: number, y: number, course: Course): Enemy =>
      enemyWith({ id, kind: 'twin', x: 598, y, row: id, course });
    const upper = twinAt(0, 128, { kind: 'paired', partnerId: 1, centreYPx: 200 });
    const lower = twinAt(1, 272, { kind: 'paired', partnerId: 0, centreYPx: 200 });

    const arcColoursIn = (enemies: readonly Enemy[]): unknown[] => {
      const { context, takeLineColours } = createRecorder();
      drawScene(context, { kind: 'playing', run: { ...run, enemies } }, createView());
      return takeLineColours([600, 150]);
    };

    it('are joined by an arc in the colours of a bullet, until one is gone', () => {
      const colours = [PALETTE.outline, PALETTE.bulletRing, PALETTE.bulletCore];
      expect(arcColoursIn([upper, lower])).toEqual(colours);
      expect(arcColoursIn([upper])).toEqual([]);
      expect(linesIn({ ...run, enemies: [upper, lower] }).some(([, to]) => String(to) === '600,250')).toBe(true);
    });

    it('show a flame only once they are alone', () => {
      const flamesIn = (enemies: readonly Enemy[]): number[] => {
        const { context, takeFilledTips } = createRecorder();
        drawScene(context, { kind: 'playing', run: { ...run, enemies } }, createView());
        return takeFilledTips(PALETTE.plumLight);
      };
      expect(flamesIn([upper, lower])).toEqual([]);
      expect(flamesIn([twinAt(1, 272, { kind: 'lining', chargesLeft: 3 })])).toEqual([-3, 0, 3]);
    });
  });

  describe('a mimic', () => {
    const coloursOf = (shown: Run, seconds = 0): unknown[] => {
      const { context, takeFillColours } = createRecorder();
      drawScene(context, { kind: 'playing', run: shown }, { ...createView(), seconds });
      return takeFillColours();
    };
    const mimicIn = (act: Act, id = 0): Run => ({
      ...run,
      enemies: [enemyWith({ id, kind: 'mimic', x: 600, y: 200, course: { kind: 'drifting' }, act })],
    });
    const shut: Act = { step: 'waiting', seconds: 0 };

    it.each(['trident', 'rail', 'seeker', 'burst', 'arc'] as const)(
      'looks just like a real pickup with the %s inside, apart from its eye',
      (weapon) => {
        const pickup = { kind: 'weapon', x: 600, y: 200, weapon } as const;
        const id = ['trident', 'rail', 'seeker', 'burst', 'arc'].indexOf(weapon);
        const real = coloursOf({ ...run, pickups: [pickup] });
        expect(coloursOf(mimicIn(shut, id))).toEqual(real);
        expect(pathsStrokedIn(mimicIn(shut, id)).sort()).toEqual(pathsStrokedIn({ ...run, pickups: [pickup] }).sort());
        // Its pose counts from its id, so the eye opens a little earlier for a higher one.
        const peeking = coloursOf(mimicIn(shut, id), (26 - id) / 12);
        expect(peeking.filter((colour) => colour === PALETTE.coral)).toHaveLength(
          coloursOf({ ...run, pickups: [pickup] }, (26 - id) / 12).filter((colour) => colour === PALETTE.coral).length + 1,
        );
      },
    );

    it('splits its capsule when it opens', () => {
      expect(posesIn(mimicIn(shut))).toEqual(posesIn(run));
      const opened = posesIn(mimicIn({ step: 'attacking', seconds: 0 }));
      // Its claws, and the two halves of the capsule.
      expect(opened).toHaveLength(posesIn(run).length + 3);
      expect(opened.slice(1, 3).map((pose) => pose.at(-1))).toEqual([-10, 10]);
    });
  });

  it('ties the ships that a warden shields to it, for as long as it is there', () => {
    const warden = enemyWith({ id: 9, kind: 'warden', x: 700, y: 200 });
    const drone = enemyWith({ id: 1, x: 640, y: 150, wardenId: 9 });
    const link = [[692, 200], [640, 150]];
    expect(linesIn({ ...run, enemies: [drone, warden] })).toContainEqual(link);
    expect(linesIn({ ...run, enemies: [drone] })).not.toContainEqual(link);
  });

  it('ties a mender to the ship that it repairs, and only while it does', () => {
    const gunner = enemyWith({ id: 1, kind: 'gunner', x: 600, y: 200, health: 1 });
    const linksWhile = (step: Act['step']): unknown[] => {
      const extra = { kind: 'repair', homeYPx: 200, targetId: 1 } as const;
      const course = { kind: 'holding', holdPoint: { x: 685, y: 176 }, stayedSeconds: 0, extra } as const;
      const mender = enemyWith({ id: 2, kind: 'mender', x: 685, y: 176, course, act: { step, seconds: 0 } });
      const { context, takeDashedLines } = createRecorder();
      drawScene(context, { kind: 'playing', run: { ...run, enemies: [gunner, mender] } }, createView());
      return [...takeDashedLines()];
    };
    expect(linksWhile('attacking')).toContainEqual([[658, 181], [610, 200]]);
    expect(linksWhile('waiting')).not.toContainEqual([[658, 181], [610, 200]]);
  });

  describe('a sniper', () => {
    const sniperIn = (step: Act['step'], x = 850): Run => {
      const extra = { kind: 'aim', angleRadians: Math.PI, direction: 1 } as const;
      const course = { kind: 'holding', holdPoint: { x, y: 200 }, stayedSeconds: 0, extra } as const;
      return { ...run, enemies: [enemyWith({ kind: 'sniper', x, y: 200, course, act: { step, seconds: 0 } })] };
    };
    /** The colours of the lines that start at the end of its barrel. */
    const lineColoursIn = (shown: Run): unknown[] => {
      const { context, takeLineColours } = createRecorder();
      drawScene(context, { kind: 'playing', run: shown }, createView());
      return takeLineColours([806, 200]);
    };

    it('shows where it aims, in another colour once its aim is locked, and then the beam', () => {
      expect(lineColoursIn(sniperIn('waiting'))).toEqual([PALETTE.plumLight]);
      expect(lineColoursIn(sniperIn('warning'))).toEqual([PALETTE.amberLight]);
      expect(lineColoursIn(sniperIn('attacking'))).toEqual([
        PALETTE.outline,
        PALETTE.bulletRing,
        PALETTE.bulletCore,
      ]);
      expect(lineColoursIn(sniperIn('resting'))).toEqual([]);
    });

    it('shows no line while it comes in', () => {
      expect(linesIn(sniperIn('waiting', 900)).some(([from]) => from[0] === 856)).toBe(false);
    });
  });

  /** The angles that the enemies of a run add to its drawing. */
  function enemyRotationsIn(shown: Run): number[] {
    const { context, takeRotations } = createRecorder();
    drawScene(context, { kind: 'playing', run: { ...shown, enemies: [] } }, createView());
    const others = takeRotations();
    drawScene(context, { kind: 'playing', run: shown }, createView());
    const rotations = takeRotations();
    for (const other of others) rotations.splice(rotations.indexOf(other), 1);
    return rotations;
  }

  it('points the barrel of a turret at the player, in steps and above the ground', () => {
    const barrelAt = (x: number, y: number): number[] =>
      enemyRotationsIn({ ...run, player: { ...run.player, x, y }, enemies: [turretWith(1)] }).map(
        (radians) => Math.round((radians * 180) / Math.PI),
      );
    expect(barrelAt(140, 34)).toEqual([45]);
    expect(barrelAt(140, 54)).toEqual([45]);
    expect(barrelAt(600, 100)).toEqual([90]);
    expect(barrelAt(900, 194)).toEqual([135]);
    expect(barrelAt(140, 510)).toEqual([15]);
    expect(barrelAt(900, 510)).toEqual([165]);
  });

  it('turns a sniper along its line of fire', () => {
    const extra = { kind: 'aim', angleRadians: Math.PI - 0.4, direction: 1 } as const;
    const course = { kind: 'holding', holdPoint: { x: 850, y: 200 }, stayedSeconds: 0, extra } as const;
    const rotations = enemyRotationsIn({ ...run, enemies: [enemyWith({ kind: 'sniper', course })] });
    expect(rotations).toEqual([expect.closeTo(-0.4)]);
  });

  it('turns a flying ship to face where it is going', () => {
    const heading = (distancePx: number): number[] =>
      enemyRotationsIn({ ...run, enemies: [flyerWith({ path: 'hook', distancePx })] });
    // The drawings face left, so straight down is a quarter turn back.
    expect(heading(100)[0]).toBeCloseTo(-Math.PI / 2);
    expect(heading(640)[0]).toBeCloseTo(Math.PI / 2);
  });

  it('draws two ships of a kind out of step', () => {
    const first = posesIn({ ...run, enemies: [enemyWith({ kind: 'diver' })] });
    const neighbour = posesIn({ ...run, enemies: [enemyWith({ kind: 'diver', id: 1 })] });
    const below = posesIn({ ...run, enemies: [enemyWith({ kind: 'diver', row: 1 })] });
    expect(neighbour).not.toEqual(first);
    expect(below).not.toEqual(first);
  });
});

/** The poses of a boss, without those of the rest of the scene. */
function bossPosesIn(boss: Boss, seconds = 0): Transform[] {
  const { context, takePoses } = createRecorder();
  const view = { ...createView(), seconds };
  const run = createRun(1);
  drawScene(context, { kind: 'playing', run }, view);
  const others = takePoses().length;
  drawScene(context, { kind: 'playing', run: { ...run, phase: { kind: 'boss', boss } } }, view);
  const poses = takePoses();
  return poses.slice(0, poses.length - others);
}

/** Of the lines that only a boss has from half health down. */
function cracksIn(boss: Boss, cracks: string): number {
  const { context, takeStrokedPaths } = createRecorder();
  drawScene(context, { kind: 'playing', run: { ...createRun(1), phase: { kind: 'boss', boss } } }, createView());
  return takeStrokedPaths().filter((path) => path.startsWith(cracks)).length;
}

it.each(['queen', 'stinger', 'reaper', 'coil'] as const)('the core of a %s is drawn where the rules have it', (kind) => {
  const { context, takeShifts } = createRecorder();
  const phase = { kind: 'boss', boss: createBoss(kind) } as const;
  drawScene(context, { kind: 'playing', run: { ...createRun(1), phase } }, createView());
  const { offsetXPx, offsetYPx } = BOSSES[kind].core;
  expect(takeShifts()).toContainEqual([offsetXPx, offsetYPx]);
});

describe('a queen', () => {
  const queen = createBoss('queen');
  const laying: Queen = { ...queen, act: { step: 'laying', seconds: 0 } };

  it('beats her wings, and moves her sting while she lays', () => {
    const [wings, sting, jaws] = bossPosesIn(queen);
    const later = bossPosesIn(queen, 5 / 12);
    expect(later).toHaveLength(3);
    expect(later[0]).not.toEqual(wings);
    expect(later[1]).toEqual(sting);
    expect(bossPosesIn(laying, 5 / 12)[1]).not.toEqual(sting);
    const spitting: Queen = { ...queen, act: { step: 'spitting', seconds: 0.7 } };
    expect(bossPosesIn(spitting)[2]).not.toEqual(jaws);
  });

  it('has a tail that glows only while she lays', () => {
    const glowsIn = (boss: Boss): number => {
      const { context, takeFillColours } = createRecorder();
      drawScene(context, { kind: 'playing', run: { ...createRun(1), phase: { kind: 'boss', boss } } }, createView());
      return takeFillColours().filter((colour) => colour === PALETTE.bulletCore).length;
    };
    expect(glowsIn(laying)).toBe(glowsIn(queen) + 1);
  });

  it('cracks at half health', () => {
    expect(cracksIn(queen, 'M24 -10')).toBe(0);
    expect(cracksIn({ ...queen, health: 60 }, 'M24 -10')).toBe(2);
  });

  it('is the wreck of her own finale', () => {
    const phase = { kind: 'boss', boss: { ...queen, health: 0 } } as const;
    const { state, events } = step({ kind: 'playing', run: { ...createRun(1), phase } }, inputWith());
    const { context, takeStrokedPaths } = createRecorder();
    drawScene(context, state, advanceView(createView(), state, events));
    expect(takeStrokedPaths().some((path) => path.startsWith('M24 -10'))).toBe(true);
  });

  it('has a meter that shows her own health', () => {
    expect(meterWidthPx({ ...queen, health: 60 })).toBe(50);
  });
});

describe('a stinger', () => {
  const stinger = createBoss('stinger');

  it('shows a slit of its core between its shut claws, and all of it once they are open', () => {
    const scalesOf = (act: Act): (readonly number[])[] => {
      const { context, takeScales } = createRecorder();
      const phase = { kind: 'boss', boss: { ...stinger, act } } as const;
      drawScene(context, { kind: 'playing', run: { ...createRun(1), phase } }, createView());
      return takeScales().filter(([across, down]) => across !== down);
    };
    expect(scalesOf(stinger.act)).toEqual([[1, 0.35]]);
    expect(scalesOf({ step: 'attacking', seconds: 1 })).toEqual([]);
  });

  it('sways the two upper segments of its tail with its sting', () => {
    const swayed = bossPosesIn(stinger, 4 / 12).filter((pose) => pose[4] === -4);
    expect(swayed).toHaveLength(3);
  });

  it('moves its claws, tail and legs', () => {
    const open: Boss = { ...stinger, act: { step: 'attacking', seconds: 1 } };
    // The last pose is that of a claw.
    expect(bossPosesIn(open).at(-1)).not.toEqual(bossPosesIn(stinger).at(-1));
    expect(bossPosesIn(stinger, 4 / 12)).not.toEqual(bossPosesIn(stinger));
    expect(legsIn(stinger, 1 / 12)).not.toEqual(legsIn(stinger, 0));
  });

  it('cracks at half health', () => {
    expect(cracksIn({ ...stinger, health: 61 }, 'M10 0 L22')).toBe(0);
    expect(cracksIn({ ...stinger, health: 60 }, 'M10 0 L22')).toBe(2);
  });

  function legsIn(boss: Boss, seconds: number): readonly string[] {
    const { context, takeStrokedPaths } = createRecorder();
    const run: Run = { ...createRun(1), phase: { kind: 'boss', boss } };
    drawScene(context, { kind: 'playing', run }, { ...createView(), seconds });
    return takeStrokedPaths().filter((path) => path.startsWith('M-34 38'));
  }
});

describe('a ram', () => {
  const ram = createBoss('ram');
  const warning: Ram = { ...ram, act: { step: 'warning', seconds: 0.1 } };
  const resting: Ram = { ...ram, act: { step: 'resting', seconds: 1 } };

  function record<T>(boss: Boss, take: (recorder: ReturnType<typeof createRecorder>) => T, seconds = 0): T {
    const recorder = createRecorder();
    const run: Run = { ...createRun(1), phase: { kind: 'boss', boss } };
    drawScene(recorder.context, { kind: 'playing', run }, { ...createView(), seconds });
    return take(recorder);
  }

  it('shows its core only once its wing cases lift, and where the rules have it', () => {
    const { offsetXPx, offsetYPx } = BOSSES.ram.core;
    const shiftsOf = (boss: Ram): (readonly number[])[] => record(boss, ({ takeShifts }) => takeShifts());
    expect(shiftsOf(ram)).not.toContainEqual([offsetXPx, offsetYPx]);
    expect(shiftsOf(resting)).toContainEqual([offsetXPx, offsetYPx]);
  });

  it('uncovers its core in steps', () => {
    const lifting: Ram = { ...ram, act: { step: 'resting', seconds: 0.2 } };
    const scales = record(lifting, ({ takeScales }) => takeScales());
    expect(scales.filter(([across, down]) => across !== down)).toEqual([[1, 2 / 3]]);
  });

  it('has a glow under its horn only while it warns', () => {
    const glowsIn = (boss: Ram): number =>
      record(boss, ({ takeFillColours }) => takeFillColours()).filter((colour) => colour === PALETTE.bulletCore).length;
    expect([ram, warning, resting].map(glowsIn)).toEqual([0, 1, 0]);
  });

  it('moves its wing cases, its head and its legs', () => {
    const [legs, wingCase, head] = bossPosesIn(ram);
    expect(bossPosesIn(resting)[1]).not.toEqual(wingCase);
    expect(bossPosesIn(warning)[2]).not.toEqual(head);
    expect(bossPosesIn(ram, 1 / 12)[0]).not.toEqual(legs);
  });

  it('shows a dashed band of one steady colour while it warns, and only then', () => {
    const edges = [ram.y - 68, ram.y + 68].map((y) => [[0, y], [ram.x - 60, y]]);
    const dashedIn = (boss: Ram): unknown[] => record(boss, ({ takeDashedLines }) => takeDashedLines());
    // The defence line is dashed too.
    expect(dashedIn(warning)).toEqual([...dashedIn(ram), ...edges]);
    expect(dashedIn(resting)).toEqual(dashedIn(ram));
    for (const seconds of [0, 1 / 12, 2 / 12, 4 / 12, 8 / 12]) {
      expect(record(warning, ({ takeFilledPolygons }) => takeFilledPolygons(PALETTE.planet), seconds)).toContainEqual([
        [0, ram.y - 68],
        [ram.x - 60, ram.y - 68],
        [ram.x - 60, ram.y + 68],
        [0, ram.y + 68],
      ]);
    }
  });

  it('has a flame behind it only in a charge', () => {
    const flamesOf = (step: Ram['act']['step']): number =>
      record({ ...ram, act: { step, seconds: 0 } }, ({ takeScales }) =>
        takeScales().filter(([across]) => across === 2.6).length,
      );
    expect([flamesOf('charging'), flamesOf('returning'), flamesOf('warning')]).toEqual([1, 0, 0]);
  });

  it('cracks at half health', () => {
    expect(cracksIn({ ...ram, health: 61 }, 'M20 16 L32')).toBe(0);
    expect(cracksIn({ ...ram, health: 60 }, 'M20 16 L32')).toBe(2);
  });
});

describe('a reaper', () => {
  const reaper = createBoss('reaper');
  /** The upper shoulder and the lower one. */
  const SHOULDERS = [[-4, -30], [2, 38]];

  function record<T>(boss: Reaper, take: (recorder: ReturnType<typeof createRecorder>) => T, seconds = 0): T {
    const recorder = createRecorder();
    const run: Run = { ...createRun(1), phase: { kind: 'boss', boss } };
    drawScene(recorder.context, { kind: 'playing', run }, { ...createView(), seconds });
    return take(recorder);
  }

  const shouldersOf = (upper: number, lower: number): (readonly number[])[] =>
    record({ ...reaper, armHealth: { upper, lower } }, ({ takeShifts }) => takeShifts()).filter((shift) =>
      SHOULDERS.some((place) => String(place) === String(shift)),
    );

  it('draws an arm at each shoulder until it breaks', () => {
    expect(shouldersOf(25, 25)).toEqual(SHOULDERS);
    expect(shouldersOf(0, 25)).toEqual(SHOULDERS.slice(1));
    expect(shouldersOf(1, 0)).toEqual(SHOULDERS.slice(0, 1));
    expect(shouldersOf(0, 0)).toEqual([]);
  });

  it('raises only the arm that is about to slash, and the lower one upside down', () => {
    const isRaised = (side: ArmSide, activeArm: ArmSide): boolean => {
      const armHealth = { upper: 0, lower: 0, [side]: 25 };
      const boss: Reaper = { ...reaper, armHealth, activeArm, act: { step: 'raising', seconds: 0.5 } };
      return record(boss, ({ takeRotations }) => takeRotations()).includes(0.75);
    };
    expect([isRaised('upper', 'upper'), isRaised('lower', 'upper')]).toEqual([true, false]);
    expect([isRaised('upper', 'lower'), isRaised('lower', 'lower')]).toEqual([false, true]);
    const scales = record(reaper, ({ takeScales }) => takeScales());
    expect(scales.filter(([, down]) => down === -1)).toHaveLength(1);
  });

  it('cracks at half health', () => {
    expect(cracksIn({ ...reaper, health: 76 }, 'M4 -40 L14')).toBe(0);
    expect(cracksIn({ ...reaper, health: 75 }, 'M4 -40 L14')).toBe(2);
  });
});

describe('a coil', () => {
  const coil: Coil = { ...createBoss('coil'), gapRadians: 1, radiusPx: 100 };

  function record<T>(boss: Coil, take: (recorder: ReturnType<typeof createRecorder>) => T, seconds = 0): T {
    const recorder = createRecorder();
    const run: Run = { ...createRun(1), phase: { kind: 'boss', boss } };
    drawScene(recorder.context, { kind: 'playing', run }, { ...createView(), seconds });
    return take(recorder);
  }

  /** The links first, and then the spikes. The background has a turn of its own before them. */
  const turnsIn = (seconds: number): number[] =>
    record(coil, ({ takeRotations }) => takeRotations(), seconds).slice(1);

  it('draws its 12 links where the rules have them, with the head last and facing the gap', () => {
    const places = coilLinks({ ...coil, x: 0, y: 0 });
    const linksIn = record(coil, ({ takeShifts }) => takeShifts()).filter(
      ([x = 0, y = 0]) => Math.abs(Math.hypot(x, y) - 100) < 0.001,
    );
    expect(linksIn).toEqual(places.map(({ x, y }) => [x, y]).reverse());
    // A drawing faces left, and the head turns a quarter from the line to the centre.
    expect(turnsIn(0)[11]).toBeCloseTo(1 + 0.55 + Math.PI / 2);
  });

  it('stays in the play area at both ends of its sway, however wide its ring is', () => {
    const angry: Coil = { ...arrived(coil), health: BOSSES.coil.health / 2 };
    const radii = followBoss(angry, 900).path.map((boss) => (boss.kind === 'coil' ? boss.radiusPx : NaN));
    const widest: Coil = { ...angry, x: 0, y: 0, radiusPx: Math.max(...radii) };
    const heights = Array.from({ length: 360 }, (_, i) => ({ gapRadians: (i * Math.PI) / 180, frame: i % 4 })).map(
      ({ gapRadians, frame }) =>
        outlinedHeights((context) => {
          drawCoil(context, { ...widest, gapRadians }, frame, { coreGlow: 0, seconds: 0 });
        }),
    );
    const top = Math.min(...heights.map(({ topPx }) => topPx));
    const bottom = Math.max(...heights.map(({ bottomPx }) => bottomPx));
    expect(BOSSES.coil.minYPx + top).toBeGreaterThanOrEqual(FIELD.playTopPx);
    expect(BOSSES.coil.maxYPx + bottom).toBeLessThanOrEqual(FIELD.playBottomPx);
  });

  it('turns its spikes', () => {
    const tipsAt = (seconds: number): number[] => turnsIn(seconds).slice(12, 18);
    expect(tipsAt(0)).toHaveLength(6);
    expect(tipsAt(2 / 12)[0]).toBeCloseTo((tipsAt(0)[0] ?? NaN) + Math.PI / 24);
  });

  it('moves the legs of its links one after another', () => {
    const skews = bossPosesIn(coil).map(([, , skewX]) => skewX);
    // From the tail to the head, which has jaws instead.
    expect(skews).toEqual([-0.25, 0, 0.25, 0, -0.25, 0, 0.25, 0, -0.25, 0, 0.25, 0]);
  });
});

/** How long the coral part of the health meter is, at its upper edge. */
function meterWidthPx(boss: Boss): number {
  const { context, takeFilledPolygons } = createRecorder();
  drawScene(context, { kind: 'playing', run: { ...createRun(1), phase: { kind: 'boss', boss } } }, createView());
  const [meter] = takeFilledPolygons(PALETTE.coral).filter((points) => points[0]?.[0] === 846);
  return (meter?.[1]?.[0] ?? NaN) - (meter?.[0]?.[0] ?? NaN);
}

describe('the summary of a level', () => {
  const run: Run = {
    ...createRun(1),
    score: 9000,
    tally: {
      stepCount: 78 * 60,
      hitVolleyCount: 64,
      missedVolleyCount: 36,
      destroyedCount: enemyCountAt(0) - 2,
      releasedCount: 0,
    },
    phase: { kind: 'boss', boss: { ...createBoss('queen'), health: 0 } },
  };
  const { state: summary, events } = step({ kind: 'playing', run }, inputWith());

  function wait(start: View, seconds: number): View {
    let view = start;
    for (let i = 0; i < seconds * 60; i++) view = advanceView(view, summary, []);
    return view;
  }

  const defeated = advanceView(createView(), summary, events);

  it('waits for the end of the finale, and then shows how the score was worked out', () => {
    expect(textsIn(summary, defeated)).toEqual([]);
    expect(textsIn(summary, wait(defeated, 1.2))).toEqual([]);
    expect(textsIn(summary, wait(defeated, 1.4))).toEqual([
      'LEVEL 1 COMPLETE',
      'Time 1:18',
      '+2,850',
      'Accuracy 64%',
      '+1,920',
      `Enemies destroyed ${enemyCountAt(0) - 2}/${enemyCountAt(0)}`,
      '+2,000',
      'Bonus',
      '+6,770',
      'Score',
      '20,770',
      'Press Enter for level 2',
    ]);
  });

  it('says that the game is over after the last level', () => {
    const levelIndex = LEVELS.length - 1;
    const last: GameState = { kind: 'levelComplete', run: { ...run, levelIndex } };
    const texts = textsIn(last);
    expect(texts[0]).toBe('LEVEL 5 COMPLETE');
    expect(texts.at(-1)).toBe('Press Enter to finish');
  });

  it('clears the finale when Enter is pressed early', () => {
    expect(defeated.effects.finale).toBeDefined();
    const next = step(summary, inputWith({ confirm: true }));
    const view = advanceView(defeated, next.state, next.events);
    expect(view.effects.finale).toBeUndefined();
    expect(view.effects.particles).toEqual([]);
  });
});

describe('the background', () => {
  /** The sky is the first thing drawn. */
  function skyOf(state: GameState): unknown {
    const { context, takeFillColours } = createRecorder();
    drawScene(context, state, createView());
    return takeFillColours()[0];
  }
  const skies = LEVELS.map((_, levelIndex) =>
    skyOf({ kind: 'playing', run: createRun(1, levelIndex) }),
  );

  it('is different in every level', () => {
    expect(new Set(skies).size).toBe(LEVELS.length);
  });

  it('stays the same when a level is paused, finished or lost', () => {
    skies.forEach((sky, levelIndex) => {
      const run = createRun(1, levelIndex);
      expect(skyOf({ kind: 'paused', run })).toBe(sky);
      expect(skyOf({ kind: 'levelComplete', run })).toBe(sky);
      expect(skyOf({ kind: 'gameOver', score: 0, seed: 1, levelIndex })).toBe(sky);
    });
  });

  it('is the first level on the title and the last one at victory', () => {
    expect(skyOf({ kind: 'title', seed: 1 })).toBe(skies[0]);
    expect(skyOf({ kind: 'victory', score: 0, seed: 1 })).toBe(skies.at(-1));
  });
});

describe('the level on screen', () => {
  function textsBefore(next: NextPhase, levelIndex = 1): string[] {
    const run = createRun(1, levelIndex);
    const phase = { kind: 'intermission', secondsLeft: 1, next } as const;
    return textsIn({ kind: 'playing', run: { ...run, phase } });
  }

  it('opens every level with its number and the name of its place', () => {
    const names = ['RINGED PLANET', 'MAGENTA NEBULA', 'ICE BELT', 'BROKEN MOON', 'DARK STAR'];
    names.forEach((name, levelIndex) => {
      const texts = textsBefore({ kind: 'wave', waveIndex: 0 }, levelIndex);
      expect(texts).toEqual(expect.arrayContaining([`LEVEL ${levelIndex + 1}`, name]));
      expect(texts).not.toContain('WAVE 1');
    });
  });

  it('names only the wave or the boss later in a level', () => {
    const beforeWave = textsBefore({ kind: 'wave', waveIndex: 2 });
    expect(beforeWave).toContain('WAVE 3');
    expect(beforeWave).not.toContain('MAGENTA NEBULA');
    expect(textsBefore({ kind: 'boss' })).toContain('STINGER AHEAD');
  });

  it('is always in the bar at the top, with the wave or the boss', () => {
    expect(textsBefore({ kind: 'wave', waveIndex: 2 })).toEqual(
      expect.arrayContaining(['LEVEL 2/5', 'WAVE 3/4']),
    );
    const run: Run = { ...createRun(1, 4), phase: { kind: 'boss', boss: createBoss('queen') } };
    for (const kind of ['playing', 'paused'] as const) {
      expect(textsIn({ kind, run })).toEqual(expect.arrayContaining(['LEVEL 5/5', 'BOSS']));
    }
  });

  it.each([
    ['queen', 'QUEEN'],
    ['stinger', 'STINGER'],
    ['ram', 'RAM'],
    ['reaper', 'REAPER'],
    ['coil', 'COIL'],
  ] as const)('names a %s beside its health, and in the strip that announces it', (kind, name) => {
    const boss = createBoss(kind);
    const run: Run = { ...createRun(1), phase: { kind: 'boss', boss } };
    expect(textsIn({ kind: 'playing', run })).toContain(name);
    const start = createView();
    const arriving = { ...start, effects: { ...start.effects, cutInSecondsLeft: 1 } };
    expect(textsIn({ kind: 'playing', run }, arriving)).toContain(`${name} SIGHTED`);
  });

  it('is on the game-over screen, with the offer of another try', () => {
    expect(textsIn({ kind: 'gameOver', score: 4200, seed: 1, levelIndex: 2 })).toEqual([
      'GAME OVER',
      'Reached level 3',
      'Score 4200',
      'Press Enter to try level 3 again',
    ]);
  });
});

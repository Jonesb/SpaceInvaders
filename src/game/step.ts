import { createArsenal, loseSelected, selectNext, selectPrevious } from './arsenal';
import { bossCore, corePlace, createBoss, hitBoss, isPlayerTouchingBoss, updateBoss } from './boss';
import { catchWebs, hitEnemies, isPlayerHit } from './collisions';
import { BOSS_POINTS, INTERMISSION_SECONDS, PLAYER } from './config';
import { defenceOf } from './defenders';
import { updateFormation } from './formation';
import { updateHazards } from './hazards';
import { levelAt, LEVELS, waveAt } from './levels';
import { createPerformance, updatePerformance } from './performance';
import { collectPickups, movePickups, rollForPickup, rollForShield } from './pickups';
import { createPlayer, updatePlayer } from './player';
import { isPlayerShot, moveProjectiles } from './projectiles';
import { summariseLevel } from './summary';
import { updateByKind } from './solos';
import { releasedBy } from './swarm';
import { countDown } from './timers';
import { isDisguised } from './tricksters';
import type { Arsenal, Enemy, GameEvent, GameState, Input, NextPhase, Point, Run, StepResult } from './types';
import { createWave } from './waves';

export function createTitle(seed: number): GameState {
  return { kind: 'title', seed };
}

export function createRun(seed: number, levelIndex = 0): Run {
  return {
    seed,
    levelIndex,
    score: 0,
    lives: PLAYER.lives,
    player: createPlayer(),
    arsenal: createArsenal(),
    enemies: [],
    projectiles: [],
    nextVolleyId: 0,
    nextEnemyId: 0,
    performance: createPerformance(),
    tally: { stepCount: 0, hitVolleyCount: 0, missedVolleyCount: 0, destroyedCount: 0, releasedCount: 0 },
    pickups: [],
    phase: {
      kind: 'intermission',
      secondsLeft: INTERMISSION_SECONDS,
      next: { kind: 'wave', waveIndex: 0 },
    },
  };
}

/** Pauses a run in play. Every other screen stays as it is. */
export function pause(state: GameState): GameState {
  return state.kind === 'playing' ? { kind: 'paused', run: state.run } : state;
}

/** Advances the game by one fixed step. The same state and input always give the same result. */
export function step(state: GameState, input: Input): StepResult {
  switch (state.kind) {
    case 'title':
    case 'victory':
      return {
        state: input.confirm ? { kind: 'playing', run: createRun(state.seed) } : state,
        events: [],
      };
    case 'gameOver':
      return {
        state: input.confirm
          ? { kind: 'playing', run: createRun(state.seed, state.levelIndex) }
          : state,
        events: [],
      };
    case 'levelComplete':
      return { state: input.confirm ? leaveSummary(state.run) : state, events: [] };
    case 'paused':
      return { state: input.pause ? { kind: 'playing', run: state.run } : state, events: [] };
    case 'playing':
      return input.pause ? { state: pause(state), events: [] } : stepRun(state.run, input);
  }
}

/** Adds the bonuses, then starts the next level or ends the game after the last one. */
function leaveSummary(run: Run): GameState {
  const score = run.score + summariseLevel(run).totalBonus;
  const levelIndex = run.levelIndex + 1;
  if (levelIndex >= LEVELS.length) return { kind: 'victory', score, seed: run.seed };
  return {
    kind: 'playing',
    run: {
      ...createRun(run.seed, levelIndex),
      score,
      lives: Math.max(run.lives, PLAYER.lives),
      arsenal: run.arsenal,
      nextVolleyId: run.nextVolleyId,
      performance: run.performance,
      pickups: run.pickups,
    },
  };
}

function gameOver({ score, seed, levelIndex }: Run): GameState {
  return { kind: 'gameOver', score, seed, levelIndex };
}

function stepRun(run: Run, input: Input): StepResult {
  const arsenal = switchWeapon(run.arsenal, input);
  const { player, fired, events: playerEvents } = updatePlayer(run.player, input, {
    weapon: arsenal.selected,
    volleyId: run.nextVolleyId,
  });
  const hazards = updateHazards(moveProjectiles(run.projectiles, targetsOf(run)), player);
  const advanced = advancePhase({
    ...run,
    player,
    arsenal,
    projectiles: [...hazards.projectiles, ...fired],
    nextVolleyId: run.nextVolleyId + (fired.length > 0 ? 1 : 0),
  });
  const resolved = resolveHits(advanced.run);
  const collected = collectPickups({
    pickups: movePickups(resolved.run.pickups),
    player,
    arsenal,
  });
  const webs = catchWebs(collected.player, resolved.run.projectiles);
  const { performance, hitVolleyCount, missedVolleyCount } = updatePerformance(
    resolved.run.performance,
    {
      phase: resolved.run.phase,
      projectiles: resolved.run.projectiles,
      firedVolleyId: fired[0]?.volleyId,
      hitVolleyIds: resolved.hitVolleyIds,
      killCount: resolved.destroyed.length,
    },
  );
  const weaponRoll = rollForPickup({
    pickups: collected.pickups,
    seed: resolved.run.seed,
    owned: collected.arsenal.owned,
    destroyed: resolved.destroyed,
    performance,
  });
  const next: Run = {
    ...resolved.run,
    performance,
    tally: {
      stepCount: run.tally.stepCount + 1,
      hitVolleyCount: run.tally.hitVolleyCount + hitVolleyCount,
      missedVolleyCount: run.tally.missedVolleyCount + missedVolleyCount,
      destroyedCount: run.tally.destroyedCount + resolved.destroyed.length,
      releasedCount: run.tally.releasedCount + advanced.releasedCount + resolved.releasedCount,
    },
    player: webs.player,
    projectiles: webs.projectiles,
    arsenal: collected.arsenal,
    ...rollForShield({
      ...weaponRoll,
      destroyed: resolved.destroyed,
      isShielded: collected.player.shieldSeconds > 0,
    }),
  };
  const { selected } = arsenal;
  const events: GameEvent[] = [
    ...(selected === run.arsenal.selected ? [] : [{ kind: 'weaponSwitched', weapon: selected } as const]),
    ...playerEvents,
    ...hazards.events,
    ...advanced.events,
    ...resolved.events,
    ...collected.events,
    ...webs.events,
  ];

  if (next.phase.kind === 'boss' && next.phase.boss.health <= 0) {
    const { boss } = next.phase;
    const { x, y } = corePlace(boss);
    events.push({ kind: 'bossDefeated', x: boss.x, y: boss.y, core: { x, y } });
    return {
      // Whatever the boss let out goes with it.
      state: {
        kind: 'levelComplete',
        run: { ...next, enemies: [], score: next.score + BOSS_POINTS },
      },
      events,
    };
  }
  if (advanced.hasBreached) {
    return { state: gameOver(next), events };
  }
  if (
    isPlayerHit(next.player, next.enemies, next.projectiles) ||
    (next.phase.kind === 'boss' && isPlayerTouchingBoss(next.player, next.phase.boss))
  ) {
    return loseLife(next, events);
  }
  return { state: { kind: 'playing', run: next }, events };
}

function switchWeapon(arsenal: Arsenal, input: Input): Arsenal {
  const forwards = input.nextWeapon ? selectNext(arsenal) : arsenal;
  return input.previousWeapon ? selectPrevious(forwards) : forwards;
}

/**
 * What a shot that turns can aim for. It ignores enemies that it couldn't hurt now, and mimics that it
 * would give away.
 */
function targetsOf(run: Run): readonly Point[] {
  const enemies = run.enemies.filter(
    (enemy) => defenceOf(enemy, run.enemies) === 'open' && !isDisguised(enemy),
  );
  const core = run.phase.kind === 'boss' ? bossCore(run.phase.boss) : undefined;
  return core === undefined ? enemies : [...enemies, core];
}

interface PhaseUpdate {
  readonly run: Run;
  readonly events: readonly GameEvent[];
  readonly hasBreached: boolean;
  /** How many enemies others let out in this step. */
  readonly releasedCount: number;
}

/** Moves the enemies, and moves on to the next phase when this one is over. */
function advancePhase(run: Run): PhaseUpdate {
  const { phase } = run;
  const level = levelAt(run.levelIndex);
  switch (phase.kind) {
    case 'intermission': {
      const secondsLeft = countDown(phase.secondsLeft);
      if (secondsLeft > 0) {
        return {
          run: { ...run, phase: { ...phase, secondsLeft } },
          events: [],
          hasBreached: false,
          releasedCount: 0,
        };
      }
      return { ...startPhase(run, phase.next), hasBreached: false, releasedCount: 0 };
    }

    case 'wave': {
      if (run.enemies.length === 0 && phase.waiting.length === 0) {
        const nextWaveIndex = phase.waveIndex + 1;
        const next: NextPhase =
          nextWaveIndex < level.waves.length
            ? { kind: 'wave', waveIndex: nextWaveIndex }
            : { kind: 'boss' };
        return {
          run: {
            ...run,
            phase: { kind: 'intermission', secondsLeft: INTERMISSION_SECONDS, next },
          },
          events: [],
          hasBreached: false,
          releasedCount: 0,
        };
      }
      const update = updateFormation({
        formation: phase.formation,
        enemies: run.enemies,
        waiting: phase.waiting,
        player: run.player,
        shots: run.projectiles.filter(isPlayerShot),
        seed: run.seed,
        fireIntervalSeconds: waveAt(run.levelIndex, phase.waveIndex).fireIntervalSeconds,
        marchSpeedScale: level.marchSpeedScale,
      });
      const { formation, waiting, bullets, hazards, released, events, seed, hasBreached } = update;
      const moved: Run = {
        ...run,
        seed,
        enemies: update.enemies,
        projectiles: [...run.projectiles, ...bullets, ...hazards],
        phase: { ...phase, formation, waiting },
      };
      return {
        run: withReleased(moved, released),
        events,
        hasBreached,
        releasedCount: released.length,
      };
    }

    case 'boss': {
      const escorts = updateByKind(run.enemies, {
        player: run.player,
        shots: run.projectiles.filter(isPlayerShot),
        enemies: run.enemies,
        waiting: [],
        seed: run.seed,
      });
      const {
        boss,
        bullets = [],
        shells = [],
        released = [],
        events = [],
      } = updateBoss(phase.boss, run.player, level.bossAttack);
      const moved: Run = {
        ...run,
        seed: escorts.seed,
        enemies: escorts.enemies,
        projectiles: [...run.projectiles, ...escorts.bullets, ...escorts.hazards, ...bullets, ...shells],
        phase: { kind: 'boss', boss },
      };
      return {
        run: withReleased(moved, released),
        events: [...escorts.events, ...events],
        hasBreached: false,
        // A boss can let out ships for ever, so they don't count for the bonus.
        releasedCount: 0,
      };
    }
  }
}

/** Adds the ships that others let out, each with an id that no enemy of the wave has had. */
function withReleased(run: Run, released: readonly Omit<Enemy, 'id'>[]): Run {
  const { enemies, nextEnemyId } = run;
  return {
    ...run,
    enemies: [...enemies, ...released.map((enemy, i): Enemy => ({ ...enemy, id: nextEnemyId + i }))],
    nextEnemyId: nextEnemyId + released.length,
  };
}

function startPhase(run: Run, next: NextPhase): { run: Run; events: GameEvent[] } {
  if (next.kind === 'boss') {
    return {
      run: { ...run, phase: { kind: 'boss', boss: createBoss(levelAt(run.levelIndex).boss) } },
      events: [{ kind: 'bossArrived' }],
    };
  }
  const { waveIndex } = next;
  const { enemies, waiting, formation, nextEnemyId } = createWave(waveAt(run.levelIndex, waveIndex));
  return {
    run: { ...run, enemies, nextEnemyId, phase: { kind: 'wave', waveIndex, formation, waiting } },
    events: [{ kind: 'waveStarted', waveIndex }],
  };
}

interface HitsUpdate {
  readonly run: Run;
  readonly events: readonly GameEvent[];
  readonly destroyed: readonly Enemy[];
  /** How many enemies the destroyed ones let out. */
  readonly releasedCount: number;
  readonly hitVolleyIds: readonly number[];
}

/** Applies the player's fire to whatever this phase puts in front of it. */
function resolveHits(run: Run): HitsUpdate {
  if (run.phase.kind === 'boss') {
    const escorts = hitEnemies(run.enemies, run.projectiles);
    const { boss, projectiles, events } = hitBoss(run.phase.boss, escorts.projectiles);
    return {
      run: { ...run, enemies: escorts.enemies, projectiles, phase: { kind: 'boss', boss } },
      events: [...escorts.events, ...events],
      // The ships of a boss earn neither points nor pickups, or a player could farm them.
      destroyed: [],
      releasedCount: 0,
      hitVolleyIds: [],
    };
  }
  const { enemies, projectiles, points, ...hits } = hitEnemies(run.enemies, run.projectiles);
  // These join after the hits of this step, so whatever let them out can't hit them too.
  const released = hits.destroyed.flatMap(releasedBy);
  return {
    run: withReleased({ ...run, enemies, projectiles, score: run.score + points }, released),
    releasedCount: released.length,
    ...hits,
  };
}

function loseLife(run: Run, earlierEvents: readonly GameEvent[]): StepResult {
  const { x, y } = run.player;
  const events: GameEvent[] = [...earlierEvents, { kind: 'playerLost', x, y }];
  const lives = run.lives - 1;
  if (lives <= 0) {
    return { state: gameOver(run), events };
  }
  return {
    state: {
      kind: 'playing',
      run: {
        ...run,
        lives,
        player: createPlayer(PLAYER.invulnerableSeconds),
        arsenal: loseSelected(run.arsenal),
        projectiles: run.projectiles.filter(isPlayerShot),
      },
    },
    events,
  };
}

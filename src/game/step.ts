import { hitEnemies, isPlayerHit } from './collisions';
import { INTERMISSION_SECONDS, PLAYER } from './config';
import { createPlayer, updatePlayer } from './player';
import { moveProjectiles } from './projectiles';
import type { GameEvent, GameState, Input, Run, StepResult } from './types';

export function createTitle(seed: number): GameState {
  return { kind: 'title', seed };
}

export function createRun(seed: number): Run {
  return {
    seed,
    score: 0,
    lives: PLAYER.lives,
    player: createPlayer(),
    enemies: [],
    projectiles: [],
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
    case 'gameOver':
    case 'victory':
      return {
        state: input.confirm ? { kind: 'playing', run: createRun(state.seed) } : state,
        events: [],
      };
    case 'paused':
      return { state: input.pause ? { kind: 'playing', run: state.run } : state, events: [] };
    case 'playing':
      return input.pause ? { state: pause(state), events: [] } : stepRun(state.run, input);
  }
}

function stepRun(run: Run, input: Input): StepResult {
  const { player, fired, events: playerEvents } = updatePlayer(run.player, input);
  const hits = hitEnemies(run.enemies, [...moveProjectiles(run.projectiles), ...fired]);
  const events: GameEvent[] = [...playerEvents, ...hits.events];
  const next: Run = {
    ...run,
    player,
    enemies: hits.enemies,
    projectiles: hits.projectiles,
    score: run.score + hits.points,
  };

  if (next.phase.kind === 'boss' && next.phase.boss.health <= 0) {
    return { state: { kind: 'victory', score: next.score, seed: next.seed }, events };
  }
  if (isPlayerHit(player, next.enemies, next.projectiles)) {
    return loseLife(next, events);
  }
  return { state: { kind: 'playing', run: next }, events };
}

function loseLife(run: Run, earlierEvents: readonly GameEvent[]): StepResult {
  const { x, y } = run.player;
  const events: GameEvent[] = [...earlierEvents, { kind: 'playerLost', x, y }];
  const lives = run.lives - 1;
  if (lives <= 0) {
    return { state: { kind: 'gameOver', score: run.score, seed: run.seed }, events };
  }
  return {
    state: {
      kind: 'playing',
      run: {
        ...run,
        lives,
        player: createPlayer(PLAYER.invulnerableSeconds),
        projectiles: run.projectiles.filter((projectile) => projectile.kind !== 'bullet'),
      },
    },
    events,
  };
}

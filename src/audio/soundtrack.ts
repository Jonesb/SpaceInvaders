import type { GameEvent, GameState } from '../game/types';
import { FINALE_SECONDS } from '../render/effects';
import type { EffectName } from './effects';
import type { TrackName } from './tunes';

/** What should be playing, and what comes after it if it plays only once. */
export interface Music {
  readonly track: TrackName;
  readonly delaySeconds: number;
  readonly followedBy: TrackName | undefined;
}

/** The effects that one step sets off. */
export function effectsFor(events: readonly GameEvent[]): readonly EffectName[] {
  const isBossDefeated = events.some((event) => event.kind === 'bossDefeated');
  // The final hit has its own sound, as it has its own look.
  const heard = isBossDefeated ? events.filter((event) => event.kind !== 'coreHit') : events;
  return heard.map(effectFor);
}

/** Has a case for every event, so that a new one can't be added without choosing its sound. */
function effectFor(event: GameEvent): EffectName {
  switch (event.kind) {
    case 'shotFired':
      return event.weapon;
    case 'beamFired':
      return 'beam';
    case 'coreHit':
      return event.by === 'beam' ? 'coreHitBeam' : 'coreHit';
    case 'beamReady':
    case 'weaponSwitched':
    case 'hit':
    case 'shellBurst':
    case 'explosion':
    case 'weaponCollected':
    case 'shieldCollected':
    case 'playerLost':
    case 'waveStarted':
    case 'enemyWarning':
    case 'enemyCharged':
    case 'shotBlocked':
    case 'ringBurst':
    case 'webCaught':
    case 'enemyMended':
    case 'enemyBeamFired':
    case 'bossArrived':
    case 'bossAngered':
    case 'bossPartBroken':
    case 'bossDefeated':
      return event.kind;
  }
}

/** The music for a screen, or nothing for silence. A paused run keeps its music, held. */
export function musicFor(state: GameState): Music | undefined {
  switch (state.kind) {
    case 'title':
      return looping('calm');
    case 'playing':
    case 'paused': {
      const { phase } = state.run;
      if (phase.kind === 'boss') return looping('boss');
      // The silence before the boss builds tension.
      if (phase.kind === 'intermission' && phase.next.kind === 'boss') return undefined;
      return looping('waves');
    }
    // The same tune, so that it carries on when the last summary turns into the victory screen.
    case 'levelComplete':
    case 'victory':
      return { track: 'victory', delaySeconds: FINALE_SECONDS, followedBy: 'calm' };
    case 'gameOver':
      return { track: 'gameOver', delaySeconds: 0, followedBy: 'calm' };
  }
}

function looping(track: TrackName): Music {
  return { track, delaySeconds: 0, followedBy: undefined };
}

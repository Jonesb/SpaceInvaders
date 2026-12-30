import { BEAM, STEP_SECONDS } from '../game/config';
import type { GameEvent, GameState } from '../game/types';
import type { SoundName } from './library';
import { limitEffects, NEW_LIMITER } from './limiter';
import type { EffectStart } from './limiter';
import type { SoundSettings } from './settings';
import { effectsFor, musicFor } from './soundtrack';
import type { Music } from './soundtrack';

/** The hum is made by the browser and not by the library, so its volume is set here. */
export const HUM_PEAK = 0.05;
const HUM_LOW_HZ = 110;
const HUM_HIGH_HZ = 440;

/** What the jukebox needs from the browser. It carries out decisions and makes none. */
export interface SoundOutput {
  /** Asks to make sound. Browsers only allow this after a key press or a click. */
  start(): void;
  /** Whether sound is coming out now. It isn't before the browser allows it, or while held. */
  isRunning(): boolean;
  /** Whether a sound can be scheduled: `start` was called, and the sound has been made. */
  isReady(name: SoundName): boolean;
  playEffect(start: EffectStart): void;
  /** Fades out the music that is playing, then starts this. Nothing means silence. */
  playMusic(music: Music | undefined): void;
  /** Sets the pitch of the hum of a charging beam. Nothing means no hum. */
  setHum(pitchHz: number | undefined): void;
  /** Stops everything where it is. */
  hold(): void;
  /** Carries on from where `hold` stopped. */
  resume(): void;
  setSettings(settings: SoundSettings): void;
}

export interface Jukebox {
  /** Follows the game. Call it exactly once per step. */
  advance(state: GameState, events: readonly GameEvent[]): void;
  /** Call it on every key press and click, because the browser can refuse the first ones. */
  unlock(): void;
  setFocused(isFocused: boolean): void;
}

export function createJukebox(output: SoundOutput): Jukebox {
  let limiter = NEW_LIMITER;
  let isFocused = true;
  let isHeld = false;
  let wantedMusic: Music | undefined;
  let stepsWanted = 0;
  let isMusicStarted = true;
  let humHz: number | undefined;

  const hold = (): void => {
    if (isHeld) return;
    isHeld = true;
    setHum(undefined);
    output.hold();
  };

  const setHum = (pitchHz: number | undefined): void => {
    if (pitchHz === humHz) return;
    humHz = pitchHz;
    output.setHum(pitchHz);
  };

  const followMusic = (music: Music | undefined): void => {
    if (music?.track !== wantedMusic?.track) {
      wantedMusic = music;
      stepsWanted = 0;
      isMusicStarted = music === undefined;
      if (music === undefined || !isMusicReady(music)) output.playMusic(undefined);
    }
    if (!isMusicStarted && wantedMusic !== undefined && isMusicReady(wantedMusic)) {
      isMusicStarted = true;
      const delaySeconds = Math.max(0, wantedMusic.delaySeconds - stepsWanted * STEP_SECONDS);
      output.playMusic({ ...wantedMusic, delaySeconds });
    }
    stepsWanted += 1;
  };

  const isMusicReady = ({ track, followedBy }: Music): boolean =>
    output.isReady(track) && (followedBy === undefined || output.isReady(followedBy));

  return {
    advance(state, events) {
      if (state.kind === 'paused' || !isFocused) {
        hold();
        return;
      }
      if (isHeld) {
        isHeld = false;
        output.resume();
      }

      followMusic(musicFor(state));
      setHum(humPitchHz(state));

      // Effects that can't be heard now are dropped, or they would all burst out later.
      const isRunning = output.isRunning();
      const playable = effectsFor(events).filter((name) => isRunning && output.isReady(name));
      const limited = limitEffects(limiter, playable);
      limiter = limited.limiter;
      for (const start of limited.starts) output.playEffect(start);
    },

    unlock() {
      output.start();
      if (isHeld) {
        output.hold();
      } else {
        output.resume();
      }
    },

    setFocused(isNowFocused) {
      isFocused = isNowFocused;
      // Steps stop in a hidden tab, so this can't wait for the next one. Regaining focus can,
      // and has to, because the run may have been paused in the meantime.
      if (!isFocused) hold();
    },
  };
}

/** Rises evenly to the ear while the beam charges. */
function humPitchHz(state: GameState): number | undefined {
  if (state.kind !== 'playing' || state.run.player.chargedSeconds === 0) return undefined;
  const charge = state.run.player.chargedSeconds / BEAM.chargeSeconds;
  return HUM_LOW_HZ * (HUM_HIGH_HZ / HUM_LOW_HZ) ** charge;
}

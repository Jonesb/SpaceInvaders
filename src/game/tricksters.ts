import { DODGER, ENEMIES, MIMIC, PHANTOM, PICKUP, SNARE, SOLO, STEP_SECONDS } from './config';
import { flyStraight, hold } from './courses';
import { spitWeb } from './hazards';
import { aimedBullet, projectileSize, velocityAtAngle } from './projectiles';
import { nextRandom } from './rng';
import type { EnemyScene, EnemyUpdate } from './solos';
import { countUp, hasCrossed, intervalsIn, tickAct } from './timers';
import type { Act, Beam, Enemy, HoldingExtra, Point, Shot, VerticalDirection } from './types';

/** How clearly a phantom shows, up to 1. Its cycle rests while it is hidden. */
export function visibility({ step, seconds }: Act): number {
  const { hiddenVisibility, fadeInPerSecond, fadeOutPerSecond } = PHANTOM;
  switch (step) {
    case 'waiting':
      return Math.min(1, hiddenVisibility + seconds * fadeInPerSecond);
    case 'resting':
      return Math.max(hiddenVisibility, 1 - seconds * fadeOutPerSecond);
    case 'warning':
    case 'attacking':
      return 1;
  }
}

/** Shows itself, fires twice, and then moves on unseen. */
export function movePhantom(phantom: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  if (phantom.course.kind !== 'holding') throw new Error(`A phantom can't be ${phantom.course.kind}`);
  const speedPxPerSecond =
    phantom.act.step === 'resting' ? PHANTOM.hiddenSpeedPxPerSecond : PHANTOM.speedPxPerSecond;
  const moved = hold(phantom, phantom.course, speedPxPerSecond);
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  const { course } = moved;
  const act = nextAct(phantom.act);
  const hasChanged = act.step !== phantom.act.step;
  const enemy = { ...moved, act };
  switch (act.step) {
    case 'attacking': {
      const isFiring =
        hasChanged || hasCrossed(PHANTOM.secondShotSeconds, phantom.act.seconds, act.seconds);
      const muzzle = { x: moved.x + PHANTOM.muzzleOffsetXPx, y: moved.y };
      return {
        enemy,
        bullets: isFiring ? [aimedBullet(muzzle, player, PHANTOM.bulletSpeedPxPerSecond)] : [],
        seed,
      };
    }
    case 'resting': {
      if (!hasChanged) return { enemy, seed };
      const { holdPoint, nextSeed } = chooseHoldPoint(seed);
      return { enemy: { ...enemy, course: { ...course, holdPoint } }, seed: nextSeed };
    }
    default: {
      if (!hasChanged) return { enemy, seed };
      // It attacks from wherever it got to, but not from too close to the edge.
      const holdPoint = { x: Math.min(moved.x, PHANTOM.holdXPx), y: moved.y };
      return { enemy: { ...enemy, course: { ...course, holdPoint } }, seed };
    }
  }
}

function nextAct(act: Act): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, PHANTOM.firstShotSeconds, 'attacking');
    case 'attacking':
      return tickAct(act, PHANTOM.attackSeconds, 'resting');
    default:
      return tickAct(act, PHANTOM.hiddenSeconds, 'waiting');
  }
}

function chooseHoldPoint(seed: number): { holdPoint: Point; nextSeed: number } {
  const across = nextRandom(seed);
  const down = nextRandom(across.nextSeed);
  const { minHiddenXPx, maxHiddenXPx } = PHANTOM;
  return {
    holdPoint: {
      x: minHiddenXPx + across.value * (maxHiddenXPx - minHiddenXPx),
      y: SOLO.minYPx + down.value * (SOLO.maxYPx - SOLO.minYPx),
    },
    nextSeed: down.nextSeed,
  };
}

type Jets = Extract<HoldingExtra, { kind: 'jets' }>;

/** Whether a dodger's jets are carrying it aside now. */
export function isJumping({ jumpedSeconds }: Jets): boolean {
  return intervalsIn(jumpedSeconds, DODGER.jumpSeconds) === 0;
}

/** Hovers and fires aimed bullets. It jumps aside from a shot that comes close, if its jets are ready. */
export function moveDodger(dodger: Enemy, { player, shots, seed }: EnemyScene): EnemyUpdate {
  const { course } = dodger;
  if (course.kind !== 'holding' || course.extra.kind !== 'jets') {
    throw new Error(`A dodger can't be ${course.kind} without its jets`);
  }
  const extra = readyJets(dodger, course.extra, shots);
  const jumpPx = isJumping(extra) ? extra.direction * DODGER.jumpSpeedPxPerSecond * STEP_SECONDS : 0;
  const y = Math.max(SOLO.minYPx, Math.min(SOLO.maxYPx, dodger.y + jumpPx));
  const moved = hold(
    { ...dodger, y },
    { ...course, extra, holdPoint: { ...course.holdPoint, y } },
    // It doesn't drift in while it jumps.
    isJumping(extra) ? 0 : DODGER.speedPxPerSecond,
  );
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  const seconds = countUp(dodger.act.seconds, DODGER.fireIntervalSeconds);
  const isFiring = seconds === DODGER.fireIntervalSeconds && !isJumping(extra);
  const muzzle = { x: moved.x + DODGER.muzzleOffsetXPx, y };
  return {
    enemy: { ...moved, act: { step: 'waiting', seconds: isFiring ? 0 : seconds } },
    bullets: isFiring ? [aimedBullet(muzzle, player, DODGER.bulletSpeedPxPerSecond)] : [],
    seed,
  };
}

/** Counts up to the next jump, and starts it if there is a reason to. */
function readyJets(dodger: Point, jets: Jets, shots: readonly (Shot | Beam)[]): Jets {
  const jumpedSeconds = countUp(jets.jumpedSeconds, DODGER.jumpCooldownSeconds);
  const threat =
    jumpedSeconds === DODGER.jumpCooldownSeconds
      ? shots.find((shot) => isThreat(shot, dodger))
      : undefined;
  if (threat === undefined) return { ...jets, jumpedSeconds };
  return { kind: 'jets', jumpedSeconds: 0, direction: directionAwayFrom(threat, dodger) };
}

function isThreat(shot: Shot | Beam, dodger: Point): boolean {
  const { widthPx, heightPx } = projectileSize(shot);
  const noseXPx = shot.x + widthPx / 2;
  const touchingPx = (heightPx + ENEMIES.dodger.size.heightPx) / 2;
  return (
    shot.x < dodger.x &&
    dodger.x - noseXPx < DODGER.noticeDistancePx &&
    Math.abs(shot.y - dodger.y) < touchingPx + DODGER.noticeMarginPx
  );
}

function directionAwayFrom(shot: Point, dodger: Point): VerticalDirection {
  if (dodger.y < SOLO.minYPx + DODGER.jumpRoomPx) return 1;
  if (dodger.y > SOLO.maxYPx - DODGER.jumpRoomPx) return -1;
  return shot.y > dodger.y ? -1 : 1;
}

/** Lets itself down on a thread, spits a web at the player, and moves to another height. */
export function moveSnare(snare: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  if (snare.course.kind !== 'holding') throw new Error(`A snare can't be ${snare.course.kind}`);
  const moved = hold(snare, snare.course, SNARE.speedPxPerSecond);
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  const { course, x, y } = moved;
  const seconds = countUp(snare.act.seconds, SNARE.webIntervalSeconds);
  const isInPlace = x === course.holdPoint.x && y === course.holdPoint.y;
  if (seconds < SNARE.webIntervalSeconds || !isInPlace) {
    return { enemy: { ...moved, act: { step: 'waiting', seconds } }, seed };
  }
  const { value, nextSeed } = nextRandom(seed);
  const holdPoint = { x, y: SOLO.minYPx + value * (SOLO.maxYPx - SOLO.minYPx) };
  return {
    enemy: { ...moved, act: { step: 'waiting', seconds: 0 }, course: { ...course, holdPoint } },
    hazards: [spitWeb({ x: x + SNARE.muzzleOffsetXPx, y }, player)],
    seed: nextSeed,
  };
}

/** Whether an enemy still passes for a pickup. */
export function isDisguised({ course, act }: Enemy): boolean {
  return course.kind === 'drifting' && act.step === 'waiting';
}

/** How far a mimic's capsule is open, from 0 (shut) to 1. It never shuts again. */
export function mimicOpenness({ step, seconds }: Act): number {
  switch (step) {
    case 'waiting':
    case 'resting':
      return 0;
    case 'warning':
      return Math.min(1, seconds / MIMIC.openingSeconds);
    case 'attacking':
      return 1;
  }
}

/** Drifts like a weapon pickup until the player comes close. Then it opens, and lunges once. */
export function moveMimic(mimic: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  const { course, x, y } = mimic;
  if (course.kind === 'straight') return { enemy: flyStraight(mimic, course), seed };
  if (course.kind !== 'drifting') throw new Error(`A mimic can't be ${course.kind}`);

  if (mimic.act.step === 'warning') {
    const act = tickAct(mimic.act, MIMIC.warningSeconds, 'attacking');
    if (act.step === 'warning') return { enemy: { ...mimic, act }, seed };
    const angle = Math.atan2(player.y - y, player.x - x);
    return {
      enemy: {
        ...mimic,
        act,
        course: {
          kind: 'straight',
          ...velocityAtAngle(angle, MIMIC.lungeSpeedPxPerSecond),
          chargesLeft: 0,
        },
      },
      events: [{ kind: 'enemyCharged', x, y }],
      seed,
    };
  }

  const moved = { ...mimic, x: x - PICKUP.driftSpeedPxPerSecond * STEP_SECONDS };
  if (moved.x < -ENEMIES.mimic.size.widthPx / 2) return { enemy: undefined, seed };
  if (Math.hypot(player.x - moved.x, player.y - y) >= MIMIC.noticeDistancePx) {
    return { enemy: moved, seed };
  }
  return {
    enemy: { ...moved, act: { step: 'warning', seconds: 0 } },
    events: [{ kind: 'enemyWarning', x: moved.x, y }],
    seed,
  };
}

import { BEAM, FIELD, INTERMISSION_SECONDS, PLAYER, STEP_SECONDS } from '../game/config';
import { levelAt, LEVELS } from '../game/levels';
import { isPlayerShot } from '../game/projectiles';
import type { BossKind, GameEvent, GameState, NextPhase, Player, Run } from '../game/types';
import { drawPickup, drawWeaponName } from './arsenal';
import { drawBackground, drawSpeedLines, placeName } from './background';
import { bossName, drawBoss } from './boss';
import {
  advanceEffects,
  coreGlow,
  CUT_IN_SECONDS,
  drawParticles,
  endFinale,
  FINALE_SECONDS,
  NO_EFFECTS,
  WRECK_SECONDS,
} from './effects';
import type { Effects } from './effects';
import { drawDefenceLine, drawHud } from './hud';
import { drawChargeBand, drawEnemyBeams, drawLinks } from './links';
import { PALETTE } from './palette';
import { drawPilot } from './pilot';
import { advanceFlight, LEVEL_FLIGHT } from './poses';
import type { Flight } from './poses';
import { drawAt, drawText, fillPolygon } from './shapes';
import { drawShieldBubble, drawShieldPickup } from './shield';
import { drawEnemyShip, drawPlayerShip } from './ships';
import { drawSummary } from './summary';
import { drawWeb } from './tricksters';
import { drawCharge, drawHiddenShellMark, drawProjectile } from './weapons';

/** What the renderer remembers between frames. The game rules never see it. */
export interface View {
  readonly seconds: number;
  readonly effects: Effects;
  readonly flight: Flight;
}

export function createView(): View {
  return { seconds: 0, effects: NO_EFFECTS, flight: LEVEL_FLIGHT };
}

/** Follows the game by one step. Everything on screen holds still while a run is paused. */
export function advanceView(view: View, state: GameState, events: readonly GameEvent[]): View {
  if (state.kind === 'paused') return view;
  const effects = state.kind === 'levelComplete' ? view.effects : endFinale(view.effects);
  return {
    seconds: view.seconds + STEP_SECONDS,
    effects: advanceEffects(effects, events, STEP_SECONDS),
    flight: advanceFlight(view.flight, state),
  };
}

/** Matches the canvas resolution to its size on screen, so that lines stay sharp. */
export function fitCanvas(canvas: HTMLCanvasElement, pixelRatio: number): void {
  const widthPx = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
  const heightPx = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
  if (canvas.width !== widthPx) canvas.width = widthPx;
  if (canvas.height !== heightPx) canvas.height = heightPx;
}

/** The level whose place is behind a screen. */
function levelIndexOf(state: GameState): number {
  switch (state.kind) {
    case 'title':
      return 0;
    case 'playing':
    case 'paused':
    case 'levelComplete':
      return state.run.levelIndex;
    case 'gameOver':
      return state.levelIndex;
    case 'victory':
      return LEVELS.length - 1;
  }
}

/** Draws a whole frame, scaled to fill the canvas. */
export function drawScene(context: CanvasRenderingContext2D, state: GameState, view: View): void {
  const { canvas } = context;
  context.setTransform(canvas.width / FIELD.widthPx, 0, 0, canvas.height / FIELD.heightPx, 0, 0);
  drawBackground(context, view.seconds, levelAt(levelIndexOf(state)).place);

  switch (state.kind) {
    case 'title':
      drawTitle(context, view.seconds);
      return;
    case 'playing':
      drawRun(context, state.run, view);
      return;
    case 'paused':
      drawRun(context, state.run, view);
      drawBanner(context, 'PAUSED', PALETTE.cyan, ['Press P or Esc to carry on']);
      return;
    case 'gameOver':
      drawParticles(context, view.effects.particles);
      drawBanner(context, 'GAME OVER', PALETTE.coral, [
        `Reached level ${state.levelIndex + 1}`,
        `Score ${state.score}`,
        `Press Enter to try level ${state.levelIndex + 1} again`,
      ]);
      return;
    case 'levelComplete':
      if (view.effects.finale !== undefined) {
        drawFinale(context, state.run, view.effects.finale, view);
        return;
      }
      drawParticles(context, view.effects.particles);
      drawSummary(context, state.run);
      return;
    case 'victory':
      drawParticles(context, view.effects.particles);
      drawBanner(context, 'VICTORY', PALETTE.cyan, [
        `Score ${state.score}`,
        'Press Enter to fly again',
      ]);
      return;
  }
}

function drawRun(context: CanvasRenderingContext2D, run: Run, view: View): void {
  const { seconds, effects } = view;
  const { phase } = run;

  if (phase.kind === 'intermission') {
    const progress = 1 - phase.secondsLeft / INTERMISSION_SECONDS;
    drawSpeedLines(context, seconds, Math.sin(progress * Math.PI));
  }
  drawDefenceLine(context);
  if (phase.kind === 'boss') drawChargeBand(context, phase.boss);
  drawWeaponName(context, run.arsenal.selected);

  for (const projectile of run.projectiles) {
    if (!isPlayerShot(projectile)) continue;
    drawAt(context, projectile.x, projectile.y, () => {
      drawProjectile(context, projectile, seconds);
    });
  }
  if (phase.kind === 'boss') {
    const { boss } = phase;
    drawAt(context, boss.x, boss.y, () => {
      drawBoss(context, boss, coreGlow(effects), seconds);
    });
  }
  drawLinks(context, run.enemies, seconds);
  for (const enemy of run.enemies) {
    drawAt(context, enemy.x, enemy.y, () => {
      drawEnemyShip(context, enemy, seconds, run);
    });
  }
  for (const pickup of run.pickups) {
    drawAt(context, pickup.x, pickup.y, () => {
      if (pickup.kind === 'weapon') drawPickup(context, pickup);
      else drawShieldPickup(context);
    });
  }
  drawPlayer(context, run.player, view);
  drawParticles(context, effects.particles);
  // Whatever hurts goes on top of everything that moves, because the player has to see it.
  drawEnemyBeams(context, run.enemies, seconds);
  for (const projectile of run.projectiles) {
    if (isPlayerShot(projectile)) continue;
    if (projectile.kind === 'shell') drawHiddenShellMark(context, projectile);
    drawAt(context, projectile.x, projectile.y, () => {
      drawProjectile(context, projectile, seconds);
    });
  }

  if (phase.kind === 'intermission') {
    drawCard(context, run.levelIndex, phase.next);
  }
  if (phase.kind === 'boss' && effects.cutInSecondsLeft > 0) {
    drawCutIn(context, phase.boss.kind, 1 - effects.cutInSecondsLeft / CUT_IN_SECONDS);
  }
  drawHud(context, run);
}

/** Says what comes next. The first wave of a level opens with the level and its place. */
function drawCard(context: CanvasRenderingContext2D, levelIndex: number, next: NextPhase): void {
  const isOpening = next.kind === 'wave' && next.waveIndex === 0;
  const waveText =
    next.kind === 'boss'
      ? `${bossName(levelAt(levelIndex).boss)} AHEAD`
      : `WAVE ${next.waveIndex + 1}`;
  const centreX = FIELD.widthPx / 2;
  drawText(context, isOpening ? `LEVEL ${levelIndex + 1}` : waveText, centreX, 200, {
    sizePx: 48,
    align: 'center',
    isItalic: true,
    outlineWidthPx: 10,
  });
  if (!isOpening) return;
  drawText(context, placeName(levelAt(levelIndex).place), centreX, 246, {
    sizePx: 22,
    align: 'center',
    isItalic: true,
    colour: PALETTE.cyan,
    outlineWidthPx: 8,
  });
}

/** The destroyed boss breaking up, before the summary of the level. */
function drawFinale(
  context: CanvasRenderingContext2D,
  { phase }: Run,
  finale: NonNullable<Effects['finale']>,
  { effects, seconds }: View,
): void {
  if (phase.kind === 'boss' && finale.secondsLeft > FINALE_SECONDS - WRECK_SECONDS) {
    drawAt(context, finale.x, finale.y, () => {
      drawBoss(context, phase.boss, coreGlow(effects), seconds);
    });
  }
  drawParticles(context, effects.particles);
}

/** A web that has caught the ship is a little larger, so that it wraps around it. */
const CAUGHT_WEB_SCALE = 1.25;

function drawPlayer(
  context: CanvasRenderingContext2D,
  player: Player,
  { seconds, flight }: View,
): void {
  drawAt(context, player.x, player.y, () => {
    context.save();
    if (player.invulnerableSeconds > 0) {
      context.globalAlpha = 0.65 + Math.sin(seconds * 14) * 0.25;
    }
    drawPlayerShip(context, seconds, { bank: flight.bank, isCharging: player.chargedSeconds > 0 });
    context.restore();

    if (player.invulnerableSeconds > 0) {
      context.beginPath();
      context.ellipse(0, 0, 44, 27, 0, 0, Math.PI * 2);
      context.strokeStyle = PALETTE.cyanLight;
      context.lineWidth = 2;
      context.stroke();
    }
    if (player.slowSeconds > 0) {
      drawAt(
        context,
        0,
        0,
        () => {
          drawWeb(context, 0);
        },
        CAUGHT_WEB_SCALE,
      );
    }
    drawShieldBubble(context, player.shieldSeconds);
    context.translate(PLAYER.drawing.widthPx / 2 + 8, 0);
    drawCharge(context, player.chargedSeconds / BEAM.chargeSeconds, seconds);
  });
}

/** A diagonal strip with the pilot, which slides in from the left and out to the right. */
function drawCutIn(
  context: CanvasRenderingContext2D,
  kind: BossKind,
  progress: number,
): void {
  const slideIn = Math.min(1, progress / 0.15);
  const slideOut = Math.max(0, (progress - 0.85) / 0.15);
  context.save();
  context.translate((slideIn - 1 + slideOut) * 1200, 0);

  fillPolygon(context, [[-60, 118], [1020, 58], [1020, 246], [-60, 306]], PALETTE.outline);
  context.beginPath();
  for (const [x, y] of [[-60, 126], [1020, 66], [1020, 238], [-60, 298]] as const) context.lineTo(x, y);
  context.closePath();
  context.clip();
  context.fillStyle = PALETTE.violet;
  context.fillRect(-60, 50, 1080, 260);
  for (let x = -40; x < 1020; x += 70) {
    fillPolygon(context, [[x + 40, 50], [x + 66, 50], [x + 6, 310], [x - 20, 310]], PALETTE.violetShade);
  }
  for (const [y, colour] of [[133, PALETTE.cyan], [287, PALETTE.coral]] as const) {
    fillPolygon(context, [[-60, y], [1020, y - 60], [1020, y - 56], [-60, y + 4]], colour);
  }
  for (let x = 700; x < 1020; x += 26) {
    const y = 263 - (x + 60) / 18;
    fillPolygon(context, [[x, y], [x + 10, y - 0.6], [x + 4, y + 11], [x - 6, y + 11.6]], PALETTE.violetLight);
  }
  drawAt(
    context,
    270,
    172,
    () => {
      drawPilot(context);
    },
    1.45,
  );
  drawText(context, `${bossName(kind)} SIGHTED`, 440, 150, { sizePx: 38, isItalic: true, outlineWidthPx: 10 });
  drawText(context, 'Aim for the core!', 444, 194, { sizePx: 22, isItalic: true, outlineWidthPx: 8 });
  context.restore();
}

const CONTROLS = [
  ['Arrows / WASD', 'Move'],
  ['Space', 'Fire'],
  ['Q / E', 'Switch weapon'],
  ['X / K', 'Hold to charge, release to fire'],
  ['P / Esc', 'Pause'],
  ['M / N', 'Music / sound effects on or off'],
] as const;

function drawTitle(context: CanvasRenderingContext2D, seconds: number): void {
  fillPolygon(context, [[640, 0], [960, 0], [960, 540], [500, 540]], PALETTE.violetShade);
  fillPolygon(context, [[664, 0], [676, 0], [536, 540], [524, 540]], PALETTE.coral);
  drawAt(
    context,
    776,
    236,
    () => {
      drawPilot(context);
    },
    2.05,
  );

  drawText(context, 'HOSHIKAZE', 44, 118, {
    sizePx: 76,
    isItalic: true,
    colour: PALETTE.hullLight,
    outlineWidthPx: 16,
  });
  fillPolygon(context, [[48, 166], [540, 166], [534, 174], [46, 174]], PALETTE.cyan);
  drawAt(
    context,
    130,
    232 + Math.sin(seconds * 2) * 5,
    () => {
      drawPlayerShip(context, seconds);
    },
    1.9,
  );
  drawText(context, 'Stop the formation before', 224, 220, { sizePx: 16, colour: PALETTE.mutedText });
  drawText(context, 'it reaches the defence line', 224, 244, { sizePx: 16, colour: PALETTE.mutedText });

  CONTROLS.forEach(([keys, action], i) => {
    const y = 314 + i * 26;
    drawText(context, keys, 48, y, { sizePx: 16, colour: PALETTE.cyan });
    drawText(context, action, 208, y, { sizePx: 16 });
  });
  drawText(context, 'PRESS ENTER TO START', 48, 480, {
    sizePx: 26,
    isItalic: true,
    colour: PALETTE.coralLight,
    outlineWidthPx: 8,
  });
}

function drawBanner(
  context: CanvasRenderingContext2D,
  heading: string,
  colour: string,
  lines: readonly string[],
): void {
  const centreX = FIELD.widthPx / 2;
  fillPolygon(context, [[0, 196], [960, 164], [960, 366], [0, 398]], colour);
  fillPolygon(context, [[0, 204], [960, 172], [960, 358], [0, 390]], PALETTE.outline);
  fillPolygon(context, [[0, 211], [960, 179], [960, 181], [0, 213]], PALETTE.violet);
  fillPolygon(context, [[0, 381], [960, 349], [960, 351], [0, 383]], PALETTE.violet);
  for (let i = 0; i < 5; i++) {
    const x = 24 + i * 18;
    for (const [left, top] of [[x, 220 - x / 30], [FIELD.widthPx - x - 12, 362 - (FIELD.widthPx - x) / 30]] as const) {
      fillPolygon(context, [[left + 5, top], [left + 15, top - 0.3], [left + 10, top + 10], [left, top + 10.3]], colour);
    }
  }
  drawText(context, heading, centreX, 244, { sizePx: 60, align: 'center', isItalic: true, colour });
  // Three lines have to sit closer together to stay clear of the trim.
  const [firstY, spacingPx] = lines.length > 2 ? [288, 25] : [302, 30];
  lines.forEach((line, i) => {
    drawText(context, line, centreX, firstY + i * spacingPx, { sizePx: 20, align: 'center' });
  });
}

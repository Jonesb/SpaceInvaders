import { ENEMIES, FIELD, PLAYER } from '../game/config';
import { projectileSize } from '../game/projectiles';
import type { SizePx } from '../game/config';
import type { GameState, Point } from '../game/types';

/** Draws plain shapes, enough to play with until the real artwork is in place. */
export function drawScene(context: CanvasRenderingContext2D, state: GameState): void {
  context.fillStyle = '#0b0820';
  context.fillRect(0, 0, FIELD.widthPx, FIELD.heightPx);
  context.fillStyle = '#f4f1ff';

  if (state.kind !== 'playing' && state.kind !== 'paused') {
    context.fillText(state.kind, FIELD.widthPx / 2, FIELD.heightPx / 2);
    return;
  }

  const box = ({ x, y }: Point, { widthPx, heightPx }: SizePx): void => {
    context.fillRect(x - widthPx / 2, y - heightPx / 2, widthPx, heightPx);
  };
  const { player, enemies, projectiles } = state.run;
  box(player, PLAYER.drawing);
  for (const enemy of enemies) box(enemy, ENEMIES[enemy.kind].size);
  for (const projectile of projectiles) box(projectile, projectileSize(projectile));
}

import { coilLinks } from '../game/coil';
import type { Coil } from '../game/types';
import { drawCore } from './bossParts';
import type { CoreLook } from './bossParts';
import { drawChainHead, drawChainLink } from './heavies';
import { PALETTE } from './palette';
import { coilSpikesTurn } from './poses';
import { fillCircle, fillPolygon } from './shapes';

const LINK_SCALE = 1.65;
/** In the size of a chain. On the screen this is 3 px. */
const LINK_OUTLINE_PX = 3 / LINK_SCALE;
const SPIKE_COUNT = 6;

/** A millipede as large as a boss, wrapped around a spiked core. */
export function drawCoil(
  context: CanvasRenderingContext2D,
  coil: Coil,
  frame: number,
  look: CoreLook,
): void {
  const links = coilLinks({ ...coil, x: 0, y: 0 }).map((link, i) => ({ ...link, i }));
  // Each link lies over the one behind it.
  for (const { x, y, radians, i } of links.reverse()) {
    context.save();
    context.translate(x, y);
    // The drawings face left. The head points across the gap, and the others follow it.
    context.rotate(radians + Math.PI / 2);
    context.scale(LINK_SCALE, LINK_SCALE);
    if (i === 0) drawChainHead(context, frame, LINK_OUTLINE_PX);
    else drawChainLink(context, frame + i, LINK_OUTLINE_PX);
    context.restore();
  }

  for (let spike = 0; spike < SPIKE_COUNT; spike++) {
    context.save();
    context.rotate((spike / SPIKE_COUNT) * Math.PI * 2 + coilSpikesTurn(frame));
    fillPolygon(context, [[24, -10], [47, 0], [24, 10]], PALETTE.outline);
    fillPolygon(context, [[25, -6.5], [41, 0], [25, 6.5]], PALETTE.amber);
    fillPolygon(context, [[25, -6.5], [41, 0], [25, -1]], PALETTE.amberLight);
    context.restore();
  }
  fillCircle(context, 0, 0, 33, PALETTE.outline);
  fillCircle(context, 0, 0, 30, PALETTE.violetShade);
  fillCircle(context, -1, -2, 27, PALETTE.violet);
  drawCore(context, coil, look);
}

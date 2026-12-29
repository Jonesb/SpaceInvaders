import { FIELD } from '../game/config';
import { nextRandom } from '../game/rng';
import { PALETTE } from './palette';
import { drawAt, fillCircle, fillPolygon, fillStar } from './shapes';

interface Star {
  readonly x: number;
  readonly y: number;
}

interface Cloud {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

const STAR_LAYERS = [
  { speedPxPerSecond: 6, sizePx: 1.5, colour: PALETTE.stars[0], stars: scatterStars(70, 11) },
  { speedPxPerSecond: 18, sizePx: 2, colour: PALETTE.stars[1], stars: scatterStars(40, 22) },
  { speedPxPerSecond: 46, sizePx: 3, colour: PALETTE.stars[2], stars: scatterStars(16, 33) },
] as const;

/** Clouds wrap around a strip wider than the field, so they never pop in. */
const CLOUD_STRIP_PX = 1500;

const CLOUD_LAYERS: readonly {
  readonly speedPxPerSecond: number;
  readonly colour: string;
  readonly edgeColour: string;
  readonly clouds: readonly Cloud[];
}[] = [
  {
    speedPxPerSecond: 12,
    colour: PALETTE.farCloud,
    edgeColour: PALETTE.nearCloud,
    clouds: [
      { x: 150, y: 420, scale: 1.5 },
      { x: 700, y: 170, scale: 1.1 },
      { x: 1180, y: 380, scale: 1.7 },
    ],
  },
  {
    speedPxPerSecond: 30,
    colour: PALETTE.nearCloud,
    edgeColour: PALETTE.cloudEdge,
    clouds: [
      { x: 420, y: 545, scale: 1.5 },
      { x: 1000, y: 560, scale: 1.8 },
      { x: 1420, y: 530, scale: 1.2 },
    ],
  },
];

/** Every so many stars in the nearest layer is a four-pointed one. */
const SPARKLE_INTERVAL = 4;

const MOON = { x: 250, y: 110, radiusPx: 22, speedPxPerSecond: 0.8 };
const PLANET = { x: 660, y: 190, radiusPx: 120, speedPxPerSecond: 1.5 };

export function drawBackground(context: CanvasRenderingContext2D, seconds: number): void {
  context.fillStyle = PALETTE.space;
  context.fillRect(0, 0, FIELD.widthPx, FIELD.heightPx);
  fillPolygon(context, [[0, 300], [960, 170], [960, 540], [0, 540]], PALETTE.spaceBand);
  fillPolygon(context, [[0, 440], [960, 330], [960, 540], [0, 540]], PALETTE.spaceGlow);

  for (const layer of STAR_LAYERS) {
    context.fillStyle = layer.colour;
    for (const star of layer.stars) {
      const x = wrap(star.x - seconds * layer.speedPxPerSecond, FIELD.widthPx);
      context.fillRect(x, star.y, layer.sizePx, layer.sizePx);
    }
  }
  const [, , nearest] = STAR_LAYERS;
  nearest.stars.forEach((star, i) => {
    if (i % SPARKLE_INTERVAL !== 0) return;
    const x = wrap(star.x - seconds * nearest.speedPxPerSecond, FIELD.widthPx);
    fillStar(context, x + 1.5, star.y + 1.5, 6, 4, PALETTE.stars[0]);
  });

  drawMoon(context, seconds);
  drawPlanet(context, seconds);

  for (const layer of CLOUD_LAYERS) {
    for (const cloud of layer.clouds) {
      const x = wrap(cloud.x - seconds * layer.speedPxPerSecond, CLOUD_STRIP_PX) - 250;
      drawAt(
        context,
        x,
        cloud.y,
        () => {
          drawCloud(context, layer.colour, layer.edgeColour);
        },
        cloud.scale,
      );
    }
  }
}

/** Bright streaks between waves, faded in and out by `strength` from 0 to 1. */
export function drawSpeedLines(
  context: CanvasRenderingContext2D,
  seconds: number,
  strength: number,
): void {
  context.save();
  context.globalAlpha = 0.5 * strength;
  scatterStars(26, 44).forEach((line, i) => {
    const lengthPx = 90 + (i % 5) * 50;
    const x = wrap(line.x - seconds * (900 + (i % 4) * 220), FIELD.widthPx + 300) - 300;
    const colour = i % 3 === 0 ? PALETTE.cyan : PALETTE.text;
    fillPolygon(
      context,
      [[x, line.y], [x + lengthPx, line.y - 1.5], [x + lengthPx, line.y + 1.5]],
      colour,
    );
  });
  context.restore();
}

function drawMoon(context: CanvasRenderingContext2D, seconds: number): void {
  const { radiusPx, y, speedPxPerSecond } = MOON;
  const x = wrap(MOON.x + radiusPx - seconds * speedPxPerSecond, 1500) - radiusPx;
  drawAt(context, x, y, () => {
    context.save();
    context.beginPath();
    context.arc(0, 0, radiusPx, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = PALETTE.moonShade;
    context.fillRect(-radiusPx, -radiusPx, radiusPx * 2, radiusPx * 2);
    fillCircle(context, -6, -5, radiusPx, PALETTE.moon);
    for (const [craterX, craterY, craterPx] of [[-8, -7, 5], [4, 4, 3.5], [-11, 7, 2.5]] as const) {
      fillCircle(context, craterX, craterY, craterPx, PALETTE.moonShade);
    }
    context.restore();
  });
}

const CRATERS = [[-58, -10, 13], [-20, 52, 17], [22, -58, 10], [40, 26, 11], [-72, 38, 8], [4, 2, 6]] as const;

function drawPlanet(context: CanvasRenderingContext2D, seconds: number): void {
  const { radiusPx, y, speedPxPerSecond } = PLANET;
  const x = wrap(PLANET.x + radiusPx * 2 - seconds * speedPxPerSecond, 1500) - radiusPx * 2;
  drawAt(context, x, y, () => {
    const drawRing = (from: number, to: number): void => {
      for (const [scale, lineWidthPx, colour] of [
        [1.42, 5, PALETTE.planetRingInner],
        [1.65, 7, PALETTE.planetRing],
        [1.77, 2, PALETTE.planetRingInner],
      ] as const) {
        context.beginPath();
        context.ellipse(0, 0, radiusPx * scale, radiusPx * scale * 0.22, -0.3, from, to);
        context.strokeStyle = colour;
        context.lineWidth = lineWidthPx;
        context.stroke();
      }
    };
    drawRing(Math.PI, Math.PI * 2);

    context.save();
    context.beginPath();
    context.arc(0, 0, radiusPx, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = PALETTE.planetShade;
    context.fillRect(-radiusPx, -radiusPx, radiusPx * 2, radiusPx * 2);
    fillCircle(context, -26, -24, radiusPx, PALETTE.planet);
    fillPolygon(context, [[-130, -62], [70, -92], [96, -78], [-120, -40]], PALETTE.planetLight);
    fillPolygon(context, [[-130, 10], [30, -14], [52, -2], [-120, 30]], PALETTE.planetLight);
    fillPolygon(context, [[-130, -28], [40, -56], [70, -50], [-126, -18]], PALETTE.planetShade);
    fillPolygon(context, [[-110, 58], [20, 36], [60, 42], [-100, 72]], PALETTE.planetShade);
    fillPolygon(context, [[-90, 86], [10, 68], [30, 72], [-80, 96]], PALETTE.planetLight);
    for (const [craterX, craterY, craterPx] of CRATERS) {
      fillCircle(context, craterX + 1.5, craterY + 1.5, craterPx, PALETTE.planetLight);
      fillCircle(context, craterX, craterY, craterPx, PALETTE.planetShade);
      fillCircle(context, craterX + 2, craterY + 2, craterPx * 0.72, PALETTE.planet);
    }
    context.restore();

    drawRing(0, Math.PI);
  });
}

/** Arcs inside the puffs: centre, radius, and the angles they run between. */
const CLOUD_CONTOURS = [
  [-48, -8, 28, 3.5, 5],
  [8, -18, 38, 3.4, 5.3],
  [8, -10, 24, 3.7, 5],
  [64, 0, 27, 3.9, 5.6],
  [-86, 12, 18, 3.6, 4.9],
] as const;

function drawCloud(context: CanvasRenderingContext2D, colour: string, edgeColour: string): void {
  const puffs = [[-90, 6, 34], [-48, -14, 44], [8, -26, 54], [64, -8, 42], [104, 10, 28]] as const;
  for (const [x, y, radiusPx] of puffs) fillCircle(context, x, y - 5, radiusPx, edgeColour);
  for (const [x, y, radiusPx] of puffs) fillCircle(context, x, y, radiusPx, colour);

  context.beginPath();
  for (const [x, y, radiusPx, from, to] of CLOUD_CONTOURS) {
    context.moveTo(x + Math.cos(from) * radiusPx, y + Math.sin(from) * radiusPx);
    context.arc(x, y, radiusPx, from, to);
  }
  context.strokeStyle = edgeColour;
  context.lineWidth = 2;
  context.lineCap = 'round';
  context.stroke();
}

function scatterStars(count: number, startingSeed: number): Star[] {
  const stars: Star[] = [];
  let seed = startingSeed;
  for (let i = 0; i < count; i++) {
    const across = nextRandom(seed);
    const down = nextRandom(across.nextSeed);
    seed = down.nextSeed;
    stars.push({ x: across.value * FIELD.widthPx, y: down.value * FIELD.heightPx });
  }
  return stars;
}

function wrap(value: number, length: number): number {
  return ((value % length) + length) % length;
}

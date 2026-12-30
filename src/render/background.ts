import { FIELD, TURRET } from '../game/config';
import { nextRandom } from '../game/rng';
import { PALETTE } from './palette';
import { drawAt, fillCircle, fillCircles, fillPolygon, fillStar } from './shapes';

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
  // Each band stops just under the next one, because painting the whole field three times is slow.
  context.fillRect(0, 0, FIELD.widthPx, 302);
  fillPolygon(context, [[0, 300], [960, 170], [960, 332], [0, 442]], PALETTE.spaceBand);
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
  drawGround(context, seconds);
}

/** How far apart the bumps of the ground repeat, and the heights along one repeat of its top. */
const GROUND_TILE_PX = 160;
const GROUND_TOP = [[0, 2], [14, 0], [33, 1], [41, 4], [58, 3], [70, 0], [96, 1], [108, 4], [131, 2], [143, 3]] as const;

/** One repeat wider than the field, so that it can slide by one before it starts again. */
const GROUND_LINE = groundLine(FIELD.widthPx + GROUND_TILE_PX);
const GROUND = new Path2D(`${GROUND_LINE} V12 H0 Z`);
const GROUND_EDGE = new Path2D(GROUND_LINE);

function groundLine(widthPx: number): string {
  const tiles = Array.from({ length: widthPx / GROUND_TILE_PX }, (_, i) => i * GROUND_TILE_PX);
  const points = tiles.flatMap((left) => GROUND_TOP.map(([x, y]) => `${left + x} ${y}`));
  return `M${points.join(' L')} L${widthPx} ${GROUND_TOP[0][1]}`;
}

/** Slides along at the speed of the turrets, so that they look fixed to it. */
function drawGround(context: CanvasRenderingContext2D, seconds: number): void {
  const x = -wrap(seconds * TURRET.scrollSpeedPxPerSecond, GROUND_TILE_PX);
  drawAt(context, x, FIELD.playBottomPx, () => {
    context.fillStyle = PALETTE.nearCloud;
    context.fill(GROUND);
    context.strokeStyle = PALETTE.cloudEdge;
    context.lineWidth = 2;
    context.lineJoin = 'miter';
    context.stroke(GROUND_EDGE);
  });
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
    fillCircle(context, 0, 0, radiusPx, PALETTE.moonShade);
    fillCircle(context, -3, -2.5, radiusPx - 3.9, PALETTE.moon);
    fillCircles(context, [[-8, -7, 5], [4, 4, 3.5], [-11, 7, 2.5]], PALETTE.moonShade);
  });
}

const PLANET_LIGHT_BANDS = new Path2D(
  'M-130 -62 L70 -92 L96 -78 L-120 -40 Z M-130 10 L30 -14 L52 -2 L-120 30 Z M-90 86 L10 68 L30 72 L-80 96 Z',
);
const PLANET_DARK_BANDS = new Path2D('M-130 -28 L40 -56 L70 -50 L-126 -18 Z M-110 58 L20 36 L60 42 L-100 72 Z');
const CRATERS = [[-58, -10, 13], [-20, 52, 17], [22, -58, 10], [40, 26, 11], [-72, 38, 8], [4, 2, 6]] as const;

function drawPlanet(context: CanvasRenderingContext2D, seconds: number): void {
  const { radiusPx, y, speedPxPerSecond } = PLANET;
  const x = wrap(PLANET.x + radiusPx * 2 - seconds * speedPxPerSecond, 1500) - radiusPx * 2;
  drawAt(context, x, y, () => {
    const drawRing = (from: number, to: number): void => {
      for (const [scale, lineWidthPx, colour] of [
        [1.42, 5, PALETTE.planetRingInner],
        [1.65, 7, PALETTE.planetRing],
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
    context.fillStyle = PALETTE.planetLight;
    context.fill(PLANET_LIGHT_BANDS);
    context.fillStyle = PALETTE.planetShade;
    context.fill(PLANET_DARK_BANDS);
    const craters = (offsetPx: number, scale: number, colour: string): void => {
      fillCircles(context, CRATERS.map(([x, y, craterPx]) => [x + offsetPx, y + offsetPx, craterPx * scale]), colour);
    };
    craters(1.5, 1, PALETTE.planetLight);
    craters(0, 1, PALETTE.planetShade);
    craters(2, 0.72, PALETTE.planet);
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
  fillCircles(context, puffs.map(([x, y, radiusPx]) => [x, y - 5, radiusPx]), edgeColour);
  fillCircles(context, puffs, colour);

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

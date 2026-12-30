import { FIELD, TURRET } from '../game/config';
import type { Place } from '../game/levels';
import { nextRandom } from '../game/rng';
import type { Point } from '../game/types';
import { PALETTE, PLACE_COLOURS } from './palette';
import type { PlaceColours } from './palette';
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
const FAR_CLOUD_SPEED_PX_PER_SECOND = 12;
const NEAR_CLOUD_SPEED_PX_PER_SECOND = 30;

interface Scenery {
  /** What the player reads on the card that opens the level. */
  readonly name: string;
  readonly farClouds: readonly Cloud[];
  readonly nearClouds: readonly Cloud[];
  /** Draws whatever hangs in the sky between the stars and the clouds. */
  readonly drawBody?: (context: CanvasRenderingContext2D, seconds: number) => void;
}

const LOW_CLOUDS: readonly Cloud[] = [
  { x: 420, y: 545, scale: 1.5 },
  { x: 1000, y: 560, scale: 1.8 },
  { x: 1420, y: 530, scale: 1.2 },
];

const SCENERY: Readonly<Record<Place, Scenery>> = {
  ringedPlanet: {
    name: 'RINGED PLANET',
    farClouds: [
      { x: 150, y: 420, scale: 1.5 },
      { x: 700, y: 170, scale: 1.1 },
      { x: 1180, y: 380, scale: 1.7 },
    ],
    nearClouds: LOW_CLOUDS,
    drawBody: (context, seconds) => {
      drawMoon(context, seconds);
      drawPlanet(context, seconds);
    },
  },
  nebula: {
    name: 'MAGENTA NEBULA',
    farClouds: [
      { x: 180, y: 150, scale: 1.8 },
      { x: 560, y: 235, scale: 1.5 },
      { x: 930, y: 140, scale: 1.85 },
      { x: 1310, y: 225, scale: 1.6 },
    ],
    nearClouds: LOW_CLOUDS,
  },
  iceBelt: {
    name: 'ICE BELT',
    farClouds: [
      { x: 300, y: 470, scale: 1.4 },
      { x: 1050, y: 450, scale: 1.7 },
    ],
    nearClouds: LOW_CLOUDS,
    drawBody: drawIceRocks,
  },
  brokenMoon: {
    name: 'BROKEN MOON',
    farClouds: [
      { x: 250, y: 430, scale: 1.6 },
      { x: 900, y: 460, scale: 1.3 },
      { x: 1350, y: 400, scale: 1.1 },
    ],
    nearClouds: LOW_CLOUDS,
    drawBody: drawBrokenMoon,
  },
  darkStar: {
    name: 'DARK STAR',
    farClouds: [
      { x: 100, y: 440, scale: 1.7 },
      { x: 760, y: 470, scale: 1.4 },
      { x: 1250, y: 420, scale: 1.5 },
    ],
    nearClouds: LOW_CLOUDS,
    drawBody: drawDarkStar,
  },
};

export function placeName(place: Place): string {
  return SCENERY[place].name;
}

/** Every so many stars in the nearest layer is a four-pointed one. */
const SPARKLE_INTERVAL = 4;

const MOON = { x: 250, y: 110, radiusPx: 22, speedPxPerSecond: 0.8 };
const PLANET = { x: 660, y: 190, radiusPx: 120, speedPxPerSecond: 1.5 };

export function drawBackground(
  context: CanvasRenderingContext2D,
  seconds: number,
  place: Place,
): void {
  const { farClouds, nearClouds, drawBody } = SCENERY[place];
  const colours: PlaceColours = PLACE_COLOURS[place];
  context.fillStyle = colours.space;
  // Each band stops just under the next one, because painting the whole field three times is slow.
  context.fillRect(0, 0, FIELD.widthPx, 302);
  fillPolygon(context, [[0, 300], [960, 170], [960, 332], [0, 442]], colours.band);
  fillPolygon(context, [[0, 440], [960, 330], [960, 540], [0, 540]], colours.glow);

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

  drawBody?.(context, seconds);

  const { farCloud, nearCloud, cloudEdge } = colours;
  drawClouds(context, farClouds, seconds * FAR_CLOUD_SPEED_PX_PER_SECOND, farCloud, nearCloud);
  drawClouds(context, nearClouds, seconds * NEAR_CLOUD_SPEED_PX_PER_SECOND, nearCloud, cloudEdge);
  drawGround(context, seconds, nearCloud, cloudEdge);
}

function drawClouds(
  context: CanvasRenderingContext2D,
  clouds: readonly Cloud[],
  travelledPx: number,
  colour: string,
  edgeColour: string,
): void {
  for (const cloud of clouds) {
    drawAt(
      context,
      wrap(cloud.x - travelledPx, CLOUD_STRIP_PX) - 250,
      cloud.y,
      () => {
        drawCloud(context, colour, edgeColour);
      },
      cloud.scale,
    );
  }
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
function drawGround(
  context: CanvasRenderingContext2D,
  seconds: number,
  colour: string,
  edgeColour: string,
): void {
  const x = -wrap(seconds * TURRET.scrollSpeedPxPerSecond, GROUND_TILE_PX);
  drawAt(context, x, FIELD.playBottomPx, () => {
    context.fillStyle = colour;
    context.fill(GROUND);
    context.strokeStyle = edgeColour;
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

/** A shape that hangs in the sky. It has no dark outline, so that nobody takes it for an enemy. */
interface FlatShape {
  readonly base: Path2D;
  readonly shade: Path2D;
  readonly light: Path2D;
}

function flatShape(base: string, shade: string, light: string): FlatShape {
  return { base: new Path2D(base), shade: new Path2D(shade), light: new Path2D(light) };
}

function fillFlat(
  context: CanvasRenderingContext2D,
  { base, shade, light }: FlatShape,
  colours: { readonly base: string; readonly shade: string; readonly light: string },
): void {
  for (const [path, colour] of [[base, colours.base], [shade, colours.shade], [light, colours.light]] as const) {
    context.fillStyle = colour;
    context.fill(path);
  }
}

/** Each is about 40 px across at full size. */
const ICE_ROCKS = [
  flatShape(
    'M-18 -4 L-8 -17 L8 -15 L20 -2 L14 13 L-3 18 L-16 9 Z',
    'M20 -2 L14 13 L-3 18 L-16 9 L-2 6 L6 -3 Z',
    'M-18 -4 L-8 -17 L2 -16 L-4 -5 Z',
  ),
  flatShape(
    'M-20 3 L-12 -12 L4 -18 L17 -8 L19 6 L4 14 L-10 15 Z',
    'M17 -8 L19 6 L4 14 L-10 15 L-20 3 L-4 5 L8 2 Z',
    'M-12 -12 L4 -18 L9 -14 L-5 -7 Z',
  ),
  flatShape(
    'M-14 -13 L5 -19 L19 -10 L13 5 L17 14 L-2 19 L-19 8 Z',
    'M13 5 L17 14 L-2 19 L-19 8 L-6 9 L3 2 Z',
    'M-14 -13 L5 -19 L10 -16 L-3 -8 L-15 -4 Z',
  ),
] as const;
const ICE_ROCK_COLOURS = {
  base: PALETTE.iceRock,
  shade: PALETTE.iceRockShade,
  light: PALETTE.iceRockLight,
};

/** Rocks wrap just outside the field on both sides. Larger ones look nearer, so they move faster. */
const ICE_STRIP_PX = 1040;
const ICE_BELT = [
  [60, 120, 0.9], [150, 290, 0.35], [235, 190, 0.6], [330, 90, 0.3], [420, 250, 1], [500, 140, 0.45],
  [585, 330, 0.7], [660, 200, 0.25], [740, 100, 0.8], [830, 270, 0.4], [915, 170, 0.95], [1000, 340, 0.55],
] as const;

function drawIceRocks(context: CanvasRenderingContext2D, seconds: number): void {
  ICE_BELT.forEach(([startX, y, scale], i) => {
    const rock = ICE_ROCKS[i % ICE_ROCKS.length];
    if (rock === undefined) return;
    const x = wrap(startX - seconds * (2 + scale * 6), ICE_STRIP_PX) - 40;
    drawAt(
      context,
      x,
      y,
      () => {
        fillFlat(context, rock, ICE_ROCK_COLOURS);
      },
      scale,
    );
  });
}

const BROKEN_MOON = { x: 640, y: 200, speedPxPerSecond: 1.5, reachPx: 170 };
/** Two halves of a circle 120 px in radius. Their jagged edges would fit together. */
const MOON_HALVES = [
  {
    offset: { x: -9, y: -3 },
    shape: flatShape(
      'M-8 -119.7 A120 120 0 0 0 -16 118.9 L2 88 L-20 56 L6 22 L-18 -12 L8 -46 L-14 -82 Z',
      'M-16 118.9 L2 88 L-20 56 L6 22 L-18 -12 L-34 24 L-40 62 L-30 92 Z',
      'M-52 -108.2 A120 120 0 0 0 -52 108.2 A128 128 0 0 1 -52 -108.2 Z',
    ),
    craters: [[-62, -34, 17], [-78, 26, 10], [-46, 70, 13], [-34, -80, 9]],
  },
  {
    offset: { x: 11, y: 7 },
    shape: flatShape(
      'M-8 -119.7 A120 120 0 0 1 -16 118.9 L2 88 L-20 56 L6 22 L-18 -12 L8 -46 L-14 -82 Z',
      'M36 -114.5 A120 120 0 0 1 36 114.5 A150 150 0 0 0 36 -114.5 Z',
      'M-8 -119.7 L-14 -82 L8 -46 L-18 -12 L-6 -14 L18 -48 L-3 -84 L4 -119.9 Z',
    ),
    craters: [[44, -44, 14], [30, 48, 18], [62, 8, 8]],
  },
] as const;
const MOON_FRAGMENTS = new Path2D(
  'M-4 -134 L8 -140 L14 -130 L4 -124 Z M30 -146 L38 -148 L40 -140 L32 -138 Z M-26 134 L-14 128 L-8 138 L-20 144 Z M10 142 L18 138 L22 146 L14 150 Z M142 -40 L152 -46 L158 -34 L148 -28 Z M-150 52 L-142 46 L-136 56 L-146 62 Z',
);
const GREY_MOON_COLOURS = {
  base: PALETTE.greyMoon,
  shade: PALETTE.greyMoonShade,
  light: PALETTE.greyMoonLight,
};

function drawBrokenMoon(context: CanvasRenderingContext2D, seconds: number): void {
  drawDrifting(context, BROKEN_MOON, seconds, () => {
    for (const { offset, shape, craters } of MOON_HALVES) {
      drawAt(context, offset.x, offset.y, () => {
        fillFlat(context, shape, GREY_MOON_COLOURS);
        fillCircles(context, craters, PALETTE.greyMoonShade);
      });
    }
    context.fillStyle = PALETTE.greyMoon;
    context.fill(MOON_FRAGMENTS);
  });
}

const DARK_STAR = { x: 640, y: 210, speedPxPerSecond: 1.5, reachPx: 250 };
const DARK_STAR_RADIUS_PX = 130;

function drawDarkStar(context: CanvasRenderingContext2D, seconds: number): void {
  drawDrifting(context, DARK_STAR, seconds, () => {
    const drawRings = (from: number, to: number): void => {
      for (const [radiusPx, lineWidthPx, colour] of [
        [182, 12, PALETTE.darkStarRingInner],
        [222, 18, PALETTE.darkStarRing],
      ] as const) {
        context.beginPath();
        context.ellipse(0, 0, radiusPx, radiusPx * 0.24, 0.22, from, to);
        context.strokeStyle = colour;
        context.lineWidth = lineWidthPx;
        context.stroke();
      }
    };
    drawRings(Math.PI, Math.PI * 2);
    fillCircle(context, 0, 0, DARK_STAR_RADIUS_PX, PALETTE.darkStarRim);
    fillCircle(context, 0, 0, DARK_STAR_RADIUS_PX - 3, PALETTE.darkStar);
    drawRings(0, Math.PI);
  });
}

/** Lets one large thing drift across the sky, and brings it back on the right once it is out of sight. */
function drawDrifting(
  context: CanvasRenderingContext2D,
  body: Point & { readonly speedPxPerSecond: number; readonly reachPx: number },
  seconds: number,
  draw: () => void,
): void {
  const x = wrap(body.x + body.reachPx - seconds * body.speedPxPerSecond, 1500) - body.reachPx;
  drawAt(context, x, body.y, draw);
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

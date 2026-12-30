import type { Place } from '../game/levels';

export const PALETTE = {
  outline: '#1a1147',
  text: '#f4f1ff',
  mutedText: '#b9b0e6',

  space: '#0d0930',
  spaceBand: '#150d40',
  spaceGlow: '#211052',
  farCloud: '#2a1460',
  nearCloud: '#3d1a6b',
  cloudEdge: '#562279',
  planet: '#4a2170',
  planetShade: '#2f1657',
  planetLight: '#5f2c80',
  planetRing: '#83408f',
  planetRingInner: '#5c2c74',
  moon: '#3a2468',
  moonShade: '#24144c',
  iceRock: '#2b4583',
  iceRockShade: '#1b2d60',
  iceRockLight: '#4766a8',
  greyMoon: '#2c3a78',
  greyMoonShade: '#1b2556',
  greyMoonLight: '#3f5096',
  darkStar: '#060109',
  darkStarRim: '#4a1048',
  darkStarRing: '#6d1d5c',
  darkStarRingInner: '#4d1346',
  stars: ['#6f66b8', '#b9b0e6', '#ffffff'],

  hull: '#f7f8ff',
  hullShade: '#a9b4e4',
  hullLight: '#ffffff',
  hullLine: '#7480c0',
  cyan: '#35d6f0',
  cyanShade: '#1583b8',
  cyanLight: '#c9fbff',
  coral: '#ff6b61',
  coralShade: '#bd3a5c',
  coralLight: '#ffb0a1',
  coralLine: '#8c2850',

  violet: '#8a4be0',
  violetShade: '#5428a0',
  violetLight: '#c79bff',
  violetLine: '#391a78',
  plum: '#b83fb4',
  plumShade: '#74237f',
  plumLight: '#f08be0',
  amber: '#d9932b',
  amberShade: '#95541f',
  amberLight: '#f5c76a',

  bulletRing: '#ff9d1c',
  bulletCore: '#fff6b8',

  skin: '#ffe0cf',
  skinShade: '#eba893',
  skinLight: '#fff3ea',
  blush: '#ffbfae',
} as const;

/** The large, quiet colours of one place. Bullets and ships have to stand out against all of them. */
export interface PlaceColours {
  readonly space: string;
  readonly band: string;
  readonly glow: string;
  readonly farCloud: string;
  readonly nearCloud: string;
  readonly cloudEdge: string;
}

export const PLACE_COLOURS = {
  ringedPlanet: {
    space: PALETTE.space,
    band: PALETTE.spaceBand,
    glow: PALETTE.spaceGlow,
    farCloud: PALETTE.farCloud,
    nearCloud: PALETTE.nearCloud,
    cloudEdge: PALETTE.cloudEdge,
  },
  nebula: {
    space: '#1d0a33',
    band: '#2e0f47',
    glow: '#45145a',
    farCloud: '#4d1a66',
    nearCloud: '#64216f',
    cloudEdge: '#8a3088',
  },
  iceBelt: {
    space: '#0a1030',
    band: '#10194a',
    glow: '#1a2a66',
    farCloud: '#1c2f6b',
    nearCloud: '#274085',
    cloudEdge: '#3a5aa6',
  },
  brokenMoon: {
    space: '#07081f',
    band: '#0c1233',
    glow: '#131c4a',
    farCloud: '#18235a',
    nearCloud: '#22307a',
    cloudEdge: '#3346a0',
  },
  darkStar: {
    space: '#12041f',
    band: '#240830',
    glow: '#3d0c3f',
    farCloud: '#3a0d42',
    nearCloud: '#561550',
    cloudEdge: '#7a2163',
  },
} as const satisfies Record<Place, PlaceColours>;

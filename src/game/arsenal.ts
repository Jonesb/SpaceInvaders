import { WEAPON_ORDER } from './config';
import type { Arsenal, WeaponKind } from './types';

/** The weapon that every run starts with and that can't be lost. */
const STARTING_WEAPON: WeaponKind = 'pulse';

export function createArsenal(): Arsenal {
  return { owned: [STARTING_WEAPON], selected: STARTING_WEAPON };
}

/** Adds a weapon without selecting it, because a sudden swap could cost a life. */
export function addWeapon(arsenal: Arsenal, weapon: WeaponKind): Arsenal {
  return {
    ...arsenal,
    owned: WEAPON_ORDER.filter((kind) => kind === weapon || arsenal.owned.includes(kind)),
  };
}

export function selectNext(arsenal: Arsenal): Arsenal {
  return selectFrom(arsenal, arsenal.owned);
}

export function selectPrevious(arsenal: Arsenal): Arsenal {
  return selectFrom(arsenal, [...arsenal.owned].reverse());
}

/** Selects the weapon after the current one, and wraps round at the end. */
function selectFrom(arsenal: Arsenal, order: readonly WeaponKind[]): Arsenal {
  const selected = order[(order.indexOf(arsenal.selected) + 1) % order.length];
  return selected === undefined ? arsenal : { ...arsenal, selected };
}

export function loseSelected(arsenal: Arsenal): Arsenal {
  return {
    owned: arsenal.owned.filter(
      (weapon) => weapon === STARTING_WEAPON || weapon !== arsenal.selected,
    ),
    selected: STARTING_WEAPON,
  };
}

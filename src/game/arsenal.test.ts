import { describe, expect, it } from 'vitest';
import { addWeapon, createArsenal, loseSelected, selectNext, selectPrevious } from './arsenal';
import { WEAPON_ORDER } from './config';
import type { Arsenal } from './types';

const some: Arsenal = { owned: ['pulse', 'rail', 'arc'], selected: 'pulse' };

describe('collecting', () => {
  it('starts with pulse alone', () => {
    expect(createArsenal()).toEqual({ owned: ['pulse'], selected: 'pulse' });
  });

  it('keeps the selected weapon, and lists weapons in slot order whatever order they came in', () => {
    const all = [...WEAPON_ORDER].reverse().reduce(addWeapon, createArsenal());
    expect(all).toEqual({ owned: WEAPON_ORDER, selected: 'pulse' });
  });

  it('never holds the same weapon twice', () => {
    expect(addWeapon(some, 'rail')).toEqual(some);
  });
});

describe('switching', () => {
  it('goes forwards through the held weapons only, and wraps round', () => {
    const first = selectNext(some);
    const second = selectNext(first);
    expect([first, second, selectNext(second)].map(({ selected }) => selected)).toEqual([
      'rail',
      'arc',
      'pulse',
    ]);
  });

  it('goes backwards the same way', () => {
    const first = selectPrevious(some);
    const second = selectPrevious(first);
    expect([first, second, selectPrevious(second)].map(({ selected }) => selected)).toEqual([
      'arc',
      'rail',
      'pulse',
    ]);
  });

  it('does nothing with only one weapon', () => {
    expect(selectNext(createArsenal())).toEqual(createArsenal());
    expect(selectPrevious(createArsenal())).toEqual(createArsenal());
  });
});

describe('losing the selected weapon', () => {
  it('keeps the others and returns to pulse', () => {
    expect(loseSelected({ ...some, selected: 'rail' })).toEqual({
      owned: ['pulse', 'arc'],
      selected: 'pulse',
    });
  });

  it('never loses pulse', () => {
    expect(loseSelected(some)).toEqual(some);
  });
});

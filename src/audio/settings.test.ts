import { describe, expect, it } from 'vitest';
import { loadSettings, saveSettings, STORAGE_KEY } from './settings';

function storageWith(saved: string | null = null): {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
} {
  const values = new Map(saved === null ? [] : [[STORAGE_KEY, saved]]);
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

const bothOn = { music: true, effects: true };

describe('sound settings', () => {
  it('are both on at first', () => {
    expect(loadSettings(() => storageWith())).toEqual(bothOn);
  });

  it.each([
    { music: false, effects: true },
    { music: true, effects: false },
    { music: false, effects: false },
  ])('come back as they were saved (%o)', (settings) => {
    const storage = storageWith();
    saveSettings(() => storage, settings);
    expect(loadSettings(() => storage)).toEqual(settings);
  });

  it('are stored under one key, as music and effects', () => {
    const storage = storageWith();
    saveSettings(() => storage, { music: false, effects: true });
    expect(storage.getItem('hoshikaze.sound')).toBe('{"music":false,"effects":true}');
  });

  it.each(['', '{', 'null', '7', '[]', '{}', '{"music":false}', '{"music":"no","effects":false}'])(
    'are both on when the saved text is %j',
    (saved) => {
      expect(loadSettings(() => storageWith(saved))).toEqual(bothOn);
    },
  );

  it('are both on, and can be saved without an error, when storage is blocked', () => {
    const blocked = (): never => {
      throw new Error('Access is denied');
    };
    expect(loadSettings(blocked)).toEqual(bothOn);
    expect(() => {
      saveSettings(blocked, { music: false, effects: false });
    }).not.toThrow();
  });
});

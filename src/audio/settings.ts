/** Which kinds of sound the player wants to hear. */
export interface SoundSettings {
  readonly music: boolean;
  readonly effects: boolean;
}

export const STORAGE_KEY = 'hoshikaze.sound';

const DEFAULT_SETTINGS: SoundSettings = { music: true, effects: true };

/** Takes a function, because a browser that blocks storage throws as soon as it is asked for it. */
type GetStorage = () => Pick<Storage, 'getItem' | 'setItem'>;

export function loadSettings(getStorage: GetStorage): SoundSettings {
  try {
    const saved: unknown = JSON.parse(getStorage().getItem(STORAGE_KEY) ?? 'null');
    return isSoundSettings(saved) ? { music: saved.music, effects: saved.effects } : DEFAULT_SETTINGS;
  } catch {
    // Blocked storage or damaged text. Both mean that there is no saved choice.
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(getStorage: GetStorage, settings: SoundSettings): void {
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked or full. The choice still counts until the page closes.
  }
}

function isSoundSettings(value: unknown): value is SoundSettings {
  return (
    typeof value === 'object' &&
    value !== null &&
    'music' in value &&
    typeof value.music === 'boolean' &&
    'effects' in value &&
    typeof value.effects === 'boolean'
  );
}

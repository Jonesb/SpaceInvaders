import { createJukebox } from './audio/jukebox';
import type { Jukebox } from './audio/jukebox';
import { loadSettings, saveSettings } from './audio/settings';
import type { SoundSettings } from './audio/settings';
import { createWebAudioOutput } from './audio/webAudio';
import { createTitle, pause, step } from './game/step';
import { createKeyboard } from './input/keyboard';
import { listenForSoundKeys } from './input/soundKeys';
import { startLoop } from './loop';
import { advanceView, createView, drawScene, fitCanvas } from './render/scene';

function showProblem(text: string): void {
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = text;
  document.body.replaceChildren(message);
}

const SWITCH_NOTICE_SECONDS = 1.5;
const FAILURE_NOTICE_SECONDS = 5;

let noticeTimer: number | undefined;

function showNotice(text: string, seconds: number): void {
  const notice = document.querySelector('#sound-notice');
  if (notice === null) return;
  window.clearTimeout(noticeTimer);
  notice.textContent = text;
  noticeTimer = window.setTimeout(() => {
    notice.textContent = '';
  }, seconds * 1000);
}

/** Connects the sound to the page, apart from following the game. */
function createSound(): Jukebox {
  const getStorage = (): Storage => window.localStorage;
  let settings = loadSettings(getStorage);
  const output = createWebAudioOutput(settings, () => {
    showNotice('Sound is unavailable', FAILURE_NOTICE_SECONDS);
  });
  const jukebox = createJukebox(output);

  const change = (next: SoundSettings, notice: string): void => {
    settings = next;
    output.setSettings(settings);
    saveSettings(getStorage, settings);
    showNotice(notice, SWITCH_NOTICE_SECONDS);
  };
  listenForSoundKeys(window, {
    toggleMusic() {
      const music = !settings.music;
      change({ ...settings, music }, music ? 'Music on' : 'Music off');
    },
    toggleEffects() {
      const effects = !settings.effects;
      change({ ...settings, effects }, effects ? 'Sound effects on' : 'Sound effects off');
    },
  });

  for (const type of ['keydown', 'pointerdown'] as const) {
    window.addEventListener(type, () => {
      jukebox.unlock();
    });
  }
  window.addEventListener('focus', () => {
    jukebox.setFocused(true);
  });
  return jukebox;
}

function start(context: CanvasRenderingContext2D): void {
  const keyboard = createKeyboard(window);
  const jukebox = createSound();
  // Every run draws from this seed and hands on where it stopped, so no two runs are the same.
  let state = createTitle(Date.now() >>> 0);
  let view = createView();

  window.addEventListener('blur', () => {
    state = pause(state);
    jukebox.setFocused(false);
  });

  startLoop(
    () => {
      const result = step(state, keyboard.sample());
      state = result.state;
      view = advanceView(view, state, result.events);
      jukebox.advance(state, result.events);
    },
    () => {
      fitCanvas(context.canvas, window.devicePixelRatio);
      drawScene(context, state, view);
    },
  );
}

const context = document.querySelector<HTMLCanvasElement>('#game')?.getContext('2d');
if (context) {
  start(context);
} else {
  showProblem(
    'Hoshikaze needs a browser with Canvas 2D support. Try a current version of Chrome, Edge, Firefox or Safari.',
  );
}

import { FIELD } from './game/config';
import { createTitle, pause, step } from './game/step';
import { createKeyboard } from './input/keyboard';
import { startLoop } from './loop';
import { drawScene } from './render/scene';

function showProblem(text: string): void {
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = text;
  document.body.replaceChildren(message);
}

function start(context: CanvasRenderingContext2D): void {
  context.canvas.width = FIELD.widthPx;
  context.canvas.height = FIELD.heightPx;

  const keyboard = createKeyboard(window);
  // Every run draws from this seed and hands on where it stopped, so no two runs are the same.
  let state = createTitle(Date.now() >>> 0);

  window.addEventListener('blur', () => {
    state = pause(state);
  });

  startLoop(
    () => {
      state = step(state, keyboard.sample()).state;
    },
    () => {
      drawScene(context, state);
    },
  );
}

const context = document.querySelector<HTMLCanvasElement>('#game')?.getContext('2d');
if (context) {
  start(context);
} else {
  showProblem('Hoshikaze needs a browser with Canvas 2D support. Try a current version of Chrome, Edge, Firefox or Safari.');
}

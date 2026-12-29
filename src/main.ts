const canvas = document.querySelector<HTMLCanvasElement>('#game');
const context = canvas?.getContext('2d');

if (canvas && context) {
  canvas.width = 960;
  canvas.height = 540;
  context.fillStyle = '#f4f1ff';
  context.font = '48px system-ui, sans-serif';
  context.textAlign = 'center';
  context.fillText('Hoshikaze', 480, 270);
}

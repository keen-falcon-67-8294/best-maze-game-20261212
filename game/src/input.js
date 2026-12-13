// Keyboard and mouse: WASD/arrows walk, Shift sprints, the mouse aims the
// lantern beam and a click drops chalk (or presses the on-screen buttons).
export function createInput(canvas, view, onAction) {
  const input = {
    left: false, right: false, up: false, down: false, sprint: false,
    mouse: { x: view.width / 2, y: view.height / 2, inside: false },
  };
  const keyMap = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };
  window.addEventListener('keydown', (event) => {
    if (keyMap[event.code]) { input[keyMap[event.code]] = true; event.preventDefault(); }
    if (event.repeat) return;
    if (event.code === 'Space') { onAction('chalk'); event.preventDefault(); }
    if (event.code === 'KeyH') onAction('hint');
    if (event.code === 'KeyP' || event.code === 'Escape') onAction('pause');
    if (event.code === 'KeyM') onAction('mute');
    if (event.code === 'KeyR') onAction('restart');
    if (event.code === 'Enter') onAction('confirm');
    if (event.code === 'KeyN') onAction('next');
  });
  window.addEventListener('keyup', (event) => {
    if (keyMap[event.code]) input[keyMap[event.code]] = false;
  });
  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * view.width,
      y: ((event.clientY - rect.top) / rect.height) * view.height,
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    Object.assign(input.mouse, toView(event), { inside: true });
  });
  canvas.addEventListener('mouseleave', () => { input.mouse.inside = false; });
  canvas.addEventListener('mousedown', (event) => {
    Object.assign(input.mouse, toView(event), { inside: true });
    onAction('click', input.mouse);
  });
  return input;
}

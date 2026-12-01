// Emberwild input: WASD / arrows to move, mouse click to gather or attack,
// 1-4 craft, Q eat a berry, E use a poultice, Space / click to start, P pause,
// R restart after game over. The camera converts screen clicks to world points.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas, toWorld) {
  // Two key sets: `keys` is what is held right now (movement), `struck` is
  // every key pressed since the last poll, so a quick tap of 1/Q/E/R is
  // never lost between frames. A tap that lands and lifts inside one frame
  // must still craft, eat, or restart.
  const keys = new Set();
  const struck = new Set();
  const actions = { bits: 0 };
  let mouse = { x: 0, y: 0, clicked: false, wx: 0, wy: 0 };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    struck.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') actions.bits |= ACTION_CONFIRM;
    if (e.code === 'KeyP' || e.code === 'Escape') actions.bits |= ACTION_PAUSE;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    const w = toWorld(mouse.x, mouse.y);
    mouse.wx = w.x;
    mouse.wy = w.y;
    mouse.clicked = true;
    if (e.button === 0) actions.bits |= ACTION_CONFIRM;
  });

  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    return { x, y };
  }

  function takeActions() {
    const bits = actions.bits;
    actions.bits = 0;
    return bits;
  }

  function takeClick() {
    if (!mouse.clicked) return null;
    mouse.clicked = false;
    return { x: mouse.wx, y: mouse.wy, sx: mouse.x, sy: mouse.y };
  }

  // A struck key is consumed exactly once, whenever the game next polls.
  // Holding a key does not repeat it: the keydown handler ignores repeats,
  // and the strike is deleted here the first time it is read.
  function pressedOnce(codeName) {
    if (!struck.has(codeName)) return false;
    struck.delete(codeName);
    return true;
  }

  return { direction, takeActions, takeClick, pressedOnce, keys, get mouse() { return mouse; } };
}

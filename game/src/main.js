// Emberwild boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// Screens: title, play, paused, game over.
//
// ?seed=N fixes the world layout. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady (plus window.__shotResult) for screenshots.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_NIGHT } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// The renderer owns the real camera (it leans toward the mouse so threats
// ahead stay visible); clicks must be mapped through that same camera, or
// every click would land a lean-offset away from where the player aimed.
function toWorld(sx, sy) {
  const w = canvas.clientWidth || 1280;
  const h = canvas.clientHeight || 720;
  const cam = renderer.getCamera();
  return { x: cam.x - w / 2 + sx, y: cam.y - h / 2 + sy };
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const dark = world.darkness();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 1, world.score(), dark, null, world.state.elapsed + 4);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotResult = scene.result;
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toWorld);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`Game over. ${world.state.cause}. Survived ${world.state.day} days.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    // R restarts from the game-over screen without a click.
    if (input.pressedOnce('KeyR') && screen === SCREEN_OVER) startGame();
  }

  function handleKeys() {
    if (input.pressedOnce('Digit1')) world.craft('1');
    if (input.pressedOnce('Digit2')) world.craft('2');
    if (input.pressedOnce('Digit3')) world.craft('3');
    if (input.pressedOnce('Digit4')) world.craft('4');
    if (input.pressedOnce('KeyQ')) world.eatBerry();
    if (input.pressedOnce('KeyE')) world.usePoultice();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, 0, true);
      return;
    }
    const dir = input.direction();
    const events = world.step(STEP, dir.x, dir.y, false);
    const click = input.takeClick();
    if (click) world.clickAt(click.x, click.y);
    if (events & EVENT_NIGHT) announce(`Night ${world.state.day} — wolves hunt in the dark!`);
    else if (events & EVENT_HIT) announce(world.state.player.health < 30 ? 'Hurt badly — get to the fire!' : 'Hit!');
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) handleKeys();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // The renderer recomputes its camera every draw; click mapping reads it
    // fresh from there, so there is no second camera estimate to drift.
    renderer.draw(world.state, screen, best, world.score(), world.darkness(), input.mouse, world.state.elapsed);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Live-play handle for the test driver: state, screen and a debug hook.
  window.__ember = {
    world,
    screen: () => screen,
    state: () => world.state,
  };

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

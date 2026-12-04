// Starlight Salvage — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between four screens:
// title, play, paused and expedition complete.
//
// ?seed=N fixes the star chart. ?shot=start|play|scan|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed), audio);
const renderer = createRenderer(canvas);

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(text) {
  if (status) status.textContent = text;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest(), world.clock(), performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const pressed = input.consumePressed();
    if (pressed) audio.unlock();

    // A clicked point on the chart becomes a nav marker (screen -> world).
    const click = input.takeNavClick();
    if (click && screen === SCREEN_PLAY) {
      world.state.navTarget = renderer.screenToWorld(world.state, click.x, click.y);
    }

    if (screen === SCREEN_TITLE) {
      if (pressed & ACTION_CONFIRM) {
        screen = SCREEN_PLAY;
        world.addLog('Kestrel away. Scan a body before you mine.');
        announce('Expedition started. Scan planets, mine resources, deliver cargo at Harbor Station.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (pressed & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
      } else {
        accumulator += elapsed;
        let pendingPressed = pressed;
        while (accumulator >= STEP) {
          world.step(input, pendingPressed, STEP);
          pendingPressed = 0;
          accumulator -= STEP;
          if (world.state.over) break;
        }
        if (world.state.over) {
          screen = SCREEN_OVER;
          if (world.state.credits > best) {
            best = world.state.credits;
            saveBest(best);
          }
          announce(`Expedition complete. ${world.state.credits} credits, ${world.state.discoveries} discoveries.`);
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      if (pressed & ACTION_PAUSE) screen = SCREEN_PLAY;
    } else if (screen === SCREEN_OVER) {
      if (pressed & ACTION_RESTART) {
        window.location.search = `?seed=${Math.floor(Math.random() * 4294967296)}`;
      }
    }

    renderer.draw(world.state, screen, best, world.clock(), now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// Starlight Salvage — the screenshot scenes behind ?shot=start|play|scan|end.
// Each one plays the real rules forward from a seeded world (a scripted pilot
// flies the ship with the same keys a player uses), so every screenshot is a
// real render of the game's own code, never a mock-up.
import { ACTION_SCAN, ACTION_DELIVER } from './input.js';
import { MISSION_SECONDS, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// A scripted pilot: each step it recomputes which keys a player would hold to
// fly at a target, then the world steps with those keys.
function flyTo(world, tx, ty, maxSteps) {
  const keys = new Set();
  const input = { isHeld: (code) => keys.has(code) };
  for (let i = 0; i < maxSteps; i++) {
    const ship = world.state.ship;
    const dist = Math.hypot(tx - ship.x, ty - ship.y);
    if (dist < 130) return true;
    const desired = Math.atan2(ty - ship.y, tx - ship.x);
    const diff = angleDiff(desired, ship.angle);
    keys.clear();
    if (diff < -0.06) keys.add('KeyA');
    if (diff > 0.06) keys.add('KeyD');
    const speed = Math.hypot(ship.vx, ship.vy);
    if (Math.abs(diff) < 0.6 && (dist > 260 || speed < 130)) keys.add('KeyW');
    world.step(input, 0, STEP);
    if (world.state.over) return false;
  }
  return false;
}

function scanAndMine(world, body, units) {
  const keys = new Set();
  const input = { isHeld: (code) => keys.has(code) };
  world.step(input, ACTION_SCAN, STEP);
  // Mine while station-keeping: hold Space and fly a simple velocity controller
  // (brake toward a hover next to the body) so drift never carries the ship
  // out of mining range.
  let mined = 0;
  for (let i = 0; i < 60 * 14 && mined < units; i++) {
    const ship = world.state.ship;
    const before = world.state.cargo.length;
    const dx = body.x - ship.x;
    const dy = body.y - ship.y;
    const centreDist = Math.hypot(dx, dy) || 1;
    const edgeDist = centreDist - body.radius;
    const wantSpeed = edgeDist > 120 ? 60 : 0;
    const wantVx = (dx / centreDist) * wantSpeed;
    const wantVy = (dy / centreDist) * wantSpeed;
    const ax = wantVx - ship.vx;
    const ay = wantVy - ship.vy;
    const aMag = Math.hypot(ax, ay);
    keys.clear();
    keys.add('Space');
    if (aMag > 20) {
      const desired = Math.atan2(ay, ax);
      const diff = angleDiff(desired, ship.angle);
      if (diff < -0.06) keys.add('KeyA');
      if (diff > 0.06) keys.add('KeyD');
      if (Math.abs(diff) < 0.6) keys.add('KeyW');
    }
    world.step(input, 0, STEP);
    if (world.state.cargo.length > before) mined += 1;
    if (world.state.over) break;
  }
}

function nearestBodyTo(world, x, y) {
  let bestBody = null;
  let bestDist = Infinity;
  for (const body of world.state.bodies) {
    const d = Math.hypot(body.x - x, body.y - y);
    if (d < bestDist) { bestDist = d; bestBody = body; }
  }
  return bestBody;
}

export function stageShot(name, world) {
  const state = world.state;
  if (name === 'start') {
    world.addLog('Briefing: chart the system, scan 11 bodies, haul salvage home.');
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    const first = nearestBodyTo(world, state.ship.x, state.ship.y);
    flyTo(world, first.x, first.y, 60 * 45);
    scanAndMine(world, first, 2);
    // Head for a second, further body so the shot shows the ship under thrust.
    const second = world.state.bodies.find((b) => b.id !== first.id && b.kind !== 'Wreck');
    if (second) flyTo(world, second.x, second.y, 60 * 8);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'scan') {
    const wreck = world.state.bodies.find((b) => b.kind === 'Wreck');
    flyTo(world, wreck.x, wreck.y, 60 * 45);
    scanAndMine(world, wreck, 1);
    // Re-scan so the pulse is fresh when the screenshot is taken.
    const keys = new Set();
    world.step({ isHeld: (code) => keys.has(code) }, ACTION_SCAN, STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    const first = nearestBodyTo(world, state.ship.x, state.ship.y);
    flyTo(world, first.x, first.y, 60 * 45);
    scanAndMine(world, first, 3);
    flyTo(world, state.station.x, state.station.y, 60 * 45);
    const keys = new Set();
    const input = { isHeld: (code) => keys.has(code) };
    world.step(input, ACTION_DELIVER, STEP);
    const second = world.state.bodies.find((b) => b.id !== first.id);
    flyTo(world, second.x, second.y, 60 * 30);
    scanAndMine(world, second, 2);
    // Run the clock out: the expedition ends on time, with the haul banked.
    state.elapsed = MISSION_SECONDS - 0.05;
    world.step(input, 0, 0.1);
    return { screen: SCREEN_OVER };
  }
  return { screen: SCREEN_TITLE };
}

// Starlight Salvage — the world: the star chart, the ship, and the rules.
// One fixed-step update advances physics, scanning, mining, docking, hazards
// and the mission clock; the renderer only paints what this module holds.
import { ACTION_DELIVER, ACTION_REFUEL, ACTION_SCAN } from './input.js';
import {
  ASTEROID_DAMAGE,
  CARGO_MAX,
  DOCK_RANGE,
  FLARE_DAMAGE_PER_SECOND,
  FLARE_RADIUS,
  FUEL_BURN_PER_SECOND,
  FUEL_MAX,
  FUEL_REFUEL_AMOUNT,
  FUEL_REFUEL_COST,
  HULL_MAX,
  MINE_RANGE,
  MINE_SECONDS_PER_UNIT,
  MISSION_SECONDS,
  SCAN_BONUS_CREDITS,
  SCAN_RANGE,
  SHIP_DRAG,
  SHIP_RADIUS,
  SHIP_THRUST,
  SHIP_TURN,
  SUN,
  WORLD_H,
  WORLD_W,
} from './config.js';

export const EVENT_NONE = 0;

// The chart's bodies: eight planets and three wreck sites, each worth reaching.
const PLANET_DEFS = [
  { name: 'Veyla', kind: 'Ferric Rock', resource: 'Iron Ore', value: 8, radius: 46, color: '#b45309', color2: '#78350f', units: 4 },
  { name: 'Korthos', kind: 'Volcanic', resource: 'Sulfur', value: 10, radius: 40, color: '#dc2626', color2: '#7f1d1d', units: 4 },
  { name: 'Ilyndra', kind: 'Ice World', resource: 'Water Ice', value: 6, radius: 52, color: '#7dd3fc', color2: '#0369a1', units: 4, givesFuel: 8 },
  { name: 'Tarn', kind: 'Gas Giant', resource: 'Helium-3', value: 14, radius: 78, color: '#f59e0b', color2: '#92400e', units: 4, ring: true },
  { name: 'Ossuary', kind: 'Relic World', resource: 'Ancient Relic', value: 40, radius: 34, color: '#a78bfa', color2: '#4c1d95', units: 1 },
  { name: 'Mirren', kind: 'Crystal Field', resource: 'Crystal Shard', value: 18, radius: 44, color: '#67e8f9', color2: '#155e75', units: 4 },
  { name: 'Halcyon', kind: 'Ocean World', resource: 'Titanium Nodules', value: 22, radius: 56, color: '#38bdf8', color2: '#0c4a6e', units: 4 },
  { name: 'Brindle', kind: 'Barren Rock', resource: 'Nickel Ore', value: 9, radius: 38, color: '#a8a29e', color2: '#57534e', units: 4 },
];

const WRECK_DEFS = [
  { name: 'Derelict Freighter K-77', kind: 'Wreck', resource: 'Relic Artifact', value: 40, radius: 26, color: '#fbbf24', color2: '#92400e', units: 1 },
  { name: 'Ancient Probe', kind: 'Wreck', resource: 'Alien Alloy', value: 30, radius: 22, color: '#c084fc', color2: '#581c87', units: 1 },
  { name: 'Lost Colony Pod', kind: 'Wreck', resource: 'Survival Cache', value: 25, radius: 24, color: '#34d399', color2: '#064e3b', units: 1 },
];

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random, audio) {
  const stars = [];
  for (let i = 0; i < 320; i++) {
    stars.push({ x: random.range(0, WORLD_W), y: random.range(0, WORLD_H), r: random.range(0.5, 1.8), tw: random.range(0, Math.PI * 2) });
  }
  const nebulae = [];
  for (let i = 0; i < 6; i++) {
    nebulae.push({ x: random.range(200, WORLD_W - 200), y: random.range(200, WORLD_H - 200), r: random.range(260, 520), color: random.pick(['rgba(99,102,241,0.10)', 'rgba(168,85,247,0.08)', 'rgba(56,189,248,0.08)']) });
  }

  const bodies = [];
  // Keep every body inside the chart with room to fly around it: an orbit
  // point that would fall outside the world is pulled back to the margin.
  const clampToChart = (x, y) => ({
    x: Math.max(140, Math.min(WORLD_W - 140, x)),
    y: Math.max(140, Math.min(WORLD_H - 140, y)),
  });
  PLANET_DEFS.forEach((def, i) => {
    const angle = (i / PLANET_DEFS.length) * Math.PI * 2 + random.range(-0.25, 0.25);
    const orbit = 400 + i * 135 + random.range(-40, 40);
    const pos = clampToChart(SUN.x + Math.cos(angle) * orbit, SUN.y + Math.sin(angle) * orbit);
    bodies.push({
      ...def,
      ...pos,
      id: `planet-${i}`,
      scanned: false,
      seed: random.next(),
    });
  });
  WRECK_DEFS.forEach((def, i) => {
    const angle = random.range(0, Math.PI * 2);
    const orbit = random.range(500, 1550);
    const pos = clampToChart(SUN.x + Math.cos(angle) * orbit, SUN.y + Math.sin(angle) * orbit);
    bodies.push({
      ...def,
      ...pos,
      id: `wreck-${i}`,
      scanned: false,
      seed: random.next(),
    });
  });

  const station = { name: 'Harbor Station', x: 480, y: 2050, radius: 54 };

  const asteroids = [];
  for (let i = 0; i < 64; i++) {
    const angle = random.range(0, Math.PI * 2);
    const orbit = random.range(950, 1150);
    asteroids.push({
      x: SUN.x + Math.cos(angle) * orbit,
      y: SUN.y + Math.sin(angle) * orbit,
      r: random.range(8, 22),
      orbit,
      angle,
      orbitSpeed: random.range(0.008, 0.02) * (random.next() < 0.5 ? 1 : -1),
      rot: random.range(0, Math.PI * 2),
      rotSpeed: random.range(-0.4, 0.4),
      seed: random.next(),
    });
  }

  const state = {
    ship: { x: station.x, y: station.y - 90, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false },
    bodies,
    station,
    asteroids,
    stars,
    nebulae,
    log: [],
    credits: 0,
    deliveredCount: 0,
    deliveredCredits: 0,
    fuel: FUEL_MAX,
    hull: HULL_MAX,
    cargo: [],
    elapsed: 0,
    discoveries: 0,
    over: false,
    overReason: null,
    scanAnim: null, // {x, y, t} expanding ring after a scan
    mineProgress: 0,
    mineTargetId: null,
    navTarget: null,
    invulnerableUntil: 0,
    best: 0,
  };

  function addLog(text) {
    state.log.push({ t: state.elapsed, text });
    if (state.log.length > 40) state.log.shift();
  }

  function nearestBody(maxRange) {
    let bestBody = null;
    let bestDist = Infinity;
    for (const body of state.bodies) {
      const d = distance(state.ship.x, state.ship.y, body.x, body.y) - body.radius;
      if (d < maxRange && d < bestDist) {
        bestDist = d;
        bestBody = body;
      }
    }
    return bestBody;
  }

  function clock() {
    return Math.max(0, MISSION_SECONDS - state.elapsed);
  }

  function step(input, pressed, dt) {
    if (state.over) return;
    state.elapsed += dt;
    if (clock() <= 0) {
      state.over = true;
      state.overReason = 'time';
      addLog('Expedition window closed — returning to Harbor Station.');
      return;
    }

    const ship = state.ship;
    // Steering: A / Left turn left, D / Right turn right; W / Up thrusts.
    let turn = 0;
    if (input.isHeld('ArrowLeft') || input.isHeld('KeyA')) turn -= 1;
    if (input.isHeld('ArrowRight') || input.isHeld('KeyD')) turn += 1;
    ship.angle += turn * SHIP_TURN * dt;
    const wantThrust = (input.isHeld('ArrowUp') || input.isHeld('KeyW')) && state.fuel > 0;
    ship.thrusting = wantThrust;
    if (wantThrust) {
      ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dt;
      ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dt;
      state.fuel = Math.max(0, state.fuel - FUEL_BURN_PER_SECOND * dt);
    }
    const drag = Math.exp(-SHIP_DRAG * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD_W - 20) { ship.x = WORLD_W - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD_H - 20) { ship.y = WORLD_H - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // Asteroids drift on their orbits; a hit damages the hull and bounces the ship.
    for (const rock of state.asteroids) {
      rock.angle += rock.orbitSpeed * dt;
      rock.rot += rock.rotSpeed * dt;
      rock.x = SUN.x + Math.cos(rock.angle) * rock.orbit;
      rock.y = SUN.y + Math.sin(rock.angle) * rock.orbit;
      if (state.elapsed > state.invulnerableUntil) {
        const d = distance(ship.x, ship.y, rock.x, rock.y);
        if (d < rock.r + SHIP_RADIUS) {
          state.hull = Math.max(0, state.hull - ASTEROID_DAMAGE);
          state.invulnerableUntil = state.elapsed + 0.6;
          const push = Math.atan2(ship.y - rock.y, ship.x - rock.x);
          ship.vx += Math.cos(push) * 160;
          ship.vy += Math.sin(push) * 160;
          addLog(`Hull strike! Asteroid impact — hull ${Math.round(state.hull)}%.`);
          audio.alarm();
          if (state.hull <= 0) {
            state.over = true;
            state.overReason = 'hull';
            addLog('Hull breached — the Kestrel is adrift. Expedition over.');
            return;
          }
        }
      }
    }

    // The sun's flare ring burns the hull.
    if (distance(ship.x, ship.y, SUN.x, SUN.y) < FLARE_RADIUS) {
      state.hull = Math.max(0, state.hull - FLARE_DAMAGE_PER_SECOND * dt);
      if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) audio.alarm();
      if (state.hull <= 0) {
        state.over = true;
        state.overReason = 'hull';
        addLog('Caught in the solar flare — hull gone. Expedition over.');
        return;
      }
    }

    // Scan: E near a body reveals what it holds; the first scan pays a survey bonus.
    if (pressed & ACTION_SCAN) { // scan key
      const body = nearestBody(SCAN_RANGE);
      if (body) {
        state.scanAnim = { x: body.x, y: body.y, t: 0 };
        audio.scanPing();
        if (!body.scanned) {
          body.scanned = true;
          state.discoveries += 1;
          state.credits += SCAN_BONUS_CREDITS;
          addLog(`Discovered ${body.name} (${body.kind}) — ${body.resource} detected, +${SCAN_BONUS_CREDITS} cr survey.`);
          audio.discover();
        } else {
          addLog(`Scan: ${body.name} — ${body.resource}, ${body.units} unit${body.units === 1 ? '' : 's'} left.`);
        }
      }
    }

    // Mine: hold Space near a scanned body to pull its resource aboard.
    const mineBody = nearestBody(MINE_RANGE);
    const mining = input.isHeld('Space') && mineBody && mineBody.scanned && mineBody.units > 0 && state.cargo.length < CARGO_MAX;
    if (mining) {
      state.mineTargetId = mineBody.id;
      state.mineProgress += dt;
      if (Math.floor(state.mineProgress * 4) !== Math.floor((state.mineProgress - dt) * 4)) audio.mineTick();
      if (state.mineProgress >= MINE_SECONDS_PER_UNIT) {
        state.mineProgress = 0;
        mineBody.units -= 1;
        state.cargo.push({ resource: mineBody.resource, value: mineBody.value });
        if (mineBody.givesFuel) state.fuel = Math.min(FUEL_MAX, state.fuel + mineBody.givesFuel);
        addLog(`Mined 1 ${mineBody.resource} from ${mineBody.name} (${state.cargo.length}/${CARGO_MAX} cargo).`);
        if (mineBody.units === 0) addLog(`${mineBody.name} is tapped out.`);
        if (state.cargo.length >= CARGO_MAX) addLog('Cargo full — haul it back to Harbor Station.');
      }
    } else {
      state.mineProgress = 0;
      state.mineTargetId = null;
    }

    // Docking: at Harbor Station, D delivers cargo, F buys fuel.
    const docked = distance(ship.x, ship.y, station.x, station.y) < DOCK_RANGE + station.radius;
    if (docked) {
      if ((pressed & ACTION_DELIVER) && state.cargo.length > 0) { // deliver key
        const total = state.cargo.reduce((sum, c) => sum + c.value, 0);
        state.credits += total;
        state.deliveredCount += 1;
        state.deliveredCredits += total;
        addLog(`Delivered ${state.cargo.length} cargo at Harbor Station — +${total} cr.`);
        state.cargo = [];
        audio.deliver();
      }
      if ((pressed & ACTION_REFUEL) && state.credits >= FUEL_REFUEL_COST && state.fuel < FUEL_MAX) { // refuel key
        state.credits -= FUEL_REFUEL_COST;
        state.fuel = Math.min(FUEL_MAX, state.fuel + FUEL_REFUEL_AMOUNT);
        addLog(`Refuelled +${FUEL_REFUEL_AMOUNT} fuel for ${FUEL_REFUEL_COST} cr.`);
        audio.deliver();
      }
    }

    if (state.scanAnim) {
      state.scanAnim.t += dt;
      if (state.scanAnim.t > 1.2) state.scanAnim = null;
    }
  }

  return { state, step, clock, addLog, nearestBody };
}

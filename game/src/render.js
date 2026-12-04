// Starlight Salvage — the renderer. One canvas, painted every frame: the star
// chart (stars, nebulae, sun, planets, wrecks, asteroids, station, ship), then
// the HUD (clock, credits, fuel, hull, cargo, discovery log, minimap) and the
// screen overlays (title, paused, expedition complete).
import { CARGO_MAX, FUEL_MAX, HULL_MAX, PALETTE, SUN, WORLD_H, WORLD_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function formatLogTime(elapsed) {
  const s = Math.floor(elapsed);
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h };
  }

  function camera(state, w, h) {
    const ship = state.ship;
    const x = Math.max(0, Math.min(WORLD_W - w, ship.x - w / 2));
    const y = Math.max(0, Math.min(WORLD_H - h, ship.y - h / 2));
    return { x, y };
  }

  function drawBackground(cam, w, h, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, PALETTE.spaceTop);
    grad.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return grad;
  }

  function drawNebulae(state, cam) {
    for (const neb of state.nebulae) {
      const x = neb.x - cam.x;
      const y = neb.y - cam.y;
      const g = ctx.createRadialGradient(x, y, 0, x, y, neb.r);
      g.addColorStop(0, neb.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, neb.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStars(state, cam, time) {
    for (const star of state.stars) {
      const x = star.x - cam.x;
      const y = star.y - cam.y;
      if (x < -4 || x > canvas.width + 4 || y < -4 || y > canvas.height + 4) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.5 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSun(cam) {
    const x = SUN.x - cam.x;
    const y = SUN.y - cam.y;
    const glow = ctx.createRadialGradient(x, y, SUN.radius * 0.4, x, y, SUN.radius * 2.6);
    glow.addColorStop(0, 'rgba(251,191,36,0.55)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, SUN.radius * 2.6, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(x - 20, y - 20, 10, x, y, SUN.radius);
    body.addColorStop(0, '#fef3c7');
    body.addColorStop(0.6, '#fbbf24');
    body.addColorStop(1, '#ea580c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, SUN.radius, 0, Math.PI * 2);
    ctx.fill();
    // Flare danger ring.
    ctx.strokeStyle = 'rgba(251,113,133,0.5)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 320, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(251,113,133,0.9)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SOLAR FLARE ZONE', x, y - 330);
  }

  function drawBody(body, cam, time) {
    const x = body.x - cam.x;
    const y = body.y - cam.y;
    if (x < -160 || x > canvas.width + 160 || y < -160 || y > canvas.height + 160) return;
    if (body.ring) {
      ctx.strokeStyle = 'rgba(253,230,138,0.7)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(x, y, body.radius * 1.7, body.radius * 0.45, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(x - body.radius * 0.35, y - body.radius * 0.35, body.radius * 0.1, x, y, body.radius);
    g.addColorStop(0, body.color);
    g.addColorStop(1, body.color2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, body.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface detail: a few seeded craters / bands.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 4; i++) {
      const a = body.seed * 40 + i * 1.7;
      const cx = x + Math.cos(a) * body.radius * 0.5;
      const cy = y + Math.sin(a * 1.3) * body.radius * 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, body.radius * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.kind === 'Wreck') {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, body.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Label: name when scanned, "???" when not, plus what it holds once known.
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = body.scanned ? '#e2e8f0' : '#94a3b8';
    ctx.fillText(body.scanned ? body.name : '???', x, y - body.radius - 10);
    if (body.scanned) {
      ctx.font = '11px monospace';
      ctx.fillStyle = body.units > 0 ? '#a5f3fc' : '#64748b';
      ctx.fillText(`${body.resource} · ${body.units} left`, x, y + body.radius + 16);
    }
  }

  function drawStation(station, cam, time) {
    const x = station.x - cam.x;
    const y = station.y - cam.y;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(125,211,252,0.15)';
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.4);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(station.radius - 14, -3, 22, 6);
    }
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('HARBOR STATION', x, y - station.radius - 10);
  }

  function drawAsteroids(state, cam) {
    ctx.fillStyle = '#78716c';
    for (const rock of state.asteroids) {
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -40 || x > canvas.width + 40 || y < -40 || y > canvas.height + 40) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.rot);
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rr = rock.r * (0.75 + 0.25 * Math.sin(rock.seed * 20 + i * 2.4));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawShip(state, cam, time) {
    const ship = state.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 14 + Math.sin(time * 40) * 5;
      const fg = ctx.createLinearGradient(-12, 0, -12 - flick - 10, 0);
      fg.addColorStop(0, 'rgba(251,191,36,0.95)');
      fg.addColorStop(1, 'rgba(234,88,12,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flick - 10, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Nav target line from the ship.
    if (state.navTarget) {
      ctx.strokeStyle = 'rgba(255,209,102,0.7)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(state.navTarget.x - cam.x, state.navTarget.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,209,102,0.9)';
      ctx.beginPath();
      ctx.arc(state.navTarget.x - cam.x, state.navTarget.y - cam.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Scan pulse.
    if (state.scanAnim) {
      const p = state.scanAnim.t / 1.2;
      ctx.strokeStyle = `rgba(103,232,249,${1 - p})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.scanAnim.x - cam.x, state.scanAnim.y - cam.y, 20 + p * 160, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Mining beam.
    if (state.mineTargetId) {
      const target = state.bodies.find((b) => b.id === state.mineTargetId);
      if (target) {
        ctx.strokeStyle = 'rgba(74,222,128,0.8)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(target.x - cam.x, target.y - cam.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  function bar(x, y, w, h, fraction, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y + h - 4);
  }

  function drawHud(state, clockSeconds, w, h, screen) {
    // Top bar.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(0, 0, w, 46);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.lineTo(w, 46);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('STARLIGHT SALVAGE', 12, 19);
    ctx.font = '12px monospace';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(`SKIFF KESTREL`, 12, 36);
    ctx.textAlign = 'center';
    ctx.fillStyle = clockSeconds <= 30 ? PALETTE.danger : PALETTE.hudText;
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`T-${formatClock(clockSeconds)}`, w / 2, 24);
    ctx.font = '11px monospace';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('MISSION CLOCK', w / 2, 39);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${state.credits} cr`, w - 12, 24);
    ctx.font = '11px monospace';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(`DISCOVERIES ${state.discoveries}/11`, w - 12, 39);

    // Fuel + hull bars, bottom-left.
    bar(12, h - 52, 180, 16, state.fuel / FUEL_MAX, PALETTE.fuel, `FUEL ${Math.round(state.fuel)}`);
    bar(12, h - 30, 180, 16, state.hull / HULL_MAX, PALETTE.hull, `HULL ${Math.round(state.hull)}%`);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`CARGO ${state.cargo.length}/${CARGO_MAX}`, 200, h - 38);
    for (let i = 0; i < CARGO_MAX; i++) {
      ctx.fillStyle = i < state.cargo.length ? PALETTE.accent : 'rgba(255,255,255,0.18)';
      ctx.fillRect(200 + i * 18, h - 30, 14, 10);
    }

    // Discovery log, right side.
    const logW = 300;
    const logX = w - logW - 12;
    const logY = 58;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(logX, logY, logW, 190);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.strokeRect(logX, logY, logW, 190);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('— DISCOVERY LOG —', logX + 10, logY + 18);
    ctx.font = '11px monospace';
    const entries = state.log.slice(-5);
    let y = logY + 40;
    const wrapText = (text, maxChars) => {
      const words = text.split(' ');
      const lines = [''];
      for (const word of words) {
        const cur = lines[lines.length - 1];
        if ((cur + ' ' + word).trim().length > maxChars && cur !== '') lines.push(word);
        else lines[lines.length - 1] = (cur + ' ' + word).trim();
      }
      return lines.slice(0, 2);
    };
    if (entries.length === 0) {
      ctx.fillStyle = PALETTE.hudDim;
      ctx.fillText('No discoveries yet. Fly to a', logX + 10, y);
      ctx.fillText('body and press E to scan it.', logX + 10, y + 16);
    }
    for (const entry of entries) {
      if (y > logY + 168) break;
      const lines = wrapText(entry.text, 32);
      ctx.fillStyle = PALETTE.hudDim;
      ctx.fillText(formatLogTime(entry.t), logX + 10, y);
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(lines[0], logX + 64, y);
      if (lines[1]) ctx.fillText(lines[1], logX + 64, y + 12);
      y += lines[1] ? 28 : 20;
    }

    // Minimap, bottom-right.
    const mmW = 180;
    const mmH = 128;
    const mmX = w - mmW - 12;
    const mmY = h - mmH - 12;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(mmX, mmY, mmW, mmH);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.strokeRect(mmX, mmY, mmW, mmH);
    const sx = mmW / WORLD_W;
    const sy = mmH / WORLD_H;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(mmX + SUN.x * sx, mmY + SUN.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    for (const body of state.bodies) {
      ctx.fillStyle = body.scanned ? body.color : '#64748b';
      ctx.beginPath();
      ctx.arc(mmX + body.x * sx, mmY + body.y * sy, body.kind === 'Wreck' ? 2.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(mmX + state.station.x * sx - 3, mmY + state.station.y * sy - 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    const px = mmX + state.ship.x * sx;
    const py = mmY + state.ship.y * sy;
    ctx.beginPath();
    ctx.moveTo(px + 5, py);
    ctx.lineTo(px - 4, py - 4);
    ctx.lineTo(px - 4, py + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('CHART', mmX + 4, mmY + 12);

    if (screen === SCREEN_PLAY) drawPrompts(state, w, h);
  }

  function drawPrompts(state, w, h) {
    const ship = state.ship;
    const docked = Math.hypot(ship.x - state.station.x, ship.y - state.station.y) < 110 + state.station.radius;
    let prompt = null;
    if (docked) {
      prompt = state.cargo.length > 0
        ? 'D — Deliver cargo   ·   F — Refuel 25 fuel (5 cr)'
        : 'Docked at Harbor Station   ·   F — Refuel 25 fuel (5 cr)';
    } else {
      let nearest = null;
      let nearestD = Infinity;
      for (const body of state.bodies) {
        const d = Math.hypot(ship.x - body.x, ship.y - body.y) - body.radius;
        if (d < nearestD) { nearestD = d; nearest = body; }
      }
      if (nearest && nearestD < 170 && !nearest.scanned) prompt = `E — Scan ${nearest.name} (${nearest.kind})`;
      else if (nearest && nearestD < 150 && nearest.scanned && nearest.units > 0) {
        prompt = state.cargo.length >= CARGO_MAX
          ? 'Cargo full — return to Harbor Station (D to deliver)'
          : `Hold SPACE — Mine ${nearest.resource} (${nearest.units} left)`;
      } else if (nearest && nearestD < 150 && nearest.scanned && nearest.units === 0) {
        prompt = `${nearest.name} is tapped out — find another body`;
      }
    }
    if (state.fuel <= 15 && !docked) {
      prompt = (prompt ? prompt + '   ·   ' : '') + 'LOW FUEL — reach Harbor Station or mine ice on Ilyndra';
    }
    if (!prompt) {
      prompt = 'W/↑ thrust · A/D steer · E scan · SPACE mine · Click chart to set a nav marker';
    }
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(prompt).width + 24;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect((w - tw) / 2, h - 92, tw, 28);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.strokeRect((w - tw) / 2, h - 92, tw, 28);
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(prompt, w / 2, h - 73);
  }

  function overlayPanel(title, lines, w, h, accent) {
    ctx.fillStyle = 'rgba(3, 7, 18, 0.72)';
    ctx.fillRect(0, 0, w, h);
    const pw = 620;
    const ph = 90 + lines.length * 26;
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = accent || PALETTE.hudBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || PALETTE.accent;
    ctx.font = 'bold 30px monospace';
    ctx.fillText(title, w / 2, py + 48);
    ctx.font = '14px monospace';
    ctx.fillStyle = PALETTE.hudText;
    lines.forEach((line, i) => ctx.fillText(line, w / 2, py + 84 + i * 26));
  }

  function screenToWorld(state, sx, sy) {
    const { w, h } = resize();
    const cam = camera(state, w, h);
    return { x: sx + cam.x, y: sy + cam.y };
  }

  function draw(state, screen, best, clockSeconds, time) {
    const { w, h } = resize();
    const cam = camera(state, w, h);
    drawBackground(cam, w, h, time);
    drawNebulae(state, cam);
    drawStars(state, cam, time);
    drawSun(cam);
    drawAsteroids(state, cam);
    for (const body of state.bodies) drawBody(body, cam, time);
    drawStation(state.station, cam, time);
    drawShip(state, cam, time);
    drawHud(state, clockSeconds, w, h, screen);

    if (screen === SCREEN_TITLE) {
      overlayPanel('STARLIGHT SALVAGE', [
        'Pilot the skiff Kestrel across a living star chart.',
        'Scan planets and wrecks, mine what they hold, haul it home.',
        'Fuel burns. The clock runs. The flare ring bites.',
        '',
        'W / ↑ thrust      A / D steer      E scan      SPACE mine (hold)',
        'D deliver at Harbor Station      F refuel (5 cr)      P pause',
        `Best expedition so far: ${best} credits`,
        '',
        'Press ENTER to launch',
      ], w, h, PALETTE.accent);
    } else if (screen === SCREEN_PAUSED) {
      overlayPanel('PAUSED', ['The chart waits. Press P or ESC to resume.'], w, h);
    } else if (screen === SCREEN_OVER) {
      const reason = state.overReason === 'hull'
        ? 'The Kestrel did not come home.'
        : 'The expedition window has closed.';
      overlayPanel('EXPEDITION COMPLETE', [
        reason,
        '',
        `Credits earned: ${state.credits}   ·   Discoveries: ${state.discoveries} / 11`,
        `Cargo delivered: ${state.deliveredCount} loads for ${state.deliveredCredits} cr`,
        `Best expedition: ${Math.max(best, state.credits)} credits`,
        '',
        'Press R to fly again',
      ], w, h, PALETTE.accent);
    }
  }

  return { draw, resize, screenToWorld };
}

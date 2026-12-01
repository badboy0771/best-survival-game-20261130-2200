// Emberwild renderer: one canvas, painted in world space with a camera that
// follows the player and always shows the danger before it arrives (the view
// leans toward the mouse). Day sky is warm green, night is deep blue with
// firelight pools around the player and every campfire. The HUD is drawn in
// the same hand-painted style as the world: health and hunger bars, the day
// clock, a small inventory, the crafting bar, and a wolf warning.
import { WORLD, VIEW, PLAYER, RECIPES, FIRE, WOLF } from './config.js';
import { KIND_TREE, KIND_ROCK, KIND_BUSH } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let w = VIEW.width;
  let h = VIEW.height;
  let cam = { x: WORLD.width / 2, y: WORLD.height / 2 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth || VIEW.width;
    h = canvas.clientHeight || VIEW.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cameraFor(state, mouse) {
    const p = state.player;
    // Lean the camera a little toward the mouse so threats ahead are visible.
    const leanX = mouse ? (mouse.x - w / 2) * 0.18 : 0;
    const leanY = mouse ? (mouse.y - h / 2) * 0.18 : 0;
    cam.x = clamp(p.x + leanX, w / 2 - 60, WORLD.width - w / 2 + 60);
    cam.y = clamp(p.y + leanY, h / 2 - 60, WORLD.height - h / 2 + 60);
    if (WORLD.width < w) cam.x = WORLD.width / 2;
    if (WORLD.height < h) cam.y = WORLD.height / 2;
    return cam;
  }

  // The live camera centre, for mapping screen clicks back into the world.
  function getCamera() {
    return { x: cam.x, y: cam.y };
  }

  function skyColor(dark) {
    // Dawn gold -> day green-blue -> dusk orange -> night indigo.
    if (dark < 0.05) return '#aee2a0';
    if (dark < 0.3) return '#8fce96';
    if (dark < 0.6) return '#e07840';
    return '#1b2a52';
  }

  function drawGround(c, dark) {
    const g = c.createLinearGradient(0, cam.y - h / 2, 0, cam.y + h / 2);
    g.addColorStop(0, dark > 0.6 ? '#16241c' : '#5d9b4e');
    g.addColorStop(1, dark > 0.6 ? '#101c16' : '#4a8a42');
    c.fillStyle = g;
    c.fillRect(cam.x - w / 2, cam.y - h / 2, w, h);
    // Grass tufts, cheap and everywhere.
    c.strokeStyle = dark > 0.6 ? 'rgba(120,180,120,0.25)' : 'rgba(30,90,30,0.35)';
    c.lineWidth = 2;
    for (let i = 0; i < 130; i += 1) {
      const gx = ((i * 173.3) % WORLD.width);
      const gy = ((i * 311.7) % WORLD.height);
      if (gx < cam.x - w / 2 - 20 || gx > cam.x + w / 2 + 20) continue;
      if (gy < cam.y - h / 2 - 20 || gy > cam.y + h / 2 + 20) continue;
      c.beginPath();
      c.moveTo(gx, gy);
      c.lineTo(gx + 4, gy - 7);
      c.moveTo(gx + 6, gy);
      c.lineTo(gx + 10, gy - 6);
      c.stroke();
    }
  }

  function drawDecor(c, state) {
    for (const d of state.decor) {
      if (d.x < cam.x - w / 2 - 60 || d.x > cam.x + w / 2 + 60) continue;
      if (d.y < cam.y - h / 2 - 60 || d.y > cam.y + h / 2 + 60) continue;
      if (d.kind === 'pond') {
        c.fillStyle = '#3f7fb5';
        c.beginPath();
        c.ellipse(d.x, d.y, 150, 90, 0.3, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.beginPath();
        c.ellipse(d.x - 30, d.y - 18, 70, 22, 0.3, 0, TAU);
        c.fill();
      } else if (d.kind === 'flower') {
        c.fillStyle = d.hue > 0.5 ? '#ff9ec6' : '#ffd166';
        c.beginPath();
        c.arc(d.x, d.y, 4, 0, TAU);
        c.fill();
        c.fillStyle = '#fff3c4';
        c.beginPath();
        c.arc(d.x, d.y, 1.8, 0, TAU);
        c.fill();
      } else if (d.kind === 'mushroom') {
        c.fillStyle = '#e4572e';
        c.beginPath();
        c.arc(d.x, d.y - 2, 6, Math.PI, 0);
        c.fill();
        c.fillStyle = '#f5e6c8';
        c.fillRect(d.x - 2, d.y - 2, 4, 6);
      } else if (d.kind === 'pebble') {
        c.fillStyle = '#8a8f98';
        c.beginPath();
        c.arc(d.x, d.y, 4, 0, TAU);
        c.fill();
      } else {
        c.strokeStyle = '#3e7d34';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(d.x, d.y);
        c.lineTo(d.x + 3, d.y - 8);
        c.stroke();
      }
    }
  }

  function drawNode(c, n, time) {
    const sway = Math.sin(time * 1.4 + n.sway) * 0.05;
    if (n.kind === KIND_TREE) {
      const dmg = n.maxHits - n.hits;
      c.fillStyle = '#6b4a2f';
      c.fillRect(n.x - 6, n.y - 6, 12, 22);
      c.save();
      c.translate(n.x, n.y - 8);
      c.rotate(sway);
      c.fillStyle = dmg > 0 ? '#2e6b34' : '#2f7d3a';
      c.beginPath();
      c.moveTo(0, -52);
      c.lineTo(-26, 4);
      c.lineTo(26, 4);
      c.closePath();
      c.fill();
      c.fillStyle = '#3a9a48';
      c.beginPath();
      c.moveTo(0, -40);
      c.lineTo(-18, -6);
      c.lineTo(18, -6);
      c.closePath();
      c.fill();
      c.restore();
      if (dmg > 0) {
        c.fillStyle = '#fff';
        c.font = 'bold 13px sans-serif';
        c.textAlign = 'center';
        c.fillText('×'.repeat(dmg), n.x, n.y - 58);
      }
    } else if (n.kind === KIND_ROCK) {
      c.fillStyle = '#7d838d';
      c.beginPath();
      c.ellipse(n.x, n.y, n.r, n.r * 0.72, 0.2, 0, TAU);
      c.fill();
      c.fillStyle = '#a9b0bb';
      c.beginPath();
      c.ellipse(n.x - 6, n.y - 6, n.r * 0.55, n.r * 0.35, 0.2, 0, TAU);
      c.fill();
      if (n.hits < n.maxHits) {
        c.strokeStyle = '#fff';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(n.x - 8, n.y - 10);
        c.lineTo(n.x + 6, n.y + 4);
        c.stroke();
      }
    } else if (n.kind === KIND_BUSH && n.grown) {
      c.fillStyle = '#2c6e35';
      c.beginPath();
      c.arc(n.x - 10, n.y, 13, 0, TAU);
      c.arc(n.x + 10, n.y, 13, 0, TAU);
      c.arc(n.x, n.y - 8, 14, 0, TAU);
      c.fill();
      c.fillStyle = '#ff4d6d';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU + n.sway;
        c.beginPath();
        c.arc(n.x + Math.cos(a) * 11, n.y - 3 + Math.sin(a) * 8, 3.4, 0, TAU);
        c.fill();
      }
    }
  }

  function drawFire(c, f) {
    const flick = 1 + Math.sin(f.t * 9) * 0.12 + Math.sin(f.t * 23) * 0.06;
    // Stone ring.
    c.fillStyle = '#8d9099';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      c.beginPath();
      c.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 14, 5, 0, TAU);
      c.fill();
    }
    // Logs.
    c.strokeStyle = '#5a3a22';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(f.x - 12, f.y + 6);
    c.lineTo(f.x + 12, f.y - 4);
    c.moveTo(f.x + 12, f.y + 6);
    c.lineTo(f.x - 12, f.y - 4);
    c.stroke();
    // Flame.
    c.fillStyle = '#ff9f1c';
    c.beginPath();
    c.moveTo(f.x, f.y - 30 * flick);
    c.quadraticCurveTo(f.x + 13, f.y - 6, f.x + 5, f.y + 6);
    c.quadraticCurveTo(f.x, f.y + 10, f.x - 5, f.y + 6);
    c.quadraticCurveTo(f.x - 13, f.y - 6, f.x, f.y - 30 * flick);
    c.fill();
    c.fillStyle = '#ffe66d';
    c.beginPath();
    c.moveTo(f.x, f.y - 18 * flick);
    c.quadraticCurveTo(f.x + 7, f.y - 2, f.x, f.y + 6);
    c.quadraticCurveTo(f.x - 7, f.y - 2, f.x, f.y - 18 * flick);
    c.fill();
  }

  function drawFence(c, f) {
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.angle);
    c.fillStyle = '#8a5a33';
    c.fillRect(-44, -7, 88, 14);
    c.fillStyle = '#a9743f';
    c.fillRect(-44, -7, 88, 5);
    c.fillStyle = '#6b4423';
    for (const px of [-38, -13, 13, 38]) c.fillRect(px - 3, -11, 6, 22);
    c.restore();
  }

  function drawPlayer(c, p, time) {
    const bob = p.moving ? Math.sin(time * 11) * 2 : Math.sin(time * 2) * 1;
    c.save();
    c.translate(p.x, p.y + bob * 0.3);
    // Shadow.
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.ellipse(0, 13, 15, 5, 0, 0, TAU);
    c.fill();
    // Cloak body.
    c.fillStyle = p.hurtTimer > 0 && Math.floor(time * 12) % 2 === 0 ? '#ff6b6b' : '#3f7d4e';
    c.beginPath();
    c.moveTo(0, -14);
    c.quadraticCurveTo(14, -4, 12, 12);
    c.lineTo(-12, 12);
    c.quadraticCurveTo(-14, -4, 0, -14);
    c.fill();
    // Hood + face.
    c.fillStyle = '#2c5a37';
    c.beginPath();
    c.arc(0, -16, 10, 0, TAU);
    c.fill();
    c.fillStyle = '#f2c9a0';
    c.beginPath();
    c.arc(Math.cos(p.face) * 3, -16 + Math.sin(p.face) * 3, 6, 0, TAU);
    c.fill();
    // Spear in hand when crafted, or a hatchet swing arc.
    if (p.swing > 0) {
      const prog = 1 - p.swing / 0.22;
      const a = p.swingAngle - 0.9 + prog * 1.8;
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 34, a - 0.35, a + 0.35);
      c.stroke();
    }
    c.restore();
  }

  function drawWolf(c, w, time) {
    const run = Math.sin(time * 10 + w.phase) * 3;
    const coat = w.kind === 'black' ? '#2b2b33' : w.kind === 'brown' ? '#6b4a2f' : '#5a5f6b';
    c.save();
    c.translate(w.x, w.y);
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.ellipse(0, 11, 16, 5, 0, 0, TAU);
    c.fill();
    c.rotate(w.face || 0);
    if (w.flash > 0) c.globalAlpha = 0.6;
    c.fillStyle = coat;
    c.beginPath();
    c.ellipse(0, 0, 20, 10, 0, 0, TAU);
    c.fill();
    // Head, ears, snout.
    c.beginPath();
    c.arc(18, 0, 9, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(14, -7);
    c.lineTo(17, -14);
    c.lineTo(20, -6);
    c.closePath();
    c.fill();
    c.fillStyle = '#3a3f4a';
    c.beginPath();
    c.ellipse(27, 0, 6, 4, 0, 0, TAU);
    c.fill();
    // Tail.
    c.strokeStyle = coat;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-18, 0);
    c.quadraticCurveTo(-28, -4 + run, -30, 2);
    c.stroke();
    // Legs.
    c.strokeStyle = coat;
    c.lineWidth = 4;
    for (const lx of [-10, 10]) {
      c.beginPath();
      c.moveTo(lx, 6);
      c.lineTo(lx + run * 0.4, 13);
      c.stroke();
    }
    // Glowing eyes — the thing you see first at night.
    c.fillStyle = '#ff3b30';
    c.beginPath();
    c.arc(20, -3, 2.2, 0, TAU);
    c.arc(20, 3, 2.2, 0, TAU);
    c.fill();
    c.restore();
    // Health pips above a hurt wolf.
    if (w.health < 4) {
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(w.x - 14, w.y - 28, 28, 5);
      c.fillStyle = '#ff6b6b';
      c.fillRect(w.x - 14, w.y - 28, 28 * (w.health / 4), 5);
    }
  }

  // The darkness sheet is painted on one reused offscreen canvas: a fresh
  // canvas every frame would allocate and garbage-collect 60 times a second.
  let nightCanvas = null;
  let nightCtx = null;
  function drawNight(c, state, dark) {
    if (dark <= 0.02) return;
    if (!nightCanvas || nightCanvas.width !== w || nightCanvas.height !== h) {
      nightCanvas = document.createElement('canvas');
      nightCanvas.width = w;
      nightCanvas.height = h;
      nightCtx = nightCanvas.getContext('2d');
    }
    const o = nightCtx;
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, w, h);
    o.fillStyle = `rgba(8,12,34,${0.82 * dark})`;
    o.fillRect(0, 0, w, h);
    o.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, r) {
      const sx = wx - (cam.x - w / 2);
      const sy = wy - (cam.y - h / 2);
      const g = o.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g;
      o.beginPath();
      o.arc(sx, sy, r, 0, TAU);
      o.fill();
    }
    hole(state.player.x, state.player.y, 170);
    for (const f of state.fires) hole(f.x, f.y, FIRE.lightRadius);
    c.drawImage(nightCanvas, 0, 0);
    // Warm tint inside each fire's glow.
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const f of state.fires) {
      const sx = f.x - (cam.x - w / 2);
      const sy = f.y - (cam.y - h / 2);
      const g = c.createRadialGradient(sx, sy, 10, sx, sy, FIRE.lightRadius * 0.7);
      g.addColorStop(0, 'rgba(255,150,50,0.20)');
      g.addColorStop(1, 'rgba(255,150,50,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(sx, sy, FIRE.lightRadius * 0.7, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  function bar(c, x, y, bw, bh, frac, fill, label, text) {
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.beginPath();
    c.roundRect(x - 4, y - 4, bw + 8, bh + 8, 7);
    c.fill();
    c.fillStyle = '#2b2b2b';
    c.beginPath();
    c.roundRect(x, y, bw, bh, 4);
    c.fill();
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, Math.max(0, bw * clamp(frac, 0, 1)), bh, 4);
    c.fill();
    c.fillStyle = '#fff';
    c.font = 'bold 12px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(label, x + 8, y + bh / 2 + 0.5);
    c.textAlign = 'right';
    c.fillText(text, x + bw - 8, y + bh / 2 + 0.5);
  }

  function drawHud(c, state, dark, score) {
    const p = state.player;
    // Top-left: health + hunger + day clock.
    bar(c, 16, 16, 240, 20, p.health / PLAYER.maxHealth, p.health < 30 ? '#e63946' : '#57cc5e', '♥ HEALTH', `${Math.ceil(p.health)}`);
    bar(c, 16, 46, 240, 20, p.hunger / PLAYER.maxHunger, p.hunger < 25 ? '#ff9f1c' : '#ffb703', '🍖 HUNGER', `${Math.ceil(p.hunger)}`);
    // Day / time dial: the sun travels a short track on the left, and the
    // day label sits clear of it on the right of the same bar.
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.beginPath();
    c.roundRect(16, 76, 240, 34, 8);
    c.fill();
    const sunX = 34 + (state.time / 1) * 110;
    c.fillStyle = dark > 0.5 ? '#ffd166' : '#ffdf6b';
    c.beginPath();
    c.arc(sunX, 93, 9, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(30, 93);
    c.lineTo(150, 93);
    c.stroke();
    c.fillStyle = '#fff';
    c.font = 'bold 14px sans-serif';
    c.textAlign = 'left';
    c.fillText(`DAY ${state.day}  ${dark > 0.5 ? '☾ NIGHT' : dark > 0.15 ? '☀ DUSK' : '☀ DAY'}`, 162, 93);
    c.textAlign = 'left';
    c.fillStyle = '#fff';
    c.font = 'bold 13px sans-serif';
    c.fillText(`SCORE ${score}`, 16, 128);

    // Top-right: inventory.
    const inv = state.inv;
    const items = [
      ['🪵', 'WOOD', inv.wood],
      ['🪨', 'STONE', inv.stone],
      ['🫐', 'BERRY', inv.berry],
      ['🔪', 'SPEAR', inv.spear ? 1 : 0],
      ['🌿', 'POULTICE', inv.poultices],
    ];
    let ix = w - 16;
    for (const [icon, name, count] of items) {
      const bw = 92;
      ix -= bw + 8;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.beginPath();
      c.roundRect(ix, 16, bw, 46, 8);
      c.fill();
      c.fillStyle = '#fff';
      c.font = '20px sans-serif';
      c.textAlign = 'center';
      c.fillText(icon, ix + bw / 2, 36);
      c.font = 'bold 11px sans-serif';
      c.fillText(`${name} ${count}`, ix + bw / 2, 54);
    }
    c.fillStyle = '#fff';
    c.font = 'bold 12px sans-serif';
    c.textAlign = 'right';
    c.fillText('INVENTORY', w - 16, 76);

    // Night warning banner, tucked below the inventory row so it never
    // covers the health bars on the left or the inventory on the right.
    if (dark > 0.4 && state.wolves.length > 0) {
      c.fillStyle = 'rgba(120,10,10,0.75)';
      c.beginPath();
      c.roundRect(w / 2 - 190, 68, 380, 30, 8);
      c.fill();
      c.fillStyle = '#ffd166';
      c.font = 'bold 15px sans-serif';
      c.textAlign = 'center';
      c.fillText(`⚠ ${state.wolves.length} ${state.wolves.length === 1 ? 'WOLF' : 'WOLVES'} HUNTING — STAY BY THE FIRE ⚠`, w / 2, 87);
    }

    // Bottom: crafting bar with costs, greyed out when unaffordable.
    const keys = ['campfire', 'fence', 'spear', 'poultice'];
    const bw = 218;
    const total = keys.length * (bw + 10) - 10;
    let bx = (w - total) / 2;
    const by = h - 64;
    keys.forEach((id) => {
      const r = RECIPES[id];
      const afford = inv.wood >= r.wood && inv.stone >= r.stone && inv.berry >= r.berry;
      const owned = id === 'spear' && inv.spear;
      c.fillStyle = owned ? 'rgba(40,90,50,0.85)' : afford ? 'rgba(20,40,28,0.85)' : 'rgba(0,0,0,0.55)';
      c.beginPath();
      c.roundRect(bx, by, bw, 46, 8);
      c.fill();
      c.strokeStyle = afford ? '#8affc1' : 'rgba(255,255,255,0.25)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(bx, by, bw, 46, 8);
      c.stroke();
      c.fillStyle = '#fff';
      c.font = 'bold 13px sans-serif';
      c.textAlign = 'left';
      c.fillText(`[${r.key}] ${r.name}${owned ? ' ✓' : ''}`, bx + 10, by + 16);
      c.fillStyle = afford ? '#c9f7d4' : '#ffb3b3';
      c.font = '12px sans-serif';
      const cost = [];
      if (r.wood) cost.push(`${r.wood}🪵`);
      if (r.stone) cost.push(`${r.stone}🪨`);
      if (r.berry) cost.push(`${r.berry}🫐`);
      c.fillText(cost.length ? cost.join('  ') : '—', bx + 10, by + 34);
      bx += bw + 10;
    });
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = '12px sans-serif';
    c.textAlign = 'center';
    c.fillText('WASD move · Click gather / attack · Q eat berry · E poultice · P pause', w / 2, h - 8);

    // Toasts, newest last, bottom-left above the crafting bar.
    c.textAlign = 'left';
    state.toasts.forEach((t, i) => {
      const alpha = t.t > 5 ? (6 - t.t) : 1;
      c.fillStyle = `rgba(0,0,0,${0.55 * alpha})`;
      const tw = c.measureText(t.text).width + 20;
      c.beginPath();
      c.roundRect(16, h - 118 - i * 26, tw, 22, 6);
      c.fill();
      c.fillStyle = `rgba(255,255,255,${alpha})`;
      c.font = '13px sans-serif';
      c.fillText(t.text, 26, h - 103 - i * 26);
    });

    // Off-screen wolf arrows: the camera shows the danger before it arrives.
    for (const wolf of state.wolves) {
      const sx = wolf.x - (cam.x - w / 2);
      const sy = wolf.y - (cam.y - h / 2);
      if (sx > 0 && sx < w && sy > 0 && sy < h) continue;
      const cx = clamp(sx, 40, w - 40);
      const cy = clamp(sy, 90, h - 90);
      const a = Math.atan2(sy - cy, sx - cx);
      c.save();
      c.translate(cx, cy);
      c.rotate(a);
      c.fillStyle = '#ff3b30';
      c.beginPath();
      c.moveTo(14, 0);
      c.lineTo(-8, -9);
      c.lineTo(-8, 9);
      c.closePath();
      c.fill();
      c.restore();
      c.fillStyle = '#ff3b30';
      c.font = 'bold 11px sans-serif';
      c.textAlign = 'center';
      c.fillText('🐺', cx, cy + 24);
    }
  }

  function drawFloaters(c, state) {
    c.textAlign = 'center';
    for (const f of state.floaters) {
      const sx = f.x - (cam.x - w / 2);
      const sy = f.y - (cam.y - h / 2) - f.t * 34;
      c.globalAlpha = Math.max(0, 1 - f.t / 1.1);
      c.fillStyle = f.color;
      c.font = 'bold 15px sans-serif';
      c.strokeStyle = 'rgba(0,0,0,0.7)';
      c.lineWidth = 3;
      c.strokeText(f.text, sx, sy);
      c.fillText(f.text, sx, sy);
    }
    c.globalAlpha = 1;
  }

  function drawTitle(c, state, best) {
    c.fillStyle = 'rgba(6,14,10,0.72)';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffe66d';
    c.font = 'bold 64px sans-serif';
    c.textAlign = 'center';
    c.fillText('🔥 EMBERWILD', w / 2, h / 2 - 110);
    c.fillStyle = '#fff';
    c.font = 'bold 22px sans-serif';
    c.fillText('Survive the Long Night', w / 2, h / 2 - 72);
    c.font = '16px sans-serif';
    c.fillStyle = '#d8f3dc';
    c.fillText('Gather wood, stone and berries by day. Craft a campfire, fences and a spear.', w / 2, h / 2 - 30);
    c.fillText('When night falls the wolves come — stay in the firelight, or fight.', w / 2, h / 2 - 4);
    c.fillStyle = '#ffd166';
    c.font = 'bold 18px sans-serif';
    c.fillText('WASD move · Click gather / attack · 1-4 craft · Q eat berry · Space start', w / 2, h / 2 + 44);
    c.fillStyle = '#fff';
    c.font = '15px sans-serif';
    c.fillText(best > 0 ? `Best run: survived ${best} day${best === 1 ? '' : 's'} — press Space or click to play` : 'Press Space or click to play', w / 2, h / 2 + 78);
  }

  function drawPaused(c) {
    c.fillStyle = 'rgba(6,14,10,0.65)';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.font = 'bold 40px sans-serif';
    c.textAlign = 'center';
    c.fillText('PAUSED', w / 2, h / 2);
    c.font = '16px sans-serif';
    c.fillText('Press P or Space to keep surviving', w / 2, h / 2 + 34);
  }

  function drawOver(c, state, best, score) {
    c.fillStyle = 'rgba(20,4,4,0.78)';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff6b6b';
    c.font = 'bold 52px sans-serif';
    c.textAlign = 'center';
    c.fillText('THE WILD CLAIMS YOU', w / 2, h / 2 - 70);
    c.fillStyle = '#fff';
    c.font = '20px sans-serif';
    c.fillText(state.cause || 'You did not survive.', w / 2, h / 2 - 30);
    c.font = '17px sans-serif';
    c.fillText(`Survived ${state.day} day${state.day === 1 ? '' : 's'} · gathered ${state.gathered} times · crafted ${state.crafted} · wolves driven off ${state.wolvesRepelled}`, w / 2, h / 2 + 8);
    c.fillText(`Score ${score} · Best ${best} day${best === 1 ? '' : 's'}`, w / 2, h / 2 + 38);
    c.fillStyle = '#ffd166';
    c.font = 'bold 17px sans-serif';
    c.fillText('Press R or Space to try again', w / 2, h / 2 + 78);
  }

  function draw(state, screen, best, score, dark, mouse, time) {
    resize();
    cameraFor(state, mouse);
    const c = ctx;
    c.save();
    c.clearRect(0, 0, w, h);
    // Sky wash behind the world edge.
    c.fillStyle = skyColor(dark);
    c.fillRect(0, 0, w, h);
    c.translate(w / 2 - cam.x, h / 2 - cam.y);
    if (state.shake > 0) {
      c.translate((Math.random() - 0.5) * state.shake * 30, (Math.random() - 0.5) * state.shake * 30);
    }
    drawGround(c, dark);
    drawDecor(c, state);
    for (const n of state.nodes) drawNode(c, n, time);
    for (const f of state.fences) drawFence(c, f);
    for (const f of state.fires) drawFire(c, f);
    // Y-sort the living things so near ones overlap far ones correctly.
    const actors = [{ y: state.player.y, draw: () => drawPlayer(c, state.player, time) }];
    for (const wolf of state.wolves) actors.push({ y: wolf.y, draw: () => drawWolf(c, wolf, time) });
    actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());
    drawFloaters(c, state);
    c.restore();
    drawNight(c, state, dark);
    if (screen !== SCREEN_TITLE) drawHud(c, state, dark, score);
    if (screen === SCREEN_TITLE) drawTitle(c, state, best);
    else if (screen === SCREEN_PAUSED) drawPaused(c);
    else if (screen === SCREEN_OVER) drawOver(c, state, best, score);
  }

  return { draw, resize, getCamera };
}

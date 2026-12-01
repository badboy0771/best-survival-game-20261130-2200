// Emberwild world: everything the game simulates, nothing it draws.
// The player (Rin, a forager) gathers wood, stone and berries by day, crafts
// a campfire, fences, a spear and poultices, and survives wolves that hunt
// after dark. Hunger falls all the time; an empty belly eats health.
// A campfire's glow is the one safe place at night: wolves fear the light,
// and fences are solid walls they must walk around.
import {
  WORLD, PLAYER, GATHER, RECIPES, WOLF, FIRE, BERRY_FOOD, POULTICE_HEAL,
  DAY_SECONDS, DAY_FRACTION, DUSK_FRACTION, NIGHT_END, STEP,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GATHER = 1;
export const EVENT_HIT = 2;
export const EVENT_WOLF_DOWN = 4;
export const EVENT_CRAFT = 8;
export const EVENT_EAT = 16;
export const EVENT_OVER = 32;
export const EVENT_NIGHT = 64;
export const EVENT_DAWN = 128;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Scatter resources with the seeded RNG, kept clear of the spawn clearing. */
function scatterResources(rand) {
  const nodes = [];
  const clearing = { x: WORLD.width / 2, y: WORLD.height / 2, r: 170 };
  function free(x, y, r) {
    if (dist(x, y, clearing.x, clearing.y) < clearing.r + r) return false;
    for (const n of nodes) if (dist(x, y, n.x, n.y) < r + n.r + 26) return false;
    return true;
  }
  function place(kind, count, r, hits) {
    let made = 0;
    let tries = 0;
    while (made < count && tries < 900) {
      tries += 1;
      const x = rand.range(70, WORLD.width - 70);
      const y = rand.range(70, WORLD.height - 70);
      if (!free(x, y, r)) continue;
      nodes.push({ kind, x, y, r, hits, maxHits: hits, grown: true, regrow: 0, sway: rand.range(0, TAU) });
      made += 1;
    }
  }
  place(KIND_TREE, 42, 26, GATHER.treeHits);
  place(KIND_ROCK, 20, 24, GATHER.rockHits);
  place(KIND_BUSH, 18, 22, 1);
  return nodes;
}

function scatterDecor(rand) {
  const decor = [];
  for (let i = 0; i < 90; i += 1) {
    decor.push({
      x: rand.range(40, WORLD.width - 40),
      y: rand.range(40, WORLD.height - 40),
      kind: rand.pick(['flower', 'grass', 'mushroom', 'pebble']),
      hue: rand.range(0, 1),
    });
  }
  // One pond to break up the forest, south-west of the clearing.
  decor.push({ x: WORLD.width * 0.3, y: WORLD.height * 0.72, kind: 'pond', hue: 0 });
  return decor;
}

export function createWorld(rand) {
  const state = freshState();
  const world = { state, rand };

  function freshState() {
    return {
      day: 1,
      time: 0.08, // fraction of the current day (0 = dawn)
      elapsed: 0,
      player: {
        x: WORLD.width / 2, y: WORLD.height / 2,
        face: -Math.PI / 2, moving: false,
        health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
        attackTimer: 0, swing: 0, swingAngle: 0, hurtTimer: 0,
      },
      inv: { wood: 0, stone: 0, berry: 0, spear: false, poultices: 0 },
      nodes: [],
      decor: [],
      fires: [],
      fences: [],
      wolves: [],
      floaters: [], // floating "+2 wood" pickup texts
      toasts: [], // message log lines {text, t}
      wolvesRepelled: 0,
      gathered: 0,
      crafted: 0,
      nightAnnounced: false,
      dawnAnnounced: false,
      over: false,
      cause: '',
      shake: 0,
    };
  }

  function reset() {
    const keep = state;
    Object.assign(keep, freshState());
    keep.nodes = scatterResources(rand);
    keep.decor = scatterDecor(rand);
    toast('Day 1 — gather wood, stone and berries before dark.');
    toast('WASD move · Click gather / attack · 1-4 craft · Q eat berry');
  }

  function toast(text) {
    state.toasts.push({ text, t: 0 });
    if (state.toasts.length > 4) state.toasts.shift();
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, t: 0 });
    if (state.floaters.length > 24) state.floaters.shift();
  }

  /** 0 = full day, 1 = deep night. Drives the sky, the light and the wolves. */
  function darkness() {
    const t = state.time;
    if (t < DAY_FRACTION) return 0;
    if (t < DUSK_FRACTION) return (t - DAY_FRACTION) / (DUSK_FRACTION - DAY_FRACTION) * 0.55;
    if (t < NIGHT_END) return 0.55 + ((t - DUSK_FRACTION) / (NIGHT_END - DUSK_FRACTION)) * 0.45;
    return 1 - ((t - NIGHT_END) / (1 - NIGHT_END)) * 1;
  }

  function isNight() {
    return state.time >= DAY_FRACTION && state.time < NIGHT_END;
  }

  function nearestNode(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const n of state.nodes) {
      if (!n.grown) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD + n.r && d - n.r < bestD) { best = n; bestD = d - n.r; }
    }
    return best;
  }

  function nearestWolf(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const w of state.wolves) {
      const d = dist(x, y, w.x, w.y);
      if (d < bestD) { best = w; bestD = d; }
    }
    return best;
  }

  function nodeYield(node) {
    if (node.kind === KIND_TREE) return { wood: GATHER.treeWood };
    if (node.kind === KIND_ROCK) return { stone: GATHER.rockStone };
    return { berry: GATHER.bushBerries };
  }

  /** The mouse click: gather the resource under the cursor, or swing at a wolf. */
  function clickAt(wx, wy) {
    const p = state.player;
    if (state.over || p.attackTimer > 0) return EVENT_NONE;
    const wolf = nearestWolf(wx, wy, PLAYER.attackRange + 30);
    const wolfNear = wolf && dist(p.x, p.y, wolf.x, wolf.y) < (state.inv.spear ? PLAYER.spearRange : PLAYER.attackRange) + 20;
    if (wolfNear) return swingAt(wolf);
    const node = nearestNode(wx, wy, PLAYER.gatherRange);
    if (node && dist(p.x, p.y, node.x, node.y) < PLAYER.gatherRange + node.r) {
      return gather(node);
    }
    // Empty ground: a short swing anyway, so clicks always answer instantly.
    p.swing = 0.22;
    p.swingAngle = Math.atan2(wy - p.y, wx - p.x);
    p.attackTimer = PLAYER.attackCooldown * 0.6;
    return EVENT_NONE;
  }

  function swingAt(wolf) {
    const p = state.player;
    const dmg = state.inv.spear ? PLAYER.spearDamage : PLAYER.handDamage;
    wolf.health -= dmg;
    wolf.flash = 0.18;
    const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    wolf.x += Math.cos(a) * 26;
    wolf.y += Math.sin(a) * 26;
    p.swing = 0.22;
    p.swingAngle = a;
    p.attackTimer = PLAYER.attackCooldown;
    addFloater(wolf.x, wolf.y - 24, `-${dmg}`, '#ffd166');
    if (wolf.health <= 0) {
      state.wolves = state.wolves.filter((w) => w !== wolf);
      state.wolvesRepelled += 1;
      addFloater(wolf.x, wolf.y - 24, 'Wolf driven off!', '#8affc1');
      toast('Wolf driven off! Night is a little safer.');
      return EVENT_WOLF_DOWN;
    }
    return EVENT_HIT;
  }

  function gather(node) {
    const p = state.player;
    node.hits -= 1;
    p.swing = 0.22;
    p.swingAngle = Math.atan2(node.y - p.y, node.x - p.x);
    p.attackTimer = PLAYER.attackCooldown * 0.8;
    if (node.hits > 0) {
      addFloater(node.x, node.y - node.r - 8, '…', '#ffffff');
      return EVENT_GATHER;
    }
    const gain = nodeYield(node);
    if (gain.wood) { state.inv.wood += gain.wood; addFloater(node.x, node.y - 30, `+${gain.wood} wood`, '#e8b04b'); }
    if (gain.stone) { state.inv.stone += gain.stone; addFloater(node.x, node.y - 30, `+${gain.stone} stone`, '#c9d1d9'); }
    if (gain.berry) { state.inv.berry += gain.berry; addFloater(node.x, node.y - 30, `+${gain.berry} berries`, '#ff7b9c'); }
    state.gathered += 1;
    if (node.kind === KIND_BUSH) {
      node.grown = false;
      node.regrow = GATHER.bushRegrowSeconds;
    } else {
      state.nodes = state.nodes.filter((n) => n !== node);
    }
    return EVENT_GATHER;
  }

  function canAfford(recipe) {
    return state.inv.wood >= recipe.wood && state.inv.stone >= recipe.stone && state.inv.berry >= recipe.berry;
  }

  /** Craft by key: 1 campfire, 2 fence, 3 spear, 4 poultice. Returns an event. */
  function craft(key) {
    const p = state.player;
    if (state.over) return EVENT_NONE;
    const id = key === '1' ? 'campfire' : key === '2' ? 'fence' : key === '3' ? 'spear' : key === '4' ? 'poultice' : null;
    if (!id) return EVENT_NONE;
    const recipe = RECIPES[id];
    if (id === 'spear' && state.inv.spear) {
      toast('You already carry a spear.');
      return EVENT_NONE;
    }
    if (!canAfford(recipe)) {
      toast(`Need ${recipe.wood} wood · ${recipe.stone} stone · ${recipe.berry} berries for ${recipe.name}.`);
      return EVENT_NONE;
    }
    state.inv.wood -= recipe.wood;
    state.inv.stone -= recipe.stone;
    state.inv.berry -= recipe.berry;
    state.crafted += 1;
    if (id === 'campfire') {
      const a = p.face;
      state.fires.push({ x: p.x + Math.cos(a) * 52, y: p.y + Math.sin(a) * 52, t: rand.range(0, TAU) });
      toast('Campfire lit — its glow keeps wolves at bay.');
      addFloater(p.x, p.y - 34, 'Campfire!', '#ffb347');
    } else if (id === 'fence') {
      const a = p.face;
      state.fences.push({ x: p.x + Math.cos(a) * 46, y: p.y + Math.sin(a) * 46, angle: a + Math.PI / 2, hp: 3 });
      toast('Fence raised — wolves must walk around it.');
      addFloater(p.x, p.y - 34, 'Fence!', '#d9a066');
    } else if (id === 'spear') {
      state.inv.spear = true;
      toast('Spear crafted — click a wolf to strike from farther away.');
      addFloater(p.x, p.y - 34, 'Spear!', '#ffd166');
    } else {
      state.inv.poultices += 1;
      toast('Poultice ready — press E to use it and heal 30.');
      addFloater(p.x, p.y - 34, 'Poultice!', '#ff7b9c');
    }
    return EVENT_CRAFT;
  }

  function eatBerry() {
    const p = state.player;
    if (state.over) return EVENT_NONE;
    if (state.inv.berry <= 0) {
      toast('No berries — pick a berry bush (red dots).');
      return EVENT_NONE;
    }
    state.inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + BERRY_FOOD.hunger);
    p.health = Math.min(PLAYER.maxHealth, p.health + BERRY_FOOD.health);
    addFloater(p.x, p.y - 34, '+berry', '#ff7b9c');
    return EVENT_EAT;
  }

  function usePoultice() {
    const p = state.player;
    if (state.over) return EVENT_NONE;
    if (state.inv.poultices <= 0) {
      toast('No poultice — craft one with 3 berries (key 4).');
      return EVENT_NONE;
    }
    state.inv.poultices -= 1;
    p.health = Math.min(PLAYER.maxHealth, p.health + POULTICE_HEAL);
    addFloater(p.x, p.y - 34, `+${POULTICE_HEAL} health`, '#8affc1');
    return EVENT_EAT;
  }

  function spawnWolves(count) {
    const p = state.player;
    for (let i = 0; i < count; i += 1) {
      const a = rand.range(0, TAU);
      const d = WOLF.spawnDistance + rand.range(0, 160);
      const x = clamp(p.x + Math.cos(a) * d, 40, WORLD.width - 40);
      const y = clamp(p.y + Math.sin(a) * d, 40, WORLD.height - 40);
      state.wolves.push({
        x, y, health: WOLF.health, flash: 0, attackTimer: rand.range(0, 0.5),
        speed: WOLF.speed + rand.range(-12, 22), phase: rand.range(0, TAU), kind: rand.pick(['grey', 'black', 'brown']),
      });
    }
  }

  function wolfBlockedByFence(wolf, nx, ny) {
    for (const f of state.fences) {
      // A fence is a short wall segment; the wolf stops at its line.
      const dx = nx - f.x;
      const dy = ny - f.y;
      const along = dx * Math.cos(f.angle) + dy * Math.sin(f.angle);
      const across = Math.abs(-dx * Math.sin(f.angle) + dy * Math.cos(f.angle));
      if (Math.abs(along) < 46 && across < 20) return true;
    }
    return false;
  }

  function step(dt, moveX, moveY, auto) {
    const p = state.player;
    let events = EVENT_NONE;
    state.elapsed += dt;

    // --- clock: a day rolls over into the next dawn ---
    const prevTime = state.time;
    state.time += dt / DAY_SECONDS;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      state.nightAnnounced = false;
      state.dawnAnnounced = false;
      events |= EVENT_DAWN;
      toast(`Day ${state.day} dawns — you survived the night!`);
    }
    if (!state.nightAnnounced && prevTime < DAY_FRACTION && state.time >= DAY_FRACTION) {
      state.nightAnnounced = true;
      const count = Math.min(1 + state.day, 5);
      spawnWolves(count);
      events |= EVENT_NIGHT;
      toast(`Night ${state.day} — ${count} ${count === 1 ? 'wolf' : 'wolves'} hunt in the dark!`);
    }

    // --- hunger always falls; starving eats health ---
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerPerSecond * dt);
    if (p.hunger <= 0) {
      p.health -= PLAYER.starvePerSecond * dt;
      if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) {
        addFloater(p.x, p.y - 34, 'Starving!', '#ff6b6b');
      }
    }
    if (p.health <= 0 && !state.over) {
      p.health = 0;
      state.over = true;
      state.cause = p.hunger <= 0 ? 'Starved on night ' + state.day : 'Torn down by wolves';
      return events | EVENT_OVER;
    }

    // --- movement, clamped to the world, blocked by fences and nodes ---
    const len = Math.hypot(moveX, moveY);
    p.moving = len > 0.01;
    if (p.moving) {
      const nx = clamp(p.x + (moveX / len) * PLAYER.speed * dt, 30, WORLD.width - 30);
      const ny = clamp(p.y + (moveY / len) * PLAYER.speed * dt, 30, WORLD.height - 30);
      let blocked = false;
      for (const f of state.fences) {
        const dx = nx - f.x;
        const dy = ny - f.y;
        const along = dx * Math.cos(f.angle) + dy * Math.sin(f.angle);
        const across = Math.abs(-dx * Math.sin(f.angle) + dy * Math.cos(f.angle));
        if (Math.abs(along) < 44 && across < 18 + PLAYER.radius * 0.4) { blocked = true; break; }
      }
      if (!blocked) {
        for (const n of state.nodes) {
          if (!n.grown) continue;
          if (dist(nx, ny, n.x, n.y) < n.r + PLAYER.radius - 6) { blocked = true; break; }
        }
      }
      if (!blocked) {
        p.x = nx;
        p.y = ny;
        p.face = Math.atan2(moveY, moveX);
      }
    }

    // --- timers ---
    if (p.attackTimer > 0) p.attackTimer -= dt;
    if (p.swing > 0) p.swing -= dt;
    if (p.hurtTimer > 0) p.hurtTimer -= dt;
    if (state.shake > 0) state.shake -= dt;
    for (const f of state.floaters) f.t += dt;
    state.floaters = state.floaters.filter((f) => f.t < 1.1);
    for (const t of state.toasts) t.t += dt;
    state.toasts = state.toasts.filter((t) => t.t < 6);
    for (const n of state.nodes) {
      if (!n.grown) {
        n.regrow -= dt;
        if (n.regrow <= 0) { n.grown = true; n.hits = 1; }
      }
    }

    // --- wolves hunt at night (and linger into dawn) ---
    const dark = isNight();
    for (const w of state.wolves) {
      if (w.flash > 0) w.flash -= dt;
      if (w.attackTimer > 0) w.attackTimer -= dt;
      const d = dist(w.x, w.y, p.x, p.y);
      // Campfire glow repels: a wolf inside the glow backs away from the fire.
      let repel = null;
      for (const f of state.fires) {
        if (dist(w.x, w.y, f.x, f.y) < WOLF.fireFearRadius) { repel = f; break; }
      }
      let vx = 0;
      let vy = 0;
      if (repel) {
        const a = Math.atan2(w.y - repel.y, w.x - repel.x);
        vx = Math.cos(a);
        vy = Math.sin(a);
      } else if (d < 520) {
        vx = (p.x - w.x) / d;
        vy = (p.y - w.y) / d;
      } else {
        // Prowl in circles until the scent catches.
        const a = state.elapsed * 0.25 + w.phase;
        vx = Math.cos(a) * 0.4;
        vy = Math.sin(a) * 0.4;
      }
      const speed = (dark ? WOLF.nightSpeed : WOLF.speed * 0.8) * (w.speed / WOLF.speed);
      const nx = clamp(w.x + vx * speed * dt, 30, WORLD.width - 30);
      const ny = clamp(w.y + vy * speed * dt, 30, WORLD.height - 30);
      if (!wolfBlockedByFence(w, nx, ny)) {
        // Wolves also shy away from a lit fire's edge when pushed toward it.
        let nearFire = false;
        for (const f of state.fires) {
          if (dist(nx, ny, f.x, f.y) < 70) { nearFire = true; break; }
        }
        if (!nearFire) { w.x = nx; w.y = ny; }
      }
      w.face = Math.atan2(vy, vx);
      // Bite when close enough.
      if (d < WOLF.attackRange && w.attackTimer <= 0 && !state.over) {
        w.attackTimer = WOLF.attackCooldown;
        p.health -= WOLF.damage;
        p.hurtTimer = 0.4;
        state.shake = 0.25;
        addFloater(p.x, p.y - 34, `-${WOLF.damage}`, '#ff6b6b');
        events |= EVENT_HIT;
        if (p.health <= 0) {
          p.health = 0;
          state.over = true;
          state.cause = 'Torn down by wolves on night ' + state.day;
          return events | EVENT_OVER;
        }
      }
    }

    // Fire flicker time.
    for (const f of state.fires) f.t += dt;
    return events;
  }

  function score() {
    return state.day * 100 + state.gathered * 10 + state.wolvesRepelled * 25 + state.crafted * 15;
  }

  reset();
  return {
    state, reset, step, clickAt, craft, eatBerry, usePoultice,
    darkness, isNight, score, toast, nearestNode, nearestWolf,
  };
}

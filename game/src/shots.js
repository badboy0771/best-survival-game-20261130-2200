// Emberwild screenshot scenes (?shot=start|play|end, with &seed=N).
// Each scene stages a real world state — the same simulation the player
// plays — then paints it, so every screenshot is a true render of the game:
// 1-start: a bright morning, Rin gathering wood near the clearing.
// 2-play:  afternoon, campfire lit, fences up, spear in hand, chopping a tree.
// 3-end:   deep night, three wolves closing in on the firelight.
import { PLAYER, WOLF } from './config.js';
import { SCREEN_PLAY } from './render.js';

function nearTrees(world, count) {
  const p = world.state.player;
  const trees = world.state.nodes
    .filter((n) => n.kind === 'tree')
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  return trees.slice(0, count);
}

function stageStart(world) {
  world.reset();
  const s = world.state;
  s.time = 0.14; // bright morning
  s.inv.wood = 2;
  s.inv.berry = 1;
  const tree = nearTrees(world, 1)[0];
  if (tree) {
    // Rin walks up to the nearest pine, mid-chop.
    s.player.x = tree.x - 60;
    s.player.y = tree.y + 40;
    s.player.face = Math.atan2(tree.y - s.player.y, tree.x - s.player.x);
    tree.hits = 1;
    s.player.swing = 0.18;
    s.player.swingAngle = s.player.face;
  }
  // reset() already toasted the Day 1 line; staging adds nothing more.
  return { screen: SCREEN_PLAY, result: { scene: 'start', day: s.day, wolves: 0 } };
}

function stagePlay(world) {
  world.reset();
  const s = world.state;
  s.time = 0.38; // golden afternoon
  s.inv.wood = 6;
  s.inv.stone = 4;
  s.inv.berry = 5;
  s.inv.spear = true;
  s.crafted = 3;
  s.gathered = 7;
  // Fresh toasts for this scene: reset()'s Day 1 lines would read stale here.
  s.toasts = [];
  const p = s.player;
  // Walk Rin to the nearest pine FIRST, then build around where she stands:
  // the campfire, the fences and the swing all belong in the same frame.
  const tree = nearTrees(world, 1)[0];
  if (tree) {
    p.x = tree.x - 62;
    p.y = tree.y + 42;
    p.face = Math.atan2(tree.y - p.y, tree.x - p.x);
    tree.hits = 2;
    p.swing = 0.18;
    p.swingAngle = p.face;
  }
  // Campfire in front of Rin, two fences forming a corner, spear in hand.
  s.fires.push({ x: p.x + 70, y: p.y - 30, t: 0.6 });
  s.fires.push({ x: p.x - 90, y: p.y + 70, t: 2.1 });
  s.fences.push({ x: p.x + 30, y: p.y + 88, angle: 0.2, hp: 3 });
  s.fences.push({ x: p.x + 118, y: p.y + 40, angle: 1.4, hp: 3 });
  s.floaters.push({ x: p.x, y: p.y - 40, text: '+2 wood', color: '#e8b04b', t: 0.2 });
  world.toast('Campfire lit — its glow keeps wolves at bay.');
  world.toast('Spear crafted — click a wolf to strike from farther away.');
  return { screen: SCREEN_PLAY, result: { scene: 'play', day: s.day, fires: s.fires.length, fences: s.fences.length } };
}

function stageEnd(world) {
  world.reset();
  const s = world.state;
  s.time = 0.82; // deep night
  s.day = 2;
  s.inv.wood = 3;
  s.inv.stone = 1;
  s.inv.berry = 2;
  s.inv.spear = true;
  s.inv.poultices = 1;
  s.crafted = 4;
  s.gathered = 12;
  s.wolvesRepelled = 1;
  // Fresh toasts for this scene, so the Day 1 lines do not repeat at night.
  s.toasts = [];
  const p = s.player;
  p.health = 68;
  p.hunger = 41;
  // One campfire is the island of light; Rin stands in it, spear ready.
  s.fires.push({ x: p.x + 46, y: p.y - 26, t: 1.2 });
  s.fences.push({ x: p.x - 70, y: p.y + 80, angle: 0.3, hp: 3 });
  // Three wolves closing in from the dark, one already at the fire's edge.
  const spots = [
    { dx: 210, dy: -140, kind: 'grey' },
    { dx: -230, dy: -60, kind: 'black' },
    { dx: 120, dy: 220, kind: 'brown' },
  ];
  for (const spot of spots) {
    s.wolves.push({
      x: p.x + spot.dx, y: p.y + spot.dy,
      health: WOLF.health, flash: 0, attackTimer: 0.4,
      speed: WOLF.speed, phase: 0, kind: spot.kind, face: Math.atan2(p.y - (p.y + spot.dy), p.x - (p.x + spot.dx)),
    });
  }
  p.swing = 0.18;
  p.swingAngle = Math.atan2(-140, 210);
  p.face = p.swingAngle;
  s.floaters.push({ x: p.x, y: p.y - 40, text: '-12', color: '#ff6b6b', t: 0.3 });
  world.toast('Night 2 — 3 wolves hunt in the dark!');
  return { screen: SCREEN_PLAY, result: { scene: 'end', day: s.day, wolves: s.wolves.length, health: Math.round(p.health) } };
}

export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}

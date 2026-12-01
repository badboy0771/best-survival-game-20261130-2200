[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/badboy0771/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/badboy0771/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# 🔥 Emberwild — Survive the Long Night

A complete survival game for the [make.fun "Make the best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200): you are Rin, a forager alone in a pine forest. Gather wood, stone and berries by day, craft a campfire, fences, a spear and healing poultices — and when night falls, the wolves come. Stay in the firelight, or fight.

## How to play

- **WASD / arrows** — move
- **Mouse click** — gather the tree, rock or berry bush under the cursor; swing at a wolf
- **1** — Campfire (3 wood + 2 stone): light and warmth; wolves fear its glow
- **2** — Wooden fence (4 wood): a wall wolves must walk around
- **3** — Spear (2 wood + 1 stone): longer reach, 3× damage
- **4** — Berry poultice (3 berries): craft it, then **E** to heal 30
- **Q** — eat a berry (+14 hunger), **P** — pause, **R** — restart after game over

## The survival loop

- **Day/night rhythm**: a 90-second day. Days are for gathering; at dusk the light dies and 1–5 wolves (more each night) hunt you until dawn.
- **Hunger**: your belly drains constantly. An empty belly eats your health — so berries are food *or* medicine, never both.
- **Trade-offs**: spend wood on fences or save it for a campfire? Eat berries now or hoard them for a poultice? A spear costs the stone your next campfire needs.
- **Fire is safety**: wolves will not step into a campfire's glow, and fences block their path — build your ring before dark, or run.
- **Game over + restart**: starve, or get torn down by wolves. Days survived, gathers, crafts and wolves driven off all feed the score.

## Tech

- Plain static files under `game/` — no build step, no network request, no library: a 2D canvas game in ES modules (`config.js`, `random.js`, `world.js`, `input.js`, `render.js`, `shots.js`, `main.js`).
- Seeded procedural forest (trees, rocks, berry bushes, a pond, flowers, mushrooms) — the same `?seed=N` always builds the same world, so every screenshot is reproducible.
- Real day/night lighting: a darkness sheet with pools of light cut around the player and every campfire, wolf eyes glowing in the dark, off-screen wolf arrows so the camera shows danger before it arrives.
- `main.ts` (Node 22) copies `game/` + `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.

## Play it locally

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Screenshots are real renders of the running game, staged by `game/src/shots.js` (`?shot=start|play|end&seed=7`): morning gathering, afternoon crafting and building, and night two with three wolves closing in on the firelight.

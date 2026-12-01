// Emberwild tuning: one file for every number the game balances on.
// A full day lasts DAY_SECONDS; night is the dangerous part of it.
export const WORLD = { width: 2600, height: 1900 };
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const DAY_SECONDS = 90;
export const DAY_FRACTION = 0.55; // day ends at this fraction of the day
export const DUSK_FRACTION = 0.68; // night fully dark from here
export const NIGHT_END = 0.96; // dawn begins

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  hungerPerSecond: 0.62, // ~160 s of food from a full belly
  starvePerSecond: 2.2, // health lost while hunger is empty
  gatherRange: 105,
  attackRange: 78,
  attackArc: 1.15,
  attackCooldown: 0.38,
  handDamage: 1,
  spearDamage: 3,
  spearRange: 105,
};

export const GATHER = {
  treeHits: 3,
  treeWood: 2,
  rockHits: 3,
  rockStone: 2,
  bushBerries: 3,
  bushRegrowSeconds: 45,
};

// Crafting recipes: [wood, stone, berries] cost, keyed 1-4.
export const RECIPES = {
  campfire: { name: 'Campfire', key: '1', wood: 3, stone: 2, berry: 0, desc: 'Light + warmth. Wolves fear its glow.' },
  fence: { name: 'Wooden Fence', key: '2', wood: 4, stone: 0, berry: 0, desc: 'Blocks wolves. Build a ring before dark.' },
  spear: { name: 'Spear', key: '3', wood: 2, stone: 1, berry: 0, desc: 'Long reach, 3x damage. Your night weapon.' },
  poultice: { name: 'Berry Poultice', key: '4', wood: 0, stone: 0, berry: 3, desc: 'Heals 30 health. Berries: food or medicine?' },
};

export const WOLF = {
  radius: 15,
  speed: 148,
  nightSpeed: 172,
  health: 4,
  damage: 12,
  attackCooldown: 0.9,
  attackRange: 34,
  fireFearRadius: 235, // wolves will not step inside a campfire's glow
  spawnDistance: 620,
};

export const FIRE = { lightRadius: 240, fuelSeconds: 9999, warmthRadius: 150 };
export const BERRY_FOOD = { hunger: 14, health: 2 };
export const POULTICE_HEAL = 30;
export const BEST_KEY = 'emberwild-best-days';

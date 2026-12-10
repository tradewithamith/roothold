/* ROOTHOLD: Rise of the Ant Kingdom — Version 3
 * Base-building + defense. Free build mode on a grid, a coin shop, nest levels 1-100,
 * 12 wall tiers, and raiders that attack from every side. Three.js renderer.
 * Logic coordinates: square ground W x H (1600), origin top-left, +x right, +y toward camera.
 * 3D mapping: X = x - W/2, Z = y - H/2, Y = height.
 */
'use strict';

/* ------------------------------------------------------------------ */
/* 1. Constants & data                                                  */
/* ------------------------------------------------------------------ */
const CS = 40, GRID = 40, W = GRID * CS, H = GRID * CS;
let VIEW_W = 1280, VIEW_H = 720; const STEP = 1 / 60;
const MAX_NEST = 100;
const NEST_CELLS = 6, NEST_G = GRID / 2 - NEST_CELLS / 2;       // nest plot: cells 21..26
const NEST = { x: W / 2, y: H / 2 };
const START_COINS = 400;
const BS = 1.22;                       // visual scale for 2x2 buildings
const SAVE_KEY = 'roothold_v4_save', OLD_SAVE_KEY = 'roothold_v3_save';
const SETTINGS_KEY = 'roothold_v3_settings';
/* CrazyGames leaderboard: paste the 32-byte base64 Encryption Key from the
 * Developer Portal (Leaderboard tab) here once the game is invited to leaderboards. */
const LB_KEY = '';

/* ---- Nest progression (levels 1..100, then Royal Ranks without a cap) ---- */
const NestCfg = {
  hp: (L) => Math.round(1200 + 160 * (L - 1) + 3.2 * (L - 1) ** 2),
  cost: (L) => Math.round((250 + 110 * L + 12 * L * L + 180 * 1.075 ** L) / 10) * 10,   // L -> L+1, gets steeper every level
  guard: (L) => Math.round(12 + L * 1.8 + 0.025 * L * L),
  guardRange: 250, guardRate: 0.62,
  workers: (L) => Math.min(10, 2 + Math.floor(L / 10)),
  buildHalf: (L) => Math.min(19, 8 + Math.floor((L - 1) / 7)),          // territory half-size, in cells
  bldMaxLv: (L) => Math.min(10, 1 + Math.ceil(L / 10)),
  wallMaxTier: (L) => Math.min(12, 1 + Math.floor(L / 8)),
  wallLimit: (L) => Math.min(240, 16 + (L - 1) * 3),
  tier: (L) => [4, 8, 14, 22, 32, 45, 60, 75, 90, 1e9].findIndex((t) => L < t) + 1,   // 10 nest looks
  scale: (L) => 0.92 + 0.0022 * (L - 1),
  burstDmg: (L) => Math.round(70 + L * 14 + 0.12 * L * L),
};
const RoyalCfg = { cost: (r) => Math.round(300000 * 1.1 ** r / 100) * 100, hp: 0.03, guard: 0.04, dmg: 0.012 };

/* ---- Buildings (shop items) ---- */
// cat: defense | trap | resource | wall. size in cells. limit(L) = base + floor((L-unlock)/step), capped by max.
const BUILD = {
  spitter: { name: 'Acid Spitter', short: 'Spitter', cat: 'defense', kind: 'def', size: 2, unlock: 1, base: 3, step: 6, max: 14, cost: 100, hp: 480,
    dmg: 17, rate: 0.55, range: 205, air: true, proj: 'acid', speed: 820,
    desc: 'Fast acid shots at one raider. Hits ground and flying raiders.' },
  catapult: { name: 'Pebble Catapult', short: 'Catapult', cat: 'defense', kind: 'def', size: 2, unlock: 3, base: 1, step: 9, max: 8, cost: 260, hp: 680,
    dmg: 36, rate: 1.7, range: 285, minRange: 70, splash: 58, air: false, proj: 'pebble',
    desc: 'Lobs pebbles that crush groups of ground raiders. Cannot hit flyers.' },
  resin: { name: 'Resin Sprayer', short: 'Resin', cat: 'defense', kind: 'def', size: 2, unlock: 6, base: 1, step: 11, max: 6, cost: 480, hp: 720,
    dmg: 9, rate: 1.1, range: 195, splash: 48, slow: 0.5, slowTime: 2.2, air: true, proj: 'resin', speed: 640,
    desc: 'Sticky resin that slows everything it splashes, ground or air.' },
  stinger: { name: 'Stinger Spire', short: 'Stinger', cat: 'defense', kind: 'def', size: 2, unlock: 10, base: 1, step: 12, max: 7, cost: 850, hp: 760,
    dmg: 22, rate: 0.28, range: 310, air: true, airBonus: 2, proj: 'needle', speed: 1500,
    desc: 'Rapid golden needles with long range. Double damage to flyers.' },
  barracks: { name: 'Fire Ant Barracks', short: 'Barracks', cat: 'defense', kind: 'troop', size: 2, unlock: 14, base: 1, step: 25, max: 4, cost: 1300, hp: 1000,
    count: 3, soldierHp: 230, soldierDmg: 24, reach: 190, respawn: 5,
    desc: 'Fire ant soldiers rush out to bite nearby ground raiders.' },
  mortar: { name: 'Seed Mortar', short: 'Mortar', cat: 'defense', kind: 'def', size: 2, unlock: 20, base: 1, step: 20, max: 4, cost: 2600, hp: 1200,
    dmg: 130, rate: 3.6, range: 390, minRange: 110, splash: 92, air: false, proj: 'seed',
    desc: 'Huge range. Heavy seed bombs flatten whole groups. Cannot hit flyers.' },
  lantern: { name: 'Firefly Lantern', short: 'Lantern', cat: 'defense', kind: 'def', size: 2, unlock: 28, base: 1, step: 20, max: 4, cost: 4200, hp: 1100,
    dmg: 64, rate: 1.5, range: 215, chain: 4, air: true, proj: 'zap',
    desc: 'Firefly light jumps between up to four raiders at once.' },
  lens: { name: 'Dewdrop Lens', short: 'Lens', cat: 'defense', kind: 'def', size: 2, unlock: 40, base: 1, step: 25, max: 3, cost: 8500, hp: 1600,
    dmg: 42, rate: 0.1, range: 245, air: true, ramp: 6, proj: 'beam',
    desc: 'Focuses sunlight into a beam that burns hotter the longer it holds one target.' },
  /* ---- traps (hidden in battle) ---- */
  thorn: { name: 'Thorn Trap', short: 'Thorns', cat: 'trap', kind: 'trap', size: 1, unlock: 4, base: 2, step: 8, max: 12, cost: 50, hp: 1,
    dmg: 190, radius: 52, desc: 'Hidden thorns burst out when ground raiders step on them. Rearms after each battle.' },
  spore: { name: 'Puffball Mine', short: 'Puffball', cat: 'trap', kind: 'trap', size: 1, unlock: 8, base: 1, step: 10, max: 8, cost: 160, hp: 1,
    dps: 46, radius: 74, duration: 5, desc: 'A buried puffball. When stepped on it bursts into a choking spore cloud that hurts ground raiders over time.' },
  sap: { name: 'Sticky Sap Pit', short: 'Sap Pit', cat: 'trap', kind: 'trap', size: 1, unlock: 12, base: 1, step: 14, max: 6, cost: 350, hp: 1,
    slow: 0.42, radius: 60, duration: 14, desc: 'A hidden pool of sap. Ground raiders that cross it are heavily slowed.' },
  snap: { name: 'Snapjaw Pod', short: 'Snapjaw', cat: 'trap', kind: 'trap', size: 1, unlock: 18, base: 1, step: 14, max: 6, cost: 640, hp: 1,
    dmg: 950, radius: 30, desc: 'A hungry seed pod that clamps shut on one big raider for massive damage. Best against tanks and bosses.' },
  ember: { name: 'Ember Pit', short: 'Ember', cat: 'trap', kind: 'trap', size: 1, unlock: 24, base: 1, step: 14, max: 6, cost: 950, hp: 1,
    dmg: 260, burn: 34, burnTime: 4, radius: 66, desc: 'Smouldering coals under the soil. Erupts in flame and sets ground raiders burning.' },
  web: { name: 'Silk Web Snare', short: 'Web', cat: 'trap', kind: 'trap', size: 1, unlock: 32, base: 1, step: 14, max: 6, cost: 1400, hp: 1, air: true,
    dmg: 240, stun: 3, radius: 86, desc: 'An invisible web strung in the air. Flying raiders that touch it are caught, hurt and held in place.' },
  rockfall: { name: 'Rockfall Snare', short: 'Rockfall', cat: 'trap', kind: 'trap', size: 1, unlock: 45, base: 1, step: 18, max: 4, cost: 2800, hp: 1,
    dmg: 1500, radius: 84, delay: 0.55, desc: 'A pebble pile held by a thread. When triggered, rocks crash down on every ground raider nearby.' },
  amberspike: { name: 'Amber Spike Bed', short: 'Amber Spikes', cat: 'trap', kind: 'trap', size: 1, unlock: 60, base: 1, step: 16, max: 4, cost: 4400, hp: 1,
    dmg: 560, radius: 58, charges: 3, desc: 'Hardened amber spikes that strike up to three times in one battle before going dormant.' },
  /* ---- resources & support ---- */
  farm: { name: 'Honeydew Farm', short: 'Farm', cat: 'resource', kind: 'eco', size: 2, unlock: 1, base: 1, step: 9, max: 8, cost: 80, hp: 450,
    rate: 0.45, capBase: 120, desc: 'Aphids make honeydew coins over time. Tap the farm to collect.' },
  fungus: { name: 'Fungus Garden', short: 'Fungus', cat: 'resource', kind: 'eco', size: 2, unlock: 7, base: 1, step: 12, max: 5, cost: 420, hp: 560,
    rate: 1.0, capBase: 300, desc: 'Leaf mulch grows edible fungus that the colony trades for coins. Faster than a farm.' },
  granary: { name: 'Seed Granary', short: 'Granary', cat: 'resource', kind: 'buff', size: 2, unlock: 11, base: 1, step: 30, max: 3, cost: 900, hp: 800,
    desc: 'Stores seeds from every victory. Adds bonus coins to each battle reward.' },
  dew: { name: 'Dew Collector', short: 'Dew', cat: 'resource', kind: 'buff', size: 2, unlock: 16, base: 1, step: 30, max: 3, cost: 1500, hp: 700,
    desc: 'Gathers morning dew. During battle it slowly heals the nest and nearby buildings.' },
  nectar: { name: 'Nectar Vat', short: 'Nectar', cat: 'resource', kind: 'eco', size: 2, unlock: 22, base: 1, step: 16, max: 4, cost: 2400, hp: 900,
    rate: 2.0, capBase: 700, desc: 'Flower nectar slowly thickens into sweet syrup. A rich source of coins.' },
  brood: { name: 'Brood Chamber', short: 'Brood', cat: 'resource', kind: 'buff', size: 2, unlock: 30, base: 1, step: 40, max: 2, cost: 5200, hp: 1300,
    desc: 'Raises stronger young. Boosts every soldier ant and recharges Swarm Burst faster.' },
  amber: { name: 'Amber Mine', short: 'Amber Mine', cat: 'resource', kind: 'eco', size: 2, unlock: 38, base: 1, step: 20, max: 3, cost: 7800, hp: 1400,
    rate: 3.83, capBase: 1700, desc: 'Ants dig ancient amber from deep roots. The richest coin source in the kingdom.' },
  jelly: { name: 'Royal Jelly Vat', short: 'Jelly', cat: 'resource', kind: 'buff', size: 2, unlock: 55, base: 1, step: 45, max: 1, cost: 16000, hp: 1600,
    desc: 'Royal jelly strengthens the whole colony. All defenses hit harder and raiders drop more coins.' },
  wall: { name: 'Wall', short: 'Wall', cat: 'wall', kind: 'wall', size: 1, unlock: 1, cost: 10, hp: 300,
    desc: 'Blocks ground raiders. They must break through or walk around. Upgrade from Twig to Royal.' },
};
const SHOP_TABS = [
  { key: 'defense', label: 'Defenses' },
  { key: 'wall', label: 'Walls' },
  { key: 'trap', label: 'Traps' },
  { key: 'resource', label: 'Resources' },
];
const SHOP_ORDER = ['spitter', 'catapult', 'resin', 'stinger', 'barracks', 'mortar', 'lantern', 'lens', 'wall',
  'thorn', 'spore', 'sap', 'snap', 'ember', 'web', 'rockfall', 'amberspike',
  'farm', 'fungus', 'granary', 'dew', 'nectar', 'brood', 'amber', 'jelly'];
const lvMul = {
  dmg: (l) => 1.21 ** (l - 1),
  hp: (l) => 1.28 ** (l - 1),
  rangeAdd: (l) => (l - 1) * 4,
  upCost: (def, l) => Math.round(def.cost * 1.7 * 1.56 ** l / 10) * 10,      // cost to go l -> l+1
};
// coin producers: rate per second and storage
const ProdCfg = { rate: (def, l) => def.rate * 1.3 ** (l - 1), cap: (def, l) => Math.round(def.capBase * 1.45 ** (l - 1)) };
const FarmCfg = { rate: (l) => ProdCfg.rate(BUILD.farm, l), cap: (l) => ProdCfg.cap(BUILD.farm, l) };
// support buildings: value per level
const BuffCfg = {
  granary: (l) => 0.06 + 0.03 * (l - 1),          // +% battle reward
  dew: (l) => 6 + 5 * (l - 1),                    // hp per second healed
  brood: (l) => 0.08 + 0.04 * (l - 1),            // +% soldier stats, and seconds off Swarm cooldown = l
  jelly: (l) => 0.05 + 0.025 * (l - 1),           // +% defense damage and kill coins
};

/* ---- Wall tiers ---- */
const WALL_TIERS = [
  { name: 'Twig Fence', color: 0x8a6034, rough: 0.85, geo: 'cyl' },
  { name: 'Bark Wall', color: 0x5d3c22, rough: 0.95, geo: 'cyl' },
  { name: 'Pebble Wall', color: 0x9a968e, rough: 0.9, geo: 'rock', flat: true },
  { name: 'Clay Wall', color: 0xb5683c, rough: 0.9, geo: 'rock', flat: true },
  { name: 'Shell Wall', color: 0xeadcc0, rough: 0.45, geo: 'rock' },
  { name: 'Resin Wall', color: 0xe0901c, rough: 0.2, geo: 'box', emissive: 0x5a2c00 },
  { name: 'Granite Wall', color: 0x707580, rough: 0.8, geo: 'box', flat: true },
  { name: 'Amber Wall', color: 0xf4b43e, rough: 0.25, geo: 'box', emissive: 0x7a3c04, spikes: true },
  { name: 'Chitin Wall', color: 0x2a3244, rough: 0.3, metal: 0.6, geo: 'box', spikes: true },
  { name: 'Crystal Wall', color: 0x9fe2ff, rough: 0.05, geo: 'box', emissive: 0x1e6a98, spikes: true },
  { name: 'Obsidian Wall', color: 0x1c1522, rough: 0.08, metal: 0.3, geo: 'box', emissive: 0x2a0838, spikes: true },
  { name: 'Royal Wall', color: 0xe8b24a, rough: 0.25, metal: 0.85, geo: 'box', emissive: 0x4a2600, spikes: true },
];
const WallCfg = {
  hp: (t) => Math.round(300 * 1.42 ** (t - 1)),
  upCost: (t) => Math.round(34 * 1.85 ** t / 5) * 5,                       // tier t -> t+1
  totalCost: (t) => { let c = BUILD.wall.cost; for (let i = 1; i < t; i++) c += WallCfg.upCost(i); return c; },
};

/* ---- Colony ants ---- */
const ANTS = {
  worker: { name: 'Worker Ants', unlock: 1, max: 25, img: 'worker', cost: (l) => Math.round(320 * 1.33 ** (l - 1) / 10) * 10,
    desc: 'They build, upgrade and clear the wild land. Higher levels work faster and make every coin building produce more.' },
  soldier: { name: 'Soldier Ants', unlock: 3, max: 30, img: 'soldier', cost: (l) => Math.round(540 * 1.3 ** (l - 1) / 10) * 10,
    desc: 'Guards that pour out of the nest to fight raiders who come close. Higher levels bring more soldiers and stronger bites. Also trains Barracks soldiers.' },
  leader: { name: 'War Leader', unlock: 25, max: 40, img: 'leader', cost: (l) => Math.round(6000 * 1.2 ** (l - 1) / 100) * 100,
    desc: 'A champion ant who charges into the biggest fights and smashes groups of raiders. Comes back after a short rest if defeated.' },
  queen: { name: 'The Queen', unlock: 100, max: 999, img: 'queen', cost: (l) => Math.round(150000 * 1.14 ** (l - 1) / 100) * 100,
    desc: 'At Nest Lv 100 the Queen joins battle. She spits royal acid, heals buildings near the nest and makes every defense stronger.' },
};
const AntCfg = {
  workSpeed: (l) => 1 + 0.12 * (l - 1),
  prodBonus: (l) => 0.03 * (l - 1),
  soldierCount: (l) => Math.min(10, 2 + Math.floor(l / 3)),
  soldierHp: (l) => Math.round(180 * 1.12 ** (l - 1)),
  soldierDmg: (l) => Math.round(18 * 1.11 ** (l - 1)),
  barracksBonus: (l) => 0.04 * (l - 1),
  leaderHp: (l) => Math.round(2400 * 1.11 ** (l - 1)),
  leaderDmg: (l) => Math.round(120 * 1.1 ** (l - 1)),
  queenHp: (l) => Math.round(9000 * 1.1 ** (l - 1)),
  queenDmg: (l) => Math.round(300 * 1.1 ** (l - 1)),
  queenAura: (l) => 0.01 * l,
};

/* ---- Raiders ---- */
// target: any | defense | wall | nest
const ENEMY = {
  beetle: { name: 'Shell Beetle', hp: 85, speed: 78, dmg: 14, hitRate: 1.0, target: 'any', coin: 2, size: 22, scale: 1.45, from: 1, cost: 1 },
  spider: { name: 'Wolf Spider', hp: 58, speed: 128, dmg: 9, hitRate: 0.7, target: 'defense', coin: 2, size: 26, scale: 1.3, from: 3, cost: 1, burst: true },
  termite: { name: 'Blast Termite', hp: 48, speed: 102, dmg: 0, hitRate: 1, target: 'wall', coin: 3, size: 18, scale: 1.45, from: 5, cost: 1.5, blast: 280, blastR: 62 },
  wasp: { name: 'Raider Wasp', hp: 72, speed: 104, dmg: 10, hitRate: 0.8, target: 'defense', coin: 3, size: 22, scale: 1.25, from: 6, cost: 1.5, air: true },
  weevil: { name: 'Armored Weevil', hp: 540, speed: 44, dmg: 32, hitRate: 1.2, target: 'defense', coin: 7, size: 34, scale: 1.5, from: 8, cost: 4 },
  bombardier: { name: 'Bombardier Beetle', hp: 150, speed: 70, dmg: 26, hitRate: 1.6, target: 'defense', coin: 5, size: 24, scale: 1.4, from: 12, cost: 2.5, ranged: 135 },
  mantis: { name: 'Blade Mantis', hp: 320, speed: 92, dmg: 46, hitRate: 0.9, target: 'any', coin: 8, size: 30, scale: 1.4, from: 16, cost: 4 },
  centipede: { name: 'Swift Centipede', hp: 430, speed: 112, dmg: 30, hitRate: 0.7, target: 'any', coin: 8, size: 32, scale: 1.3, from: 20, cost: 4 },
  dragonfly: { name: 'Hawk Dragonfly', hp: 260, speed: 150, dmg: 24, hitRate: 0.8, target: 'defense', coin: 7, size: 30, scale: 1.3, from: 24, cost: 3, air: true },
  scorpion: { name: 'Dusk Scorpion', hp: 1150, speed: 50, dmg: 95, hitRate: 1.4, target: 'nest', coin: 16, size: 40, scale: 1.55, from: 26, cost: 8 },
  pillbug: { name: 'Iron Pillbug', hp: 760, speed: 62, dmg: 40, hitRate: 1.2, target: 'defense', coin: 10, size: 30, scale: 1.45, from: 34, cost: 5, armor: 0.5 },
  rhino: { name: 'Rhino Beetle', hp: 2700, speed: 40, dmg: 150, hitRate: 1.6, target: 'wall', coin: 22, size: 44, scale: 1.6, from: 44, cost: 10, wallMul: 3 },
  locust: { name: 'Locust Swarm', hp: 150, speed: 136, dmg: 14, hitRate: 0.7, target: 'any', coin: 4, size: 18, scale: 1.1, from: 55, cost: 1.2, air: true },
  stag: { name: 'Stag Beetle Warlord', hp: 2100, speed: 40, dmg: 70, hitRate: 1.5, target: 'nest', coin: 60, size: 50, scale: 2.3, boss: true },
  hornet: { name: 'Hornet Queen', hp: 1700, speed: 62, dmg: 48, hitRate: 1.0, target: 'defense', coin: 60, size: 46, scale: 2.0, boss: true, air: true },
  tyrant: { name: 'Centipede Tyrant', hp: 3000, speed: 58, dmg: 90, hitRate: 1.1, target: 'nest', coin: 80, size: 54, scale: 2.4, boss: true },
};
const RAID_WEIGHTS = { beetle: 5, spider: 3, termite: 1.8, wasp: 2, weevil: 1.3, bombardier: 1.4, mantis: 1.2, centipede: 1.2, dragonfly: 1.3, scorpion: 0.8, pillbug: 1, rhino: 0.5, locust: 2.2 };
const BattleCfg = {
  budget: (w) => Math.min(72, 5 + 1.5 * w),
  hpMul: (w) => (1 + 0.065 * (w - 1) + 0.0006 * (w - 1) ** 2) * Math.max(1, (5 + 1.5 * w) / 72) ** 0.6,
  dmgMul: (w) => 1 + 0.05 * (w - 1) + 0.0004 * (w - 1) ** 2,
  reward: (w) => Math.round(40 + 24 * w + 0.75 * w * w + (w > 40 ? 0.008 * (w - 40) ** 3 : 0)),
  coinMul: (w) => 1 + 0.18 * (w - 1),
  sides: (w) => (w < 3 ? 2 : w < 8 ? 3 : 4),
  eliteChance: (w) => (w < 25 ? 0 : Math.min(0.45, 0.05 + (w - 25) * 0.008)),
  bosses: (w) => { if (w % 10) return []; const k = w / 10; const order = w >= 50 ? ['stag', 'hornet', 'tyrant'] : ['stag', 'hornet']; const a = order[(k - 1) % order.length]; if (w < 80) return [a]; return [a, order[k % order.length]]; },
};
const PULSE_CD = 30, PULSE_R = 290;
const WORKER_SPEED = 360;

/* ------------------------------------------------------------------ */
/* 2. Helpers                                                           */
/* ------------------------------------------------------------------ */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function fmt(n) { n = Math.floor(n); if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.0+$/, '') + 'M'; if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K'; return n.toLocaleString('en-US'); }
function limitOf(type, L) { const d = BUILD[type]; if (type === 'wall') return NestCfg.wallLimit(L); if (L < d.unlock) return 0; return Math.min(d.max, d.base + Math.floor((L - d.unlock) / d.step)); }
function nextLimitLevel(type, L) { for (let l = L + 1; l <= MAX_NEST; l++) if (limitOf(type, l) > limitOf(type, L)) return l; return 0; }
const cellOf = (x, y) => ({ gx: Math.floor(x / CS), gy: Math.floor(y / CS) });
const idx = (gx, gy) => gy * GRID + gx;
const inGrid = (gx, gy) => gx >= 0 && gy >= 0 && gx < GRID && gy < GRID;
function inTerritory(gx, gy, L) { const { g0, g1 } = buildBounds(L); return gx >= g0 && gy >= g0 && gx <= g1 && gy <= g1; }
function buildBounds(L) { const h = NestCfg.buildHalf(L); return { g0: GRID / 2 - h, g1: GRID / 2 + h - 1 }; }
/* ------------------------------------------------------------------ */
/* 3. Audio (procedural, Web Audio)                                     */
/* ------------------------------------------------------------------ */
const Audio = {
  ctx: null, master: null, sfxBus: null, musicBus: null, muted: false, platformMuted: false, started: false,
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.buildGraph();
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyMute();
    this.startMusic();
    setInterval(() => this.watchdog(), 1000);
  },
  // master chain: buses -> master -> limiter -> speakers. A limiter stops many
  // overlapping hits from clipping into harsh noise during big battles.
  buildGraph() {
    const c = this.ctx;
    if (this.master) { try { this.master.disconnect(); this.limiter.disconnect(); this.sfxBus.disconnect(); this.musicBus.disconnect(); } catch (e) { /* ignore */ } }
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -12; this.limiter.knee.value = 8; this.limiter.ratio.value = 14; this.limiter.attack.value = 0.003; this.limiter.release.value = 0.2;
    this.master = c.createGain(); this.master.connect(this.limiter); this.limiter.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 0.55; this.sfxBus.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.3; this.musicBus.connect(this.master);
    this.probe = c.createAnalyser(); this.probe.fftSize = 512; this.master.connect(this.probe);
    this.probeBuf = new Float32Array(512); this.voices = 0; this.bad = 0;
  },
  // if the audio graph ever gets stuck (NaN / runaway signal) or the context gets
  // suspended mid-game, rebuild it so sound never silently dies
  watchdog() {
    const c = this.ctx; if (!c) return;
    if (c.state !== 'running' && !document.hidden) { c.resume().catch(() => {}); return; }
    this.probe.getFloatTimeDomainData(this.probeBuf);
    let broken = false; for (let i = 0; i < this.probeBuf.length; i += 4) { const v = this.probeBuf[i]; if (!Number.isFinite(v) || Math.abs(v) > 8) { broken = true; break; } }
    this.bad = broken ? this.bad + 1 : 0;
    if (this.voices < 0 || this.voices > 400) this.voices = 0;
    if (this.bad >= 1) { this.bad = 0; this.buildGraph(); this.applyMute(); if (this.started) Music.rebind(this.musicBus); }
  },
  voice(node, music = false) { if (music) { this.mv = (this.mv || 0) + 1; node.onended = () => { this.mv--; }; } else { this.voices++; node.onended = () => { this.voices--; }; } },
  busy(cap) { return this.voices > cap; },
  applyMute() {
    if (!this.master) return;
    const on = !(this.muted || this.platformMuted);
    this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(0.6 * Settings.sfx, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(0.5 * Settings.music, this.ctx.currentTime, 0.05);
  },
  tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0, bus } = {}) {
    if (!this.ctx || !Number.isFinite(freq) || (bus !== this.musicBus && this.busy(40))) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); this.voice(o, bus === this.musicBus);
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus || this.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, { vol = 0.3, freq = 900, q = 0.8, type = 'bandpass', delay = 0, sweep = 0 } = {}) {
    if (!this.ctx || this.busy(40)) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; this.voice(s);
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  _last: {},
  limit(key, ms) { const n = performance.now(); if (this._last[key] && n - this._last[key] < ms) return false; this._last[key] = n; return true; },
  sfx(name) {
    if (!this.ctx) return;
    if (Game.mode === 'battle' && Game.speed > 1 && ['hit', 'splat', 'chew', 'clash', 'spit', 'sting', 'resin', 'beam'].includes(name) && Math.random() < 1 - 1 / Game.speed) return;
    switch (name) {
      case 'click': this.tone(660, 0.06, { type: 'triangle', vol: 0.12 }); break;
      case 'place': this.tone(320, 0.08, { type: 'triangle', vol: 0.16 }); this.tone(480, 0.08, { type: 'triangle', vol: 0.12, delay: 0.06 }); break;
      case 'dig': if (this.limit('dig', 140)) this.noise(0.07, { vol: 0.16, freq: 520 + Math.random() * 300, q: 3 }); break;
      case 'build': this.noise(0.12, { vol: 0.35, freq: 420, q: 2 }); this.tone(180, 0.18, { type: 'triangle', vol: 0.25, slide: 0.6 }); this.tone(360, 0.16, { type: 'triangle', vol: 0.16, delay: 0.09 }); break;
      case 'upgrade': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.14, delay: i * 0.06 })); break;
      case 'nestup': [262, 330, 392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.15, delay: i * 0.08 })); this.tone(65, 1.2, { type: 'sine', vol: 0.4 }); break;
      case 'sell': this.tone(400, 0.2, { type: 'triangle', vol: 0.15, slide: 0.5 }); break;
      case 'deny': this.tone(150, 0.16, { type: 'square', vol: 0.06, slide: 0.8 }); break;
      case 'spit': if (this.limit('spit', 60)) { this.noise(0.07, { vol: 0.2, freq: 2400, q: 1.2, sweep: 0.5 }); } break;
      case 'throw': if (this.limit('throw', 80)) { this.noise(0.14, { vol: 0.22, freq: 260, q: 1.2 }); this.tone(110, 0.12, { type: 'sine', vol: 0.22, slide: 0.6 }); } break;
      case 'crash': if (this.limit('crash', 60)) { this.noise(0.22, { vol: 0.3, freq: 900, q: 0.7, sweep: 0.3 }); this.tone(70, 0.18, { vol: 0.3, slide: 0.6 }); } break;
      case 'resin': if (this.limit('resin', 70)) this.tone(520, 0.12, { type: 'sine', vol: 0.12, slide: 0.45 }); break;
      case 'sting': if (this.limit('sting', 60)) { this.tone(1500, 0.1, { type: 'sawtooth', vol: 0.05, slide: 0.4 }); this.noise(0.08, { vol: 0.15, freq: 3200, q: 2 }); } break;
      case 'splat': if (this.limit('splat', 50)) this.noise(0.08, { vol: 0.14, freq: 700, q: 3 }); break;
      case 'hit': if (this.limit('hit', 45)) this.noise(0.05, { vol: 0.14, freq: 1600, q: 2 }); break;
      case 'die': if (this.limit('die', 40)) { this.noise(0.16, { vol: 0.26, freq: 2200, q: 1.5, sweep: 0.4 }); this.tone(240, 0.1, { type: 'square', vol: 0.05, slide: 0.5 }); } break;
      case 'chew': if (this.limit('chew', 150)) this.noise(0.07, { vol: 0.12, freq: 1800, q: 4 }); break;
      case 'clash': if (this.limit('clash', 110)) { this.noise(0.05, { vol: 0.14, freq: 2600, q: 5 }); } break;
      case 'wallbreak': this.noise(0.4, { vol: 0.4, freq: 300, q: 0.7, sweep: 0.4 }); break;
      case 'nesthit': if (this.limit('nesthit', 160)) { this.tone(70, 0.3, { type: 'sine', vol: 0.4, slide: 0.6 }); this.noise(0.18, { vol: 0.16, freq: 200, q: 1 }); } break;
      case 'coin': if (this.limit('coin', 80)) { this.tone(1046, 0.07, { type: 'triangle', vol: 0.06 }); this.tone(1318, 0.09, { type: 'triangle', vol: 0.05, delay: 0.05 }); } break;
      case 'pulse': this.tone(90, 0.9, { type: 'sine', vol: 0.55, slide: 2.5 }); this.noise(0.9, { vol: 0.35, freq: 200, q: 0.6, sweep: 8 }); break;
      case 'horn': [196, 233, 294].forEach((f, i) => this.tone(f, 0.8, { type: 'sawtooth', vol: 0.06, delay: i * 0.04 })); this.tone(98, 1.0, { type: 'sine', vol: 0.3 }); break;
      case 'clear': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', vol: 0.13, delay: i * 0.1 })); break;
      case 'win': [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.9, { type: 'triangle', vol: 0.15, delay: i * 0.14 })); break;
      case 'lose': [330, 262, 196, 131].forEach((f, i) => this.tone(f, 0.8, { type: 'sine', vol: 0.22, delay: i * 0.22 })); break;
      case 'boss': this.tone(55, 2.0, { type: 'sawtooth', vol: 0.12, slide: 0.8 }); this.tone(58, 2.0, { type: 'sine', vol: 0.4 }); break;
      case 'zap': if (this.limit('zap', 90)) { this.tone(1800, 0.12, { type: 'sawtooth', vol: 0.05, slide: 0.3 }); this.noise(0.1, { vol: 0.12, freq: 4200, q: 3 }); } break;
      case 'beam': if (this.limit('beam', 260)) this.tone(880 + Math.random() * 200, 0.25, { type: 'sine', vol: 0.04, slide: 1.3 }); break;
      case 'boom': if (this.limit('boom', 90)) { this.noise(0.5, { vol: 0.45, freq: 260, q: 0.6, sweep: 0.3 }); this.tone(55, 0.45, { vol: 0.45, slide: 0.5 }); } break;
      case 'mortar': if (this.limit('mortar', 120)) { this.tone(90, 0.2, { vol: 0.35, slide: 0.5 }); this.noise(0.15, { vol: 0.25, freq: 500, q: 1 }); } break;
      case 'trap': this.noise(0.18, { vol: 0.35, freq: 1400, q: 1.2, sweep: 0.4 }); this.tone(220, 0.12, { type: 'square', vol: 0.06, slide: 0.5 }); break;
      case 'collect': [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, { type: 'triangle', vol: 0.09, delay: i * 0.05 })); break;
      case 'buy': this.tone(523, 0.08, { type: 'triangle', vol: 0.12 }); this.tone(784, 0.12, { type: 'triangle', vol: 0.12, delay: 0.07 }); break;
      case 'wallplace': if (this.limit('wallplace', 40)) this.tone(260 + Math.random() * 60, 0.06, { type: 'triangle', vol: 0.12 }); break;
      case 'explode': if (this.limit('explode', 80)) { this.noise(0.35, { vol: 0.4, freq: 600, q: 0.6, sweep: 0.3 }); this.tone(80, 0.3, { vol: 0.35, slide: 0.5 }); } break;
      case 'tick': this.tone(880, 0.05, { type: 'triangle', vol: 0.08 }); break;
    }
  },
  startMusic() { if (!this.ctx || this.started) return; this.started = true; Music.start(this.ctx, this.musicBus, this.noiseBuf); },
};


/* ------------------------------------------------------------------ */
/* 3b. Music: original compositions, synthesized live (no audio files)  */
/*     Every melody, chord loop and drum groove below was written for   */
/*     ROOTHOLD. Nothing is sampled or taken from any other work.       */
/* ------------------------------------------------------------------ */
const NOTE = (() => { const m = {}; const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; const flats = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
  return (n) => { if (m[n]) return m[n]; const r = /^([A-G][b#]?)(-?\d)$/.exec(n); let k = r[1]; if (flats[k]) k = flats[k]; const midi = names.indexOf(k) + (+r[2] + 1) * 12; return (m[n] = 440 * Math.pow(2, (midi - 69) / 12)); }; })();
// "D5:4 B4:2 -:2" -> [{f, at, len}] in steps
function melody(str) { const out = []; let at = 0; for (const tok of str.trim().split(/\s+/)) { const [n, l] = tok.split(':'); const len = +l; if (n !== '-') out.push({ f: NOTE(n), at, len }); at += len; } return { notes: out, len: at }; }
// chord symbols -> note names in a comfortable register
function chord(sym) {
  const r = /^([A-G][b#]?)(m?)$/.exec(sym); const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; const fl = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
  const root = names.indexOf(fl[r[1]] || r[1]); const third = r[2] ? 3 : 4;
  const f = (semi, oct) => 440 * Math.pow(2, ((root + semi) + (oct + 1) * 12 - 69) / 12);
  return { b: f(0, 2), r3: f(0, 3), t3: f(third, 3), f3: f(7, 3), r4: f(0, 4), t4: f(third, 4), f4: f(7, 4), r5: f(0, 5) };
}

const Music = {
  ctx: null, out: null, wet: null, cur: null, want: null, timer: 0, noise: null,
  start(ctx, bus, noise) {
    this.ctx = ctx; this.noise = noise;
    this.out = ctx.createGain(); this.out.connect(bus);
    // hall reverb from a generated impulse
    const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.32; this.wet.connect(conv).connect(bus);
    Ambience.start(ctx, bus, noise);
    this.timer = setInterval(() => this.tick(), 30);
  },
  rebind(bus) {
    const c = this.ctx;
    try { this.out.disconnect(); } catch (e) { /* ignore */ }
    this.out = c.createGain(); this.out.connect(bus);
    const len = c.sampleRate * 2.8, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = c.createConvolver(); conv.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.32; this.wet.connect(conv).connect(bus);
    Ambience.g && Ambience.g.disconnect(); Ambience.start(c, bus, this.noise, true);
    this.cur = null;
  },
  desired() {
    const m = Game.mode;
    if (m === 'menu') return 'home';
    if (m === 'battle') return BattleCfg.bosses(Game.battle).length ? 'boss' : 'battle';
    if (m === 'result') return this.cur ? this.cur.name : 'build';
    return 'build';
  },
  play(name) {
    const c = this.ctx, now = c.currentTime;
    if (this.cur) { const g = this.cur.gain; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 1.6); setTimeout(() => g.disconnect(), 2000); }
    const g = c.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 1.2); g.connect(this.out);
    const send = c.createGain(); send.gain.value = TRACKS[name].wet; g.connect(send).connect(this.wet);
    this.cur = { name, def: TRACKS[name], gain: g, step: 0, t: now + 0.12 };
  },
  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const w = this.desired();
    if (!this.cur || this.cur.name !== w) this.play(w);
    const s = this.cur, d = s.def, stepDur = 60 / d.bpm / d.sub;
    if (s.t < this.ctx.currentTime - 0.05) { const skip = Math.ceil((this.ctx.currentTime - s.t) / stepDur); s.step += skip; s.t += skip * stepDur; }
    while (s.t < this.ctx.currentTime + 0.3) {
      const bar = Math.floor(s.step / d.steps) % d.bars, st = s.step % d.steps;
      try { d.play(I, s.gain, s.t, bar, st, stepDur, s.step); } catch (e) { /* never break the game for music */ }
      s.step++; s.t += stepDur;
    }
  },
};

/* instruments: each one is a tiny synth voice */
const I = {
  env(g, t, a, peak, dec, sus = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + dec); },
  osc(type, f, t, end, out, detune = 0) { const o = Music.ctx.createOscillator(); Audio.voice(o, true); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(out); o.start(t); o.stop(end); return o; },
  gain(out) { const g = Music.ctx.createGain(); g.connect(out); return g; },
  lp(out, f, q = 0.7) { const b = Music.ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; },
  harp(out, t, f, vol = 0.12) { const g = this.gain(out); const l = this.lp(g, 2600); l.frequency.setValueAtTime(3400, t); l.frequency.exponentialRampToValueAtTime(700, t + 1.2); this.env(g, t, 0.004, vol, 1.6); this.osc('triangle', f, t, t + 1.8, l); this.osc('sine', f * 2, t, t + 0.6, l); },
  bell(out, t, f, vol = 0.06) { const c = Music.ctx; const g = this.gain(out); this.env(g, t, 0.003, vol, 2.2); const car = this.osc('sine', f, t, t + 2.4, g); const mod = c.createOscillator(); mod.frequency.value = f * 3.5; const mg = c.createGain(); mg.gain.setValueAtTime(f * 1.8, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.4); mod.connect(mg).connect(car.frequency); mod.start(t); mod.stop(t + 2.4); },
  flute(out, t, f, dur, vol = 0.09) { const c = Music.ctx; const g = this.gain(out); const end = t + dur + 0.25; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.07); g.gain.setValueAtTime(vol, t + Math.max(0.08, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const o = this.osc('sine', f, t, end, g); const o2 = this.osc('triangle', f, t, end, this.lp(g, f * 3)); o2.detune.value = 3;
    const v = c.createOscillator(); v.frequency.value = 5.2; const vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + 0.35); v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); v.start(t); v.stop(end);
    const n = c.createBufferSource(); n.buffer = Music.noise; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 4; const ng = c.createGain(); this.env(ng, t, 0.03, vol * 0.25, 0.25); n.connect(bp).connect(ng).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.4); },
  pad(out, t, fs, dur, vol = 0.035, cut = 900) { const g = this.gain(out); const end = t + dur + 1.2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.7); g.gain.setValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end); const l = this.lp(g, cut); for (const f of fs) { this.osc('sawtooth', f, t, end, l, -7); this.osc('sawtooth', f, t, end, l, 7); } },
  choir(out, t, fs, dur, vol = 0.05) { const c = Music.ctx; const g = this.gain(out); const end = t + dur + 1.4; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.9); g.gain.setValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 720; f1.Q.value = 5; const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 6; f1.connect(g); f2.connect(g);
    const mix = c.createGain(); mix.gain.value = 2.4; mix.connect(f1); mix.connect(f2); for (const f of fs) for (const d of [-9, 0, 9]) this.osc('sawtooth', f, t, end, mix, d); },
  strings(out, t, f, vol = 0.05, len = 0.14) { const g = this.gain(out); this.env(g, t, 0.006, vol, len); const l = this.lp(g, 2000, 1.2); this.osc('sawtooth', f, t, t + len + 0.1, l, -5); this.osc('sawtooth', f, t, t + len + 0.1, l, 5); },
  brass(out, t, fs, dur, vol = 0.05) { const g = this.gain(out); const end = t + dur + 0.2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04); g.gain.exponentialRampToValueAtTime(vol * 0.6, t + 0.25); g.gain.setValueAtTime(vol * 0.6, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const l = this.lp(g, 500, 2); l.frequency.setValueAtTime(500, t); l.frequency.exponentialRampToValueAtTime(2600, t + 0.06); l.frequency.exponentialRampToValueAtTime(1300, t + 0.4); for (const f of fs) { this.osc('sawtooth', f, t, end, l, -4); this.osc('square', f * 0.5, t, end, l, 4); } },
  horn(out, t, f, dur, vol = 0.07) { this.brass(out, t, [f], dur, vol); },
  pizz(out, t, f, vol = 0.16) { const g = this.gain(out); this.env(g, t, 0.004, vol, 0.32); const l = this.lp(g, 900); this.osc('triangle', f, t, t + 0.4, l); this.osc('sine', f * 0.5, t, t + 0.4, l); },
  bass(out, t, f, dur, vol = 0.14) { const g = this.gain(out); this.env(g, t, 0.01, vol, dur); this.osc('sine', f, t, t + dur + 0.1, g); this.osc('triangle', f, t, t + dur + 0.1, this.lp(g, 300)); },
  marimba(out, t, f, vol = 0.08) { const g = this.gain(out); this.env(g, t, 0.002, vol, 0.45); this.osc('sine', f, t, t + 0.5, g); const g2 = this.gain(out); this.env(g2, t, 0.002, vol * 0.4, 0.08); this.osc('sine', f * 4, t, t + 0.12, g2); },
  noiseHit(out, t, { vol, type = 'highpass', f = 6000, q = 0.7, dec = 0.05 }) { const c = Music.ctx; const n = c.createBufferSource(); n.buffer = Music.noise; n.loop = true; Audio.voice(n, true); const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); this.env(g, t, 0.002, vol, dec); n.connect(b).connect(g).connect(out); n.start(t, Math.random() * 0.8); n.stop(t + dec + 0.05); },
  kick(out, t, vol = 0.3) { const g = this.gain(out); this.env(g, t, 0.002, vol, 0.32); const o = this.osc('sine', 130, t, t + 0.4, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); },
  taiko(out, t, vol = 0.35, f = 92) { const g = this.gain(out); this.env(g, t, 0.003, vol, 0.6); const o = this.osc('sine', f, t, t + 0.7, g); o.frequency.exponentialRampToValueAtTime(f * 0.58, t + 0.3); this.noiseHit(out, t, { vol: vol * 0.35, type: 'lowpass', f: 500, dec: 0.18 }); },
  snare(out, t, vol = 0.12) { this.noiseHit(out, t, { vol, type: 'highpass', f: 1400, dec: 0.14 }); const g = this.gain(out); this.env(g, t, 0.002, vol * 0.6, 0.08); this.osc('triangle', 210, t, t + 0.12, g); },
  shaker(out, t, vol = 0.03) { this.noiseHit(out, t, { vol, f: 7000, dec: 0.045 }); },
  wood(out, t, vol = 0.05) { const g = this.gain(out); this.env(g, t, 0.001, vol, 0.06); this.osc('sine', 1250, t, t + 0.09, g); },
};

/* ---------- the tracks ---------- */
const mel = (m, out, t, step, stepDur, fn) => { for (const n of m.notes) if (n.at === step) fn(out, t, n.f, n.len * stepDur); };
const TRACKS = {
  // "Myrra's Lullaby" - fairy-tale waltz in D major (3/4, eighth-note steps)
  home: (() => {
    const ch = 'D Bm G A D F#m G A Bm G D A G A D D'.split(' ').map(chord);
    const m = melody(`F#5:4 E5:1 D5:1  B4:4 C#5:1 D5:1  E5:2 D5:2 B4:2  A4:6
      F#5:4 G5:1 A5:1  C#6:4 B5:1 A5:1  B5:2 A5:2 G5:2  E5:6
      D5:2 F#5:2 B5:2  B5:3 A5:1 G5:2  F#5:2 A5:2 D6:2  C#6:4 -:2
      B5:2 G5:2 E5:2  C#5:2 E5:2 A5:2  F#5:6  D5:4 -:2`);
    return { bpm: 76, sub: 2, steps: 6, bars: 16, wet: 0.9, play(I, out, t, bar, st, sd, abs) {
      const c = ch[bar], arp = [c.r3, c.f3, c.r4, c.t4, c.f4, c.t4];
      I.harp(out, t, arp[st], 0.075);
      if (st === 0) { I.bass(out, t, c.b, sd * 5, 0.1); I.pad(out, t, [c.r3, c.t3, c.f3], sd * 6, 0.016, 700); }
      const loop = Math.floor(abs / (6 * 16));
      mel(m, out, t, (bar * 6 + st), sd, (o, tt, f, d) => { I.flute(o, tt, f, d, 0.07); if (loop % 2 === 1 || bar >= 8) I.bell(o, tt, f * 2, 0.022); });
      if (st === 3 && bar % 4 === 3) I.bell(out, t, c.r5 * 2, 0.018);
    } };
  })(),
  // "Garden of Roots" - calm building theme in G major
  build: (() => {
    const ch = 'G Em C D G Em Am D C D Bm Em Am D G G'.split(' ').map(chord);
    const m = melody(`D5:4 B4:2 D5:2 G5:6 -:2  E5:4 D5:2 B4:2 G4:8  E5:4 G5:4 E5:2 D5:2 C5:4  D5:12 -:4
      B4:2 D5:2 G5:4 A5:2 B5:2 A5:4  G5:4 E5:4 B4:8  C5:2 E5:2 A5:4 G5:2 E5:2 C5:4  D5:8 F#5:4 A5:4
      G5:8 E5:8  F#5:8 A5:8  B5:6 A5:2 F#5:8  G5:4 F#5:4 E5:8  E5:4 A5:4 C6:4 B5:4  A5:8 F#5:4 D5:4  G5:16  -:16`);
    return { bpm: 96, sub: 4, steps: 16, bars: 16, wet: 0.55, play(I, out, t, bar, st, sd, abs) {
      const c = ch[bar];
      if (st === 0) I.pizz(out, t, c.r3 / 2 * 2, 0.15); if (st === 6) I.pizz(out, t, c.f3 / 2, 0.11); if (st === 8) I.pizz(out, t, c.r3, 0.12); if (st === 12) I.pizz(out, t, c.f3 / 2, 0.1);
      const pat = { 0: c.r4, 3: c.t4, 6: c.f4, 8: c.t4, 10: c.r4, 12: c.f4, 14: c.t4 };
      if (pat[st]) I.marimba(out, t, pat[st], 0.055);
      if (st % 4 === 2) I.shaker(out, t, 0.022); if (st === 4 || st === 12) I.wood(out, t, 0.035);
      if (st === 0) { I.kick(out, t, 0.12); I.pad(out, t, [c.r3, c.t3, c.f3], sd * 16, 0.012, 650); }
      const section = Math.floor(abs / (16 * 16)) % 2;
      mel(m, out, t, bar * 16 + st, sd, (o, tt, f, d) => { if (section === 0 || bar < 8) I.flute(o, tt, f, d, 0.06); else I.marimba(o, tt, f, 0.07); });
    } };
  })(),
  // "Raiders from the Thicket" - battle theme in D minor
  battle: (() => {
    const ch = 'Dm Dm Bb C Dm Dm Gm A Bb C Am Dm Gm Bb A A'.split(' ').map(chord);
    const m = melody(`D5:6 A4:2 D5:4 F5:4  E5:6 D5:2 C5:4 A4:4  Bb4:6 C5:2 D5:4 F5:4  E5:8 C5:4 G4:4
      D5:6 A4:2 D5:4 F5:4  A5:6 G5:2 F5:4 E5:4  D5:4 G5:4 F5:4 E5:4  C#5:8 E5:4 A5:4
      F5:4 Bb5:8 A5:4  G5:4 C6:8 Bb5:4  A5:6 G5:2 E5:8  F5:4 E5:4 D5:8
      G5:4 Bb5:4 D6:8  C6:4 Bb5:4 F5:8  E5:8 C#5:4 E5:4  A5:16`);
    const ost = ['r3', 'r3', 'f3', 'r3', 'r4', 'r3', 'f3', 'r3', 'r3', 'r3', 'f3', 'r3', 'r4', 'f3', 't3', 'f3'];
    return { bpm: 136, sub: 4, steps: 16, bars: 16, wet: 0.35, play(I, out, t, bar, st, sd, abs) {
      const c = ch[bar];
      I.strings(out, t, c[ost[st]], st % 4 === 0 ? 0.055 : 0.038);
      if ([0, 3, 6, 8, 12].includes(st)) I.taiko(out, t, st === 0 ? 0.36 : 0.24);
      if (bar % 4 === 3 && st >= 12) I.taiko(out, t, 0.2, 130);
      if (st === 4 || st === 12) I.snare(out, t, 0.09);
      if (st % 2 === 0) I.shaker(out, t, 0.02);
      if (st === 0) { I.bass(out, t, c.b, sd * 7, 0.15); I.brass(out, t, [c.r3, c.t3, c.f3], sd * 3, 0.03); }
      if (st === 10) I.brass(out, t, [c.r3, c.t3, c.f3], sd * 2, 0.025);
      if (st === 8) I.bass(out, t, c.b, sd * 7, 0.12);
      mel(m, out, t, bar * 16 + st, sd, (o, tt, f, d) => I.horn(o, tt, f, d, 0.075));
    } };
  })(),
  // "The Tyrant Comes" - boss theme in C minor
  boss: (() => {
    const ch = 'Cm Cm Ab Bb Cm Cm Fm G'.split(' ').map(chord);
    const m = melody(`C4:8 Eb4:4 G4:4  Ab4:8 G4:8  F4:8 Eb4:4 C4:4  D4:16
      C4:8 Eb4:4 G4:4  C5:8 Bb4:4 Ab4:4  G4:6 F4:2 Eb4:8  D4:8 B3:8`);
    return { bpm: 112, sub: 4, steps: 16, bars: 8, wet: 0.5, play(I, out, t, bar, st, sd) {
      const c = ch[bar];
      if (st % 2 === 0) I.strings(out, t, c.b * 2, 0.04, 0.12);
      if ([0, 6, 8, 11].includes(st)) I.taiko(out, t, st === 0 ? 0.42 : 0.3, 70);
      if (st === 4 || st === 12) { I.taiko(out, t, 0.22, 140); I.snare(out, t, 0.08); }
      if (bar === 7 && st >= 8 && st % 2 === 0) I.taiko(out, t, 0.25, 110);
      if (st === 0) { I.choir(out, t, [c.r3, c.t3, c.f3], sd * 16, 0.035); I.bass(out, t, c.b / 2 * 2, sd * 14, 0.18); }
      mel(m, out, t, bar * 16 + st, sd, (o, tt, f, d) => I.brass(o, tt, [f, f * 1.5], d, 0.05));
    } };
  })(),
};

/* forest ambience: birds, crickets and breeze, all generated */
const Ambience = {
  start(ctx, bus, noise, again = false) {
    const g = ctx.createGain(); g.gain.value = 0.5; g.connect(bus); this.g = g;
    const ws = ctx.createBufferSource(); ws.buffer = noise; ws.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 480; wf.Q.value = 0.4;
    const wg = ctx.createGain(); wg.gain.value = 0.03; ws.connect(wf).connect(wg).connect(g); ws.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.018; lfo.connect(lg).connect(wg.gain); lfo.start();
    const bird = () => {
      const calm = Game.mode === 'menu' || Game.mode === 'build';
      if (calm && ctx.state === 'running') {
        const t = ctx.currentTime, base = 2200 + Math.random() * 1800, n = 2 + (Math.random() * 4 | 0);
        for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), e = ctx.createGain(), tt = t + i * (0.09 + Math.random() * 0.05);
          o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), tt); o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.7), tt + 0.07);
          e.gain.setValueAtTime(0.0001, tt); e.gain.exponentialRampToValueAtTime(0.018, tt + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
          o.connect(e).connect(this.g); o.start(tt); o.stop(tt + 0.1); }
      }
      setTimeout(bird, 2500 + Math.random() * 6000);
    };
    if (!again) setTimeout(bird, 1800);
  },
};

/* ------------------------------------------------------------------ */
/* 4. Settings, storage and the CrazyGames SDK bridge                   */
/* ------------------------------------------------------------------ */
const Settings = { music: 0.7, sfx: 0.9, quality: 'auto', numbers: true, tips: true };
const Store = {
  get(k) { try { if (Platform.sdk) return Platform.sdk.data.getItem(k); } catch (e) { /* fall through */ } try { return window.localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { if (Platform.sdk) { Platform.sdk.data.setItem(k, v); return; } } catch (e) { /* fall through */ } try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
  del(k) { try { if (Platform.sdk) { Platform.sdk.data.removeItem(k); return; } } catch (e) { /* */ } try { window.localStorage.removeItem(k); } catch (e) { /* */ } },
};
function loadSettings() { try { const s = JSON.parse(Store.get(SETTINGS_KEY) || 'null'); if (s) Object.assign(Settings, s); } catch (e) { /* ignore */ } }
function saveSettings() { Store.set(SETTINGS_KEY, JSON.stringify(Settings)); }

const Platform = {
  sdk: null, playing: false,
  async init() {
    const sdk = window.CrazyGames && window.CrazyGames.SDK;
    if (!sdk) return;
    try {
      await sdk.init();
      if (sdk.environment === 'disabled') return;
      this.sdk = sdk;
      const follow = (s) => { Audio.platformMuted = !!(s && s.muteAudio); Audio.applyMute(); };
      follow(sdk.game.settings);
      sdk.game.addSettingsChangeListener(follow);
    } catch (e) { this.sdk = null; }
  },
  call(fn) { try { if (this.sdk) fn(this.sdk); } catch (e) { /* ignore */ } },
  loadingStart() { this.call((s) => s.game.loadingStart()); },
  loadingStop() { this.call((s) => s.game.loadingStop()); },
  gameplayStart() { if (this.playing) return; this.playing = true; this.call((s) => s.game.gameplayStart()); },
  gameplayStop() { if (!this.playing) return; this.playing = false; this.call((s) => s.game.gameplayStop()); },
  happytime() { this.call((s) => s.game.happytime()); },
};
const IS_CRAZY = document.body.dataset.build === 'crazygames';

/* ------------------------------------------------------------------ */
/* 5. Three.js scene                                                    */
/* ------------------------------------------------------------------ */
const T3 = THREE;
const canvas3d = $('game3d');
const overlay = $('overlay');
const octx = overlay.getContext('2d');
const stage = $('stage');
let DPR = 1, SCALE = 1;

const renderer = new T3.WebGLRenderer({ canvas: canvas3d, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T3.PCFSoftShadowMap;
renderer.toneMapping = T3.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = T3.SRGBColorSpace;

const scene = new T3.Scene();
scene.background = new T3.Color(0x150e08);
const PITCH = 55 * Math.PI / 180, YAW = 0;
const camera = new T3.OrthographicCamera(-VIEW_W / 2, VIEW_W / 2, VIEW_H / 2, -VIEW_H / 2, 10, 8000);
const CAM_DIST = 2600;
const camBase = new T3.Vector3(0, Math.sin(PITCH) * CAM_DIST, Math.cos(PITCH) * CAM_DIST);
const Cam = { x: 0, z: 40, zoom: 1.2, fit: 1.2, user: 1, tx: 0, tz: 40 };   // pan target in world (X,Z) and zoom

scene.add(new T3.HemisphereLight(0xfff0d2, 0x3a2814, 1.05));
const sun = new T3.DirectionalLight(0xffe0b0, 2.5);
sun.position.set(-700, 1200, -540);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 1.4;
scene.add(sun); scene.add(sun.target);
const fill = new T3.DirectionalLight(0x9fb8ff, 0.35); fill.position.set(700, 500, 900); scene.add(fill);

const V = (x, y, h = 0) => new T3.Vector3(x - W / 2, h, y - H / 2);
function place(obj, x, y, h = 0) { obj.position.set(x - W / 2, h, y - H / 2); }

function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  // fit a 1280x720 safe area, then grow the logical view to fill the real screen
  // so the game uses the device's own aspect ratio (no black bars)
  SCALE = Math.min(vw / 1280, vh / 720);
  VIEW_W = Math.round(vw / SCALE); VIEW_H = Math.round(vh / SCALE);
  stage.style.width = `${VIEW_W}px`; stage.style.height = `${VIEW_H}px`;
  canvas3d.style.width = overlay.style.width = `${VIEW_W}px`; canvas3d.style.height = overlay.style.height = `${VIEW_H}px`;
  stage.style.transform = `translate(${-VIEW_W * SCALE / 2}px, ${-VIEW_H * SCALE / 2}px) scale(${SCALE})`;
  const ds = document.documentElement.style; ds.setProperty('--s', SCALE); ds.setProperty('--lw', VIEW_W); ds.setProperty('--lh', VIEW_H);
  DPR = Math.min(Quality.level === 2 ? 2 : Quality.level === 1 ? 1.25 : 1, (window.devicePixelRatio || 1) * SCALE);
  renderer.setPixelRatio(DPR);
  renderer.setSize(VIEW_W, VIEW_H, false);
  overlay.width = Math.round(VIEW_W * DPR); overlay.height = Math.round(VIEW_H * DPR);
  $('rotate').classList.toggle('hidden', !(vh > vw * 1.1 && vw < 900));
}
window.addEventListener('resize', resize);

/* camera framing: zooms out as the buildable area grows with the nest */
function fitZoomFor(L) { const h = NestCfg.buildHalf(L); return ((2 * h * CS + 170) * 0.8 + 70) / VIEW_H; }
function applyCamera(shake = 0) {
  Cam.zoom = lerp(Cam.zoom, Cam.fit * Cam.user, 0.12);
  Cam.x = lerp(Cam.x, Cam.tx, 0.2); Cam.z = lerp(Cam.z, Cam.tz, 0.2);
  const z = Cam.zoom;
  camera.left = -VIEW_W / 2 * z; camera.right = VIEW_W / 2 * z; camera.top = VIEW_H / 2 * z; camera.bottom = -VIEW_H / 2 * z;
  camera.updateProjectionMatrix();
  const sx = shake ? rand(-shake, shake) : 0, sz = shake ? rand(-shake, shake) : 0;
  camera.position.set(camBase.x + Cam.x + sx, camBase.y, camBase.z + Cam.z + sz);
  camera.lookAt(Cam.x + sx, 0, Cam.z + sz);
  // shadow frustum follows the view
  const ext = 700 * z;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext * 0.9, bottom: -ext * 0.9, near: 100, far: 4200 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(Cam.x, 0, Cam.z);
  sun.position.set(Cam.x - 700, 1200, Cam.z - 540);
}
function clampPan() {
  const lim = NestCfg.buildHalf(Game.nest.level) * CS + 260;
  Cam.tx = clamp(Cam.tx, -lim, lim); Cam.tz = clamp(Cam.tz, -lim + 60, lim + 60);
}

/* ---------- Ground ---------- */
let groundMesh = null, gridMesh = null, gridTex = null, borderMesh = null;
const buildEdge = { visible: false };
function buildGround(img) {
  const size = 6000;
  let mat;
  if (img) {
    const tex = new T3.Texture(img); tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = T3.MirroredRepeatWrapping;
    tex.repeat.set(size / 1100, size / 733);
    tex.colorSpace = T3.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    mat = new T3.MeshStandardMaterial({ map: tex, roughness: 1, color: 0xd8c8b0 });
  } else mat = new T3.MeshStandardMaterial({ color: 0x4a3420, roughness: 1 });
  if (groundMesh) { scene.remove(groundMesh); groundMesh.geometry.dispose(); }
  groundMesh = new T3.Mesh(new T3.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);
  // outer shade beyond the playable grid
  if (!borderMesh) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(256, 256, 150, 256, 256, 256);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(8,4,2,0.75)');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    const t = new T3.CanvasTexture(cv);
    borderMesh = new T3.Mesh(new T3.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    borderMesh.position.y = 0.4; scene.add(borderMesh);
  }
}
function makeGridTexture() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(190,220,120,0.08)'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,240,200,0.30)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62);
  const t = new T3.CanvasTexture(cv); t.wrapS = t.wrapT = T3.RepeatWrapping; t.colorSpace = T3.SRGBColorSpace;
  return t;
}
// The placement grid only appears while you are placing something. The territory edge is the jungle itself.
function refreshBuildArea() {
  const L = Game.nest.level, h = NestCfg.buildHalf(L), size = h * 2 * CS;
  if (!gridTex) gridTex = makeGridTexture();
  gridTex.repeat.set(h * 2, h * 2);
  if (gridMesh) { scene.remove(gridMesh); gridMesh.geometry.dispose(); }
  gridMesh = new T3.Mesh(new T3.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: gridTex, transparent: true, depthWrite: false, opacity: 0 }));
  gridMesh.position.y = 0.8; gridMesh.renderOrder = 1; gridMesh.visible = false; scene.add(gridMesh);
  Jungle.setHalf(h, false);
  Cam.fit = fitZoomFor(L);
}

/* ---------- Jungle: dense wild land around the territory ---------- */
// Every prop belongs to a "ring" (the territory half-size that clears it). When the nest grows,
// worker ants walk out, cut the plants on the new ring and the land opens up.
const Jungle = {
  props: [], meshes: [], half: 0, floorHalf: 0, floorTarget: 0, falling: [], clearing: null, ready: false,
  init() {
    const MJ = MODELS.JG;
    const defs = {
      blade: { geo: MJ.blade, mat: new T3.MeshStandardMaterial({ roughness: 0.85 }), shadow: false },
      stem: { geo: MJ.stem, mat: new T3.MeshStandardMaterial({ color: 0x4e7d2a, roughness: 0.8 }), shadow: true },
      leaf: { geo: MJ.leaf, mat: new T3.MeshStandardMaterial({ roughness: 0.75, side: T3.DoubleSide }), shadow: true },
      flat: { geo: MODELS.GEO.leaf, mat: new T3.MeshStandardMaterial({ roughness: 0.9, side: T3.DoubleSide }), shadow: false },
      rock: { geo: MJ.rock, mat: new T3.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), shadow: true },
      peb: { geo: MJ.peb, mat: new T3.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), shadow: false },
      mstem: { geo: MJ.cyl, mat: new T3.MeshStandardMaterial({ color: 0xeadfc8, roughness: 0.8 }), shadow: true },
      cap: { geo: MJ.cap, mat: new T3.MeshStandardMaterial({ roughness: 0.6 }), shadow: true },
      stick: { geo: MJ.stick, mat: new T3.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.9 }), shadow: true },
    };
    const parts = {}; for (const k in defs) parts[k] = [];
    const m4 = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), sc = new T3.Vector3(), p = new T3.Vector3(), col = new T3.Color();
    const C = W / 2, EXT = 30;                                   // jungle reaches 30 cells from the centre
    const ringOf = (x, y) => Math.ceil(Math.max(Math.abs(x - C), Math.abs(y - C)) / CS - 1e-6);
    const push = (prop, kind, x, y, h, rx, ry, rz, sx, sy, sz, color) => {
      e.set(rx, ry, rz, 'YXZ'); q.setFromEuler(e); sc.set(sx, sy, sz); p.set(x - C, h, y - C);
      const m = new T3.Matrix4().compose(p, q, sc);
      parts[kind].push({ m, color }); prop.parts.push({ kind, i: parts[kind].length - 1, m });
    };
    const newProp = (x, y) => { const pr = { x, y, need: ringOf(x, y), parts: [], state: 0, t0: 0, ax: rand(0, Math.PI * 2) }; this.props.push(pr); return pr; };
    const area = (EXT * 2) ** 2;
    const rx = () => rand(C - EXT * CS, C + EXT * CS);
    const outside = (x, y) => ringOf(x, y) > 8;
    // grass clumps
    for (let n = 0; n < area * 1.05; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), tall = pr.need > 20 ? 1.25 : 1;
      const k = 5 + (n % 4);
      for (let i = 0; i < k; i++) { col.setHSL(rand(0.2, 0.29), rand(0.45, 0.62), rand(0.2, 0.34)); push(pr, 'blade', x + rand(-14, 14), y + rand(-12, 12), 0, rand(-0.35, 0.35), rand(0, 6), rand(-0.35, 0.35), rand(1.6, 2.8), rand(16, 40) * tall, rand(1.6, 2.8), col.getHex()); }
    }
    // big leafy plants and ferns
    for (let n = 0; n < area * 0.2; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), fern = n % 3 === 0, big = rand(0.8, 1.5) * (pr.need > 20 ? 1.3 : 1);
      const hgt = fern ? 6 : rand(26, 52) * big;
      if (!fern) push(pr, 'stem', x, y, 0, 0, 0, 0, 2.2 * big, hgt, 2.2 * big);
      const nl = fern ? 7 : 3 + (n % 3);
      for (let i = 0; i < nl; i++) {
        col.setHSL(rand(0.22, 0.3), rand(0.5, 0.7), rand(0.22, 0.36));
        const a = i / nl * Math.PI * 2 + rand(-0.3, 0.3), ls = (fern ? rand(30, 44) : rand(46, 74)) * big;
        push(pr, 'leaf', x, y, fern ? 2 : hgt * rand(0.6, 1), 0, a, fern ? rand(0.25, 0.5) : rand(0.35, 0.8), ls, 1, ls * 0.55, col.getHex());
      }
    }
    // rocks, boulders and pebbles (paduru)
    for (let n = 0; n < area * 0.07; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), s = Math.random() < 0.8 ? rand(10, 24) : rand(28, 52);
      col.setHSL(rand(0.06, 0.1), rand(0.04, 0.14), rand(0.34, 0.52));
      push(pr, 'rock', x, y, s * 0.3, rand(0, 3), rand(0, 6), 0, s, s * rand(0.55, 0.85), s * rand(0.8, 1.1), col.getHex());
      for (let i = 0; i < 3; i++) { const ps = rand(2, 6); push(pr, 'peb', x + rand(-s * 1.6, s * 1.6), y + rand(-s * 1.4, s * 1.4), ps * 0.2, rand(0, 3), rand(0, 3), 0, ps, ps * 0.6, ps, col.getHex()); }
    }
    for (let n = 0; n < area * 0.35; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), ps = rand(2, 5.5);
      col.setHSL(rand(0.06, 0.1), rand(0.05, 0.15), rand(0.3, 0.5));
      push(pr, 'peb', x, y, ps * 0.2, rand(0, 3), rand(0, 3), 0, ps, ps * 0.6, ps, col.getHex());
    }
    // mushrooms
    const capCols = [0xb8341c, 0xc8823a, 0xe8d8b0, 0x9a5a7a];
    for (let n = 0; n < area * 0.05; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y);
      for (let i = 0; i < 1 + (n % 3); i++) { const s = rand(8, 20), ox = x + rand(-14, 14), oy = y + rand(-14, 14); push(pr, 'mstem', ox, oy, 0, 0, 0, 0, s * 0.22, s * 1.1, s * 0.22); push(pr, 'cap', ox, oy, s * 1.05, 0, 0, 0, s * 0.8, s * 0.55, s * 0.8, capCols[n % 4]); }
    }
    // fallen sticks and dry leaves
    for (let n = 0; n < area * 0.04; n++) { const x = rx(), y = rx(); if (!outside(x, y)) continue; const pr = newProp(x, y); push(pr, 'stick', x, y, 2.2, 0, rand(0, 6), rand(-0.05, 0.05), rand(40, 120), 2.2, 2.2); }
    for (let n = 0; n < area * 0.25; n++) { const x = rx(), y = rx(); if (!outside(x, y)) continue; const pr = newProp(x, y); col.setHSL(rand(0.05, 0.13), rand(0.45, 0.7), rand(0.2, 0.36)); const s = rand(18, 40); push(pr, 'flat', x, y, 1.1, rand(-0.12, 0.12), rand(0, 6), rand(-0.12, 0.12), s, 1, s * 0.9, col.getHex()); }
    // build instanced meshes
    this.group = new T3.Group(); scene.add(this.group);
    this.mesh = {};
    for (const k in defs) {
      const list = parts[k]; if (!list.length) continue;
      const im = new T3.InstancedMesh(defs[k].geo, defs[k].mat, list.length);
      list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.color !== undefined) im.setColorAt(i, col.setHex(it.color)); });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = defs[k].shadow; im.receiveShadow = true; im.frustumCulled = false;
      this.group.add(im); this.mesh[k] = im;
    }
    // jungle floor: dark moss everywhere outside the cleared territory
    this.floorCv = document.createElement('canvas'); this.floorCv.width = this.floorCv.height = 512;
    this.floorTex = new T3.CanvasTexture(this.floorCv); this.floorTex.colorSpace = T3.SRGBColorSpace;
    const fs = EXT * 2 * CS + 400;
    this.floor = new T3.Mesh(new T3.PlaneGeometry(fs, fs).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: this.floorTex, transparent: true, depthWrite: false }));
    this.floor.position.y = 0.5; this.floor.renderOrder = 0; scene.add(this.floor);
    this.floorSize = fs;
    this.ready = true;
  },
  drawFloor(h) {
    const g = this.floorCv.getContext('2d'), N = 512, k = N / this.floorSize;
    g.clearRect(0, 0, N, N);
    g.fillStyle = 'rgba(26,38,12,0.62)'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,58,18' : '18,26,8'},0.35)`; g.beginPath(); g.arc(Math.random() * N, Math.random() * N, 4 + Math.random() * 14, 0, 7); g.fill(); }
    g.save(); g.globalCompositeOperation = 'destination-out'; g.filter = 'blur(5px)';
    const half = h * CS * k, c = N / 2;
    g.fillStyle = '#000'; g.fillRect(c - half + 2, c - half + 2, half * 2 - 4, half * 2 - 4);
    g.restore();
    this.floorTex.needsUpdate = true; this.floorHalf = h;
  },
  // instantly show/hide every ring for territory half-size h
  setHalf(h, animate) {
    if (!this.ready) return;
    if (animate && h > this.half) { this.half = h; return; }
    this.half = h; this.clearing = null; this.falling = [];
    for (const pr of this.props) { const gone = pr.need <= h; if ((pr.state === 2) !== gone) { pr.state = gone ? 2 : 0; this.writeProp(pr, gone ? 0 : 1, 0); } }
    this.flush(); this.drawFloor(h); this.floorTarget = h;
  },
  // start the animated clearing of rings (oldH, newH]. Returns job spots for the worker ants.
  beginClear(oldH, newH) {
    if (!this.ready) return [];
    this.half = newH;
    const list = this.props.filter((p) => p.need > oldH && p.need <= newH && p.state === 0);
    const spots = [];
    const n = clamp(Math.round(newH * 0.9), 6, 14);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rand(-0.15, 0.15), R = (newH - 0.5) * CS;
      const c = Math.cos(a), s = Math.sin(a), kk = R / Math.max(Math.abs(c), Math.abs(s));
      spots.push({ x: W / 2 + c * kk, y: H / 2 + s * kk, a });
    }
    for (const p of list) { let bi = 0, bd = Infinity; spots.forEach((sp, i) => { const d = dist(sp.x, sp.y, p.x, p.y); if (d < bd) { bd = d; bi = i; } }); p.spot = bi; p.state = 1; p.t0 = Infinity; }
    this.clearing = { list, oldH, newH, done: 0, n };
    return spots;
  },
  cutSpot(i) {
    const c = this.clearing; if (!c) return;
    const now = Game.time;
    for (const p of c.list) if (p.spot === i && p.t0 === Infinity) { p.t0 = now + rand(0, 0.9); this.falling.push(p); }
    c.done++;
    this.floorTarget = c.oldH + (c.newH - c.oldH) * (c.done / c.n);
    if (c.done >= c.n) this.finishClear(false);
  },
  finishClear(instant) {
    const c = this.clearing; if (!c) return;
    const now = Game.time;
    for (const p of c.list) if (p.state === 1 && p.t0 === Infinity) { p.t0 = now + (instant ? 0 : rand(0, 0.6)); this.falling.push(p); }
    this.floorTarget = c.newH;
    this.clearing = null;
    if (instant) { for (const p of this.falling) { p.state = 2; this.writeProp(p, 0, 0); } this.falling = []; this.flush(); this.drawFloor(c.newH); }
  },
  _m: new T3.Matrix4(), _r: new T3.Matrix4(), _t: new T3.Matrix4(), _q: new T3.Quaternion(), _ax: new T3.Vector3(),
  writeProp(pr, scale, tilt) {
    const bx = pr.x - W / 2, bz = pr.y - H / 2;
    this._ax.set(Math.cos(pr.ax), 0, Math.sin(pr.ax));
    this._q.setFromAxisAngle(this._ax, tilt);
    // pivot = T(b) * R * S * T(-b)
    this._r.compose(new T3.Vector3(0, 0, 0), this._q, new T3.Vector3(scale, scale, scale));
    this._t.makeTranslation(bx, 0, bz).multiply(this._r).multiply(this._m.makeTranslation(-bx, 0, -bz));
    for (const pt of pr.parts) { this._m.multiplyMatrices(this._t, pt.m); this.mesh[pt.kind].setMatrixAt(pt.i, this._m); this.mesh[pt.kind].userData.dirty = true; }
  },
  flush() { for (const k in this.mesh) if (this.mesh[k].userData.dirty) { this.mesh[k].instanceMatrix.needsUpdate = true; this.mesh[k].userData.dirty = false; } },
  update() {
    if (!this.ready) return;
    const now = Game.time;
    if (this.falling.length) {
      for (const p of this.falling) {
        const k = (now - p.t0) / 0.75; if (k < 0) continue;
        if (k >= 1) { p.state = 2; this.writeProp(p, 0, 0); continue; }
        if (!p.puffed) { p.puffed = true; if (Math.random() < 0.25) burst(p.x, p.y, 10, 4, ['#5f9a34', '#88b43c', '#6b4a2a'], 90, 0.5); }
        this.writeProp(p, 1 - ease(Math.max(0, k - 0.35) / 0.65), Math.min(1.4, k * 2.6));
      }
      this.falling = this.falling.filter((p) => p.state !== 2);
      this.flush();
    }
    if (Math.abs(this.floorHalf - this.floorTarget) > 0.01) this.drawFloor(lerp(this.floorHalf, this.floorTarget, 0.08) + (this.floorTarget > this.floorHalf ? 0.02 : -0.02));
  },
};
function buildDecor() {
  Jungle.init();
  // a few large far props past the jungle edge
  const decor = new T3.Group(); scene.add(decor);
  for (let i = 0; i < 40; i++) {
    const a = rand(0, Math.PI * 2), r = rand(1350, 1900), x = W / 2 + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r;
    const k = i % 4; let o;
    if (k === 0) o = MODELS.decorRock(rand(40, 90)); else if (k === 1) o = MODELS.mushroom(rand(26, 44)); else if (k === 2) o = MODELS.acorn(rand(30, 40)); else o = MODELS.stick(rand(140, 220));
    place(o, x, y); o.rotation.y = rand(0, 6); decor.add(o);
  }
}

/* ---------- Particles (instanced) ---------- */
function makeParticles(max, material) {
  const mesh = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), material, max);
  mesh.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  mesh.count = 0; mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, list: [], max };
}
const PART = makeParticles(1000, new T3.MeshStandardMaterial({ roughness: 0.8 }));
const GLOW = makeParticles(600, new T3.MeshBasicMaterial({ transparent: true, blending: T3.AdditiveBlending, depthWrite: false }));
PART.mesh.castShadow = true;
const _m4 = new T3.Matrix4(), _q = new T3.Quaternion(), _e = new T3.Euler(), _s = new T3.Vector3(), _p = new T3.Vector3();
function burst(x, y, h, n, colors, speed, life, { up = 1, size = [2, 4.5], glow = false, grav = 520 } = {}) {
  const sys = glow ? GLOW : PART;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = speed * rand(0.3, 1);
    sys.list.push({ x: x - W / 2, y: h, z: y - H / 2, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rand(0.3, 1) * speed * up, life: life * rand(0.6, 1.1), max: life, s: rand(size[0], size[1]), c: new T3.Color(colors[i % colors.length]), rx: rand(0, 6), ry: rand(0, 6), grav: glow ? grav * 0.15 : grav });
  }
  if (sys.list.length > sys.max) sys.list.splice(0, sys.list.length - sys.max);
}
function updateParticles(dt) {
  for (const sys of [PART, GLOW]) {
    let n = 0;
    for (const p of sys.list) {
      p.life -= dt;
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.5) { p.y = 0.5; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rx += dt * 6; p.ry += dt * 5;
    }
    sys.list = sys.list.filter((p) => p.life > 0);
    for (const p of sys.list) {
      const k = Math.sqrt(clamp(p.life / p.max, 0, 1));
      _e.set(p.rx, p.ry, 0); _q.setFromEuler(_e); _s.setScalar(p.s * k); _p.set(p.x, p.y, p.z);
      _m4.compose(_p, _q, _s); sys.mesh.setMatrixAt(n, _m4); sys.mesh.setColorAt(n, p.c); n++;
    }
    sys.mesh.count = n;
    sys.mesh.instanceMatrix.needsUpdate = true;
    if (sys.mesh.instanceColor) sys.mesh.instanceColor.needsUpdate = true;
  }
}

/* ---------- Rings, beams, range indicator ---------- */
const rings = [];
function addRing(x, y, r0, r1, color, life, h = 2) {
  const m = new T3.Mesh(MODELS.GEO.ring, new T3.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: T3.AdditiveBlending }));
  place(m, x, y, h); m.scale.setScalar(r0); scene.add(m);
  rings.push({ m, r0, r1, life, max: life });
}
function updateRings(dt) {
  for (const r of rings) {
    r.life -= dt; const t = 1 - r.life / r.max;
    r.m.scale.setScalar(lerp(r.r0, r.r1, ease(t)));
    r.m.material.opacity = 0.9 * (1 - t);
  }
  for (const r of rings.filter((r) => r.life <= 0)) { scene.remove(r.m); r.m.material.dispose(); }
  for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) rings.splice(i, 1);
}
// short-lived glowing line segments (lantern arcs, lens beams)
const BEAM_GEO = new T3.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const beams = [];
function addBeam(a, b, color, life, width = 2.4) {
  const m = new T3.Mesh(BEAM_GEO, new T3.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: T3.AdditiveBlending, depthWrite: false }));
  const pa = V(a.x, a.y, a.h), pb = V(b.x, b.y, b.h);
  m.position.copy(pa); m.lookAt(pb); m.scale.set(width, width, pa.distanceTo(pb));
  scene.add(m); beams.push({ m, life, max: life, w: width });
}
function updateBeams(dt) {
  for (const b of beams) { b.life -= dt; const k = clamp(b.life / b.max, 0, 1); b.m.material.opacity = 0.95 * k; b.m.scale.x = b.m.scale.y = b.w * (0.5 + 0.5 * k); }
  for (const b of beams) if (b.life <= 0) { scene.remove(b.m); b.m.material.dispose(); }
  for (let i = beams.length - 1; i >= 0; i--) if (beams[i].life <= 0) beams.splice(i, 1);
}
const rangeGroup = new T3.Group(); scene.add(rangeGroup);
const rangeFill = new T3.Mesh(MODELS.GEO.disc, new T3.MeshBasicMaterial({ color: 0xf4b43e, transparent: true, opacity: 0.09, depthWrite: false }));
const rangeLine = new T3.Mesh(MODELS.GEO.ring, new T3.MeshBasicMaterial({ color: 0xf4d27a, transparent: true, opacity: 0.75, depthWrite: false }));
rangeFill.position.y = 1.5; rangeLine.position.y = 1.8;
rangeGroup.add(rangeFill, rangeLine); rangeGroup.visible = false;
function showRange(x, y, r, ok = true) {
  rangeGroup.visible = true; place(rangeGroup, x, y);
  rangeFill.scale.setScalar(r); rangeLine.scale.setScalar(r);
  rangeFill.material.color.set(ok ? 0xf4b43e : 0xe65a3c); rangeLine.material.color.set(ok ? 0xf4d27a : 0xff7a5c);
}
// footprint highlight for placement
const footMesh = new T3.Mesh(MODELS.GEO.box, new T3.MeshBasicMaterial({ color: 0x9cf06a, transparent: true, opacity: 0.35, depthWrite: false }));
footMesh.visible = false; scene.add(footMesh);

/* ------------------------------------------------------------------ */
/* 6. Game state                                                        */
/* ------------------------------------------------------------------ */
const Game = {
  mode: 'menu', paused: false, speed: 1,
  coins: START_COINS, battle: 1,
  nest: null,
  buildings: [], enemies: [], shots: [], floaters: [], workers: [], jobs: [], corpses: [],
  spawnQueue: [], battleTime: 0, battleStats: null,
  placing: null, ghost: { gx: 0, gy: 0, ok: false, visible: false, why: '' },
  selected: null, pulseCd: 0, shake: 0, time: 0,
  stats: { kills: 0, wins: 0, losses: 0, best: 0, bestPower: 0, seen: {} },
  nextId: 1, dirtyField: true, wallsDirty: true, saveT: 0,
  ants: { worker: 1, soldier: 0, leader: 0, queen: 0 }, royal: 0, hero: null, queen: null, power: 0,
  buffs: { reward: 0, heal: 0, soldier: 0, pulse: 0, dmg: 0, coin: 0 }, advisorFlags: {},
};
function makeNest(level = 1) {
  const hp = NestCfg.hp(level);
  return { id: 0, type: 'nest', level, gx: NEST_G, gy: NEST_G, size: NEST_CELLS, x: NEST.x, y: NEST.y, hp, maxHp: hp, cd: 0, flash: 0, hitT: 0, dead: false, soldiers: [] };
}
Game.nest = makeNest(1);

/* ---------- grid occupancy ---------- */
let occ = new Array(GRID * GRID).fill(null);    // blocking structures (walls, buildings, nest)
let slot = new Array(GRID * GRID).fill(null);   // anything placed (includes traps)
function footprint(gx, gy, size, fn) { for (let y = gy; y < gy + size; y++) for (let x = gx; x < gx + size; x++) fn(x, y); }
function rebuildOcc() {
  occ.fill(null); slot.fill(null);
  const put = (s) => footprint(s.gx, s.gy, s.size, (x, y) => { if (!inGrid(x, y)) return; slot[idx(x, y)] = s; if (BUILD[s.type] && BUILD[s.type].kind === 'trap') return; if (!s.dead) occ[idx(x, y)] = s; });
  put(Game.nest);
  for (const b of Game.buildings) put(b);
  Game.dirtyField = true;
}
function centerOf(gx, gy, size) { return { x: (gx + size / 2) * CS, y: (gy + size / 2) * CS }; }
function rectDist(px, py, s) {
  const x0 = s.gx * CS, y0 = s.gy * CS, x1 = x0 + s.size * CS, y1 = y0 + s.size * CS;
  const dx = Math.max(x0 - px, 0, px - x1), dy = Math.max(y0 - py, 0, py - y1);
  return Math.hypot(dx, dy);
}

/* ---------- flow fields (Dijkstra from target structures outward) ---------- */
const FIELD = { any: new Float32Array(GRID * GRID), defense: new Float32Array(GRID * GRID), wall: new Float32Array(GRID * GRID), nest: new Float32Array(GRID * GRID) };
const FIELD_HAS = { any: true, defense: true, wall: true, nest: true };
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
function isTargetOf(cat, s) {
  if (!s || s.dead) return false;
  if (cat === 'nest') return s.type === 'nest';
  if (cat === 'wall') return s.type === 'wall';
  if (cat === 'defense') return s.type !== 'nest' && BUILD[s.type] && (BUILD[s.type].kind === 'def' || BUILD[s.type].kind === 'troop');
  return s.type === 'nest' || (BUILD[s.type] && BUILD[s.type].kind !== 'wall' && BUILD[s.type].kind !== 'trap');
}
// tiny binary heap keyed by distance
function heapPush(h, d, i) { h.push([d, i]); let c = h.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (h[p][0] <= h[c][0]) break; [h[p], h[c]] = [h[c], h[p]]; c = p; } }
function heapPop(h) { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === c) break; [h[m], h[c]] = [h[c], h[m]]; c = m; } } return top; }
function computeField(cat) {
  const F = FIELD[cat]; F.fill(Infinity);
  const heap = [];
  let any = false;
  for (let i = 0; i < GRID * GRID; i++) if (isTargetOf(cat, occ[i])) { F[i] = 0; heapPush(heap, 0, i); any = true; }
  FIELD_HAS[cat] = any;
  if (!any) return;
  while (heap.length) {
    const [d, i] = heapPop(heap);
    if (d > F[i]) continue;
    const gx = i % GRID, gy = (i / GRID) | 0;
    // cost to step INTO cell i (from a neighbour): free = 0 extra; blocking non-target = must break it
    const s = occ[i];
    const enter = !s || F[i] === 0 ? 0 : 1 + s.hp / 95;
    for (const [dx, dy, len] of NB) {
      const nx = gx + dx, ny = gy + dy;
      if (!inGrid(nx, ny)) continue;
      if (dx && dy && (occ[idx(gx, ny)] || occ[idx(nx, gy)])) continue;   // no corner cutting
      const j = idx(nx, ny);
      const nd = d + len + enter;
      if (nd < F[j]) { F[j] = nd; heapPush(heap, nd, j); }
    }
  }
}
function refreshFields() {
  for (const k of ['nest', 'any', 'defense', 'wall']) computeField(k);
  Game.dirtyField = false;
}
function fieldFor(cat) { if (cat !== 'nest' && !FIELD_HAS[cat]) cat = 'any'; return FIELD[cat]; }

/* ------------------------------------------------------------------ */
/* 7. Visual objects                                                    */
/* ------------------------------------------------------------------ */
let nestObj = null, nestTier = 0;
function rebuildNest(force = false) {
  const t = NestCfg.tier(Game.nest.level);
  if (!force && nestObj && t === nestTier) return;
  if (nestObj) scene.remove(nestObj);
  nestObj = MODELS.nest(t); nestTier = t;
  place(nestObj, NEST.x, NEST.y);
  scene.add(nestObj);
}
const MODEL_KEY = { farm: 'aphidFarm' };
function visLevel(l) { return l <= 2 ? 1 : l <= 4 ? 2 : l <= 6 ? 3 : l <= 8 ? 4 : 5; }   // model stage 1..5
function setBuildingModel(b) {
  if (b.obj) scene.remove(b.obj);
  if (b.type === 'wall') { b.obj = null; Game.wallsDirty = true; return; }
  const def = BUILD[b.type];
  const o = MODELS.building(MODEL_KEY[b.type] || b.type, visLevel(b.level));
  MODELS.adorn(o, b.level, def.size);
  b.obj = o;
  place(o, b.x, b.y);
  if (o.userData.turret) o.userData.turret.rotation.y = -b.ang;
  scene.add(o);
}
function makeAntObj(kind, scale) { const o = MODELS.ant(kind); o.scale.setScalar(scale); o.rotation.order = 'YXZ'; scene.add(o); return o; }
function animateLegs(o, phase, amp, moving) {
  const ud = o.userData;
  for (const hp of ud.legs) {
    if (hp.userData.dangle) { hp.rotation.y = Math.sin(Game.time * 6 + hp.userData.phase) * 0.15; continue; }
    const base = hp.userData.base || 0;
    const ph = phase + hp.userData.phase;
    hp.rotation.y = base + (moving ? Math.sin(ph) * amp : 0);
    hp.rotation.z = moving ? Math.max(0, Math.cos(ph)) * 0.25 : 0;
  }
  if (ud.body) ud.body.position.y = moving ? Math.abs(Math.sin(phase)) * 0.9 : 0;
}

/* ---------- Walls: instanced posts + connectors, one set per tier ---------- */
const WallRender = {
  group: new T3.Group(), mats: [], geos: null,
  init() {
    scene.add(this.group);
    this.geos = { cyl: new T3.CylinderGeometry(0.5, 0.56, 1, 8).translate(0, 0.5, 0), rock: new T3.IcosahedronGeometry(0.62, 0).translate(0, 0.5, 0), box: new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), link: new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), spike: new T3.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0) };
    this.mats = WALL_TIERS.map((t) => new T3.MeshStandardMaterial({ color: t.color, roughness: t.rough, metalness: t.metal || 0, emissive: t.emissive || 0, emissiveIntensity: 0.8, flatShading: !!t.flat }));
    this.dark = WALL_TIERS.map((t) => { const c = new T3.Color(t.color).multiplyScalar(0.72); return new T3.MeshStandardMaterial({ color: c, roughness: t.rough, metalness: t.metal || 0, emissive: t.emissive || 0, emissiveIntensity: 0.5, flatShading: !!t.flat }); });
  },
  post(t) { return 26 + t * 1.6; },
  rebuild() {
    while (this.group.children.length) { const c = this.group.children.pop(); c.dispose && c.dispose(); }
    const walls = Game.buildings.filter((b) => b.type === 'wall' && !b.dead);
    const by = {};
    for (const w of walls) (by[w.level] = by[w.level] || []).push(w);
    const at = (gx, gy) => { const s = inGrid(gx, gy) ? occ[idx(gx, gy)] : null; return s && s.type === 'wall' ? s : null; };
    const m = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), p = new T3.Vector3(), s = new T3.Vector3();
    for (const tier in by) {
      const list = by[tier], t = Number(tier), T = WALL_TIERS[t - 1];
      const ph = this.post(t);
      const posts = new T3.InstancedMesh(this.geos[T.geo], this.mats[t - 1], list.length);
      const links = []; const spikes = [];
      list.forEach((w, i) => {
        const pw = T.geo === 'cyl' ? 15 : T.geo === 'rock' ? 22 : 20;
        e.set(0, (w.id * 1.7) % 6.28 * (T.geo === 'box' ? 0 : 1), 0); q.setFromEuler(e);
        p.copy(V(w.x, w.y)); s.set(pw, ph, pw);
        m.compose(p, q, s); posts.setMatrixAt(i, m);
        const r = at(w.gx + 1, w.gy), d = at(w.gx, w.gy + 1);
        if (r) links.push([w.x + CS / 2, w.y, CS - 8, Math.min(t, r.level), 0]);
        if (d) links.push([w.x, w.y + CS / 2, CS - 8, Math.min(t, d.level), 1]);
        if (T.spikes) spikes.push(w);
      });
      posts.castShadow = true; posts.receiveShadow = true; this.group.add(posts);
      if (links.length) {
        const lm = new T3.InstancedMesh(this.geos.link, this.dark[t - 1], links.length);
        links.forEach(([x, y, len, lt, dir], i) => {
          q.identity(); p.copy(V(x, y, 0)); const lh = this.post(lt) * 0.72;
          s.set(dir ? 12 : len, lh, dir ? len : 12); m.compose(p, q, s); lm.setMatrixAt(i, m);
        });
        lm.castShadow = true; lm.receiveShadow = true; this.group.add(lm);
      }
      if (spikes.length) {
        const sm = new T3.InstancedMesh(this.geos.spike, this.mats[t - 1], spikes.length);
        spikes.forEach((w, i) => { q.identity(); p.copy(V(w.x, w.y, ph)); s.set(9, 12, 9); m.compose(p, q, s); sm.setMatrixAt(i, m); });
        sm.castShadow = true; this.group.add(sm);
      }
    }
    Game.wallsDirty = false;
  },
};

/* ------------------------------------------------------------------ */
/* 8. Economy, placement, upgrades                                      */
/* ------------------------------------------------------------------ */
function canAfford(c) { return Game.coins >= c; }
function pay(c) { Game.coins -= c; UI.refreshCoins(); queueSave(); }
function gainCoins(n, x, y, h = 40, show = true) {
  n = Math.round(n); if (n <= 0) return;
  Game.coins += n;
  if (Game.battleStats) Game.battleStats.coins += n;
  if (show && x !== undefined) addFloater(`+${n}`, x, y, h, '#ffd36a', 1.0, 16, true);
  UI.refreshCoins(true);
}
function countOf(type) { return Game.buildings.filter((b) => b.type === type).length; }
function maxLevelOf(type) { return type === 'wall' ? NestCfg.wallMaxTier(Game.nest.level) : NestCfg.bldMaxLv(Game.nest.level); }
function upgradeCost(b) { if (b.type === 'wall') return b.level >= 12 ? null : WallCfg.upCost(b.level); return b.level >= 10 ? null : lvMul.upCost(BUILD[b.type], b.level); }
function totalSpent(b) { if (b.type === 'wall') return WallCfg.totalCost(b.level); let c = BUILD[b.type].cost; for (let l = 1; l < b.level; l++) c += lvMul.upCost(BUILD[b.type], l); return c; }
function canBuildType(type) {
  const L = Game.nest.level, d = BUILD[type];
  if (L < d.unlock) return { ok: false, why: `Unlocks at Nest Lv ${d.unlock}` };
  const lim = limitOf(type, L);
  if (countOf(type) >= lim) { const nl = nextLimitLevel(type, L); return { ok: false, why: nl ? `Limit ${lim}. More at Nest Lv ${nl}` : `Limit reached (${lim})` }; }
  return { ok: true };
}
function validatePlacement(type, gx, gy, ignore = null) {
  const size = BUILD[type].size;
  const { g0, g1 } = buildBounds(Game.nest.level);
  if (gx < g0 || gy < g0 || gx + size - 1 > g1 || gy + size - 1 > g1) return { ok: false, why: 'Outside your territory. Grow the nest for more land' };
  let free = true;
  footprint(gx, gy, size, (x, y) => { const s = slot[idx(x, y)]; if (s && s !== ignore) free = false; });
  if (!free) return { ok: false, why: 'Space is taken' };
  return { ok: true };
}
function newStructure(type, gx, gy, level = 1) {
  const def = BUILD[type];
  const c = centerOf(gx, gy, def.size);
  const hp = type === 'wall' ? WallCfg.hp(level) : Math.round(def.hp * lvMul.hp(level));
  return { id: Game.nextId++, type, level, gx, gy, size: def.size, x: c.x, y: c.y, hp, maxHp: hp, dead: false, hitT: 0,
    state: 'ready', work: 0, need: 0, cd: rand(0, 0.4), ang: Math.atan2(NEST.y - c.y, NEST.x - c.x) + Math.PI, recoil: 0, pop: 0,
    stored: 0, soldiers: [], armed: true, sapT: 0, beamT: 0, beamTarget: null, respawnT: 0 };
}
function placeBuilding(type, gx, gy, { free = false, silent = false } = {}) {
  const def = BUILD[type];
  if (!free) {
    const c = canBuildType(type);
    if (!c.ok) { if (!silent) { UI.toast(c.why, true); Audio.sfx('deny'); } return false; }
  }
  const v = validatePlacement(type, gx, gy);
  if (!v.ok) { if (!silent) { UI.toast(v.why, true); Audio.sfx('deny'); } return false; }
  if (!free && !canAfford(def.cost)) { if (!silent) { UI.toast(`Need ${fmt(def.cost)} coins`, true); UI.flashShort(); Audio.sfx('deny'); } return false; }
  if (!free) pay(def.cost);
  const b = newStructure(type, gx, gy);
  Game.buildings.push(b);
  footprint(gx, gy, b.size, (x, y) => { slot[idx(x, y)] = b; if (def.kind !== 'trap') occ[idx(x, y)] = b; });
  Game.dirtyField = true;
  setBuildingModel(b);
  if (type === 'wall') { Audio.sfx('wallplace'); burst(b.x, b.y, 4, 4, ['#6b4f2e', '#8a6a3e'], 60, 0.3); }
  else if (!free) {
    b.state = 'build'; b.work = 0; b.need = def.kind === 'trap' ? 0.8 : 2.2;
    b.obj.scale.set(BS, 0.08 * BS, BS);
    Game.jobs.push({ kind: 'build', b, x: b.x, y: b.y, r: def.size * CS * 0.5 });
    assignWorkers();
    Audio.sfx('place');
    burst(b.x, b.y, 2, 10, ['#6b4f2e', '#8a6a3e', '#3e2c18'], 90, 0.5);
    addRing(b.x, b.y, 6, def.size * CS * 0.6 + 14, 0xf4d27a, 0.4);
  }
  queueSave();
  return b;
}
function moveBuilding(b, gx, gy) {
  const v = validatePlacement(b.type, gx, gy, b);
  if (!v.ok) { UI.toast(v.why, true); Audio.sfx('deny'); return false; }
  b.gx = gx; b.gy = gy; const c = centerOf(gx, gy, b.size); b.x = c.x; b.y = c.y;
  for (const j of Game.jobs) if (j.b === b) { j.x = b.x; j.y = b.y; }
  rebuildOcc();
  if (b.obj) place(b.obj, b.x, b.y); else Game.wallsDirty = true;
  if (b.type === 'wall') Game.wallsDirty = true;
  Audio.sfx('place'); addRing(b.x, b.y, 6, b.size * CS * 0.6 + 10, 0xf4d27a, 0.35);
  queueSave();
  return true;
}
function applyLevelStats(b) {
  const ratio = b.hp / b.maxHp;
  b.maxHp = b.type === 'wall' ? WallCfg.hp(b.level) : Math.round(BUILD[b.type].hp * lvMul.hp(b.level));
  b.hp = b.maxHp * Math.max(ratio, 1);
}
function upgradeBuilding(b, { quiet = false } = {}) {
  if (Game.mode !== 'build') { UI.toast('Upgrade between battles', true); return false; }
  if (b.state !== 'ready') { if (!quiet) UI.toast('Workers are still busy here'); return false; }
  const c = upgradeCost(b);
  if (c === null) return false;
  if (b.level >= maxLevelOf(b.type)) { if (!quiet) { UI.toast(`Grow the nest to raise the level cap`, true); Audio.sfx('deny'); } return false; }
  if (!canAfford(c)) { if (!quiet) { UI.toast(`Need ${fmt(c)} coins`, true); UI.flashShort(); Audio.sfx('deny'); } return false; }
  pay(c);
  if (b.type === 'wall') {
    b.level++; applyLevelStats(b); Game.wallsDirty = true;
    if (!quiet) { Audio.sfx('upgrade'); burst(b.x, b.y, 20, 10, ['#f4d27a', '#fff2c2'], 120, 0.5, { glow: true }); }
  } else {
    b.state = 'upgrade'; b.work = 0; b.need = 1.6 + b.level * 0.25;
    Game.jobs.push({ kind: 'upgrade', b, x: b.x, y: b.y, r: b.size * CS * 0.5 });
    assignWorkers();
    Audio.sfx('place');
  }
  if (Game.selected === b && !quiet) UI.openPanel(b);
  queueSave();
  return true;
}
function upgradeAllWalls(tier) {
  const list = Game.buildings.filter((b) => b.type === 'wall' && b.level === tier);
  if (tier >= maxLevelOf('wall')) { UI.toast('Grow the nest to unlock the next wall tier', true); Audio.sfx('deny'); return; }
  let n = 0;
  for (const w of list) { if (!canAfford(WallCfg.upCost(w.level))) break; if (upgradeBuilding(w, { quiet: true })) n++; }
  if (n) { Audio.sfx('upgrade'); UI.toast(`${n} wall${n === 1 ? '' : 's'} upgraded to ${WALL_TIERS[tier].name}`); for (const w of list.slice(0, n)) burst(w.x, w.y, 24, 4, ['#f4d27a', '#fff2c2'], 90, 0.45, { glow: true }); }
  else { UI.toast(`Need ${fmt(WallCfg.upCost(tier))} coins per wall`, true); UI.flashShort(); Audio.sfx('deny'); }
  if (Game.selected && Game.selected.type === 'wall') UI.openPanel(Game.selected);
}
function nestUpCost() { const N = Game.nest; return N.level >= MAX_NEST ? RoyalCfg.cost(Game.royal) : NestCfg.cost(N.level); }
function upgradeNest() {
  if (Game.mode !== 'build') { UI.toast('Grow the nest between battles', true); return; }
  const N = Game.nest;
  const c = nestUpCost();
  if (!canAfford(c)) { UI.toast(`Need ${fmt(c)} coins`, true); UI.flashShort(); Audio.sfx('deny'); return; }
  pay(c);
  if (N.level >= MAX_NEST) {             // Royal Ranks: endless growth after Lv 100
    Game.royal++;
    applyNestStats();
    Audio.sfx('nestup'); Game.shake = 8;
    burst(NEST.x, NEST.y, 60, 70, ['#ffe08a', '#f4b43e', '#fff2c2'], 280, 1.1, { glow: true });
    addRing(NEST.x, NEST.y, 30, 300, 0xffd36a, 1.0);
    UI.banner(`Royal Rank ${Game.royal}`, `Nest health +${Math.round(RoyalCfg.hp * 100)}% · Guard +${Math.round(RoyalCfg.guard * 100)}% · Kingdom Power up`);
    afterPowerChange();
    UI.refreshAll(); if (Game.selected === Game.nest) UI.openNestPanel();
    queueSave(); return;
  }
  const before = { half: NestCfg.buildHalf(N.level), cap: NestCfg.bldMaxLv(N.level), wall: NestCfg.wallMaxTier(N.level), tier: NestCfg.tier(N.level) };
  N.level++;
  applyNestStats();
  rebuildNest(); setupMoundAnts(); syncWorkers();
  const half = NestCfg.buildHalf(N.level);
  if (half > before.half) {
    // the land grows: worker ants march out and clear the jungle on the new edge
    const spots = Jungle.beginClear(before.half, half);
    spots.forEach((sp, i) => { const fake = { work: 0, need: 2.2, state: 'clear' }; Game.jobs.push({ kind: 'clear', spot: i, b: fake, x: sp.x, y: sp.y, r: 14 }); });
    assignWorkers();
  }
  refreshBuildArea();
  if (half > before.half) Jungle.setHalf(half, true);
  Audio.sfx('nestup');
  Game.shake = 7;
  burst(NEST.x, NEST.y, 40, 60, ['#f4d27a', '#f4b43e', '#fff2c2', '#9ccc55'], 260, 1.0, { glow: true });
  addRing(NEST.x, NEST.y, 30, 280, 0xf4b43e, 0.9);
  // everything this level unlocked
  const news = [], fresh = [];
  for (const k of SHOP_ORDER) { const a = limitOf(k, N.level - 1), b2 = limitOf(k, N.level); if (b2 > a) { news.push(a === 0 ? `${BUILD[k].name} unlocked` : `+${b2 - a} ${BUILD[k].short}`); if (a === 0) fresh.push(BUILD[k].name); } }
  for (const k in ANTS) if (ANTS[k].unlock === N.level) { news.unshift(`${ANTS[k].name} unlocked`); fresh.push(ANTS[k].name); }
  if (half > before.half) news.push('Workers are clearing new land');
  if (NestCfg.bldMaxLv(N.level) > before.cap) news.push(`Buildings up to Lv ${NestCfg.bldMaxLv(N.level)}`);
  if (NestCfg.wallMaxTier(N.level) > before.wall) news.push(`${WALL_TIERS[NestCfg.wallMaxTier(N.level) - 1].name} unlocked`);
  if (NestCfg.tier(N.level) > before.tier) news.push('The nest grows grander');
  UI.banner(`Nest Level ${N.level}`, news.slice(0, 3).join(' · ') || 'Stronger nest guard and more health');
  if (N.level === MAX_NEST) Advisor.say('queen', {}, true);
  else if (N.level === ANTS.leader.unlock) Advisor.say('leader', {}, true);
  else if (fresh.length) Advisor.say('unlock', { what: fresh.slice(0, 2).join(' and ') }, true);
  else if (half > before.half) Advisor.say('land', {}, true);
  afterPowerChange();
  UI.refreshAll();
  if (Game.selected === Game.nest) UI.openNestPanel();
  queueSave();
}
function applyNestStats() {
  const N = Game.nest;
  N.maxHp = Math.round(NestCfg.hp(N.level) * (1 + RoyalCfg.hp * Game.royal));
  N.hp = N.maxHp;
}
function nestGuardDmg() { return NestCfg.guard(Game.nest.level) * (1 + RoyalCfg.guard * Game.royal); }

/* ---------- Colony ants: workers, soldiers, the war leader, the queen ---------- */
function antMaxLevel(k, L = Game.nest.level) {
  const A = ANTS[k];
  if (L < A.unlock) return 0;
  if (k === 'worker') return Math.min(A.max, 1 + Math.floor(L / 4));
  if (k === 'soldier') return Math.min(A.max, 1 + Math.floor((L - 2) / 3.3));
  if (k === 'leader') return Math.min(A.max, 1 + Math.floor((L - A.unlock) / 1.9));
  return A.max;                         // the queen keeps growing after Lv 100
}
function antUpCost(k) { return ANTS[k].cost(Game.ants[k] + 1); }
function upgradeAnt(k) {
  if (Game.mode !== 'build') { UI.toast('Train the colony between battles', true); return false; }
  const lv = Game.ants[k], max = antMaxLevel(k);
  if (!max) { UI.toast(`Unlocks at Nest Lv ${ANTS[k].unlock}`, true); Audio.sfx('deny'); return false; }
  if (lv >= max) { UI.toast(lv >= ANTS[k].max ? 'Already at the highest level' : 'Grow the nest to train further', true); Audio.sfx('deny'); return false; }
  const c = antUpCost(k);
  if (!canAfford(c)) { UI.toast(`Need ${fmt(c)} coins`, true); UI.flashShort(); Audio.sfx('deny'); return false; }
  pay(c);
  Game.ants[k]++;
  Audio.sfx('upgrade');
  if (k === 'worker') syncWorkers();
  syncHeroes();
  const o = k === 'leader' ? Game.hero : k === 'queen' ? Game.queen : null;
  burst(o ? o.x : NEST.x, o ? o.y : NEST.y + 60, 30, 26, ['#f4d27a', '#f4b43e', '#fff2c2'], 170, 0.7, { glow: true });
  UI.toast(`${ANTS[k].name} now Lv ${Game.ants[k]}`);
  afterPowerChange();
  UI.renderColony(); UI.refreshAll();
  queueSave();
  return true;
}
function computeBuffs() {
  const B = { reward: 0, heal: 0, soldier: 0, pulse: 0, dmg: 0, coin: 0 };
  for (const b of Game.buildings) {
    if (b.dead || b.state === 'build') continue;
    if (b.type === 'granary') B.reward += BuffCfg.granary(b.level);
    else if (b.type === 'dew') B.heal += BuffCfg.dew(b.level);
    else if (b.type === 'brood') { B.soldier += BuffCfg.brood(b.level); B.pulse += b.level; }
    else if (b.type === 'jelly') { B.dmg += BuffCfg.jelly(b.level); B.coin += BuffCfg.jelly(b.level); }
  }
  if (Game.ants.queen) B.dmg += AntCfg.queenAura(Game.ants.queen);
  B.dmg += RoyalCfg.dmg * Game.royal;
  Game.buffs = B;
  return B;
}

/* ---------- Kingdom Power: the leaderboard score ---------- */
function kingdomPower() {
  let p = Game.nest.level * 1000 + Game.royal * 2500;
  for (const b of Game.buildings) {
    if (b.type === 'wall') p += 6 * b.level ** 1.5;
    else p += BUILD[b.type].cost * 0.06 * b.level ** 1.6;
  }
  p += Game.ants.worker * 350 + Game.ants.soldier * 450 + Game.ants.leader * 900 + Game.ants.queen * 3000;
  p += (Game.stats.best || 0) * 120;
  return Math.round(p);
}
let powerT = null;
function afterPowerChange() {
  const p = kingdomPower();
  Game.power = p;
  if (p > (Game.stats.bestPower || 0)) Game.stats.bestPower = p;
  UI.refreshPower && UI.refreshPower();
  clearTimeout(powerT); powerT = setTimeout(() => Leaderboard.submit(Game.stats.bestPower), 2500);
}
function sellBuilding(b) {
  if (Game.mode !== 'build') return;
  const refund = Math.floor(totalSpent(b) * (b.state === 'build' ? 1 : 0.5));
  removeBuilding(b);
  gainCoins(refund, b.x, b.y, 40);
  Audio.sfx('sell');
  burst(b.x, b.y, 4, 14, ['#6b4f2e', '#3e2c18', '#8a6a3e'], 100, 0.5);
  UI.closePanel();
  queueSave();
}
function removeBuilding(b) {
  Game.buildings = Game.buildings.filter((o) => o !== b);
  Game.jobs = Game.jobs.filter((j) => j.b !== b);
  for (const w of Game.workers) if (w.job && w.job.b === b) { w.job = null; w.state = 'return'; }
  for (const s of b.soldiers) scene.remove(s.obj);
  b.soldiers = [];
  if (b.obj) scene.remove(b.obj);
  if (b.type === 'wall') Game.wallsDirty = true;
  rebuildOcc();
  if (Game.selected === b) UI.closePanel();
}
function isEco(b) { return BUILD[b.type].kind === 'eco'; }
function prodRate(b) { return ProdCfg.rate(BUILD[b.type], b.level) * (1 + AntCfg.prodBonus(Game.ants.worker)); }
function prodCap(b) { return ProdCfg.cap(BUILD[b.type], b.level); }
function collectFarm(b, silent = false) {
  const n = Math.floor(b.stored);
  if (n < 1) { if (!silent) UI.toast('Nothing to collect yet'); return 0; }
  b.stored -= n;
  gainCoins(n, b.x, b.y, 60);
  if (!silent) { Audio.sfx('collect'); burst(b.x, b.y, 50, 10, ['#ffd36a', '#fff2c2'], 120, 0.6, { glow: true }); }
  queueSave();
  return n;
}

/* ---------- workers ---------- */
function nestDoor() { const r = MODELS.NEST_R[nestTier - 1] * NestCfg.scale(Game.nest.level); return { x: NEST.x + rand(-14, 14), y: NEST.y + r * 0.95 }; }
function workerCount() { return NestCfg.workers(Game.nest.level) + Math.floor((Game.ants.worker - 1) / 4); }
function syncWorkers() {
  const want = workerCount();
  while (Game.workers.length < want) {
    const e = nestDoor();
    const w = { id: Game.nextId++, x: e.x, y: e.y, ang: Math.PI / 2, state: 'idle', job: null, walk: rand(0, 6), wander: null, t: 0 };
    w.obj = makeAntObj('worker', 1.3);
    Game.workers.push(w);
  }
}
function assignWorkers() {
  for (const cap of [1, 2]) {
    for (const job of Game.jobs) {
      let assigned = Game.workers.filter((w) => w.job === job).length;
      while (assigned < cap) {
        const w = Game.workers.find((o) => !o.job && (o.state === 'idle' || o.state === 'return' || o.state === 'wander'));
        if (!w) return;
        w.job = job; w.state = 'go';
        const a = rand(0, Math.PI * 2);
        w.tx = job.x + Math.cos(a) * (job.r + 6); w.ty = job.y + Math.sin(a) * (job.r + 6) * 0.9;
        assigned++;
      }
    }
  }
}
function finishJob(job) {
  Game.jobs = Game.jobs.filter((j) => j !== job);
  for (const w of Game.workers) if (w.job === job) { w.job = null; w.state = 'return'; const e = nestDoor(); w.tx = e.x; w.ty = e.y; w.leaf = job.kind === 'clear'; }
  const b = job.b;
  if (job.kind === 'clear') {
    Jungle.cutSpot(job.spot);
    Audio.sfx('build');
    burst(job.x, job.y, 12, 14, ['#5f9a34', '#88b43c', '#6b4a2a'], 140, 0.6);
    if (!Game.jobs.some((j) => j.kind === 'clear')) { Advisor.say('clear'); }
  } else if (job.kind === 'build') {
    b.state = 'ready'; b.pop = 0.45;
    Audio.sfx('build');
    burst(b.x, b.y, 10, 18, ['#f4d27a', '#8a6a3e', '#9ccc55'], 140, 0.6);
    addRing(b.x, b.y, 8, 60, 0x9ccc55, 0.45);
  } else if (job.kind === 'upgrade') {
    b.level++; b.state = 'ready'; b.pop = 0.5; applyLevelStats(b);
    setBuildingModel(b);
    Audio.sfx('upgrade');
    burst(b.x, b.y, 20, 22, ['#f4d27a', '#f4b43e', '#fff2c2'], 160, 0.7, { glow: true });
    addRing(b.x, b.y, 10, 80, 0xf4b43e, 0.55);
    if (Game.selected === b) UI.openPanel(b);
  }
  assignWorkers();
  queueSave();
}
function finishAllJobs() { for (const j of [...Game.jobs]) finishJob(j); Jungle.finishClear(true); for (const b of Game.buildings) if (b.obj && b.state === 'ready') b.obj.scale.setScalar(BS); }
function updateWorkers(dt) {
  const hide = Game.mode === 'battle';
  for (const w of Game.workers) {
    let moving = false;
    if (hide) { const e = nestDoor(); w.x = e.x; w.y = e.y - 30; w.obj.visible = false; continue; }
    w.obj.visible = true;
    if (w.state === 'go' || w.state === 'return' || w.state === 'wander') {
      const tx = w.state === 'wander' ? w.wander.x : w.tx, ty = w.state === 'wander' ? w.wander.y : w.ty;
      const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy);
      const sp = (w.state === 'wander' ? 70 : WORKER_SPEED * (1 + 0.04 * (Game.ants.worker - 1))) * dt;
      if (d <= sp) {
        w.x = tx; w.y = ty;
        if (w.state === 'go') { w.state = 'work'; w.ang = Math.atan2(w.job.y - w.y, w.job.x - w.x); }
        else { w.state = 'idle'; w.leaf = false; }
      } else {
        w.x += dx / d * sp; w.y += dy / d * sp; moving = true;
        w.ang += angDiff(w.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 12);
        w.walk += sp * 0.32;
      }
    } else if (w.state === 'work') {
      if (!w.job) { w.state = 'return'; continue; }
      if (Math.random() < dt * 5) { Audio.sfx('dig'); const leafy = w.job.kind === 'clear'; burst(w.x + rand(-6, 6), w.y + rand(-6, 6), leafy ? 8 : 3, 2, leafy ? ['#5f9a34', '#88b43c', '#3f6d22'] : ['#7a5a38', '#5d4426', '#a1824c'], 60, 0.4); }
    } else if (w.state === 'idle') {
      w.t += dt;
      if (!w.job && w.t > rand(1.2, 3)) {
        w.t = 0; const a = rand(0.15, Math.PI - 0.15); const rr = MODELS.NEST_R[nestTier - 1] * NestCfg.scale(Game.nest.level) + rand(8, 30);
        w.wander = { x: NEST.x + Math.cos(a) * rr, y: NEST.y + Math.sin(a) * rr }; w.state = 'wander';
      }
    }
    w.moving = moving;
  }
  if (hide) return;
  for (const job of [...Game.jobs]) {
    const crew = Game.workers.filter((w) => w.job === job && w.state === 'work').length;
    if (!crew) continue;
    job.b.work += crew * dt * AntCfg.workSpeed(Game.ants.worker); if (job.b.work >= job.b.need) finishJob(job);
  }
}

/* ------------------------------------------------------------------ */
/* 9. Save / load                                                       */
/* ------------------------------------------------------------------ */
let saveTimer = null;
function queueSave() { if (Game.mode === 'menu') return; clearTimeout(saveTimer); saveTimer = setTimeout(saveGame, 400); }
function saveGame() {
  if (Game.mode === 'menu' && !Game.buildings.length) return;
  const data = { v: 4, coins: Math.floor(Game.coins), nest: Game.nest.level, royal: Game.royal, battle: Game.battle, retry: Game.retry || 0, stats: Game.stats,
    ants: Game.ants, tips: Advisor.seen, tut: Advisor.tut,
    b: Game.buildings.map((b) => [b.type, b.gx, b.gy, b.level, Math.floor(b.stored || 0)]) };
  Store.set(SAVE_KEY, JSON.stringify(data));
}
function readSave() {
  try {
    const d = JSON.parse(Store.get(SAVE_KEY) || 'null');
    if (d && d.v === 4) return d;
    const o = JSON.parse(Store.get(OLD_SAVE_KEY) || 'null');           // carry a V3 kingdom forward
    if (o && o.v === 3) return Object.assign(o, { v: 4, royal: 0, ants: null, tips: {}, tut: 99 });
  } catch (e) { /* corrupt save */ }
  return null;
}

/* ------------------------------------------------------------------ */
/* 10. Battles & raiders                                                */
/* ------------------------------------------------------------------ */
function makeBattle(w) {
  const list = [];
  let budget = BattleCfg.budget(w);
  for (const k of BattleCfg.bosses(w)) { list.push(k); budget -= 8; }
  const weights = Object.assign({}, RAID_WEIGHTS, { beetle: Math.max(1.6, 5 - w * 0.05) });
  const types = Object.keys(weights).filter((k) => ENEMY[k] && ENEMY[k].from <= w);
  // guarantee a newly introduced raider shows up in its first battle
  const fresh = types.find((k) => ENEMY[k].from === w);
  if (fresh) { for (let i = 0; i < 3; i++) list.push(fresh); budget -= ENEMY[fresh].cost * 3; }
  const total = types.reduce((a, k) => a + weights[k], 0);
  while (budget > 0) {
    let r = Math.random() * total, pick = types[0];
    for (const k of types) { r -= weights[k]; if (r <= 0) { pick = k; break; } }
    list.push(pick); budget -= ENEMY[pick].cost;
  }
  // spread raiders over several sides of the map, arriving together
  const sides = BattleCfg.sides(w);
  const base = rand(0, Math.PI * 2);
  const angles = Array.from({ length: sides }, (_, i) => base + i * (Math.PI * 2 / sides) + rand(-0.35, 0.35));
  const queue = [];
  const perSide = angles.map(() => 0);
  list.sort(() => Math.random() - 0.5);
  list.forEach((type, i) => {
    const g = ENEMY[type].boss ? Math.floor(Math.random() * sides) : i % sides;
    const t = ENEMY[type].boss ? 5 + rand(0, 2) : 0.6 + g * 0.5 + perSide[g]++ * 0.34;
    queue.push({ t, type, ang: angles[g], elite: !ENEMY[type].boss && Math.random() < BattleCfg.eliteChance(w) });
  });
  return queue.sort((a, b) => a.t - b.t);
}
function spawnPoint(ang) {
  const R = Math.min(GRID / 2 * CS - 16, NestCfg.buildHalf(Game.nest.level) * CS + 260);   // out of the jungle
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = R / Math.max(Math.abs(c), Math.abs(s));
  const tan = rand(-60, 60);
  return { x: clamp(NEST.x + c * k - s * tan, 18, W - 18), y: clamp(NEST.y + s * k + c * tan, 18, H - 18) };
}
function startBattle() {
  if (Game.mode !== 'build') return;
  Audio.init();
  finishAllJobs();
  Game.placing = null; clearGhost(); UI.closePanel(); UI.closeShop();
  const w = Game.battle;
  Game.spawnQueue = makeBattle(w);
  Game.battleTime = 0;
  Game.battleStats = { coins: 0, kills: 0, lost: 0, total: Math.max(1, Game.buildings.filter((b) => b.type !== 'wall' && BUILD[b.type].kind !== 'trap').length), count: Game.spawnQueue.length };
  Game.nest.hp = Game.nest.maxHp;
  for (const b of Game.buildings) { b.armed = true; b.sapT = 0; b.beamT = 0; b.beamTarget = null; b.cd = rand(0, 0.3); b.respawnT = 0; b.cloudT = 0; b.fallT = 0; b.charges = BUILD[b.type].charges || 0; }
  computeBuffs();
  Game.nest.respawnT = 0;
  Game.advisorFlags = {};
  Game.pulseCd = 6;
  Game.mode = 'battle';
  rebuildOcc(); refreshFields();
  Audio.sfx('horn');
  const boss = Game.spawnQueue.find((q) => ENEMY[q.type].boss);
  UI.banner(`Battle ${w}`, boss ? `${ENEMY[boss.type].name} is coming` : `${Game.spawnQueue.length} raiders from ${BattleCfg.sides(w)} sides`);
  if (boss) setTimeout(() => Audio.sfx('boss'), 2500);
  const nu = Game.spawnQueue.find((q) => !Game.stats.seen[q.type]);
  if (nu) Advisor.say('enemy', { what: ENEMY[nu.type].name }, true);
  else if (boss) Advisor.say('boss', { what: ENEMY[boss.type].name }, true);
  for (const q of Game.spawnQueue) Game.stats.seen[q.type] = 1;
  syncHeroes();
  UI.refreshAll();
}
function spawnEnemy(type, ang, elite = false) {
  const def = ENEMY[type], w = Game.battle;
  const p = spawnPoint(ang);
  const hp = def.hp * BattleCfg.hpMul(w) * (def.boss ? 1 + 0.015 * Math.max(0, w - 10) : 1) * (1 - Math.min(0.5, 0.08 * (Game.retry || 0))) * (elite ? 2.2 : 1);
  const e = {
    id: Game.nextId++, type, x: p.x, y: p.y, ang: Math.atan2(NEST.y - p.y, NEST.x - p.x),
    hp, maxHp: hp, dmgMul: BattleCfg.dmgMul(w), speed: def.speed * rand(0.92, 1.08),
    slowT: 0, slowF: 1, hitT: 0, knock: 0, walk: rand(0, 6), atkT: rand(0.1, 0.5), attacking: false, target: null, blocker: null,
    ox: rand(-9, 9), oy: rand(-9, 9), elite, burnT: 0, burnDps: 0, stunT: 0,
  };
  if (elite) e.dmgMul *= 1.5;
  e.scale = def.scale * (elite ? 1.15 : 1);
  e.obj = MODELS.enemy(type); e.obj.scale.setScalar(e.scale); e.obj.rotation.order = 'YXZ';
  if (elite) {   // veteran raider: dark-gold shell and a smouldering aura
    e.obj.userData.mats.forEach((m, i) => { m.color.lerp(new T3.Color(0x6a2a10), 0.35); e.obj.userData.baseEmissive[i] = 0x3a1600; e.obj.userData.baseEI[i] = 0.5; });
    const ring = new T3.Mesh(MODELS.GEO.torus, new T3.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.scale.set(def.size * 0.55, def.size * 0.55, 1.2); ring.position.y = 1.5;
    e.obj.add(ring); e.obj.userData.aura = ring;
  }
  scene.add(e.obj);
  Game.enemies.push(e);
  if (def.boss) { UI.banner(def.name, 'A boss has joined the attack'); Game.shake = 12; FX.bossIntro(); }
}
function enemyHeight(e) { const def = ENEMY[e.type]; return def.air ? (e.obj ? e.obj.userData.flyH * def.scale * 0.6 + 30 : 60) : 0; }
function damageEnemy(e, amount, color, opts = {}) {
  if (e.dead) return;
  const def0 = ENEMY[e.type];
  if (def0.armor && !opts.pierce) amount *= 1 - def0.armor;
  amount *= 1 + (Game.buffs.dmg || 0);
  e.hp -= amount; e.hitT = 0.14; e.knock = Math.min(1, e.knock + (ENEMY[e.type].boss ? 0.15 : 0.6));
  if (Settings.numbers && Math.random() < 0.5) addFloater(fmt(Math.max(1, amount)), e.x + rand(-8, 8), e.y, enemyHeight(e) + ENEMY[e.type].size * 0.7, color || '#ffe9c2', 0.6, 14);
  Audio.sfx('hit');
  if (Math.random() < 0.4) burst(e.x, e.y, enemyHeight(e) + ENEMY[e.type].size * 0.45, 3, ['#fff3c4', '#ffc25a', '#ffffff'], 110, 0.22, { glow: true, size: [1.4, 2.8], grav: 260 });
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  const def = ENEMY[e.type];
  Game.stats.kills++; if (Game.battleStats) Game.battleStats.kills++;
  gainCoins(def.coin * BattleCfg.coinMul(Game.battle) * (e.elite ? 2.5 : 1) * (1 + (Game.buffs.coin || 0)), e.x, e.y, enemyHeight(e) + 20);
  Audio.sfx('die'); Audio.sfx('coin');
  const h = enemyHeight(e);
  burst(e.x, e.y, h + 8, def.boss ? 70 : 14, ['#2a211b', '#9ccc55', '#5a4a3e', '#c9b27a'], def.boss ? 260 : 150, def.boss ? 1.2 : 0.6);
  burst(e.x, e.y, h + 10, def.boss ? 40 : 8, ['#fff1b8', '#ffd36a', '#ff9a3c'], def.boss ? 300 : 170, 0.45, { glow: true, size: [1.6, 3.4], grav: 300 });
  addRing(e.x, e.y, 4, def.boss ? 120 : 26 + def.size * 0.6, 0xd9c49a, 0.35, 1.5);
  if (e.elite) { addRing(e.x, e.y, 6, 70, 0xffc24a, 0.55); addFloater('ELITE DOWN', e.x, e.y, h + 50, '#ffcf6a', 1.2, 18); }
  if (def.boss) { Game.shake = 16; addRing(e.x, e.y, 20, 220, 0xff9a3c, 1.0); FX.flash(0.55); FX.slowmo(1.1, 0.3); }
  FX.kill(e);
  if (e.obj.userData.aura) e.obj.userData.aura.visible = false;
  Game.corpses.push({ obj: e.obj, t: 0, air: !!def.air, h, scale: e.scale });
}
function damageStructure(s, dmg) {
  if (s.dead || Game.mode !== 'battle') return;
  s.hp -= dmg; s.hitT = 0.25;
  if (s.type === 'nest') {
    s.flash = 0.2; Audio.sfx('nesthit'); FX.hurt(dmg / s.maxHp);
    if (s.hp < s.maxHp * 0.4 && !Game.advisorFlags.low) { Game.advisorFlags.low = 1; Advisor.say(Game.pulseCd <= 0 ? 'swarm' : 'lownest', {}, true); }
    if (s.hp <= 0) { s.hp = 0; endBattle(false); }
    return;
  }
  if (s.hp <= 0) destroyStructure(s);
}
function destroyStructure(s) {
  s.dead = true; s.hp = 0;
  if (s.obj) s.obj.visible = false;
  for (const sd of s.soldiers) scene.remove(sd.obj);
  s.soldiers = [];
  if (s.type === 'wall' && !Game.advisorFlags.wall) { Game.advisorFlags.wall = 1; Advisor.say('wall'); }
  if (s.type === 'wall') { Audio.sfx('wallbreak'); burst(s.x, s.y, 12, 16, ['#6b4a2a', '#4a311a', '#8d8a84'], 150, 0.7); }
  else {
    Audio.sfx('crash'); Audio.sfx('wallbreak'); Game.shake = Math.max(Game.shake, 4);
    burst(s.x, s.y, 20, 34, ['#6b4f2e', '#3e2c18', '#8a6a3e', '#ff9a4a'], 220, 0.9);
    s.rubble = MODELS.decorRock(14); place(s.rubble, s.x, s.y); s.rubble.scale.set(1.4, 0.5, 1.4); scene.add(s.rubble);
    if (Game.battleStats) Game.battleStats.lost++;
  }
  rebuildOcc();
  if (s.type === 'wall') Game.wallsDirty = true;
}
function nearestTarget(e, cat) {
  let best = null, bd = Infinity;
  const consider = (s) => { if (!isTargetOf(cat, s)) return; const d = rectDist(e.x, e.y, s); if (d < bd) { bd = d; best = s; } };
  consider(Game.nest);
  for (const b of Game.buildings) consider(b);
  if (!best && cat !== 'any') return nearestTarget(e, 'any');
  return best;
}
const NEXT = { best: -1 };
function bestStep(e, F) {
  const c = cellOf(clamp(e.x, 0, W - 1), clamp(e.y, 0, H - 1));
  let best = -1, bv = Infinity;
  for (const [dx, dy, len] of NB) {
    const nx = c.gx + dx, ny = c.gy + dy;
    if (!inGrid(nx, ny)) continue;
    if (dx && dy && (occ[idx(c.gx, ny)] || occ[idx(nx, c.gy)])) continue;
    const j = idx(nx, ny), s = occ[j];
    const v = F[j] + len + (s && F[j] !== 0 ? 1 + s.hp / 95 : 0);
    if (v < bv) { bv = v; best = j; }
  }
  return best;
}
function updateEnemies(dt) {
  for (const e of Game.enemies) {
    if (e.dead) continue;
    const def = ENEMY[e.type];
    e.hitT = Math.max(0, e.hitT - dt);
    e.knock = Math.max(0, e.knock - dt * 5);
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 1; }
    if (e.burnT > 0) {
      e.burnT -= dt; e.hp -= e.burnDps * dt;
      if (Math.random() < dt * 8) burst(e.x + rand(-6, 6), e.y + rand(-6, 6), enemyHeight(e) + 10, 1, ['#ff9a3c', '#ffd36a'], 40, 0.4, { glow: true });
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    e.attacking = false;
    if (e.stunT > 0) { e.stunT -= dt; continue; }
    const reach = def.size * 0.4 + 10;
    let foe = null, moveTo = null;
    // a fire ant soldier in contact keeps the raider busy
    const bl = e.blocker; e.blocker = null;
    if (bl && !bl.dead && bl.hp > 0 && dist(bl.x, bl.y, e.x, e.y) < 28 + def.size * 0.3) {
      e.attacking = true;
      e.ang += angDiff(e.ang, Math.atan2(bl.y - e.y, bl.x - e.x)) * Math.min(1, dt * 8);
      e.atkT -= dt; if (e.atkT <= 0) { e.atkT = def.hitRate; bl.hp -= def.dmg * e.dmgMul * (bl.armor || 1); Audio.sfx('clash'); }
      continue;
    }
    if (def.ranged) {    // bombardier: sprays boiling spray from a distance
      let rt = null, rd = def.ranged;
      const chk = (b) => { if (b.dead || b.type === 'wall' || (BUILD[b.type] && BUILD[b.type].kind === 'trap')) return; const d = rectDist(e.x, e.y, b); if (d < rd) { rd = d; rt = b; } };
      chk(Game.nest); for (const b of Game.buildings) chk(b);
      if (rt) {
        e.attacking = true;
        e.ang += angDiff(e.ang, Math.atan2(rt.y - e.y, rt.x - e.x)) * Math.min(1, dt * 8);
        e.atkT -= dt;
        if (e.atkT <= 0) {
          e.atkT = def.hitRate;
          addBeam({ x: e.x, y: e.y, h: 12 }, { x: rt.x, y: rt.y, h: 20 }, 0xff8a2a, 0.22, 3);
          burst(rt.x, rt.y, 20, 6, ['#ff9a3c', '#fff2c2'], 90, 0.35, { glow: true });
          damageStructure(rt, def.dmg * e.dmgMul);
          if (Game.mode !== 'battle') return;
        }
        continue;
      }
    }
    if (def.air) {
      if (!e.target || e.target.dead) e.target = nearestTarget(e, def.target);
      const t = e.target;
      if (t) { if (rectDist(e.x, e.y, t) <= reach + 6) foe = t; else moveTo = { x: t.x, y: t.y }; }
    } else {
      const F = fieldFor(def.target);
      const c = cellOf(clamp(e.x, 0, W - 1), clamp(e.y, 0, H - 1));
      const here = occ[idx(c.gx, c.gy)];
      if (here && !here.dead) { foe = here; }
      else {
        const j = bestStep(e, F);
        if (j < 0 || F[j] === Infinity) moveTo = { x: NEST.x, y: NEST.y };
        else {
          const s = occ[j];
          if (s) { if (rectDist(e.x, e.y, s) <= reach) foe = s; else moveTo = { x: s.x, y: s.y, clampTo: s }; }
          else moveTo = { x: (j % GRID + 0.5) * CS + e.ox, y: ((j / GRID | 0) + 0.5) * CS + e.oy };
        }
      }
    }
    if (foe) {
      e.attacking = true;
      e.ang += angDiff(e.ang, Math.atan2(foe.y - e.y, foe.x - e.x)) * Math.min(1, dt * 10);
      if (def.blast) { termiteBlast(e, foe); continue; }
      e.atkT -= dt;
      if (e.atkT <= 0) {
        e.atkT = def.hitRate;
        damageStructure(foe, def.dmg * e.dmgMul * (foe.type === 'wall' && def.wallMul ? def.wallMul : 1));
        if (Game.mode !== 'battle') return;
        Audio.sfx('chew');
        const hx = lerp(e.x, foe.x, 0.35), hy = lerp(e.y, foe.y, 0.35);
        burst(hx, hy, 12, 3, foe.type === 'wall' ? ['#6b4a2a', '#3f6d22'] : ['#6b4f2e', '#8a6a3e'], 80, 0.35);
        if (def.boss) Game.shake = Math.max(Game.shake, 4);
      }
    } else if (moveTo) {
      let sp = e.speed * e.slowF;
      if (def.burst) sp *= 0.55 + 0.9 * Math.abs(Math.sin(Game.time * 3.2 + e.id));
      const dx = moveTo.x - e.x, dy = moveTo.y - e.y, d = Math.hypot(dx, dy) || 1;
      const st = Math.min(d, sp * dt);
      const nx = e.x + dx / d * st, ny = e.y + dy / d * st;
      if (!def.air) {
        const nc = cellOf(clamp(nx, 0, W - 1), clamp(ny, 0, H - 1));
        const o = occ[idx(nc.gx, nc.gy)];
        if (!o || o.dead) { e.x = nx; e.y = ny; }
        else { // slide along the blocking cell edge
          const cx = cellOf(clamp(nx, 0, W - 1), clamp(e.y, 0, H - 1)), cy = cellOf(clamp(e.x, 0, W - 1), clamp(ny, 0, H - 1));
          if (!occ[idx(cx.gx, cx.gy)]) e.x = nx; else if (!occ[idx(cy.gx, cy.gy)]) e.y = ny;
        }
      } else { e.x = nx; e.y = ny; }
      e.ang += angDiff(e.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 9);
      e.walk += st * (def.air ? 0 : 0.28 / def.scale);
    }
  }
  // light separation so crowds spread out
  const list = Game.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (a.dead || ENEMY[a.type].air) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]; if (b.dead || ENEMY[b.type].air) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, r = (ENEMY[a.type].size + ENEMY[b.type].size) * 0.42;
      if (d2 > 0.01 && d2 < r * r) {
        const d = Math.sqrt(d2), push = (r - d) * 0.25, ux = dx / d, uy = dy / d;
        const tryMove = (o, mx, my) => { const c = cellOf(clamp(o.x + mx, 0, W - 1), clamp(o.y + my, 0, H - 1)); if (!occ[idx(c.gx, c.gy)]) { o.x += mx; o.y += my; } };
        tryMove(a, -ux * push, -uy * push); tryMove(b, ux * push, uy * push);
      }
    }
  }
  Game.enemies = Game.enemies.filter((e) => !e.dead);
}
function termiteBlast(e, foe) {
  const def = ENEMY[e.type];
  const dmg = def.blast * e.dmgMul;
  Audio.sfx('explode');
  burst(e.x, e.y, 10, 26, ['#ff9a3c', '#ffd36a', '#6b4a2a'], 220, 0.6, { glow: true });
  addRing(e.x, e.y, 6, def.blastR + 10, 0xff8a2a, 0.4);
  Game.shake = Math.max(Game.shake, 3);
  const hit = [];
  for (const b of Game.buildings) if (!b.dead && BUILD[b.type].kind !== 'trap' && rectDist(e.x, e.y, b) <= def.blastR) hit.push(b);
  for (const b of hit) damageStructure(b, b.type === 'wall' ? dmg : dmg * 0.25);
  if (foe.type === 'nest') damageStructure(foe, dmg * 0.25);
  e.hp = 0; killEnemy(e);
}

/* ------------------------------------------------------------------ */
/* 11. Defenses, traps, soldiers, nest guard                            */
/* ------------------------------------------------------------------ */
function rangeOf(b) { return BUILD[b.type].range + lvMul.rangeAdd(b.level); }
function pickTarget(x, y, range, air, opts = {}) {
  let best = null, bestScore = -Infinity;
  for (const e of Game.enemies) {
    if (e.dead) continue;
    const def = ENEMY[e.type];
    if (def.air && !air) continue;
    if (opts.groundOnly && def.air) continue;
    const d = dist(x, y, e.x, e.y);
    if (d > range + def.size * 0.3) continue;
    if (opts.minRange && d < opts.minRange) continue;
    const score = -dist(e.x, e.y, NEST.x, NEST.y) + (def.boss ? 300 : 0) + (opts.airBonus && def.air ? 500 : 0) - (opts.exclude && opts.exclude.includes(e) ? 1e6 : 0);
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}
function muzzleWorld(b) {
  const ud = b.obj.userData;
  if (!ud.turret || !ud.muzzle) return { x: b.x, y: b.y, h: 40 };
  b.obj.updateMatrixWorld(true);
  const v = ud.muzzle.clone(); ud.turret.localToWorld(v);
  return { x: v.x + W / 2, y: v.z + H / 2, h: v.y };
}
function updateBuildings(dt) {
  const battle = Game.mode === 'battle';
  for (const b of Game.buildings) {
    const def = BUILD[b.type];
    b.pop = Math.max(0, b.pop - dt);
    b.recoil = Math.max(0, b.recoil - dt * 3.5);
    b.hitT = Math.max(0, b.hitT - dt);
    if (b.dead || b.state === 'build') continue;
    if (def.kind === 'eco') { const cap = prodCap(b); if (b.stored < cap) b.stored = Math.min(cap, b.stored + prodRate(b) * dt); continue; }
    if (def.kind === 'buff') { if (battle && b.type === 'dew') dewHeal(b, dt); continue; }
    if (!battle) continue;
    if (def.kind === 'troop') { updateBarracks(b, dt); continue; }
    if (def.kind === 'trap') { updateTrap(b, dt); continue; }
    if (def.kind !== 'def') continue;
    b.cd -= dt;
    const range = rangeOf(b);
    if (b.type === 'lens') { updateLens(b, dt, range); continue; }
    const t = pickTarget(b.x, b.y, range, def.air, { minRange: def.minRange, airBonus: def.airBonus });
    if (t) {
      const want = Math.atan2(t.y - b.y, t.x - b.x);
      const da = angDiff(b.ang, want);
      b.ang += da * Math.min(1, dt * 14);
      if (b.cd <= 0 && (Math.abs(da) < 0.5 || b.type === 'lantern')) { b.cd = def.rate; b.recoil = 1; fire(b, t); }
    }
  }
}
function fire(b, t) {
  const def = BUILD[b.type], dmg = def.dmg * lvMul.dmg(b.level);
  const m = muzzleWorld(b);
  const th = enemyHeight(t) + 10 * ENEMY[t.type].scale;
  if (b.type === 'catapult' || b.type === 'mortar') {
    const flight = b.type === 'mortar' ? 1.1 : 0.55;
    const lead = t.slowF * t.speed * flight * 0.6, a = t.ang;
    addShot({ kind: b.type === 'mortar' ? 'seed' : 'pebble', x0: m.x, y0: m.y, h0: m.h, x1: t.x + Math.cos(a) * lead, y1: t.y + Math.sin(a) * lead, h1: 4, t: 0, dur: flight, dmg, splash: def.splash + (b.level - 1) * 2, arc: b.type === 'mortar' ? 260 : 130 });
    Audio.sfx(b.type === 'mortar' ? 'mortar' : 'throw');
    if (b.type === 'mortar') burst(m.x, m.y, m.h, 8, ['#8a7a66', '#c9b27a'], 90, 0.5);
  } else if (b.type === 'spitter') {
    addShot({ kind: 'acid', x: m.x, y: m.y, h: m.h, target: t, th, speed: def.speed, dmg });
    Audio.sfx('spit');
    burst(m.x, m.y, m.h, 3, ['#b8f06a', '#e9ffb0'], 60, 0.25, { glow: true, size: [1.5, 3] });
  } else if (b.type === 'resin') {
    addShot({ kind: 'resin', x: m.x, y: m.y, h: m.h, target: t, th, speed: def.speed, dmg, slow: def.slow, slowTime: def.slowTime, splash: def.splash });
    Audio.sfx('resin');
  } else if (b.type === 'stinger') {
    addShot({ kind: 'needle', x: m.x, y: m.y, h: m.h, target: t, th, speed: def.speed, dmg: dmg * (ENEMY[t.type].air ? def.airBonus : 1) });
    Audio.sfx('sting');
  } else if (b.type === 'lantern') {
    const hits = [t];
    let cur = t;
    for (let i = 1; i < def.chain + Math.floor((b.level - 1) / 4); i++) {
      let nx = null, nd = 150;
      for (const e of Game.enemies) { if (e.dead || hits.includes(e)) continue; const d = dist(cur.x, cur.y, e.x, e.y); if (d < nd) { nd = d; nx = e; } }
      if (!nx) break; hits.push(nx); cur = nx;
    }
    let from = { x: m.x, y: m.y, h: m.h };
    hits.forEach((e, i) => {
      const to = { x: e.x, y: e.y, h: enemyHeight(e) + 12 };
      addBeam(from, to, 0xeaff7a, 0.16, 2.6); addBeam(from, to, 0xffffff, 0.1, 1);
      burst(to.x, to.y, to.h, 5, ['#eaff7a', '#ffffff'], 90, 0.25, { glow: true });
      damageEnemy(e, dmg * (i === 0 ? 1 : 0.75), '#eaff7a');
      from = to;
    });
    Audio.sfx('zap');
  }
}
function updateLens(b, dt, range) {
  const def = BUILD.lens;
  let t = b.beamTarget;
  if (!t || t.dead || dist(b.x, b.y, t.x, t.y) > range + 20) { t = pickTarget(b.x, b.y, range, true); b.beamTarget = t; b.beamT = 0; }
  if (!t) return;
  b.ang += angDiff(b.ang, Math.atan2(t.y - b.y, t.x - b.x)) * Math.min(1, dt * 10);
  b.beamT += dt;
  const ramp = 1 + (def.ramp - 1) * clamp(b.beamT / 3, 0, 1);
  const dps = def.dmg * lvMul.dmg(b.level) * ramp;
  t.hp -= dps * dt; t.hitT = 0.06;
  b.cd -= dt;
  if (b.cd <= 0) {
    b.cd = 0.08;
    const m = muzzleWorld(b), to = { x: t.x, y: t.y, h: enemyHeight(t) + 12 };
    addBeam(m, to, ramp > 4 ? 0xffffff : 0xffe08a, 0.1, 1.6 + ramp * 0.6);
    burst(to.x, to.y, to.h, 2, ['#ffe08a', '#fff'], 60, 0.2, { glow: true });
    Audio.sfx('beam');
    if (Settings.numbers && Math.random() < 0.15) addFloater(fmt(dps * 0.4), t.x, t.y, to.h + 20, '#ffe08a', 0.5, 13);
  }
  if (t.hp <= 0) killEnemy(t);
}
function updateTrap(b, dt) {
  const def = BUILD[b.type];
  if (b.type === 'thorn') {
    if (!b.armed) return;
    for (const e of Game.enemies) {
      if (e.dead || ENEMY[e.type].air) continue;
      if (dist(e.x, e.y, b.x, b.y) < 22) {
        b.armed = false; b.pop = 0.6;
        Audio.sfx('trap');
        burst(b.x, b.y, 6, 18, ['#8a5a2a', '#c9b27a', '#3e2c18'], 180, 0.5);
        addRing(b.x, b.y, 6, def.radius, 0xd89a5a, 0.35);
        for (const o of Game.enemies) if (!o.dead && !ENEMY[o.type].air && dist(o.x, o.y, b.x, b.y) <= def.radius) damageEnemy(o, def.dmg * lvMul.dmg(b.level), '#ffb08a');
        break;
      }
    }
  } else if (b.type === 'sap') {
    if (b.armed) {
      for (const e of Game.enemies) if (!e.dead && !ENEMY[e.type].air && dist(e.x, e.y, b.x, b.y) < 26) { b.armed = false; b.sapT = def.duration * (1 + 0.12 * (b.level - 1)); Audio.sfx('resin'); addRing(b.x, b.y, 6, def.radius, 0xf4b43e, 0.4); break; }
    } else if (b.sapT > 0) {
      b.sapT -= dt;
      for (const e of Game.enemies) if (!e.dead && !ENEMY[e.type].air && dist(e.x, e.y, b.x, b.y) <= def.radius) { e.slowF = Math.min(e.slowF, def.slow); e.slowT = Math.max(e.slowT, 0.25); }
    }
  } else updateTrap2(b, dt, def);
}
function groundNear(x, y, r) { return Game.enemies.filter((e) => !e.dead && !ENEMY[e.type].air && dist(e.x, e.y, x, y) <= r + ENEMY[e.type].size * 0.3); }
function stepsOn(b, r, air = false) { return Game.enemies.some((e) => !e.dead && !!ENEMY[e.type].air === air && dist(e.x, e.y, b.x, b.y) < r); }
function updateTrap2(b, dt, def) {
  const m = lvMul.dmg(b.level);
  if (b.type === 'spore') {
    if (b.armed && stepsOn(b, 24)) { b.armed = false; b.pop = 0.6; b.cloudT = def.duration * (1 + 0.12 * (b.level - 1)); Audio.sfx('splat'); addRing(b.x, b.y, 6, def.radius, 0xb8d86a, 0.5); }
    if (b.cloudT > 0) {
      b.cloudT -= dt;
      if (Math.random() < dt * 14) burst(b.x + rand(-def.radius, def.radius) * 0.6, b.y + rand(-def.radius, def.radius) * 0.6, rand(6, 26), 2, ['#c9d88a', '#9fb85a', '#e6efc0'], 30, 1.0, { size: [3, 6] });
      for (const e of groundNear(b.x, b.y, def.radius)) { e.hp -= def.dps * m * dt * (1 + Game.buffs.dmg); e.hitT = Math.max(e.hitT, 0.03); if (e.hp <= 0) killEnemy(e); }
    }
  } else if (b.type === 'snap') {
    if (!b.armed) return;
    const near = groundNear(b.x, b.y, def.radius);
    if (near.length) {
      const big = near.sort((p, q) => q.maxHp - p.maxHp)[0];
      b.armed = false; b.pop = 0.7; Audio.sfx('trap'); Game.shake = Math.max(Game.shake, 4);
      burst(big.x, big.y, 10, 22, ['#6f8f2a', '#c9e07a', '#3e2c18'], 200, 0.5);
      damageEnemy(big, def.dmg * m, '#c9e07a', { pierce: true }); big.stunT = Math.max(big.stunT, 1.2);
    }
  } else if (b.type === 'ember') {
    if (!b.armed || !stepsOn(b, 24)) return;
    b.armed = false; b.pop = 0.7; Audio.sfx('explode'); Game.shake = Math.max(Game.shake, 3); FX.flash(0.18, '#ffb060');
    burst(b.x, b.y, 6, 36, ['#ff9a3c', '#ffd36a', '#ff5a1a', '#3e2c18'], 230, 0.7, { glow: true });
    addRing(b.x, b.y, 6, def.radius, 0xff7a2a, 0.45);
    for (const e of groundNear(b.x, b.y, def.radius)) { damageEnemy(e, def.dmg * m, '#ffb08a'); e.burnT = def.burnTime; e.burnDps = Math.max(e.burnDps, def.burn * m); }
  } else if (b.type === 'web') {
    if (!b.armed) return;
    const fl = Game.enemies.filter((e) => !e.dead && ENEMY[e.type].air && dist(e.x, e.y, b.x, b.y) <= def.radius);
    if (!fl.length) return;
    b.armed = false; b.pop = 0.6; Audio.sfx('resin');
    addRing(b.x, b.y, 40, def.radius, 0xf2f2e6, 0.5);
    for (const e of fl) { damageEnemy(e, def.dmg * m, '#f2f2e6'); e.stunT = Math.max(e.stunT, def.stun * (1 + 0.1 * (b.level - 1))); burst(e.x, e.y, enemyHeight(e), 8, ['#ffffff', '#e8e4d4'], 60, 0.6); }
  } else if (b.type === 'rockfall') {
    if (b.armed && stepsOn(b, 26)) { b.armed = false; b.fallT = def.delay; Audio.sfx('dig'); }
    if (b.fallT > 0) {
      b.fallT -= dt;
      if (b.fallT <= 0) {
        b.pop = 0.8; Audio.sfx('boom'); Audio.sfx('crash'); Game.shake = Math.max(Game.shake, 9); FX.flash(0.15, '#fff0d0');
        burst(b.x, b.y, 60, 40, ['#8d8a84', '#6b5130', '#a1824c', '#5a5650'], 260, 0.8);
        addRing(b.x, b.y, 8, def.radius, 0xb8b0a0, 0.55);
        for (const e of groundNear(b.x, b.y, def.radius)) { damageEnemy(e, def.dmg * m, '#e0d6c4'); e.stunT = Math.max(e.stunT, 0.8); }
      }
    }
  } else if (b.type === 'amberspike') {
    b.cd -= dt;
    if (b.charges <= 0 || b.cd > 0 || !stepsOn(b, 26)) return;
    b.charges--; b.cd = 1.3; b.pop = 0.5; if (b.charges <= 0) b.armed = false;
    Audio.sfx('trap');
    burst(b.x, b.y, 8, 16, ['#f4b43e', '#ffd36a', '#c9821c'], 170, 0.45, { glow: true });
    addRing(b.x, b.y, 6, def.radius, 0xf4b43e, 0.35);
    for (const e of groundNear(b.x, b.y, def.radius)) damageEnemy(e, def.dmg * m, '#ffd36a');
  }
}
function dewHeal(b, dt) {
  const hp = BuffCfg.dew(b.level) * dt;
  const N = Game.nest;
  if (N.hp > 0 && N.hp < N.maxHp && dist(b.x, b.y, N.x, N.y) < 420) N.hp = Math.min(N.maxHp, N.hp + hp);
  for (const o of Game.buildings) if (!o.dead && o.hp < o.maxHp && dist(b.x, b.y, o.x, o.y) < 260) o.hp = Math.min(o.maxHp, o.hp + hp * 0.6);
  if (Math.random() < dt * 3) burst(b.x, b.y, 40, 2, ['#bfe8ff', '#ffffff'], 40, 0.6, { glow: true, size: [1.5, 3] });
}
function updateBarracks(b, dt) {
  const def = BUILD.barracks, L = b.level;
  const boost = 1 + AntCfg.barracksBonus(Math.max(1, Game.ants.soldier)) + (Game.buffs.soldier || 0);
  updateSquad(b, dt, { want: def.count + Math.floor((L - 1) / 3), hp: def.soldierHp * lvMul.hp(L) * boost, dmg: def.soldierDmg * lvMul.dmg(L) * boost, reach: def.reach, respawn: def.respawn, ring: 52, door: 34, scale: 1.45 });
}
function updateNestSquad(dt) {
  const lv = Game.ants.soldier, N = Game.nest;
  if (!lv) return;
  const boost = 1 + (Game.buffs.soldier || 0);
  const r = MODELS.NEST_R[nestTier - 1] * NestCfg.scale(N.level);
  updateSquad(N, dt, { want: AntCfg.soldierCount(lv), hp: AntCfg.soldierHp(lv) * boost, dmg: AntCfg.soldierDmg(lv) * boost, reach: r + 190, respawn: 6, ring: r + 26, door: r, scale: 1.5 });
}
function updateSquad(b, dt, o) {
  b.soldiers = b.soldiers.filter((s) => {
    if (s.hp <= 0) { burst(s.x, s.y, 6, 12, ['#8e2414', '#3a0e06', '#6b4f2e'], 110, 0.5); Game.corpses.push({ obj: s.obj, t: 0, air: false, h: 0, scale: o.scale }); s.dead = true; b.respawnT = o.respawn; return false; }
    return true;
  });
  if (b.soldiers.length < o.want) {
    b.respawnT = (b.respawnT || 0) - dt;
    if (b.respawnT <= 0) {
      b.respawnT = 0.8;
      const s = { id: Game.nextId++, x: b.x, y: b.y + o.door, ang: Math.PI / 2, hp: o.hp, maxHp: o.hp, cd: 0, target: null, walk: 0, idx: b.soldiers.length, dead: false };
      s.obj = makeAntObj('soldier', o.scale);
      b.soldiers.push(s);
      burst(s.x, s.y, 4, 6, ['#6b4f2e', '#8a6a3e'], 70, 0.35);
    }
  }
  for (const s of b.soldiers) {
    s.cd -= dt;
    if (s.target && (s.target.dead || dist(s.target.x, s.target.y, b.x, b.y) > o.reach + 50)) s.target = null;
    if (!s.target) {
      let best = null, bd = Infinity;
      for (const e of Game.enemies) { if (e.dead || ENEMY[e.type].air) continue; const d = dist(e.x, e.y, b.x, b.y); if (d < o.reach && d < bd) { bd = d; best = e; } }
      s.target = best;
    }
    let tx, ty, moving = false;
    if (s.target) {
      const e = s.target; tx = e.x; ty = e.y;
      const d = dist(s.x, s.y, tx, ty);
      if (d < 22 + ENEMY[e.type].size * 0.3) {
        e.blocker = s;
        s.ang += angDiff(s.ang, Math.atan2(ty - s.y, tx - s.x)) * Math.min(1, dt * 10);
        s.fighting = true;
        if (s.cd <= 0) { s.cd = 0.55; damageEnemy(e, o.dmg, '#ffb08a'); s.lunge = 1; burst(lerp(s.x, e.x, 0.6), lerp(s.y, e.y, 0.6), 8, 3, ['#ffcf6a', '#ff8a4a'], 70, 0.25, { glow: true }); }
        tx = null;
      } else s.fighting = false;
    } else {
      s.fighting = false;
      const a = (s.idx / Math.max(1, o.want)) * Math.PI * 2;
      tx = b.x + Math.cos(a) * o.ring; ty = b.y + Math.sin(a) * o.ring;
      if (s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.05 * dt);
    }
    if (tx != null) {
      const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy), sp = 190 * dt;
      if (d > 2) { const st = Math.min(d, sp); s.x += dx / d * st; s.y += dy / d * st; moving = true; s.ang += angDiff(s.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 10); s.walk += st * 0.35; }
    }
    s.moving = moving;
    s.lunge = Math.max(0, (s.lunge || 0) - dt * 5);
  }
}

/* ---------- War Leader & Queen ---------- */
function heroHome(k) { const r = MODELS.NEST_R[nestTier - 1] * NestCfg.scale(Game.nest.level); return k === 'queen' ? { x: NEST.x - 18, y: NEST.y + r + 34 } : { x: NEST.x + 46, y: NEST.y + r + 30 }; }
function syncHeroes() {
  for (const k of ['leader', 'queen']) {
    const key = k === 'leader' ? 'hero' : 'queen', lv = Game.ants[k];
    let u = Game[key];
    if (!lv) { if (u) { scene.remove(u.obj); Game[key] = null; } continue; }
    const hp = k === 'leader' ? AntCfg.leaderHp(lv) : AntCfg.queenHp(lv);
    if (!u) {
      const h = heroHome(k);
      u = { kind: k, id: Game.nextId++, x: h.x, y: h.y, ang: Math.PI / 2, hp, maxHp: hp, cd: 0, walk: 0, target: null, dead: false, respawnT: 0, armor: k === 'leader' ? 0.7 : 1 };
      u.obj = makeAntObj(k, k === 'leader' ? 2.0 : 2.3);
      Game[key] = u;
    }
    u.maxHp = hp; if (Game.mode !== 'battle') { u.hp = hp; u.dead = false; u.obj.visible = true; }
  }
}
function moveUnit(u, tx, ty, sp, dt) {
  const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
  if (d < 3) { u.moving = false; return d; }
  const st = Math.min(d, sp * dt); u.x += dx / d * st; u.y += dy / d * st;
  u.ang += angDiff(u.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 9); u.walk += st * 0.3; u.moving = true;
  return d;
}
function updateHeroes(dt) {
  const battle = Game.mode === 'battle';
  const H = Game.hero;
  if (H) {
    H.lunge = Math.max(0, (H.lunge || 0) - dt * 4);
    if (H.dead) {
      H.respawnT -= dt;
      if (H.respawnT <= 0) { const h = heroHome('leader'); Object.assign(H, { dead: false, hp: H.maxHp, x: h.x, y: h.y }); H.obj.visible = true; burst(H.x, H.y, 10, 20, ['#f4d27a', '#c0392b'], 120, 0.6, { glow: true }); }
    } else if (battle) {
      if (H.hp <= 0) {
        H.dead = true; H.respawnT = 12; H.obj.visible = false;
        burst(H.x, H.y, 10, 24, ['#8e2414', '#f4d27a', '#3a0e06'], 140, 0.7);
        UI.toast('War Leader is resting. Back in 12s', true);
      } else {
        H.cd -= dt;
        if (H.target && (H.target.dead || dist(H.target.x, H.target.y, NEST.x, NEST.y) > 520)) H.target = null;
        if (!H.target) {
          let best = null, bs = -Infinity;
          for (const e of Game.enemies) { if (e.dead || ENEMY[e.type].air) continue; const dn = dist(e.x, e.y, NEST.x, NEST.y); if (dn > 480) continue; const sc = e.maxHp * (ENEMY[e.type].boss ? 3 : 1) - dn * 2; if (sc > bs) { bs = sc; best = e; } }
          H.target = best;
        }
        if (H.target) {
          const e = H.target, reach = 26 + ENEMY[e.type].size * 0.35;
          if (dist(H.x, H.y, e.x, e.y) > reach) moveUnit(H, e.x, e.y, 210, dt);
          else {
            H.moving = false; e.blocker = H;
            H.ang += angDiff(H.ang, Math.atan2(e.y - H.y, e.x - H.x)) * Math.min(1, dt * 10);
            if (H.cd <= 0) {   // ground slam: hits everything around the target
              H.cd = 0.9; H.lunge = 1;
              const dmg = AntCfg.leaderDmg(Game.ants.leader);
              Audio.sfx('clash'); Game.shake = Math.max(Game.shake, 2);
              addRing(e.x, e.y, 4, 60, 0xf4d27a, 0.3);
              burst(e.x, e.y, 8, 10, ['#f4d27a', '#ff8a4a', '#6b4f2e'], 130, 0.35, { glow: true });
              for (const o of groundNear(e.x, e.y, 60)) damageEnemy(o, o === e ? dmg : dmg * 0.5, '#f4d27a');
            }
          }
        } else { const h = heroHome('leader'); moveUnit(H, h.x, h.y, 150, dt); if (H.hp < H.maxHp) H.hp = Math.min(H.maxHp, H.hp + H.maxHp * 0.04 * dt); }
      }
    } else {
      const h = heroHome('leader'); const a = Game.time * 0.35;
      moveUnit(H, h.x + Math.cos(a) * 26, h.y + Math.sin(a) * 10, 40, dt);
    }
  }
  const Q = Game.queen;
  if (Q) {
    const h = heroHome('queen');
    moveUnit(Q, h.x + Math.sin(Game.time * 0.25) * 8, h.y, 30, dt);
    if (battle) {
      Q.cd -= dt;
      if (Q.cd <= 0) {
        const t = pickTarget(Q.x, Q.y, 320, true);
        if (t) {
          Q.cd = 1.3; Q.lunge = 1;
          addShot({ kind: 'acid', x: Q.x, y: Q.y, h: 34, target: t, th: enemyHeight(t) + 10, speed: 640, dmg: AntCfg.queenDmg(Game.ants.queen) });
          Game.shots[Game.shots.length - 1].obj.scale.setScalar(1.8);
          Audio.sfx('spit');
        }
      }
      const heal = AntCfg.queenHp(Game.ants.queen) * 0.004 * dt;
      for (const o of Game.buildings) if (!o.dead && o.hp < o.maxHp && dist(o.x, o.y, NEST.x, NEST.y) < 300) o.hp = Math.min(o.maxHp, o.hp + heal);
      const N = Game.nest; if (N.hp > 0 && N.hp < N.maxHp) N.hp = Math.min(N.maxHp, N.hp + heal * 0.8);
    }
    Q.lunge = Math.max(0, (Q.lunge || 0) - dt * 3);
  }
}
function updateNestGuard(dt) {
  const N = Game.nest;
  N.cd -= dt; N.flash = Math.max(0, N.flash - dt);
  if (N.cd > 0) return;
  const t = pickTarget(NEST.x, NEST.y, NestCfg.guardRange, true);
  if (!t) return;
  N.cd = NestCfg.guardRate;
  const h = MODELS.NEST_HT[nestTier - 1] * NestCfg.scale(N.level) + 4;
  addShot({ kind: 'guard', x: NEST.x, y: NEST.y, h, target: t, th: enemyHeight(t) + 10, speed: 760, dmg: nestGuardDmg() });
  Game.shots[Game.shots.length - 1].obj.scale.setScalar(0.9);
  Audio.sfx('spit');
}
function addShot(s) {
  s.obj = MODELS.projectile(s.kind === 'guard' ? 'acid' : s.kind === 'seed' ? 'pebble' : s.kind);
  if (s.kind === 'seed') { s.obj.scale.setScalar(2); s.obj.children[0].material = MODELS.mat(0x6a4a22, { rough: 0.6 }); }
  scene.add(s.obj);
  Game.shots.push(s);
}
function updateShots(dt) {
  for (const s of Game.shots) {
    if (s.kind === 'pebble' || s.kind === 'seed') {
      s.t += dt;
      const k = clamp(s.t / s.dur, 0, 1);
      s.x = lerp(s.x0, s.x1, k); s.y = lerp(s.y0, s.y1, k); s.h = lerp(s.h0, s.h1, k) + Math.sin(k * Math.PI) * s.arc;
      if (k >= 1) {
        s.done = true;
        const big = s.kind === 'seed';
        Audio.sfx(big ? 'boom' : 'crash');
        addRing(s.x1, s.y1, 6, s.splash, big ? 0xff9a3c : 0xd8b070, big ? 0.5 : 0.35);
        burst(s.x1, s.y1, 4, big ? 30 : 16, big ? ['#6b4a22', '#ff9a3c', '#a1824c'] : ['#6b5130', '#a1824c', '#8d8a84'], big ? 240 : 170, 0.55, { glow: big });
        Game.shake = Math.max(Game.shake, big ? 5 : 2);
        for (const e of Game.enemies) { if (e.dead || ENEMY[e.type].air) continue; if (dist(e.x, e.y, s.x1, s.y1) <= s.splash + ENEMY[e.type].size * 0.3) damageEnemy(e, s.dmg, '#ffe0a6'); }
      }
    } else {
      if (s.target && !s.target.dead) { s.tx = s.target.x; s.ty = s.target.y; s.th = enemyHeight(s.target) + 10 * ENEMY[s.target.type].scale; }
      else if (s.tx === undefined) { s.done = true; continue; }
      const dx = s.tx - s.x, dy = s.ty - s.y, dh = s.th - s.h, d = Math.hypot(dx, dy, dh), step = s.speed * dt;
      if (d <= step + 4) {
        s.done = true;
        const tgt = s.target && !s.target.dead ? s.target : null;
        if (s.kind === 'acid' || s.kind === 'guard') { Audio.sfx('splat'); burst(s.tx, s.ty, s.th, 6, ['#b8f06a', '#7fc23a', '#e9ffb0'], 90, 0.35, { glow: true, size: [1.5, 3.5] }); if (tgt) damageEnemy(tgt, s.dmg, '#d4ff8a'); }
        else if (s.kind === 'needle') { burst(s.tx, s.ty, s.th, 5, ['#ffd36a', '#fff2c2'], 110, 0.3, { glow: true }); if (tgt) damageEnemy(tgt, s.dmg, '#ffd36a'); }
        else if (s.kind === 'resin') {
          Audio.sfx('splat');
          burst(s.tx, s.ty, s.th, 8, ['#f4b43e', '#ffd36a', '#c9821c'], 80, 0.4);
          addRing(s.tx, s.ty, 4, s.splash, 0xf4b43e, 0.3);
          for (const e of Game.enemies) if (!e.dead && dist(e.x, e.y, s.tx, s.ty) <= s.splash) { e.slowT = Math.max(e.slowT, s.slowTime); e.slowF = Math.min(e.slowF, s.slow); damageEnemy(e, s.dmg, '#ffd36a'); }
        }
      } else { s.x += dx / d * step; s.y += dy / d * step; s.h += dh / d * step; }
    }
  }
  for (const s of Game.shots) if (s.done) scene.remove(s.obj);
  Game.shots = Game.shots.filter((s) => !s.done);
}

/* ---------- Swarm Burst ability ---------- */
function triggerPulse() {
  if (Game.mode !== 'battle' || Game.paused) return;
  if (Game.pulseCd > 0) { UI.toast(`Swarm Burst ready in ${Math.ceil(Game.pulseCd)}s`); return; }
  Game.pulseCd = Math.max(15, PULSE_CD * (1 - 0.12 * (Game.buffs.pulse || 0)));
  Audio.sfx('pulse');
  Game.shake = 10;
  addRing(NEST.x, NEST.y, 30, PULSE_R, 0xb8f06a, 0.75);
  addRing(NEST.x, NEST.y, 20, PULSE_R * 0.8, 0xf4d27a, 0.6);
  burst(NEST.x, NEST.y, 40, 50, ['#b8f06a', '#e9ffb0', '#f4d27a'], 320, 0.9, { glow: true });
  const dmg = NestCfg.burstDmg(Game.nest.level);
  for (const e of Game.enemies) {
    if (e.dead) continue;
    const d = dist(e.x, e.y, NEST.x, NEST.y);
    if (d <= PULSE_R) {
      const push = ENEMY[e.type].boss ? 30 : 80, ux = (e.x - NEST.x) / (d || 1), uy = (e.y - NEST.y) / (d || 1);
      const c = cellOf(clamp(e.x + ux * push, 0, W - 1), clamp(e.y + uy * push, 0, H - 1));
      if (ENEMY[e.type].air || !occ[idx(c.gx, c.gy)]) { e.x += ux * push; e.y += uy * push; }
      e.knock = 1;
      damageEnemy(e, dmg, '#e9ffb0');
    }
  }
}

/* ---------- Floaters ---------- */
function addFloater(text, x, y, h, color, life = 1, size = 16, coin = false) {
  Game.floaters.push({ text, x, y, h, color, life, max: life, size, coin });
  if (Game.floaters.length > 90) Game.floaters.shift();
}

/* ---------- Mound ants (ambient) ---------- */
let moundAnts = [];
function setupMoundAnts() {
  for (const a of moundAnts) scene.remove(a.obj);
  moundAnts = [];
  const n = 4 + Math.min(10, Math.floor(Game.nest.level / 8));
  for (let i = 0; i < n; i++) {
    const a = { ang: rand(0, Math.PI * 2), dir: Math.random() < 0.5 ? 1 : -1, t: rand(0.12, 0.55), sp: rand(0.25, 0.5), walk: 0, ground: i % 3 === 0 };
    a.obj = makeAntObj('worker', 1.0);
    moundAnts.push(a);
  }
}
function updateMoundAnts(dt) {
  const s = NestCfg.scale(Game.nest.level), r = MODELS.NEST_R[nestTier - 1] * s, h = MODELS.NEST_HT[nestTier - 1] * s;
  for (const a of moundAnts) {
    a.ang += a.sp * a.dir * dt;
    a.walk += dt * 9;
    let px, py, ph, slope;
    if (a.ground) { const rr = r * 1.1; px = Math.cos(a.ang) * rr; py = Math.sin(a.ang) * rr; ph = 0; slope = 0; }
    else {
      const phi = a.t * Math.PI / 2;
      const rr = r * Math.cos(phi) * 1.02; ph = h * Math.sin(phi) * 1.02;
      px = Math.cos(a.ang) * rr; py = Math.sin(a.ang) * rr;
      slope = Math.PI / 2 - Math.atan2(h * Math.cos(phi), r * Math.sin(phi));
    }
    const heading = a.ang + a.dir * Math.PI / 2;
    a.obj.position.set(NEST.x - W / 2 + px, ph, NEST.y - H / 2 + py);
    a.obj.rotation.y = -heading;
    a.obj.rotation.x = slope * -a.dir;
    a.obj.visible = Game.mode !== 'battle' || a.ground;
    animateLegs(a.obj, a.walk, 0.55, true);
  }
}

/* ------------------------------------------------------------------ */
/* 12. Update loop & battle end                                          */
/* ------------------------------------------------------------------ */
function update(dt) {
  Game.time += dt;
  updateParticles(dt); updateRings(dt); updateBeams(dt);
  for (const f of Game.floaters) { f.h += 40 * dt; f.life -= dt; }
  Game.floaters = Game.floaters.filter((f) => f.life > 0);
  Game.shake = Math.max(0, Game.shake - dt * 30);
  updateCorpses(dt);
  updateMoundAnts(dt);
  if (Game.mode === 'menu' || Game.paused) return;
  updateWorkers(dt);
  updateHeroes(dt);
  if (Game.mode === 'build' || Game.mode === 'result') { updateBuildings(dt); return; }
  if (Game.mode !== 'battle') return;
  Game.battleTime += dt;
  if (Game.pulseCd > 0) Game.pulseCd = Math.max(0, Game.pulseCd - dt);
  while (Game.spawnQueue.length && Game.spawnQueue[0].t <= Game.battleTime) { const s = Game.spawnQueue.shift(); spawnEnemy(s.type, s.ang, s.elite); }
  if (Game.dirtyField) refreshFields();
  updateBuildings(dt);
  updateEnemies(dt);
  if (Game.mode !== 'battle') return;
  updateNestGuard(dt);
  updateNestSquad(dt);
  updateShots(dt);
  if (Game.pulseCd <= 0 && !Game.advisorFlags.swarm && Game.enemies.some((e) => dist(e.x, e.y, NEST.x, NEST.y) < PULSE_R * 0.8)) { Game.advisorFlags.swarm = 1; Advisor.say('swarm'); }
  if (!Game.spawnQueue.length && !Game.enemies.length) endBattle(true);
}
function updateCorpses(dt) {
  for (const c of Game.corpses) {
    c.t += dt;
    const o = c.obj;
    if (c.air) o.position.y = Math.max(0, o.position.y - dt * 220);
    o.rotation.z = lerp(o.rotation.z, Math.PI, Math.min(1, dt * 10));
    if (o.userData.body) o.userData.body.position.y = 6;
    if (c.t > 0.5) { const k = clamp(1 - (c.t - 0.5) / 0.5, 0, 1); o.scale.setScalar(c.scale * (0.3 + 0.7 * k)); o.position.y -= dt * 10; }
    if (o.userData.legs) for (const hp of o.userData.legs) hp.rotation.y = Math.sin(c.t * 30 + hp.userData.phase) * 0.4 * Math.max(0, 1 - c.t);
  }
  for (const c of Game.corpses) if (c.t > 1.0) { scene.remove(c.obj); if (c.obj.userData.mats) c.obj.userData.mats.forEach((m) => m.dispose()); }
  Game.corpses = Game.corpses.filter((c) => c.t <= 1.0);
}
function endBattle(won) {
  if (Game.mode !== 'battle') return;
  if (won) { FX.slowmo(0.9, 0.28); FX.flash(0.35, '#fff4d0'); } else FX.flash(0.4, '#ff3a1a');
  FX.endCombo();
  Game.mode = 'result';
  const w = Game.battle, st = Game.battleStats;
  const intact = 1 - st.lost / st.total;
  let reward;
  if (won) {
    reward = Math.round(BattleCfg.reward(w) * (0.6 + 0.4 * intact) * (1 + (Game.buffs.reward || 0)));
    Game.stats.wins++; Game.battle++; Game.retry = 0; Game.stats.best = Math.max(Game.stats.best, w);
    Audio.sfx('win'); Platform.happytime();
    afterPowerChange();
  } else {
    reward = Math.round(BattleCfg.reward(w) * 0.3);
    Game.stats.losses++; Game.retry = (Game.retry || 0) + 1;
    Audio.sfx('lose'); Game.shake = 16;
    setTimeout(() => Advisor.say('lose', {}, true), 1600);
    burst(NEST.x, NEST.y, 30, 70, ['#6b4f2e', '#3e2c18', '#ff7a4a'], 300, 1.2);
  }
  const battleCoins = st.coins;
  gainCoins(reward, NEST.x, NEST.y, 160);
  for (const s of Game.shots) scene.remove(s.obj);
  Game.shots = [];
  saveGame();
  setTimeout(() => UI.showResult(won, { w, reward, battleCoins, kills: st.kills, lost: st.lost, total: st.total, intact }), won ? 700 : 1300);
  UI.refreshAll();
}
function restoreBase() {
  for (const e of Game.enemies) scene.remove(e.obj);
  Game.enemies = []; Game.spawnQueue = [];
  for (const b of Game.buildings) {
    if (b.rubble) { scene.remove(b.rubble); b.rubble = null; }
    b.dead = false; b.hp = b.maxHp; b.armed = true; b.sapT = 0; b.beamTarget = null;
    if (b.obj) { b.obj.visible = true; b.obj.scale.setScalar(BS); }
    for (const s of b.soldiers) scene.remove(s.obj);
    b.soldiers = [];
  }
  for (const s of Game.nest.soldiers) scene.remove(s.obj);
  Game.nest.soldiers = [];
  Game.nest.hp = Game.nest.maxHp; Game.nest.flash = 0;
  for (const u of [Game.hero, Game.queen]) if (u) { const h = heroHome(u.kind); Object.assign(u, { x: h.x, y: h.y, dead: false, hp: u.maxHp, target: null }); u.obj.visible = true; }
  Game.battleStats = null;
  rebuildOcc(); Game.wallsDirty = true;
  Game.mode = 'build';
  UI.refreshAll();
  queueSave();
}

/* ------------------------------------------------------------------ */
/* Battle juice: combo chains, hit flashes, hurt vignette, slow motion   */
/* ------------------------------------------------------------------ */
const FX = {
  combo: 0, comboT: 0, slowT: 0, slowK: 1, hurtV: 0,
  kill(e) {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 1.8;
    if (this.combo >= 3) {
      const el = $('combo'); el.classList.remove('hidden', 'pop'); void el.offsetWidth; el.classList.add('pop');
      $('combo-n').textContent = `x${this.combo}`;
      el.classList.toggle('hot', this.combo >= 10);
    }
    if (this.combo === 5 || this.combo === 10 || (this.combo >= 20 && this.combo % 10 === 0)) {
      const bonus = Math.round(BattleCfg.coinMul(Game.battle) * this.combo * 3);
      gainCoins(bonus, e.x, e.y, enemyHeight(e) + 70);
      addFloater(`${this.combo} chain bonus`, e.x, e.y, enemyHeight(e) + 100, '#ffe28a', 1.4, 17);
      Audio.sfx('collect');
    }
  },
  endCombo() { this.combo = 0; this.comboT = 0; $('combo').classList.add('hidden'); },
  flash(a = 0.3, color = '#ffffff') { const el = $('fx-flash'); el.style.background = color; el.style.transition = 'none'; el.style.opacity = a; void el.offsetWidth; el.style.transition = 'opacity .45s ease-out'; el.style.opacity = 0; },
  hurt(k) { this.hurtV = Math.min(1, this.hurtV + 0.25 + k * 6); },
  slowmo(dur, k) { this.slowT = dur; this.slowK = k; },
  bossIntro() {
    const el = $('fx-bars'); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2400);
    this.slowmo(1.2, 0.35); this.flash(0.25, '#ff7a3a'); Audio.sfx('boss');
  },
  // called every real frame; returns the time scale for the simulation
  step(dt) {
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.endCombo(); }
    const battle = Game.mode === 'battle';
    const low = battle ? clamp(1 - Game.nest.hp / Math.max(1, Game.nest.maxHp), 0, 1) : 0;
    this.hurtV = Math.max(0, this.hurtV - dt * 1.4);
    const pulse = low > 0.6 ? (0.5 + 0.5 * Math.sin(performance.now() / 180)) * (low - 0.6) * 1.6 : 0;
    $('fx-hurt').style.opacity = battle || this.hurtV > 0 ? Math.min(1, this.hurtV * 0.8 + pulse) : 0;
    if (this.slowT > 0) { this.slowT -= dt; return this.slowK; }
    return 1;
  },
};

/* ------------------------------------------------------------------ */
/* 13. Visual sync (every rendered frame)                               */
/* ------------------------------------------------------------------ */
let ghostObj = null, ghostKey = null;
const ghostMatOk = new T3.MeshStandardMaterial({ color: 0x9cf06a, emissive: 0x3a7010, transparent: true, opacity: 0.55, depthWrite: false });
const ghostMatBad = new T3.MeshStandardMaterial({ color: 0xff6a4a, emissive: 0x701a10, transparent: true, opacity: 0.55, depthWrite: false });
function clearGhost() { if (ghostObj) scene.remove(ghostObj); ghostObj = null; ghostKey = null; rangeGroup.visible = false; footMesh.visible = false; }
function ghostModel(type, level) {
  if (type === 'wall') {
    const g = new T3.Group(); const T = WALL_TIERS[level - 1];
    const m = new T3.Mesh(WallRender.geos[T.geo], ghostMatOk); m.scale.set(20, WallRender.post(level), 20); g.add(m); return g;
  }
  return MODELS.building(MODEL_KEY[type] || type, visLevel(level));
}
function syncGhost() {
  const P = Game.placing;
  if (!P || !Game.ghost.visible || Game.mode !== 'build') { if (ghostObj || footMesh.visible) clearGhost(); return; }
  const type = P.move ? P.move.type : P.type, level = P.move ? P.move.level : 1;
  const key = `${type}|${level}`;
  if (ghostKey !== key) {
    if (ghostObj) scene.remove(ghostObj);
    ghostObj = ghostModel(type, level); ghostKey = key;
    ghostObj.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    scene.add(ghostObj);
  }
  const g = Game.ghost, size = BUILD[type].size;
  const c = centerOf(g.gx, g.gy, size);
  place(ghostObj, c.x, c.y); ghostObj.scale.setScalar(type === 'wall' ? 1 : BS);
  ghostObj.position.y = 2 + Math.sin(Game.time * 6) * 1.5;
  const m = g.ok ? ghostMatOk : ghostMatBad;
  ghostObj.traverse((o) => { if (o.isMesh) o.material = m; });
  footMesh.visible = true; place(footMesh, c.x, c.y, 1.2); footMesh.scale.set(size * CS - 2, 1, size * CS - 2);
  footMesh.material.color.set(g.ok ? 0x9cf06a : 0xff6a4a);
  const def = BUILD[type];
  if (def.range) showRange(c.x, c.y, def.range + lvMul.rangeAdd(level), g.ok);
  else if (def.kind === 'troop') showRange(c.x, c.y, def.reach, g.ok);
  else if (def.radius) showRange(c.x, c.y, def.radius, g.ok);
  else rangeGroup.visible = false;
}
function syncVisuals() {
  const t = Game.time;
  if (Game.wallsDirty) WallRender.rebuild();
  if (gridMesh) { gridMesh.material.opacity = lerp(gridMesh.material.opacity, Game.placing && Game.mode === 'build' ? 1 : 0, 0.15); gridMesh.visible = gridMesh.material.opacity > 0.02; }
  Jungle.update();
  if (nestObj) {
    const N = Game.nest, ud = nestObj.userData;
    const pulse = N.flash > 0 ? 1 + Math.sin(t * 40) * 0.012 : 1;
    nestObj.scale.setScalar(NestCfg.scale(N.level) * pulse);
    if (ud.sac) ud.sac.scale.setScalar(5 * (1 + Math.sin(t * 3) * 0.12));
    if (ud.flag) ud.flag.rotation.y = Math.sin(t * 2.4) * 0.3;
    if (ud.halo) { ud.halo.rotation.y = t * 0.4; ud.halo.position.y = ud.haloY + Math.sin(t * 1.3) * 2; }
    if (ud.banners) ud.banners.forEach((f, i) => { f.rotation.y = Math.sin(t * 2.2 + i) * 0.3; });
    if (ud.adorn) ud.adorn.forEach((f, i) => { if (f.userData.wave) f.rotation.y = Math.sin(t * 2.5 + i) * 0.35; });
  }
  const hideTraps = Game.mode === 'battle';
  for (const b of Game.buildings) {
    const o = b.obj; if (!o || b.dead) continue;
    const ud = o.userData, def = BUILD[b.type];
    if (b.state === 'build') {
      const k = ease(b.work / Math.max(0.01, b.need));
      o.scale.set(BS * (0.85 + 0.15 * k), BS * (0.08 + 0.92 * k), BS * (0.85 + 0.15 * k));
    } else {
      const p = b.pop > 0 ? 1 + Math.sin((b.pop / 0.5) * Math.PI) * 0.12 : 1;
      const hit = b.hitT > 0 ? 1 - b.hitT * 0.2 : 1;
      o.scale.set(BS * p, BS * p * hit * (b.state === 'upgrade' ? 1 + Math.sin(t * 10) * 0.02 : 1), BS * p);
    }
    if (def.kind === 'trap') {
      o.visible = !hideTraps || !b.armed;
      if (ud.spikes) { ud.spikes.position.y = b.armed ? -9 : 0; ud.spikes.visible = !b.armed || !hideTraps; }
    }
    if (ud.turret && b.type !== 'lantern') ud.turret.rotation.y = -b.ang + (b.type === 'catapult' ? Math.PI : 0);
    if (ud.arm) ud.arm.rotation.z = b.recoil > 0 ? lerp(0.5, -0.9, Math.sin(b.recoil * Math.PI)) : 0.5;
    if (ud.ammo) ud.ammo.visible = b.recoil < 0.5;
    if (ud.barrel) ud.barrel.scale.y = 1 - b.recoil * 0.12;
    if (b.type === 'spitter' && ud.turret) ud.turret.position.y = (22 + visLevel(b.level) * 3) - b.recoil * 2;
    if (ud.orb) { const k = 1 + Math.sin(t * 5 + b.id) * 0.08 + b.recoil * 0.3; ud.orb.scale.set(8 * k, 9 * k, 8 * k); }
    if (ud.drop) ud.drop.position.y = 42 + visLevel(b.level) * 6 + Math.sin(t * 2 + b.id) * 1.5;
    if (ud.flag) ud.flag.rotation.y = Math.sin(t * 2.6 + b.id) * 0.35;
    if (ud.orbSpin) { ud.orbSpin.rotation.y = t * 1.2 + b.id; ud.orbSpin.position.y = ud.orbSpin.userData.y0 + Math.sin(t * 2 + b.id) * 2; }
    if (ud.adorn) ud.adorn.forEach((f, i) => { if (f.userData.wave) f.rotation.y = Math.sin(t * 2.6 + b.id + i) * 0.35; });
    if (ud.tank) ud.tank.scale.y = (15 + visLevel(b.level) * 2) * (1 + Math.sin(t * 2 + b.id) * 0.03);
  }
  for (const e of Game.enemies) {
    const def = ENEMY[e.type], o = e.obj, ud = o.userData;
    const fly = def.air ? ud.flyH * def.scale * 0.6 + Math.sin(t * 4 + e.id) * 5 : 0;
    place(o, e.x, e.y, fly);
    o.rotation.y = -e.ang;
    const back = e.knock * (def.boss ? 3 : 7);
    const lunge = e.attacking ? Math.max(0, Math.sin(t * 13 + e.id)) * 5 : 0;
    ud.body.position.x = lunge - back;
    ud.body.rotation.z = e.attacking ? Math.sin(t * 13 + e.id) * 0.12 : e.knock * 0.2;
    if (ud.body.userData.arms) ud.body.userData.arms.forEach((a, i) => { a.rotation.z = -1.7 + (e.attacking ? Math.max(0, Math.sin(t * 12 + i)) * 1.1 : 0); });
    animateLegs(o, e.walk, e.type === 'spider' ? 0.45 : 0.55, !e.attacking && !def.air);
    if (e.attacking && !def.air) animateLegs(o, t * 14 + e.id, 0.2, true);
    if (ud.wings) ud.wings.forEach((w) => { w.rotation.x = w.userData.side * (0.2 + (e.stunT > 0 ? 0.1 : Math.sin(t * 70 + e.id) * 0.55)); });
    if (ud.body.userData.segs) ud.body.userData.segs.forEach((g, i) => { g.position.z = Math.sin(e.walk * 0.6 - i * 0.9) * 2.2; });
    if (ud.aura) { ud.aura.material.opacity = 0.35 + Math.sin(t * 6 + e.id) * 0.2; ud.aura.rotation.z = t; }
    const f = e.hitT > 0 ? Math.min(1, e.hitT / 0.14) : 0;
    const slow = e.slowT > 0;
    ud.mats.forEach((m, i) => {
      if (f > 0) { m.emissive.setRGB(f, f * 0.9, f * 0.75); m.emissiveIntensity = 0.6; }
      else if (e.stunT > 0) { m.emissive.setRGB(0.55, 0.55, 0.5); m.emissiveIntensity = 0.5; }
      else if (e.burnT > 0) { m.emissive.setRGB(0.6, 0.18, 0.0); m.emissiveIntensity = 0.7; }
      else if (slow) { m.emissive.setRGB(0.45, 0.25, 0.02); m.emissiveIntensity = 0.6; }
      else { m.emissive.setHex(ud.baseEmissive[i]); m.emissiveIntensity = ud.baseEI[i]; }
    });
    const sq = 1 + f * 0.12;
    o.scale.set(e.scale * sq, e.scale / sq, e.scale * sq);
  }
  for (const w of Game.workers) {
    place(w.obj, w.x, w.y); w.obj.rotation.y = -w.ang; w.obj.rotation.x = 0;
    const ud = w.obj.userData;
    if (w.state === 'work') {
      animateLegs(w.obj, t * 10 + w.id, 0.2, true);
      ud.body.rotation.z = -0.25 + Math.sin(t * 16 + w.id) * 0.18;
      ud.body.position.y = Math.abs(Math.sin(t * 16 + w.id)) * 1.5;
    } else { ud.body.rotation.z = 0; animateLegs(w.obj, w.walk, 0.6, w.moving); }
    ud.carry.visible = w.state === 'go' && !(w.job && w.job.kind === 'clear');
    if (ud.leafBit) ud.leafBit.visible = !!w.leaf && w.state === 'return';
  }
  for (const s of [...Game.nest.soldiers, ...Game.buildings.flatMap((b) => b.soldiers)]) {
    place(s.obj, s.x, s.y); s.obj.rotation.y = -s.ang;
    const ud = s.obj.userData;
    ud.body.position.x = (s.lunge || 0) * 6;
    ud.body.rotation.z = s.fighting ? Math.sin(t * 14 + s.id) * 0.15 : 0;
    animateLegs(s.obj, s.moving ? s.walk : t * 12, s.moving ? 0.6 : 0.15, s.moving || s.fighting);
  }
  for (const u of [Game.hero, Game.queen]) {
    if (!u || u.dead) continue;
    place(u.obj, u.x, u.y); u.obj.rotation.y = -u.ang;
    const ud = u.obj.userData;
    ud.body.position.x = (u.lunge || 0) * 7;
    ud.body.rotation.z = (u.lunge || 0) * -0.2;
    if (ud.cape) ud.cape.rotation.z = 0.2 + Math.sin(t * 3 + u.id) * 0.12 + (u.moving ? 0.35 : 0);
    if (ud.qwings) ud.qwings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (0.15 + Math.sin(t * 1.5) * 0.06); });
    animateLegs(u.obj, u.moving ? u.walk : t * 3, u.moving ? 0.55 : 0.05, u.moving);
  }
  for (const s of Game.shots) {
    place(s.obj, s.x, s.y, s.h);
    if (s.kind === 'pebble' || s.kind === 'seed') { s.obj.rotation.x += 0.2; s.obj.rotation.z += 0.15; }
    else if (s.kind === 'needle') { const dx = (s.tx ?? s.x) - s.x, dy = (s.ty ?? s.y) - s.y; s.obj.rotation.y = -Math.atan2(dy, dx); }
  }
  syncGhost();
  if (!Game.placing) {
    const b = Game.selected && Game.selected !== Game.nest ? Game.selected : null;
    if (b && BUILD[b.type].range) showRange(b.x, b.y, rangeOf(b), true);
    else if (b && BUILD[b.type].kind === 'troop') showRange(b.x, b.y, BUILD.barracks.reach, true);
    else if (b && BUILD[b.type].radius) showRange(b.x, b.y, BUILD[b.type].radius, true);
    else if (Game.selected === Game.nest) showRange(NEST.x, NEST.y, NestCfg.guardRange, true);
    else rangeGroup.visible = false;
  }
  applyCamera(Game.shake);
}

/* ---------- Overlay: bars, coin bubbles, floaters ---------- */
const _v = new T3.Vector3();
function toScreen(x, y, h) { _v.set(x - W / 2, h, y - H / 2).project(camera); return { sx: (_v.x + 1) / 2 * VIEW_W, sy: (1 - _v.y) / 2 * VIEW_H }; }
function bar(sx, sy, w, h, frac, color, back = 'rgba(0,0,0,0.6)') {
  octx.fillStyle = back; octx.fillRect(sx - w / 2 - 1, sy - 1, w + 2, h + 2);
  octx.fillStyle = color; octx.fillRect(sx - w / 2, sy, w * clamp(frac, 0, 1), h);
}
function coinGlyph(x, y, r) {
  const g = octx.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, '#ffe58a'); g.addColorStop(1, '#d08a14');
  octx.fillStyle = g; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
  octx.strokeStyle = '#7a4a06'; octx.lineWidth = 1.5; octx.stroke();
  octx.fillStyle = '#9a5e08'; octx.beginPath(); octx.ellipse(x, y + r * 0.15, r * 0.28, r * 0.4, 0, 0, Math.PI * 2); octx.fill();
  octx.beginPath(); octx.arc(x, y - r * 0.4, r * 0.2, 0, Math.PI * 2); octx.fill();
}
function drawOverlay() {
  octx.setTransform(DPR, 0, 0, DPR, 0, 0);
  octx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (Game.mode === 'menu') return;
  const zk = clamp(1.25 / Cam.zoom, 0.6, 1.3);
  for (const e of Game.enemies) {
    const def = ENEMY[e.type];
    if (e.hp >= e.maxHp && !def.boss && !e.elite) continue;
    const s = toScreen(e.x, e.y, enemyHeight(e) + def.size * 0.75 * (e.elite ? 1.15 : 1) + 10);
    bar(s.sx, s.sy, (def.boss ? 90 : e.elite ? 40 : 30) * zk, def.boss ? 6 : 4, e.hp / e.maxHp, def.boss ? '#ff6a3c' : e.elite ? '#ff9a2a' : e.slowT > 0 ? '#f4b43e' : '#e65a3c');
    if (e.elite) { octx.font = '800 10px "Alegreya Sans", sans-serif'; octx.textAlign = 'center'; octx.fillStyle = '#ffb35a'; octx.fillText('ELITE', s.sx, s.sy - 5); }
  }
  for (const b of Game.buildings) {
    if (b.dead) continue;
    if (b.state === 'build' || b.state === 'upgrade') {
      const s = toScreen(b.x, b.y, 80);
      bar(s.sx, s.sy, 46, 6, b.work / Math.max(0.01, b.need), '#9ccc55');
      octx.font = '700 11px "Alegreya Sans", sans-serif'; octx.textAlign = 'center'; octx.fillStyle = '#e8f6c8';
      octx.fillText(b.state === 'build' ? (Game.workers.some((w) => w.job && w.job.b === b && w.state === 'work') ? 'Building' : 'Workers coming') : 'Upgrading', s.sx, s.sy - 4);
    }
    if (b.hp < b.maxHp && Game.mode === 'battle') { const s = toScreen(b.x, b.y, b.type === 'wall' ? 44 : 70); bar(s.sx, s.sy, (b.type === 'wall' ? 26 : 44) * zk, 4, b.hp / b.maxHp, b.type === 'wall' ? '#c9b27a' : '#9ccc55'); }
    for (const sd of b.soldiers) if (sd.hp < sd.maxHp) { const s = toScreen(sd.x, sd.y, 26); bar(s.sx, s.sy, 18, 3, sd.hp / sd.maxHp, '#ff9a5a'); }
    if (isEco(b) && b.state === 'ready' && Game.mode === 'build' && b.stored >= Math.max(5, prodCap(b) * 0.1)) {
      const s = toScreen(b.x, b.y, 92), bob = Math.sin(Game.time * 4 + b.id) * 3;
      const full = b.stored >= prodCap(b) - 0.5;
      octx.fillStyle = full ? 'rgba(90,40,4,0.92)' : 'rgba(30,18,8,0.85)'; octx.strokeStyle = full ? '#ffd36a' : 'rgba(244,180,62,0.7)'; octx.lineWidth = 2;
      octx.beginPath(); octx.roundRect(s.sx - 30, s.sy - 14 + bob, 60, 26, 13); octx.fill(); octx.stroke();
      coinGlyph(s.sx - 16, s.sy - 1 + bob, 8);
      octx.font = '800 13px "Alegreya Sans", sans-serif'; octx.textAlign = 'left'; octx.fillStyle = '#ffe9b0';
      octx.fillText(fmt(b.stored), s.sx - 5, s.sy + 4 + bob);
    }
  }
  for (const sd of Game.nest.soldiers) if (sd.hp < sd.maxHp) { const s = toScreen(sd.x, sd.y, 26); bar(s.sx, s.sy, 18, 3, sd.hp / sd.maxHp, '#ff9a5a'); }
  if (Game.hero && !Game.hero.dead && Game.mode === 'battle') { const s = toScreen(Game.hero.x, Game.hero.y, 46); bar(s.sx, s.sy, 34, 4, Game.hero.hp / Game.hero.maxHp, '#f4d27a'); }
  if (Game.mode === 'battle' && Game.nest.hp < Game.nest.maxHp) {
    const s = toScreen(NEST.x, NEST.y, MODELS.NEST_HT[nestTier - 1] * NestCfg.scale(Game.nest.level) + 40);
    bar(s.sx, s.sy, 110, 7, Game.nest.hp / Game.nest.maxHp, Game.nest.hp / Game.nest.maxHp < 0.35 ? '#e65a3c' : '#f4b43e');
  }
  // selected badge
  const sel = Game.selected;
  if (sel && Game.mode === 'build') {
    const s = toScreen(sel.x, sel.y, sel === Game.nest ? MODELS.NEST_HT[nestTier - 1] * NestCfg.scale(sel.level) + 50 : sel.type === 'wall' ? 50 : 86);
    const txt = sel === Game.nest ? `Nest Lv ${sel.level}` : `Lv ${sel.level}`;
    octx.font = '800 13px "Alegreya Sans", sans-serif'; octx.textAlign = 'center';
    const tw = octx.measureText(txt).width + 16;
    octx.fillStyle = 'rgba(20,12,6,0.88)'; octx.strokeStyle = '#f4b43e'; octx.lineWidth = 1.5;
    octx.beginPath(); octx.roundRect(s.sx - tw / 2, s.sy - 15, tw, 22, 11); octx.fill(); octx.stroke();
    octx.fillStyle = '#ffe9b0'; octx.fillText(txt, s.sx, s.sy + 1);
  }
  octx.textAlign = 'center';
  for (const f of Game.floaters) {
    const s = toScreen(f.x, f.y, f.h);
    octx.globalAlpha = clamp(f.life / f.max * 1.6, 0, 1);
    octx.font = `800 ${f.size}px "Alegreya Sans", sans-serif`;
    if (f.coin) { const tw = octx.measureText(f.text).width; coinGlyph(s.sx - tw / 2 - 9, s.sy - f.size * 0.32, f.size * 0.42); }
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(10,6,2,0.85)'; octx.strokeText(f.text, s.sx, s.sy);
    octx.fillStyle = f.color; octx.fillText(f.text, s.sx, s.sy);
  }
  octx.globalAlpha = 1;
  if (Game.placing && Game.ghost.visible && !Game.ghost.ok && Game.ghost.why) {
    const g = Game.ghost; const c = centerOf(g.gx, g.gy, 1); const s = toScreen(c.x, c.y, 80);
    octx.font = '800 13px "Alegreya Sans", sans-serif';
    const tw = octx.measureText(g.why).width + 16;
    octx.fillStyle = 'rgba(20,8,4,0.85)'; octx.fillRect(s.sx - tw / 2, s.sy - 16, tw, 22);
    octx.fillStyle = '#ffc1ad'; octx.fillText(g.why, s.sx, s.sy);
  }
}

/* ------------------------------------------------------------------ */
/* 14. Thumbnails (rendered from the 3D models)                         */
/* ------------------------------------------------------------------ */
const THUMBS = {};
function renderThumbnails() {
  const size = 160;
  const r = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size); r.setPixelRatio(1);
  r.toneMapping = T3.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.outputColorSpace = T3.SRGBColorSpace;
  const sc = new T3.Scene();
  sc.add(new T3.HemisphereLight(0xfff0d2, 0x3a2814, 1.3));
  const dl = new T3.DirectionalLight(0xffe0b0, 2.4); dl.position.set(-200, 300, 200); sc.add(dl);
  const cam = new T3.PerspectiveCamera(30, 1, 1, 3000);
  const shoot = (obj, key, radius, hgt) => {
    sc.add(obj);
    const d = radius * 3.6;
    cam.position.set(d * 0.55, hgt * 0.5 + d * 0.62, d * 0.75); cam.lookAt(0, hgt * 0.42, 0);
    r.render(sc, cam);
    THUMBS[key] = r.domElement.toDataURL('image/png');
    sc.remove(obj);
  };
  const H8 = { stinger: 90, resin: 55, barracks: 50, farm: 50, lantern: 80, lens: 70, mortar: 40, thorn: 16, sap: 10, spore: 18, snap: 22, ember: 12, web: 40, rockfall: 30, amberspike: 18, fungus: 50, granary: 70, dew: 70, nectar: 60, brood: 50, amber: 60, jelly: 60 };
  const SMALL = { thorn: 1, sap: 1, spore: 1, snap: 1, ember: 1, web: 1, rockfall: 1, amberspike: 1 };
  for (const k of SHOP_ORDER) {
    if (k === 'wall') continue;
    const o = MODELS.building(MODEL_KEY[k] || k, 2);
    if (o.userData.turret && k !== 'lantern') o.userData.turret.rotation.y = k === 'catapult' ? Math.PI * 0.75 : -Math.PI * 0.25;
    if (o.userData.spikes) o.userData.spikes.position.y = 0;
    shoot(o, k, SMALL[k] ? 20 : k === 'stinger' ? 30 : 32, H8[k] || 34);
  }
  // wall tiers: a short run of three posts
  WALL_TIERS.forEach((T, i) => {
    const g = new T3.Group(), t = i + 1, ph = WallRender.post(t);
    for (let j = -1; j <= 1; j++) {
      const p = new T3.Mesh(WallRender.geos[T.geo], WallRender.mats[i]); p.scale.set(T.geo === 'cyl' ? 15 : 20, ph, T.geo === 'cyl' ? 15 : 20); p.position.x = j * CS; g.add(p);
      if (T.spikes) { const s = new T3.Mesh(WallRender.geos.spike, WallRender.mats[i]); s.scale.set(9, 12, 9); s.position.set(j * CS, ph, 0); g.add(s); }
    }
    const l = new T3.Mesh(WallRender.geos.link, WallRender.dark[i]); l.scale.set(CS * 2, ph * 0.72, 12); g.add(l);
    g.rotation.y = 0.5;
    shoot(g, `wall${t}`, 40, ph);
  });
  for (let l = 1; l <= 10; l++) shoot(MODELS.nest(l), `nest${l}`, MODELS.NEST_R[l - 1] * (l >= 8 ? 1.5 : 1.25), MODELS.NEST_HT[l - 1] + (l >= 5 ? 40 : 0));
  r.dispose();
  r.forceContextLoss && r.forceContextLoss();
}
function thumbOf(type, level = 1) { if (type === 'wall') return THUMBS[`wall${level}`] || ''; if (type === 'nest') return THUMBS[`nest${NestCfg.tier(level)}`] || ''; return THUMBS[type] || ''; }

/* ------------------------------------------------------------------ */
/* 21. Queen advisor: portrait + speech bubble with tips & tutorial     */
/* ------------------------------------------------------------------ */
const ADVICE = {
  tut0: 'Welcome, little ruler. I am Queen Myrra. Open the Shop and place a Honeydew Farm. It makes coins while you plan.',
  tut1: 'Good. Now place a Spitter Mound near the nest. Raiders hate acid.',
  tut2: 'Fences slow raiders down. Open the Walls tab and paint a ring of Twig Fence around your base.',
  tut3: 'When you are ready, press Start Battle. Raiders come out of the jungle from every side.',
  tut4: 'Victory earns coins. Grow the nest to unlock new defenses, traps and more land.',
  nestReady: 'We have enough coins to grow the nest. Tap the nest button below. A bigger nest means more land and new items.',
  unlock: 'The nest has grown. {what} can now be built. Look in the Shop.',
  land: 'The workers are clearing the jungle. Our land is bigger now. Use the new space well.',
  clear: 'The new land is clear. Place defenses at the edge, the raiders will come from the trees.',
  boss: 'Careful. {what} leads the next attack. Build stronger walls and upgrade your best towers.',
  enemy: 'A new raider is coming: {what}. Watch how it fights and adapt.',
  farmsFull: 'Our farms are full of coins. Tap them to collect before they spill.',
  wall: 'A wall has fallen. Upgrade fences between battles so they hold longer.',
  lownest: 'The nest is badly hurt. Soldiers, to me.',
  swarm: 'Raiders are at the nest. Use Swarm Burst now.',
  colony: 'Train the colony too. Open Colony to make workers faster and soldiers stronger.',
  leader: 'A War Leader is ready to serve. Recruit the champion in the Colony screen.',
  queen: 'Lv 100. I will fight beside you now. Recruit me in the Colony screen, and keep growing the nest with Royal Ranks.',
  lose: 'We fell this time, but the base is rebuilt. Raiders will be weaker on the retry.',
};
const Advisor = {
  queue: [], showing: false, lastT: -99, seen: {}, tut: 99, hideT: null,
  say(key, vars = {}, urgent = false) {
    if (!Settings.tips && !key.startsWith('tut')) return;
    if (['colony', 'leader', 'queen'].includes(key) && this.seen[key]) return;
    let text = ADVICE[key] || key;
    for (const k in vars) text = text.replace(`{${k}}`, vars[k]);
    if (this.queue.some((q) => q.text === text)) return;
    this.seen[key] = (this.seen[key] || 0) + 1;
    if (urgent) this.queue.unshift({ key, text }); else this.queue.push({ key, text });
    if (this.queue.length > 4) this.queue.length = 4;
    this.pump();
  },
  pump() {
    if (this.showing || !this.queue.length || Game.mode === 'menu') return;
    const now = performance.now() / 1000;
    if (now - this.lastT < 1.2) { setTimeout(() => this.pump(), 1300); return; }
    const m = this.queue.shift();
    this.showing = true; this.lastT = now;
    $('adv-text').textContent = m.text;
    $('advisor').classList.remove('hidden'); void $('advisor').offsetWidth; $('advisor').classList.add('show');
    Audio.sfx('click');
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => this.hide(), Math.max(m.key.startsWith('tut') ? 13000 : 4200, m.text.length * (m.key.startsWith('tut') ? 110 : 62)));
  },
  hide() {
    clearTimeout(this.hideT);
    $('advisor').classList.remove('show');
    setTimeout(() => { $('advisor').classList.add('hidden'); this.showing = false; setTimeout(() => this.pump(), 900); }, 300);
  },
  clear() { this.queue = []; this.hide(); },
  // tutorial progression, checked a few times per second
  tick() {
    if (Game.mode !== 'build' || this.tut > 4) return this.ambient();
    const has = (k) => Game.buildings.some((b) => b.type === k);
    const step = !has('farm') ? 0 : !has('spitter') ? 1 : countOf('wall') < 6 ? 2 : Game.stats.wins < 1 ? 3 : 4;
    if (step > this.tut || this.tut === -1) { this.tut = step; this.say(`tut${step}`); if (step === 4) this.tut = 5; }
  },
  ambient() {
    if (Game.mode !== 'build' || this.showing) return;
    const t = performance.now() / 1000;
    if (t - this.lastT < 25) return;
    const N = Game.nest;
    if (N.level < MAX_NEST && Game.coins >= NestCfg.cost(N.level) && (this.seen.nestReady || 0) < 3) { this.say('nestReady'); return; }
    const eco = Game.buildings.filter((b) => isEco(b) && b.state === 'ready');
    if (eco.length && eco.every((b) => b.stored >= prodCap(b) - 1) && (this.seen.farmsFull || 0) < 3) { this.say('farmsFull'); return; }
    if (N.level >= 5 && !this.seen.colony && Game.coins >= antUpCost('worker')) { this.say('colony'); return; }
    if (Game.battle % 10 === 0 && (this.seen['boss' + Game.battle] !== 1)) { this.seen['boss' + Game.battle] = 1; const b = BattleCfg.bosses(Game.battle)[0]; if (b) this.say('boss', { what: ENEMY[b].name }); }
  },
};

/* ------------------------------------------------------------------ */
/* 22. Leaderboard (CrazyGames user module + encrypted score submit)    */
/* ------------------------------------------------------------------ */
const Leaderboard = {
  user: null, last: 0, busy: false,
  available() { const s = Platform.sdk; return !!(s && s.user && s.user.isUserAccountAvailable); },
  async refreshUser() {
    if (!this.available()) { this.user = null; return null; }
    try { this.user = await Platform.sdk.user.getUser(); } catch (e) { this.user = null; }
    return this.user;
  },
  async signIn() {
    if (!this.available()) return;
    try { this.user = await Platform.sdk.user.showAuthPrompt(); } catch (e) { /* closed */ }
    UI.refreshMenuUser();
    if (this.user) this.submit(Game.stats.bestPower || 0, true);
  },
  async encrypt(score) {
    const key = Uint8Array.from(atob(LB_KEY), (c) => c.charCodeAt(0));
    const k = await crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(String(score))));
    const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length);
    let bin = ''; out.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  },
  async submit(score, force = false) {
    score = Math.floor(score);
    if (!LB_KEY || !Platform.sdk || !Platform.sdk.user || this.busy) return;
    if (!force && score <= this.last) return;
    if (!this.user) await this.refreshUser();
    if (!this.user) return;
    this.busy = true;
    try {
      const encryptedScore = await this.encrypt(score);
      await Platform.sdk.user.submitScore({ encryptedScore, score });
      this.last = score;
    } catch (e) { /* cooldown or not invited yet */ }
    this.busy = false;
  },
};

/* ------------------------------------------------------------------ */
/* 23. Main menu scene: a living ant kingdom diorama                    */
/* ------------------------------------------------------------------ */
const MenuScene = {
  scene: null, cam: null, t: 0, actors: [], flies: [], built: false,
  build() {
    if (this.built) return; this.built = true;
    const S = new T3.Scene();
    S.background = new T3.Color(0x0e0a06);
    S.fog = new T3.Fog(0x120c07, 700, 1700);
    this.scene = S;
    this.cam = new T3.PerspectiveCamera(36, VIEW_W / VIEW_H, 5, 4000);
    S.add(new T3.HemisphereLight(0xffe7c0, 0x2a1c0e, 1.0));
    const sun = new T3.DirectionalLight(0xffc98a, 2.6);
    sun.position.set(-320, 520, 260); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 560, bottom: -560, near: 50, far: 1600 });
    sun.shadow.bias = -0.0008;
    S.add(sun);
    const rim = new T3.DirectionalLight(0x7fb0ff, 0.6); rim.position.set(400, 200, -400); S.add(rim);
    const glow = new T3.PointLight(0xffb34a, 2.2, 520, 1.6); glow.position.set(0, 120, 60); S.add(glow); this.glow = glow;
    // ground: soil clearing fading into moss
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    g.fillStyle = '#2f4a1c'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `hsla(${80 + Math.random() * 30},${35 + Math.random() * 25}%,${14 + Math.random() * 16}%,0.6)`; g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
    const rg = g.createRadialGradient(256, 256, 30, 256, 256, 170);
    rg.addColorStop(0, '#6b4c2c'); rg.addColorStop(0.75, '#5a3f22'); rg.addColorStop(1, 'rgba(70,50,28,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { const a = Math.random() * 6.28, r = Math.random() * 150; g.fillStyle = `rgba(${40 + Math.random() * 60},${28 + Math.random() * 30},16,0.5)`; g.fillRect(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 2, 2); }
    const tex = new T3.CanvasTexture(cv); tex.colorSpace = T3.SRGBColorSpace;
    const ground = new T3.Mesh(new T3.CircleGeometry(1500, 64).rotateX(-Math.PI / 2), new T3.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.receiveShadow = true; S.add(ground);
    // the nest
    const nest = MODELS.nest(9); nest.scale.setScalar(1.05); S.add(nest); this.nest = nest;
    // jungle ring: grass, giant leaves, mushrooms, pebbles, sticks
    const M = MODELS.matsShared;
    const grassM = new T3.MeshStandardMaterial({ color: 0x5c8a2c, roughness: 0.8 });
    const grassM2 = new T3.MeshStandardMaterial({ color: 0x7aa83a, roughness: 0.8 });
    const nBlade = 1600, inst = [new T3.InstancedMesh(MODELS.JG.blade, grassM, nBlade), new T3.InstancedMesh(MODELS.JG.blade, grassM2, nBlade)];
    const m4 = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), p = new T3.Vector3(), sc = new T3.Vector3();
    inst.forEach((im, k) => {
      for (let i = 0; i < nBlade; i++) {
        const a = Math.random() * Math.PI * 2, r = 330 + Math.random() ** 0.7 * 700;
        p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        e.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); q.setFromEuler(e);
        const h = 30 + Math.random() * 70 + (r > 600 ? 40 : 0); sc.set(3 + Math.random() * 3, h, 3 + Math.random() * 3);
        m4.compose(p, q, sc); im.setMatrixAt(i, m4);
      }
      im.castShadow = true; S.add(im);
    });
    const ring = (n, r0, r1, fn) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.random() * 0.4, r = r0 + Math.random() * (r1 - r0); const o = fn(i); o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = Math.random() * 6; S.add(o); } };
    ring(14, 380, 620, () => { const o = MODELS.bigLeaf(90 + Math.random() * 80, Math.random() < 0.5 ? M.leafM : M.leafM2); o.rotation.z = 0.2; o.position.y = 4; return o; });
    ring(10, 340, 560, () => MODELS.mushroom(14 + Math.random() * 16));
    ring(16, 300, 640, () => MODELS.decorRock(14 + Math.random() * 30));
    ring(7, 420, 640, () => MODELS.stick(120 + Math.random() * 120));
    ring(5, 360, 520, () => MODELS.acorn(10 + Math.random() * 6));
    // huge background boulders and stems for scale
    for (let i = 0; i < 6; i++) { const o = MODELS.decorRock(80 + Math.random() * 70); const a = -0.6 + i * 0.5; o.position.set(Math.cos(a) * 820, 0, -Math.abs(Math.sin(a)) * 700 - 200); S.add(o); }
    const stemM = new T3.MeshStandardMaterial({ color: 0x4f7a26, roughness: 0.8 });
    for (let i = 0; i < 9; i++) { const st = new T3.Mesh(MODELS.JG.stem, stemM); const a = Math.PI + 0.3 + i * 0.38; st.scale.set(8, 420 + Math.random() * 260, 8); st.position.set(Math.cos(a) * (700 + Math.random() * 200), 0, Math.sin(a) * 600 - 200); st.rotation.z = (Math.random() - 0.5) * 0.2; st.castShadow = true; S.add(st); const lf = MODELS.bigLeaf(160, M.leafM2); lf.position.set(st.position.x, st.scale.y * 0.8, st.position.z); lf.rotation.set(0.5, Math.random() * 6, 0.3); S.add(lf); }
    // queen on a leaf dais at the front of the nest
    const dais = MODELS.bigLeaf(120, M.leafM); dais.position.set(-10, 2, 235); S.add(dais);
    const amber = new T3.Mesh(new T3.CylinderGeometry(34, 38, 8, 20), M.amberGlow); amber.position.set(-10, 5, 235); S.add(amber);
    const add = (kind, scale, x, z, ang, role, extra = {}) => { const o = MODELS.ant(kind); o.scale.setScalar(scale); o.rotation.order = 'YXZ'; o.position.set(x, 0, z); o.rotation.y = -ang; S.add(o); const a = Object.assign({ o, kind, role, x, z, ang, walk: Math.random() * 6, ph: Math.random() * 6 }, extra); this.actors.push(a); return a; };
    this.queen = add('queen', 3.0, -10, 235, Math.PI * 0.62, 'queen'); this.queen.o.position.y = 9;
    this.leader = add('leader', 2.4, -250, 30, Math.PI, 'leader');
    // soldiers in a defensive line facing the incoming raiders (from +x / -z)
    for (let i = 0; i < 7; i++) add('soldier', 1.7, -215 - (i % 2) * 14, 150 - i * 42, Math.PI, 'soldier', { hx: -215 - (i % 2) * 14, hz: 150 - i * 42 });
    // workers carrying crumbs around the nest
    for (let i = 0; i < 8; i++) { const w = add('worker', 1.4, 0, 0, 0, 'worker', { r: 150 + (i % 3) * 22, a0: i / 8 * Math.PI * 2, sp: 0.18 + Math.random() * 0.06 }); w.o.userData.carry.visible = i % 2 === 0; if (i % 2) w.o.userData.leafBit.visible = true; }
    // raiders
    const foe = (type, scale, extra) => { const o = MODELS.enemy(type); o.scale.setScalar(scale); o.rotation.order = 'YXZ'; S.add(o); const a = Object.assign({ o, type, role: 'raider', walk: Math.random() * 6, ph: Math.random() * 10 }, extra); this.actors.push(a); return a; };
    foe('beetle', 1.6, { lane: 0, dly: 0 }); foe('mantis', 1.7, { lane: 1, dly: 2.5 }); foe('spider', 1.6, { lane: 2, dly: 5 });
    foe('rhino', 1.5, { lane: 3, dly: 7.5 }); foe('beetle', 1.4, { lane: 4, dly: 9 });
    foe('wasp', 1.6, { fly: 1, rr: 260, h: 150, sp: 0.35, ph: 0 }); foe('dragonfly', 1.7, { fly: 1, rr: 340, h: 200, sp: -0.25, ph: 2 });
    foe('stag', 1.9, { lane: 5, dly: 3, boss: 1 });
    // fireflies
    const fm = new T3.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0.9, blending: T3.AdditiveBlending, depthWrite: false });
    const fg = new T3.SphereGeometry(1.6, 6, 6);
    for (let i = 0; i < 60; i++) { const f = new T3.Mesh(fg, fm); const a = Math.random() * 6.28, r = 120 + Math.random() * 600; f.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 20 + Math.random() * 160, ph: Math.random() * 6, sp: 0.4 + Math.random() }; S.add(f); this.flies.push(f); }
  },
  update(dt) {
    if (!this.built) return;
    const t = (this.t += dt);
    for (const a of this.actors) {
      const o = a.o, ud = o.userData;
      if (a.role === 'worker') {
        const ang = a.a0 + t * a.sp;
        o.position.set(Math.cos(ang) * a.r, 0, Math.sin(ang) * a.r * 0.9);
        o.rotation.y = -(ang + Math.PI / 2);
        animateLegs(o, t * 12 + a.ph, 0.55, true);
      } else if (a.role === 'soldier') {
        const k = Math.sin(t * 7 + a.ph);
        o.position.set(a.hx - Math.max(0, k) * 6, 0, a.hz);
        ud.body.rotation.z = Math.max(0, k) * 0.18;
        animateLegs(o, t * 10 + a.ph, 0.15, true);
      } else if (a.role === 'leader') {
        const k = (t * 0.9) % 1;
        o.position.set(-262 + Math.sin(t * 0.7) * 10, 0, 30 + Math.cos(t * 0.5) * 30);
        ud.body.position.x = k < 0.25 ? Math.sin(k / 0.25 * Math.PI) * 9 : 0;
        if (ud.cape) ud.cape.rotation.z = -0.35 + Math.sin(t * 3) * 0.12;
        animateLegs(o, t * 8, 0.3, true);
      } else if (a.role === 'queen') {
        ud.body.rotation.z = Math.sin(t * 0.8) * 0.04;
        o.rotation.y = -(Math.PI * 0.62 + Math.sin(t * 0.3) * 0.25);
        if (ud.qwings) ud.qwings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (0.1 + Math.sin(t * 1.6) * 0.08); });
        animateLegs(o, t, 0, false);
      } else if (a.fly) {
        const ang = a.ph + t * a.sp;
        o.position.set(Math.cos(ang) * a.rr - 160, a.h + Math.sin(t * 2 + a.ph) * 14, Math.sin(ang) * a.rr * 0.7 - 40);
        o.rotation.y = -(ang + Math.PI / 2 * Math.sign(a.sp));
        if (ud.wings) ud.wings.forEach((w) => { w.rotation.x = w.userData.side * (0.2 + Math.sin(t * 70 + a.ph) * 0.55); });
      } else {
        // raiders march out of the jungle toward the soldier line, clash, then fall back into the grass
        const cyc = 12, k = ((t + a.dly) % cyc) / cyc;
        const lz = 150 - a.lane * 50, start = { x: -760, z: lz * 1.6 - 60 }, end = { x: -275 - a.lane * 4, z: lz };
        let x, z, attacking = false, fade = 1;
        if (k < 0.55) { const u = k / 0.55; x = start.x + (end.x - start.x) * u; z = start.z + (end.z - start.z) * u; }
        else if (k < 0.85) { x = end.x; z = end.z; attacking = true; }
        else { const u = (k - 0.85) / 0.15; x = end.x - u * 40; z = end.z; fade = 1 - u; }
        o.position.set(x, attacking ? 0 : 0, z);
        o.rotation.y = -Math.atan2(end.z - start.z, end.x - start.x);
        const base = a.boss ? 1.9 : a.type === 'rhino' ? 1.5 : 1.6;
        o.scale.setScalar(base * (0.2 + 0.8 * fade));
        ud.body.position.x = attacking ? Math.max(0, Math.sin(t * 12 + a.ph)) * 5 : 0;
        if (ud.body.userData.arms) ud.body.userData.arms.forEach((m, i) => { m.rotation.z = -1.7 + (attacking ? Math.max(0, Math.sin(t * 12 + i)) * 1.1 : 0); });
        animateLegs(o, attacking ? t * 14 : t * 9 + a.ph, attacking ? 0.2 : 0.55, true);
      }
    }
    for (const f of this.flies) { const u = f.userData; f.position.set(u.x + Math.sin(t * u.sp + u.ph) * 30, u.y + Math.sin(t * u.sp * 1.7 + u.ph) * 18, u.z + Math.cos(t * u.sp + u.ph) * 30); f.scale.setScalar(0.6 + Math.max(0, Math.sin(t * 3 + u.ph)) * 0.9); }
    if (this.nest.userData.halo) this.nest.userData.halo.rotation.y = t * 0.4;
    if (this.nest.userData.flag) this.nest.userData.flag.rotation.y = Math.sin(t * 2.4) * 0.3;
    this.glow.intensity = 2.0 + Math.sin(t * 2.3) * 0.25;
    // slow orbit; the action sits left of the menu panel
    const a = 0.12 + Math.sin(t * 0.06) * 0.16, R = 980;
    this.cam.position.set(Math.sin(a) * R - 80, 400 + Math.sin(t * 0.09) * 25, Math.cos(a) * R);
    this.cam.lookAt(-110, 20, 30);
    this.cam.setViewOffset(VIEW_W, VIEW_H, 230, 0, VIEW_W, VIEW_H);
  },
  render() { this.update(1 / 60); renderer.render(this.scene, this.cam); },
};

/* ------------------------------------------------------------------ */
/* 23. Painted home screen (fairy-tale intro) + kingdom loading screen   */
/* ------------------------------------------------------------------ */
const Home = {
  parts: [], raf: 0, played: false,
  show() {
    const m = $('menu');
    m.classList.remove('play', 'skip'); void m.offsetWidth;
    m.classList.add('play'); if (this.played) m.classList.add('skip');
    if (!this.played) { const skip = () => { m.classList.add('skip'); m.removeEventListener('pointerdown', skip); }; m.addEventListener('pointerdown', skip); }
    this.played = true;
    this.startFx();
  },
  hide() { cancelAnimationFrame(this.raf); this.raf = 0; },
  startFx() {
    const cv = $('home-sparks'), cx = cv.getContext('2d');
    if (!this.parts.length) for (let i = 0; i < 70; i++) this.parts.push(this.spawn(true));
    let last = performance.now();
    const step = (now) => {
      if (Game.mode !== 'menu' || $('menu').classList.contains('hidden')) { this.raf = 0; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      cx.clearRect(0, 0, 1280, 720);
      cx.globalCompositeOperation = 'lighter';
      for (const p of this.parts) {
        p.t += dt; p.x += (p.vx + Math.sin(p.t * p.f) * 10) * dt; p.y += p.vy * dt;
        if (p.y < -20 || p.x > 1300 || p.x < -20) Object.assign(p, this.spawn(false));
        const tw = 0.55 + 0.45 * Math.sin(p.t * p.tw + p.ph);
        const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `rgba(${p.c},${0.9 * tw})`); g.addColorStop(0.25, `rgba(${p.c},${0.35 * tw})`); g.addColorStop(1, `rgba(${p.c},0)`);
        cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.r * 4, 0, 7); cx.fill();
      }
      cx.globalCompositeOperation = 'source-over';
      this.raf = requestAnimationFrame(step);
    };
    if (!this.raf) this.raf = requestAnimationFrame(step);
  },
  spawn(any) {
    const fire = Math.random() < 0.35;
    return { x: Math.random() * 1280, y: any ? Math.random() * 720 : 730, vx: (Math.random() - 0.3) * 14, vy: -(8 + Math.random() * 22),
      r: fire ? 2 + Math.random() * 1.6 : 0.8 + Math.random() * 1.4, c: fire ? '255,214,110' : '255,246,220', t: 0, f: 0.4 + Math.random(), tw: 1 + Math.random() * 3, ph: Math.random() * 6 };
  },
};
const TIPS = [
  'Queen Myrra: farms make coins even while you plan.',
  'Fences slow raiders. Traps hit hardest behind them.',
  'Grow the nest to clear more jungle and unlock new defenses.',
  'Elite raiders glow. Focus your strongest towers on them.',
  'Train the colony to make workers faster and soldiers tougher.',
  'Raiders come out of the trees from every side.',
];
const Loading = {
  shown: true, p: 0,
  set(p, tip) {
    this.p = Math.max(this.p, p);
    $('ld-fill').style.width = `calc(${this.p}% - 4px)`;
    document.querySelector('.ld-ant').style.left = `${this.p}%`;
    $('ld-pct').textContent = `${Math.round(this.p)}%`;
    if (tip) $('ld-tip').textContent = tip;
  },
  open() {
    const el = $('loading'); this.p = 0; this.set(0, TIPS[(Math.random() * TIPS.length) | 0]);
    el.classList.remove('hidden', 'out');
    const img = el.querySelector('.ld-img'); img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    this.shown = true;
  },
  close() {
    const el = $('loading'); el.classList.add('out'); this.shown = false;
    setTimeout(() => { if (!this.shown) el.classList.add('hidden'); }, 720);
  },
  // show the kingdom while the base loads, then reveal the game
  run(work, ms = 1900) {
    this.open(); Home.hide();
    const t0 = performance.now(); let did = false;
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      this.set(k * 100);
      if (!did && k > 0.55) { did = true; try { work(); } catch (e) { console.error(e); } }
      if (k < 1) requestAnimationFrame(tick); else setTimeout(() => this.close(), 150);
    };
    requestAnimationFrame(tick);
  },
};

/* ------------------------------------------------------------------ */
/* 24. Daily Royal Gifts: 7-day streak calendar                          */
/* ------------------------------------------------------------------ */
const DAILY_KEY = 'roothold_daily_v1';
const Daily = {
  GIFTS: [
    { coins: 150, name: 'Seed Pouch' }, { coins: 250, name: 'Honeydew Jar' }, { coins: 400, name: 'Amber Chip' },
    { coins: 600, name: 'Nectar Barrel' }, { coins: 850, name: 'Royal Jelly' }, { coins: 1150, name: 'Golden Acorn' },
    { coins: 2000, name: 'Queen\'s Chest', big: true },
  ],
  today() { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); },
  read() { try { return JSON.parse(localStorage.getItem(DAILY_KEY)) || { day: -9, streak: 0 }; } catch (e) { return { day: -9, streak: 0 }; } },
  write(d) { try { localStorage.setItem(DAILY_KEY, JSON.stringify(d)); } catch (e) { /* storage off */ } },
  state() {
    const d = this.read(), t = this.today();
    let streak = d.streak;
    if (t - d.day > 1) streak = 0;               // missed a day: streak restarts
    return { ready: d.day !== t, idx: streak % 7, streak, claimedToday: d.day === t, lastIdx: (d.streak - 1 + 7) % 7 };
  },
  mul() { return 1 + (Game.nest.level - 1) * 0.08 + Game.royal * 0.05; },
  amount(i) { return Math.round(this.GIFTS[i].coins * this.mul() / 10) * 10; },
  refreshBadge() { const st = this.state(); $('btn-daily').classList.toggle('ready', st.ready); },
  open() {
    const st = this.state();
    const grid = $('daily-grid'); grid.innerHTML = '';
    this.GIFTS.forEach((g, i) => {
      const done = st.ready ? i < st.idx : i <= st.lastIdx && st.claimedToday && i <= ((st.streak - 1) % 7);
      const cur = st.ready && i === st.idx;
      const el = document.createElement('div');
      el.className = `day${done ? ' done' : ''}${cur ? ' cur' : ''}${g.big ? ' big' : ''}`;
      el.innerHTML = `<div class="day-n">Day ${i + 1}</div><div class="day-ico ${g.big ? 'chest' : 'coins'}"></div><div class="day-amt">${fmt(this.amount(i))}</div><div class="day-name">${g.name}</div>${done ? '<div class="day-tick">✓</div>' : ''}`;
      grid.appendChild(el);
    });
    const btn = $('daily-claim');
    btn.disabled = !st.ready;
    btn.textContent = st.ready ? `Claim ${fmt(this.amount(st.idx))} coins` : 'Come back tomorrow';
    $('daily-streak').textContent = st.ready ? (st.idx === 0 && st.streak === 0 ? 'Log in every day. Day 7 holds the Queen\'s Chest.' : `Streak: ${st.streak} day${st.streak === 1 ? '' : 's'}. Keep it going.`) : `Streak: ${this.read().streak} days. Next gift unlocks at midnight.`;
    $('daily').classList.remove('hidden'); Audio.sfx('click');
  },
  claim() {
    const st = this.state(); if (!st.ready) return;
    const amt = this.amount(st.idx);
    this.write({ day: this.today(), streak: st.streak + 1 });
    gainCoins(amt, NEST.x, NEST.y, 140);
    Audio.sfx('win'); Audio.sfx('collect');
    const tile = $('daily-grid').children[st.idx]; if (tile) { tile.classList.add('claim'); }
    burst(NEST.x, NEST.y, 120, 40, ['#ffd36a', '#fff1b8', '#ffb340'], 260, 1.0, { glow: true, size: [2, 4], grav: 320 });
    saveGame(); afterPowerChange && afterPowerChange();
    setTimeout(() => { $('daily').classList.add('hidden'); UI.toast(`${this.GIFTS[st.idx].name}: +${fmt(amt)} coins`); this.refreshBadge(); }, 900);
  },
  // shown automatically a moment after entering the base
  maybeAuto() { setTimeout(() => { if (Game.mode === 'build' && this.state().ready && !UI.anyModal()) this.open(); }, 2600); },
};

/* ------------------------------------------------------------------ */
/* 15. UI                                                               */
/* ------------------------------------------------------------------ */
const Quality = { level: 2, slow: 0 };
const coinSpan = '<span class="coin-ico"></span>';
const UI = {
  shopTab: 'defense', panelFor: null, toastT: null, bannerT: null, confirmCb: null, settingsFrom: 'menu',
  init() {
    $('btn-shop').onclick = () => { Audio.init(); Audio.sfx('click'); this.openShop(); };
    $('shop-close').onclick = () => this.closeShop();
    const unlock = () => { Audio.init(); if (Audio.ctx && Audio.ctx.state === 'running') { document.removeEventListener('pointerdown', unlock); document.removeEventListener('keydown', unlock); } };
    document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock);
    $('shop').addEventListener('pointerdown', (e) => { if (e.target.id === 'shop') this.closeShop(); });
    $('btn-speed').onclick = () => toggleSpeed();
    $('btn-settings').onclick = () => { Audio.init(); this.openPause(); };
    $('nest-box').onclick = () => selectNest();
    $('btn-nest').onclick = () => { if (Game.mode !== 'build') return; if (Game.selected === Game.nest) upgradeNest(); else selectNest(); };
    $('btn-battle').onclick = () => { Audio.init(); startBattle(); };
    $('btn-pulse').onclick = () => triggerPulse();
    $('chip-cancel').onclick = () => cancelPlacing();
    $('p-close').onclick = () => this.closePanel();
    $('btn-colony').onclick = () => { Audio.init(); Audio.sfx('click'); this.openColony(); };
    $('btn-daily').onclick = () => { Audio.init(); Daily.open(); };
    $('daily-claim').onclick = () => Daily.claim();
    $('daily-close').onclick = () => $('daily').classList.add('hidden');
    $('daily').addEventListener('pointerdown', (e) => { if (e.target.id === 'daily') $('daily').classList.add('hidden'); });
    $('colony-close').onclick = () => $('colony').classList.add('hidden');
    $('colony').addEventListener('pointerdown', (e) => { if (e.target.id === 'colony') $('colony').classList.add('hidden'); });
    $('advisor').onclick = () => Advisor.hide();
    $('btn-signin').onclick = () => Leaderboard.signIn();
    const tips = $('set-tips'); tips.onchange = () => { Settings.tips = tips.checked; saveSettings(); if (!tips.checked) Advisor.clear(); };
    // themed scrollbar that fades in only while scrolling
    const grid = $('shop-grid'); let scrT = null;
    const edges = () => { grid.parentElement.classList.toggle('fade-top', grid.scrollTop > 4); grid.parentElement.classList.toggle('fade-bot', grid.scrollTop + grid.clientHeight < grid.scrollHeight - 4); };
    grid.addEventListener('scroll', () => { grid.classList.add('scrolling'); clearTimeout(scrT); scrT = setTimeout(() => grid.classList.remove('scrolling'), 900); edges(); }, { passive: true });
    this.shopEdges = edges;
    // menu
    $('btn-new').onclick = () => { Audio.init(); Audio.sfx('click'); if (readSave()) this.confirm('Start a new kingdom?', 'Your saved base will be replaced.', () => Loading.run(newGame)); else Loading.run(newGame); };
    $('btn-continue').onclick = () => { Audio.init(); Audio.sfx('click'); Loading.run(continueGame); };
    $('btn-menu-settings').onclick = () => this.openSettings('menu');
    $('btn-menu-controls').onclick = () => this.openControls('menu');
    $('btn-quit').onclick = () => quitGame();
    $('btn-back-menu').onclick = () => { $('goodbye').classList.add('hidden'); showMenu(); };
    if (IS_CRAZY) $('btn-quit').classList.add('hidden');
    // settings
    const mus = $('set-music'), sfx = $('set-sfx'), num = $('set-numbers');
    mus.oninput = () => { Settings.music = mus.value / 100; Audio.applyMute(); saveSettings(); };
    sfx.oninput = () => { Settings.sfx = sfx.value / 100; Audio.applyMute(); saveSettings(); };
    sfx.onchange = () => Audio.sfx('coin');
    num.onchange = () => { Settings.numbers = num.checked; saveSettings(); };
    $('set-quality').querySelectorAll('button').forEach((b) => { b.onclick = () => { Settings.quality = b.dataset.q; saveSettings(); applyQualitySetting(); this.syncSettings(); }; });
    $('set-done').onclick = () => { $('settings').classList.add('hidden'); if (this.settingsFrom === 'pause') $('pause').classList.remove('hidden'); };
    $('set-mainmenu').onclick = () => { $('settings').classList.add('hidden'); toMainMenu(); };
    $('controls-done').onclick = () => { $('controls').classList.add('hidden'); if (this.settingsFrom === 'pause') $('pause').classList.remove('hidden'); };
    // pause
    $('btn-resume').onclick = () => this.closePause();
    $('btn-pause-settings').onclick = () => { $('pause').classList.add('hidden'); this.openSettings('pause'); };
    $('btn-pause-controls').onclick = () => { $('pause').classList.add('hidden'); this.openControls('pause'); };
    $('btn-pause-menu').onclick = () => { $('pause').classList.add('hidden'); toMainMenu(); };
    // result + confirm
    $('btn-continue-build').onclick = () => { $('result').classList.add('hidden'); restoreBase(); Audio.sfx('click'); };
    $('confirm-yes').onclick = () => { $('confirm').classList.add('hidden'); const cb = this.confirmCb; this.confirmCb = null; if (cb) cb(); };
    $('confirm-no').onclick = () => { $('confirm').classList.add('hidden'); this.confirmCb = null; };
    // tabs
    $('shop-tabs').innerHTML = SHOP_TABS.map((t) => `<button data-tab="${t.key}">${t.label}</button>`).join('');
    $('shop-tabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { this.shopTab = b.dataset.tab; Audio.sfx('click'); this.renderShop(); }; });
  },
  syncSettings() {
    $('set-music').value = Math.round(Settings.music * 100); $('set-sfx').value = Math.round(Settings.sfx * 100); $('set-numbers').checked = !!Settings.numbers; $('set-tips').checked = Settings.tips !== false;
    $('set-quality').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.q === Settings.quality));
  },
  openSettings(from) { this.settingsFrom = from; this.syncSettings(); $('set-mainmenu').classList.toggle('hidden', from === 'menu'); $('settings').classList.remove('hidden'); Audio.sfx('click'); },
  openControls(from) { this.settingsFrom = from; $('controls').classList.remove('hidden'); Audio.sfx('click'); },
  openPause() {
    if (Game.mode === 'menu') return;
    Game.paused = true; Platform.gameplayStop();
    this.closeShop(); $('pause').classList.remove('hidden');
  },
  closePause() { $('pause').classList.add('hidden'); $('settings').classList.add('hidden'); $('controls').classList.add('hidden'); Game.paused = false; Platform.gameplayStart(); },
  anyModal() { return ['daily', 'shop', 'colony', 'pause', 'settings', 'controls', 'result', 'confirm', 'menu', 'goodbye'].some((id) => !$(id).classList.contains('hidden')); },
  confirm(title, text, cb) { $('confirm-title').textContent = title; $('confirm-text').textContent = text; this.confirmCb = cb; $('confirm').classList.remove('hidden'); },
  refreshCoins(bump) {
    const el = $('r-coins'); el.textContent = fmt(Game.coins);
    if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    if (!$('shop').classList.contains('hidden')) { $('shop-coins').textContent = fmt(Game.coins); this.renderShop(); }
    this.refreshNestBtn();
  },
  flashShort() { const el = $('r-coins'); el.classList.remove('short'); void el.offsetWidth; el.classList.add('short'); },
  refreshNestBtn() {
    const N = Game.nest, max = N.level >= MAX_NEST;
    $('nest-btn-lvl').textContent = `Nest Lv ${N.level}`;
    if (max) $('nest-btn-lvl').textContent = `Royal Rank ${Game.royal}`;
    const c = nestUpCost(), el = $('nest-btn-cost');
    el.innerHTML = `${coinSpan.replace('coin-ico', 'coin-ico sm')}${fmt(c)}`;
    el.classList.toggle('poor', Game.coins < c);
    const ready = Game.coins >= c && Game.mode === 'build';
    if (ready && !$('btn-nest').classList.contains('ready') && Game.mode === 'build' && Advisor.tut > 4) Advisor.say('nestReady');
    $('btn-nest').classList.toggle('ready', ready);
    $('btn-nest').classList.toggle('battle', Game.mode !== 'build');
    const ico = thumbOf('nest', N.level); if ($('nest-ico').src !== ico) $('nest-ico').src = ico;
  },
  refreshHeart() {
    const N = Game.nest;
    $('nest-lvl').textContent = Game.royal ? `Nest · Lv ${N.level} · R${Game.royal}` : `Nest · Lv ${N.level}`;
    $('heart-num').textContent = fmt(Math.ceil(N.hp));
    const f = N.hp / N.maxHp; $('heart-fill').style.width = `${clamp(f, 0, 1) * 100}%`; $('heart-fill').classList.toggle('low', f < 0.35);
  },
  refreshAll() {
    const build = Game.mode === 'build', battle = Game.mode === 'battle';
    this.refreshCoins(false); this.refreshHeart(); this.refreshPower();
    $('btn-colony').classList.toggle('hidden', !build);
    $('btn-daily').classList.toggle('hidden', !build); if (build) Daily.refreshBadge();
    $('wave-num').textContent = Game.battle;
    $('btn-battle').classList.toggle('hidden', !build);
    $('btn-battle').classList.add('ready');
    const boss = Game.battle % 10 === 0;
    $('battle-btn-sub').textContent = boss ? `Battle ${Game.battle} · Boss` : `Battle ${Game.battle}`;
    $('btn-pulse').classList.toggle('hidden', !battle);
    $('battle-info').classList.toggle('hidden', !battle);
    $('btn-shop').classList.toggle('hidden', !build);
    $('mode-tag').classList.toggle('hidden', !build || !!Game.placing);
    this.refreshChip();
    this.refreshRaiders();
  },
  refreshPower() { Game.power = kingdomPower(); $('power-num').textContent = fmt(Game.power); },
  refreshMenuUser() {
    const u = Leaderboard.user, el = $('menu-user'), btn = $('btn-signin');
    const best = Game.stats.bestPower || (readSave() && readSave().stats && readSave().stats.bestPower) || 0;
    $('menu-power').textContent = best ? `Best Kingdom Power: ${fmt(best)}` : '';
    if (!IS_CRAZY || !Leaderboard.available()) { el.textContent = ''; btn.classList.add('hidden'); return; }
    el.textContent = u ? `Playing as ${u.username}` : 'Sign in to CrazyGames to join the leaderboard';
    btn.classList.toggle('hidden', !!u);
  },
  /* ---------- colony ---------- */
  openColony() {
    if (Game.mode !== 'build') return;
    cancelPlacing(); this.closePanel(); this.closeShop();
    this.renderColony();
    $('colony').classList.remove('hidden');
  },
  renderColony() {
    $('colony-coins').textContent = fmt(Game.coins);
    const A = Game.ants, L = Game.nest.level;
    const stats = {
      worker: (l) => [['Workers', workerCount()], ['Work speed', `${Math.round(AntCfg.workSpeed(l) * 100)}%`], ['Coin bonus', `+${Math.round(AntCfg.prodBonus(l) * 100)}%`]],
      soldier: (l) => l ? [['Nest guards', AntCfg.soldierCount(l)], ['Health', fmt(AntCfg.soldierHp(l))], ['Bite', fmt(AntCfg.soldierDmg(l))]] : [['Nest guards', 0], ['Barracks bonus', '+0%']],
      leader: (l) => l ? [['Health', fmt(AntCfg.leaderHp(l))], ['Slam damage', fmt(AntCfg.leaderDmg(l))], ['Comeback', '12s']] : [['Health', fmt(AntCfg.leaderHp(1))], ['Slam damage', fmt(AntCfg.leaderDmg(1))]],
      queen: (l) => l ? [['Royal acid', fmt(AntCfg.queenDmg(l))], ['Defense aura', `+${Math.round(AntCfg.queenAura(l) * 100)}%`], ['Royal Rank', Game.royal]] : [['Royal acid', fmt(AntCfg.queenDmg(1))], ['Defense aura', '+1%']],
    };
    $('colony-grid').innerHTML = Object.keys(ANTS).map((k) => {
      const d = ANTS[k], lv = A[k], max = antMaxLevel(k), locked = L < d.unlock;
      const c = antUpCost(k), capped = !locked && lv >= max;
      let btn;
      if (locked) btn = `<button class="btn-primary" disabled>Unlocks at Nest Lv ${d.unlock}</button>`;
      else if (lv >= d.max) btn = '<button class="btn-primary" disabled>Max level</button>';
      else if (capped) { let n = L + 1; while (n < 400 && antMaxLevel(k, n) <= lv) n++; btn = `<button class="btn-primary" disabled>Needs Nest Lv ${n}</button>`; }
      else btn = `<button class="btn-primary" data-ant="${k}">${lv ? 'Train' : 'Recruit'} <span class="pc">${coinSpan}<span class="${Game.coins < c ? 'cost-x' : ''}">${fmt(c)}</span></span></button>`;
      return `<div class="ant-card ${locked ? 'locked' : ''}">
        <div class="ant-portrait"><img src="assets/${d.img}.webp" alt=""><span class="ant-lv">${locked ? 'Locked' : lv ? `Lv ${lv}` : 'Not recruited'}</span></div>
        <div class="ant-body"><div class="ant-name">${d.name}</div><div class="ant-desc">${d.desc}</div>
        <div class="ant-stats">${stats[k](Math.max(lv, 0)).map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>${btn}</div>
      </div>`;
    }).join('');
    $('colony-grid').querySelectorAll('[data-ant]').forEach((el) => { el.onclick = () => upgradeAnt(el.dataset.ant); });
  },
  refreshRaiders() { $('raiders-left').textContent = Game.enemies.length + Game.spawnQueue.length; },
  refreshChip() {
    const P = Game.placing, chip = $('place-chip');
    if (!P) { chip.classList.add('hidden'); $('mode-tag').classList.toggle('hidden', Game.mode !== 'build'); return; }
    chip.classList.remove('hidden'); $('mode-tag').classList.add('hidden');
    const type = P.move ? P.move.type : P.type, def = BUILD[type];
    $('chip-img').src = thumbOf(type, P.move ? P.move.level : 1);
    $('chip-name').textContent = P.move ? `Moving ${type === 'wall' ? WALL_TIERS[P.move.level - 1].name : def.name}` : def.name;
    if (P.move) $('chip-sub').textContent = 'Tap a free spot';
    else if (type === 'wall') $('chip-sub').textContent = `Drag to paint · ${countOf('wall')}/${limitOf('wall', Game.nest.level)} · ${fmt(def.cost)} each`;
    else $('chip-sub').textContent = `Tap the ground · ${fmt(def.cost)} coins`;
    $('chip-cancel').textContent = type === 'wall' && !P.move ? 'Done' : 'Cancel';
  },
  toast(msg, bad = false) {
    const t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.remove('show'), 1800);
  },
  banner(title, sub = '') {
    const b = $('banner'); b.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`; b.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), 2300);
  },
  /* ---------- selection panel ---------- */
  statRows(rows) { return rows.map(([k, v, up]) => `<span class="k">${k}</span><span class="v">${v}${up !== undefined && up !== null ? ` <span class="up">→ ${up}</span>` : ''}</span>`).join(''); },
  openPanel(b) {
    this.panelFor = b; Game.selected = b;
    const def = BUILD[b.type], L = b.level, wall = b.type === 'wall';
    const canUp = upgradeCost(b) !== null && L < maxLevelOf(b.type);
    const nl = L + 1;
    $('p-img').src = thumbOf(b.type, L);
    $('p-name').textContent = wall ? WALL_TIERS[L - 1].name : def.name;
    $('p-level').textContent = wall ? `Tier ${L} of 12` : `Level ${L} of 10${b.state === 'build' ? ' · being built' : b.state === 'upgrade' ? ' · upgrading' : ''}`;
    $('p-desc').textContent = def.desc;
    const rows = [];
    if (wall) rows.push(['Health', fmt(WallCfg.hp(L)), canUp ? fmt(WallCfg.hp(nl)) : null]);
    else if (def.kind !== 'trap') rows.push(['Health', fmt(def.hp * lvMul.hp(L)), canUp ? fmt(def.hp * lvMul.hp(nl)) : null]);
    if (def.kind === 'def') {
      const dps = def.dmg * lvMul.dmg(L) / def.rate, dps2 = def.dmg * lvMul.dmg(nl) / def.rate;
      rows.push(['Damage', fmt(def.dmg * lvMul.dmg(L)), canUp ? fmt(def.dmg * lvMul.dmg(nl)) : null]);
      rows.push(['Per second', fmt(dps), canUp ? fmt(dps2) : null]);
      rows.push(['Range', Math.round(def.range + lvMul.rangeAdd(L)), canUp ? Math.round(def.range + lvMul.rangeAdd(nl)) : null]);
      rows.push(['Targets', def.air ? 'Ground and air' : 'Ground only']);
    } else if (def.kind === 'troop') {
      rows.push(['Soldiers', def.count + Math.floor((L - 1) / 3), canUp ? def.count + Math.floor((nl - 1) / 3) : null]);
      rows.push(['Bite', fmt(def.soldierDmg * lvMul.dmg(L)), canUp ? fmt(def.soldierDmg * lvMul.dmg(nl)) : null]);
    } else if (def.kind === 'eco') {
      const bo = 1 + AntCfg.prodBonus(Game.ants.worker);
      rows.push(['Coins / min', fmt(ProdCfg.rate(def, L) * bo * 60), canUp ? fmt(ProdCfg.rate(def, nl) * bo * 60) : null]);
      rows.push(['Storage', fmt(ProdCfg.cap(def, L)), canUp ? fmt(ProdCfg.cap(def, nl)) : null]);
      rows.push(['Stored', fmt(b.stored)]);
    } else if (b.type === 'granary') {
      rows.push(['Battle reward', `+${Math.round(BuffCfg.granary(L) * 100)}%`, canUp ? `+${Math.round(BuffCfg.granary(nl) * 100)}%` : null]);
    } else if (b.type === 'dew') {
      rows.push(['Healing / s', fmt(BuffCfg.dew(L)), canUp ? fmt(BuffCfg.dew(nl)) : null]);
    } else if (b.type === 'brood') {
      rows.push(['Soldier power', `+${Math.round(BuffCfg.brood(L) * 100)}%`, canUp ? `+${Math.round(BuffCfg.brood(nl) * 100)}%` : null]);
      rows.push(['Swarm recharge', `-${Math.round(12 * L)}%`, canUp ? `-${Math.round(12 * nl)}%` : null]);
    } else if (b.type === 'jelly') {
      rows.push(['Damage and coins', `+${Math.round(BuffCfg.jelly(L) * 100)}%`, canUp ? `+${Math.round(BuffCfg.jelly(nl) * 100)}%` : null]);
    } else if (b.type === 'spore') {
      rows.push(['Cloud damage / s', fmt(def.dps * lvMul.dmg(L)), canUp ? fmt(def.dps * lvMul.dmg(nl)) : null]); rows.push(['Lasts', `${(def.duration * (1 + 0.12 * (L - 1))).toFixed(1)}s`]);
    } else if (['snap', 'ember', 'web', 'rockfall', 'amberspike'].includes(b.type)) {
      rows.push([b.type === 'snap' ? 'Bite damage' : 'Damage', fmt(def.dmg * lvMul.dmg(L)), canUp ? fmt(def.dmg * lvMul.dmg(nl)) : null]);
      if (b.type === 'ember') rows.push(['Burn / s', fmt(def.burn * lvMul.dmg(L))]);
      if (b.type === 'web') rows.push(['Holds flyers', `${(def.stun * (1 + 0.1 * (L - 1))).toFixed(1)}s`]);
      if (b.type === 'amberspike') rows.push(['Strikes', def.charges]);
      rows.push(['Targets', def.air ? 'Flyers only' : 'Ground only']);
    } else if (b.type === 'thorn') {
      rows.push(['Burst damage', fmt(def.dmg * lvMul.dmg(L)), canUp ? fmt(def.dmg * lvMul.dmg(nl)) : null]);
    } else if (b.type === 'sap') {
      rows.push(['Slow', `${Math.round((1 - def.slow) * 100)}%`]); rows.push(['Lasts', `${Math.round(def.duration + (L - 1) * 1.5)}s`, canUp ? `${Math.round(def.duration + L * 1.5)}s` : null]);
    }
    $('p-stats').innerHTML = this.statRows(rows);
    $('p-unlocks').innerHTML = '';
    const acts = [];
    const busy = b.state !== 'ready', build = Game.mode === 'build';
    if (def.kind === 'eco') acts.push(`<button class="collect-btn" data-a="collect" ${b.stored < 1 ? 'disabled' : ''}>Collect ${fmt(b.stored)} coins</button>`);
    const cost = upgradeCost(b);
    if (cost === null) acts.push('<button class="btn-primary" disabled>Max level</button>');
    else if (L >= maxLevelOf(b.type)) {
      let need = Game.nest.level + 1; while (need <= MAX_NEST && (wall ? NestCfg.wallMaxTier(need) : NestCfg.bldMaxLv(need)) <= L) need++;
      acts.push(`<button class="btn-primary" disabled>Needs Nest Lv ${need}</button>`);
    } else acts.push(`<button class="btn-primary" data-a="up" ${busy || !build ? 'disabled' : ''}>Upgrade <span class="pc">${coinSpan}<span class="${Game.coins < cost ? 'cost-x' : ''}">${fmt(cost)}</span></span></button>`);
    if (wall && cost !== null && L < maxLevelOf('wall')) {
      const n = Game.buildings.filter((w) => w.type === 'wall' && w.level === L).length;
      if (n > 1) acts.push(`<button class="btn-primary" data-a="upall" ${!build ? 'disabled' : ''}>Upgrade all ${n} Tier ${L} walls <span class="pc">${coinSpan}<span class="${Game.coins < cost * n ? 'cost-x' : ''}">${fmt(cost * n)}</span></span></button>`);
    }
    acts.push(`<button class="btn-ghost" data-a="move" ${!build ? 'disabled' : ''}>Move</button>`);
    acts.push(`<button class="btn-ghost" data-a="sell" ${!build ? 'disabled' : ''}>${b.state === 'build' ? 'Cancel' : `Sell ${fmt(Math.floor(totalSpent(b) * 0.5))}`}</button>`);
    $('p-actions').innerHTML = acts.join('');
    $('p-actions').querySelectorAll('button').forEach((el) => { el.onclick = () => panelAction(el.dataset.a); });
    $('panel').classList.remove('hidden');
  },
  openNestPanel() {
    const N = Game.nest, L = N.level, max = L >= MAX_NEST, nl = L + 1;
    this.panelFor = N; Game.selected = N;
    $('p-img').src = thumbOf('nest', L);
    $('p-name').textContent = "Queen's Nest";
    $('p-level').textContent = max ? `Level ${MAX_NEST} · Royal Rank ${Game.royal}` : `Level ${L} of ${MAX_NEST}`;
    $('p-desc').textContent = 'The heart of your kingdom. Spend coins to grow it. Every level adds health and guard power, and unlocks new items, more land and higher upgrade caps.';
    const up = (f, fm = (v) => v) => (max ? null : f(nl) !== f(L) ? fm(f(nl)) : null);
    const land = (l) => NestCfg.buildHalf(l) * 2;
    $('p-stats').innerHTML = this.statRows([
      ['Health', fmt(N.maxHp), up(NestCfg.hp, fmt)],
      ['Kingdom Power', fmt(kingdomPower())],
      ['Guard damage', fmt(nestGuardDmg()), up(NestCfg.guard, fmt)],
      ['Workers', workerCount(), up(NestCfg.workers)],
      ['Land', `${land(L)}×${land(L)}`, up(land, (v) => `${v}×${v}`)],
      ['Building cap', `Lv ${NestCfg.bldMaxLv(L)}`, up(NestCfg.bldMaxLv, (v) => `Lv ${v}`)],
      ['Best wall', WALL_TIERS[NestCfg.wallMaxTier(L) - 1].name.replace(' Wall', '').replace(' Fence', ''), up(NestCfg.wallMaxTier, (v) => WALL_TIERS[v - 1].name.replace(' Wall', ''))],
      ['Wall limit', NestCfg.wallLimit(L), up(NestCfg.wallLimit)],
    ]);
    // upcoming unlocks
    const items = [];
    for (let l = L + 1; l <= MAX_NEST && items.length < 5; l++) {
      for (const k of SHOP_ORDER) { if (k === 'wall') continue; const a = limitOf(k, l - 1), b = limitOf(k, l); if (a === 0 && b > 0) items.push([l, `${BUILD[k].name}`]); }
      if (NestCfg.wallMaxTier(l) > NestCfg.wallMaxTier(l - 1)) items.push([l, WALL_TIERS[NestCfg.wallMaxTier(l) - 1].name]);
      if (NestCfg.tier(l) > NestCfg.tier(l - 1)) items.push([l, 'New nest look']);
      if (NestCfg.buildHalf(l) > NestCfg.buildHalf(l - 1)) items.push([l, 'More land']);
      for (const k in ANTS) if (ANTS[k].unlock === l && k !== 'worker') items.push([l, ANTS[k].name]);
    }
    const tick = '<svg viewBox="0 0 12 12"><path d="M2 6.5l2.5 2.5L10 3.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    $('p-unlocks').innerHTML = items.length ? `<div class="ul-head">Coming up</div><ul>${items.slice(0, 5).map(([l, t]) => `<li class="${l === nl ? 'new' : ''}">${tick}Lv ${l} · ${t}</li>`).join('')}</ul>` : '';
    if (max) $('p-unlocks').innerHTML = `<div class="ul-head">Royal Ranks</div><ul><li class="new">${tick}Each rank: +${Math.round(RoyalCfg.hp * 100)}% nest health, +${Math.round(RoyalCfg.guard * 100)}% guard, +${(RoyalCfg.dmg * 100).toFixed(1)}% all damage</li><li>${tick}Raises Kingdom Power for the leaderboard</li></ul>`;
    const c = nestUpCost();
    $('p-actions').innerHTML = `<button class="btn-primary" data-a="nestup" ${Game.mode !== 'build' ? 'disabled' : ''}>${max ? `Royal Rank ${Game.royal + 1}` : `Upgrade to Lv ${nl}`} <span class="pc">${coinSpan}<span class="${Game.coins < c ? 'cost-x' : ''}">${fmt(c)}</span></span></button>`;
    $('p-actions').querySelectorAll('button').forEach((el) => { el.onclick = () => panelAction(el.dataset.a); });
    $('panel').classList.remove('hidden');
  },
  closePanel() { $('panel').classList.add('hidden'); this.panelFor = null; Game.selected = null; },
  /* ---------- shop ---------- */
  openShop() {
    if (Game.mode !== 'build') return;
    cancelPlacing(); this.closePanel();
    $('shop-coins').textContent = fmt(Game.coins);
    this.renderShop();
    $('shop').classList.remove('hidden');
  },
  closeShop() { $('shop').classList.add('hidden'); },
  renderShop() {
    const L = Game.nest.level;
    $('shop-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.shopTab));
    const list = SHOP_ORDER.filter((k) => BUILD[k].cat === this.shopTab);
    let html = '';
    for (const k of list) {
      const d = BUILD[k], lim = limitOf(k, L), n = countOf(k), locked = L < d.unlock, full = !locked && n >= lim;
      const poor = Game.coins < d.cost;
      const nextLv = full ? nextLimitLevel(k, L) : 0;
      html += `<button class="item ${locked ? 'locked' : ''} ${full ? 'full' : ''}" data-k="${k}">
        <span class="item-count">${n}/${lim}</span>
        <img src="${thumbOf(k, 1)}" alt="">
        <div class="item-name">${k === 'wall' ? 'Twig Fence' : d.name}</div>
        <div class="item-desc">${full ? (nextLv ? `Limit reached. More at Nest Lv ${nextLv}` : 'Limit reached') : d.desc}</div>
        <div class="item-cost ${poor ? 'poor' : ''}">${coinSpan}${fmt(d.cost)}</div>
        <div class="item-lock">Unlocks at Nest Lv ${d.unlock}</div>
      </button>`;
    }
    if (this.shopTab === 'wall') {
      const cap = NestCfg.wallMaxTier(L);
      WALL_TIERS.forEach((T, i) => {
        const t = i + 1; if (t === 1) return;
        let need = 1; while (need <= MAX_NEST && NestCfg.wallMaxTier(need) < t) need++;
        const have = Game.buildings.filter((b) => b.type === 'wall' && b.level === t).length;
        html += `<div class="item ${t > cap ? 'locked' : ''}" data-tier="${t}">
          <span class="tier-tag">Tier ${t}</span><span class="item-count">${have}</span>
          <img src="${thumbOf('wall', t)}" alt="">
          <div class="item-name">${T.name}</div>
          <div class="item-desc">${fmt(WallCfg.hp(t))} health. Upgrade a Tier ${t - 1} wall to get it.</div>
          <div class="item-cost">${coinSpan}${fmt(WallCfg.upCost(t - 1))} each</div>
          <div class="item-lock">Unlocks at Nest Lv ${need}</div>
        </div>`;
      });
    }
    $('shop-grid').innerHTML = html;
    if (this.shopEdges) requestAnimationFrame(this.shopEdges);
    $('shop-grid').querySelectorAll('button.item').forEach((el) => { el.onclick = () => { const k = el.dataset.k; const c = canBuildType(k); if (!c.ok) { this.toast(c.why, true); Audio.sfx('deny'); return; } if (Game.coins < BUILD[k].cost) { this.toast(`Need ${fmt(BUILD[k].cost)} coins`, true); this.flashShort(); Audio.sfx('deny'); return; } Audio.sfx('click'); this.closeShop(); selectBuildType(k); }; });
    $('shop-grid').querySelectorAll('div.item[data-tier]').forEach((el) => { el.onclick = () => { const t = +el.dataset.tier; if (t > NestCfg.wallMaxTier(L)) { this.toast(`Grow the nest to unlock ${WALL_TIERS[t - 1].name}`, true); return; } const w = Game.buildings.find((b) => b.type === 'wall' && b.level === t - 1); if (!w) { this.toast(`Place or upgrade walls to Tier ${t - 1} first`, true); return; } this.closeShop(); selectStructure(w); }; });
  },
  showResult(won, d) {
    $('res-kicker').textContent = won ? `Battle ${d.w} won` : `Battle ${d.w} lost`;
    $('res-title').textContent = won ? (d.intact > 0.95 ? 'Flawless Defense' : 'Victory') : 'The Nest Fell';
    $('res-text').textContent = won ? `Your kingdom held. Spend your coins in the shop or grow the nest, then start Battle ${Game.battle}.` : `Raiders broke the nest. Your base is rebuilt for free. Strengthen it and try again. The raiders will be ${Math.round(Math.min(0.5, 0.08 * (Game.retry || 0)) * 100)}% weaker next time.`;
    $('res-stats').innerHTML = `<div><b>+${fmt(d.reward + d.battleCoins)}</b><span>Coins</span></div><div><b>${d.kills}</b><span>Raiders beaten</span></div><div><b>${Math.round(d.intact * 100)}%</b><span>Base intact</span></div>`;
    $('btn-continue-build').textContent = won ? 'Back to Base' : 'Rebuild and Retry';
    $('result').classList.remove('hidden');
  },
};

/* ---------- actions ---------- */
function panelAction(a) {
  const b = UI.panelFor;
  Audio.init();
  if (a === 'nestup') { upgradeNest(); return; }
  if (!b) return;
  if (a === 'up') upgradeBuilding(b);
  else if (a === 'upall') upgradeAllWalls(b.level);
  else if (a === 'move') startMove(b);
  else if (a === 'sell') { if (b.type === 'wall' || b.state === 'build') sellBuilding(b); else UI.confirm(`Sell ${BUILD[b.type].name}?`, `You get back ${fmt(Math.floor(totalSpent(b) * 0.5))} coins.`, () => sellBuilding(b)); }
  else if (a === 'collect') { collectFarm(b); UI.openPanel(b); }
}
function selectNest() { if (Game.mode === 'menu') return; cancelPlacing(); Audio.sfx('click'); UI.openNestPanel(); }
function selectStructure(b) { cancelPlacing(); Audio.sfx('click'); UI.openPanel(b); }
function selectBuildType(type) {
  if (Game.mode !== 'build') return;
  UI.closePanel();
  Game.placing = { type, move: null };
  Game.ghost.visible = false;
  UI.refreshChip();
}
function startMove(b) {
  if (Game.mode !== 'build') return;
  UI.closePanel();
  Game.placing = { type: b.type, move: b };
  Game.ghost.visible = false;
  UI.refreshChip();
}
function cancelPlacing() { if (!Game.placing) return; Game.placing = null; clearGhost(); UI.refreshChip(); }
function toggleSpeed() { Game.speed = Game.speed === 1 ? 2 : Game.speed === 2 ? 3 : 1; $('btn-speed').textContent = `${Game.speed}×`; Audio.sfx('click'); }
function applyQualitySetting() {
  const q = Settings.quality;
  Quality.level = q === 'low' ? 0 : 2; Quality.slow = 0;
  sun.castShadow = Quality.level > 0;
  const ms = Quality.level === 2 ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  resize();
}

/* ------------------------------------------------------------------ */
/* 16. Input                                                            */
/* ------------------------------------------------------------------ */
const raycaster = new T3.Raycaster();
const groundPlane = new T3.Plane(new T3.Vector3(0, 1, 0), 0);
const _ndc = new T3.Vector2(), _hit = new T3.Vector3();
function toWorld(ev) {
  const r = canvas3d.getBoundingClientRect();
  _ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(_ndc, camera);
  raycaster.ray.intersectPlane(groundPlane, _hit);
  return { x: _hit.x + W / 2, y: _hit.z + H / 2, sx: (ev.clientX - r.left) / r.width * VIEW_W, sy: (ev.clientY - r.top) / r.height * VIEW_H };
}
function ghostCell(p, type) {
  const size = BUILD[type].size;
  return { gx: Math.round(p.x / CS - size / 2), gy: Math.round(p.y / CS - size / 2) };
}
function updateGhost(p) {
  const P = Game.placing; if (!P) return;
  const type = P.move ? P.move.type : P.type;
  const { gx, gy } = ghostCell(p, type);
  const g = Game.ghost; g.gx = gx; g.gy = gy; g.visible = true;
  let v = validatePlacement(type, gx, gy, P.move);
  if (v.ok && !P.move) { const c = canBuildType(type); if (!c.ok) v = c; else if (Game.coins < BUILD[type].cost) v = { ok: false, why: `Need ${fmt(BUILD[type].cost)} coins` }; }
  g.ok = v.ok; g.why = v.ok ? '' : v.why;
}
function pickAt(p) {
  // first: exact cell on the ground
  const c = cellOf(p.x, p.y);
  let hit = inGrid(c.gx, c.gy) ? slot[idx(c.gx, c.gy)] : null;
  if (hit) return hit;
  // then: screen-space near tall models
  let best = Infinity;
  for (const b of Game.buildings) {
    if (b.type === 'wall' || BUILD[b.type].kind === 'trap') continue;
    const s1 = toScreen(b.x, b.y, 40);
    const d = Math.hypot(p.sx - s1.sx, p.sy - s1.sy);
    if (d < 34 / Cam.zoom && d < best) { best = d; hit = b; }
  }
  if (hit) return hit;
  const sN = toScreen(NEST.x, NEST.y, MODELS.NEST_HT[nestTier - 1] * 0.5);
  if (Math.hypot(p.sx - sN.sx, p.sy - sN.sy) < 90 / Cam.zoom) return Game.nest;
  return null;
}
function bresenham(a, b, fn) {
  let x0 = a.gx, y0 = a.gy; const x1 = b.gx, y1 = b.gy;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let i = 0; i < 200; i++) {
    fn(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
function paintWall(gx, gy) {
  if (slot[idx(gx, gy)] || !inGrid(gx, gy)) return false;
  if (!validatePlacement('wall', gx, gy).ok) return false;
  if (!canBuildType('wall').ok) { UI.toast(canBuildType('wall').why, true); return false; }
  if (Game.coins < BUILD.wall.cost) { UI.toast(`Need ${BUILD.wall.cost} coins`, true); UI.flashShort(); return false; }
  const b = placeBuilding('wall', gx, gy, { silent: true });
  if (b) UI.refreshChip();
  return !!b;
}
const Ptr = { down: false, id: null, sx: 0, sy: 0, moved: false, panX: 0, panZ: 0, painting: false, lastCell: null, pts: new Map(), pinch: 0, pinchUser: 1 };
function onDown(ev) {
  if (Game.mode === 'menu' || UI.anyModal()) return;
  Audio.init();
  Ptr.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (Ptr.pts.size === 2) { const [a, b] = [...Ptr.pts.values()]; Ptr.pinch = Math.hypot(a.x - b.x, a.y - b.y); Ptr.pinchUser = Cam.user; Ptr.painting = false; Ptr.moved = true; return; }
  if (ev.button === 2) { if (Game.placing) cancelPlacing(); else UI.closePanel(); return; }
  Ptr.down = true; Ptr.id = ev.pointerId; Ptr.sx = ev.clientX; Ptr.sy = ev.clientY; Ptr.moved = false;
  Ptr.panX = Cam.tx; Ptr.panZ = Cam.tz;
  canvas3d.setPointerCapture && canvas3d.setPointerCapture(ev.pointerId);
  const p = toWorld(ev);
  if (Game.placing) {
    updateGhost(p);
    if (Game.placing.type === 'wall' && !Game.placing.move) {
      Ptr.painting = true; const c = ghostCell(p, 'wall'); Ptr.lastCell = c;
      if (paintWall(c.gx, c.gy)) Audio.sfx('wallplace');
    }
  }
}
function onMove(ev) {
  if (Ptr.pts.has(ev.pointerId)) Ptr.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (Ptr.pts.size === 2 && Ptr.pinch) { const [a, b] = [...Ptr.pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); Cam.user = clamp(Ptr.pinchUser * Ptr.pinch / Math.max(20, d), 0.45, 1.6); return; }
  if (Game.mode === 'menu' || UI.anyModal()) return;
  const p = toWorld(ev);
  if (Game.placing && (!Ptr.down || Ptr.painting || ev.pointerType !== 'mouse' || Game.placing.move)) updateGhost(p);
  if (!Ptr.down || ev.pointerId !== Ptr.id) return;
  if (Ptr.painting) {
    const c = ghostCell(p, 'wall');
    if (c.gx !== Ptr.lastCell.gx || c.gy !== Ptr.lastCell.gy) { let any = false; bresenham(Ptr.lastCell, c, (x, y) => { if (paintWall(x, y)) any = true; }); if (any) Audio.sfx('wallplace'); Ptr.lastCell = c; }
    return;
  }
  const dx = ev.clientX - Ptr.sx, dy = ev.clientY - Ptr.sy;
  if (!Ptr.moved && Math.hypot(dx, dy) > 6) Ptr.moved = true;
  if (Ptr.moved && !(Game.placing && ev.pointerType !== 'mouse' && !Game.placing.move && false)) {
    if (Game.placing && ev.pointerType !== 'mouse') return;   // on touch, dragging moves the ghost
    const k = Cam.zoom / SCALE;
    Cam.tx = Ptr.panX - dx * k; Cam.tz = Ptr.panZ - dy * k / Math.sin(PITCH);
    clampPan();
  }
}
function onUp(ev) {
  Ptr.pts.delete(ev.pointerId);
  if (Ptr.pts.size < 2) Ptr.pinch = 0;
  if (!Ptr.down || ev.pointerId !== Ptr.id) return;
  Ptr.down = false;
  const wasPaint = Ptr.painting; Ptr.painting = false;
  if (wasPaint) { queueSave(); return; }
  if (Game.mode === 'menu' || UI.anyModal()) return;
  const p = toWorld(ev);
  const P = Game.placing;
  if (P) {
    if (Ptr.moved && ev.pointerType === 'mouse') return;
    updateGhost(p);
    const g = Game.ghost;
    if (P.move) { if (moveBuilding(P.move, g.gx, g.gy)) { const b = P.move; cancelPlacing(); UI.openPanel(b); } return; }
    const b = placeBuilding(P.type, g.gx, g.gy);
    if (b) { cancelPlacing(); UI.refreshAll(); }
    return;
  }
  if (Ptr.moved) return;
  const hit = pickAt(p);
  if (!hit) { UI.closePanel(); return; }
  if (hit === Game.nest) { selectNest(); return; }
  if (isEco(hit) && Game.mode === 'build' && hit.state === 'ready' && hit.stored >= 1) { collectFarm(hit); UI.openPanel(hit); return; }
  selectStructure(hit);
}
canvas3d.addEventListener('pointerdown', onDown);
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
canvas3d.addEventListener('contextmenu', (e) => e.preventDefault());
canvas3d.addEventListener('pointerleave', () => { if (!Ptr.down) Game.ghost.visible = false; });
canvas3d.addEventListener('wheel', (ev) => { ev.preventDefault(); if (Game.mode === 'menu') return; Cam.user = clamp(Cam.user * (ev.deltaY > 0 ? 1.1 : 1 / 1.1), 0.45, 1.6); }, { passive: false });
window.addEventListener('keydown', (ev) => {
  if (ev.repeat) return;
  const k = ev.key.toLowerCase();
  if (k === 'escape') {
    if (!$('confirm').classList.contains('hidden')) { $('confirm-no').click(); return; }
    if (!$('shop').classList.contains('hidden')) { UI.closeShop(); return; }
    if (!$('colony').classList.contains('hidden')) { $('colony').classList.add('hidden'); return; }
    if (!$('settings').classList.contains('hidden')) { $('set-done').click(); return; }
    if (!$('controls').classList.contains('hidden')) { $('controls-done').click(); return; }
    if (!$('pause').classList.contains('hidden')) { UI.closePause(); return; }
    if (Game.mode === 'menu' || !$('result').classList.contains('hidden')) return;
    if (Game.placing) { cancelPlacing(); return; }
    if (Game.selected) { UI.closePanel(); return; }
    UI.openPause(); return;
  }
  if (Game.mode === 'menu' || UI.anyModal()) { if (k === 'b' && !$('shop').classList.contains('hidden')) UI.closeShop(); if (k === 'c' && !$('colony').classList.contains('hidden')) $('colony').classList.add('hidden'); return; }
  if (k === 'b') UI.openShop();
  else if (k === 'c') UI.openColony();
  else if (k === 'n') selectNest();
  else if (k === ' ' || k === 'enter') { ev.preventDefault(); if (Game.mode === 'build') startBattle(); }
  else if (k === 'q') triggerPulse();
  else if (k === 't') toggleSpeed();
  else if (k === 'p') UI.openPause();
  else if (k === 'u') { if (Game.selected === Game.nest) upgradeNest(); else if (Game.selected) upgradeBuilding(Game.selected); }
  else if (k === 'm') { if (Game.selected && Game.selected !== Game.nest) startMove(Game.selected); }
  else if (k === 'x' || k === 'delete') { if (Game.selected && Game.selected !== Game.nest) panelAction('sell'); }
  else if (k === '=' || k === '+') Cam.user = clamp(Cam.user / 1.15, 0.45, 1.6);
  else if (k === '-') Cam.user = clamp(Cam.user * 1.15, 0.45, 1.6);
});

/* ------------------------------------------------------------------ */
/* 17. Game flow                                                        */
/* ------------------------------------------------------------------ */
function clearWorld() {
  for (const b of Game.buildings) { if (b.obj) scene.remove(b.obj); if (b.rubble) scene.remove(b.rubble); for (const s of b.soldiers) scene.remove(s.obj); }
  for (const e of Game.enemies) scene.remove(e.obj);
  for (const s of Game.shots) scene.remove(s.obj);
  for (const w of Game.workers) scene.remove(w.obj);
  for (const c of Game.corpses) scene.remove(c.obj);
  if (Game.nest) for (const s of Game.nest.soldiers) scene.remove(s.obj);
  for (const u of [Game.hero, Game.queen]) if (u) scene.remove(u.obj);
  Game.hero = null; Game.queen = null;
  Object.assign(Game, { buildings: [], enemies: [], shots: [], floaters: [], workers: [], jobs: [], corpses: [], spawnQueue: [], battleStats: null, placing: null, selected: null, pulseCd: 0, shake: 0, speed: 1 });
  $('btn-speed').textContent = '1×';
  clearGhost();
}
function loadWorld(d) {
  clearWorld();
  Game.coins = d ? d.coins : START_COINS;
  Game.battle = d ? d.battle : 1;
  Game.retry = d ? d.retry || 0 : 0;
  Game.stats = Object.assign({ kills: 0, wins: 0, losses: 0, best: 0, bestPower: 0, seen: {} }, d ? d.stats : {});
  if (!Game.stats.seen) Game.stats.seen = {};
  Game.ants = Object.assign({ worker: 1, soldier: 0, leader: 0, queen: 0 }, d && d.ants ? d.ants : {});
  Game.royal = d ? d.royal || 0 : 0;
  Advisor.seen = d && d.tips ? d.tips : {}; Advisor.tut = d ? (d.tut ?? 99) : -1; Advisor.queue = [];
  Game.nest = makeNest(d ? clamp(d.nest, 1, MAX_NEST) : 1);
  applyNestStats();
  rebuildNest(true); refreshBuildArea(); Jungle.finishClear(true); Jungle.setHalf(NestCfg.buildHalf(Game.nest.level), false);
  rebuildOcc();
  if (d) for (const [type, gx, gy, level, stored] of d.b) {
    if (!BUILD[type]) continue;
    const b = placeBuilding(type, gx, gy, { free: true, silent: true });
    if (!b) continue;
    b.level = clamp(level | 0, 1, type === 'wall' ? 12 : 10); b.stored = stored || 0;
    b.hp = 0; b.maxHp = 1; applyLevelStats(b); b.hp = b.maxHp;
    if (type !== 'wall') setBuildingModel(b);
  }
  Game.wallsDirty = true;
  syncWorkers(); setupMoundAnts(); syncHeroes(); computeBuffs();
  Cam.tx = 0; Cam.tz = 40; Cam.user = 1;
  Game.mode = 'build'; Game.paused = false;
  $('menu').classList.add('hidden');
  ['hud', 'bottombar'].forEach((id) => $(id).classList.remove('hidden'));
  UI.closePanel(); UI.refreshAll();
  Platform.gameplayStart();
  Audio.init();
  afterPowerChange();
  setTimeout(() => Advisor.tick(), 2600);
  Daily.maybeAuto();
}
function newGame() {
  Store.del(SAVE_KEY);
  loadWorld(null);
  saveGame();
  setTimeout(() => UI.banner('Build Mode', 'Open the Shop, place defenses, then press Start Battle'), 300);
  Advisor.tut = -1;
}
function continueGame() {
  const d = readSave(); if (!d) { newGame(); return; }
  loadWorld(d);
  UI.banner(`Nest Level ${Game.nest.level}`, `Next up: Battle ${Game.battle}`);
}
function showMenu() {
  Game.mode = 'menu'; Game.paused = false;
  ['hud', 'bottombar', 'panel', 'mode-tag'].forEach((id) => $(id).classList.add('hidden'));
  ['daily', 'shop', 'colony', 'pause', 'settings', 'controls', 'result', 'confirm'].forEach((id) => $(id).classList.add('hidden'));
  Advisor.clear();
  const d = readSave();
  $('btn-continue').classList.toggle('hidden', !d);
  $('btn-new').textContent = d ? 'New Game' : 'Start';
  $('menu-save').textContent = d ? `Saved kingdom: Nest Lv ${d.nest}${d.royal ? ` · Royal Rank ${d.royal}` : ''} · Battle ${d.battle}` : '';
  Home.show();
  UI.refreshMenuUser();
  Leaderboard.refreshUser().then(() => UI.refreshMenuUser());
  $('menu').classList.remove('hidden');
  Platform.gameplayStop();
}
function toMainMenu() {
  if (Game.mode === 'battle' || Game.mode === 'result') { restoreBase(); }
  saveGame();
  showMenu();
}
function quitGame() {
  saveGame();
  $('menu').classList.add('hidden');
  $('goodbye').classList.remove('hidden');
  try { window.close(); } catch (e) { /* most browsers block this */ }
}

/* ------------------------------------------------------------------ */
/* 18. Main loop                                                        */
/* ------------------------------------------------------------------ */
function render() {
  if (Game.mode === 'menu' && !Loading.shown) return;
  syncVisuals(); renderer.render(scene, camera); drawOverlay();
}
let last = performance.now(), acc = 0, hudT = 0, fpsFrames = 0, fpsT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt * FX.step(dt);
  let steps = 0;
  while (acc >= STEP && steps < 12) {
    const n = Game.paused ? 1 : Game.mode === 'battle' ? Game.speed : 1;
    for (let i = 0; i < n; i++) update(STEP);
    acc -= STEP; steps++;
  }
  if (steps >= 12) acc = 0;
  render();
  hudT += dt;
  if (hudT > 0.12) { hudT = 0; tickHud(); }
  fpsFrames++; fpsT += dt;
  if (fpsT >= 0.5) { adaptQuality(fpsFrames / fpsT); $('debug').textContent = `FPS ${Math.round(fpsFrames / fpsT)} · raiders ${Game.enemies.length} · calls ${renderer.info.render.calls}`; fpsFrames = 0; fpsT = 0; }
  requestAnimationFrame(frame);
}
function adaptQuality(fps) {
  if (Settings.quality !== 'auto' || Game.paused || document.hidden || Game.mode === 'menu') return;
  Quality.slow = fps < 38 ? Quality.slow + 1 : Math.max(0, Quality.slow - 1);
  if (Quality.slow >= 6 && Quality.level > 0) {
    Quality.slow = 0; Quality.level--;
    if (Quality.level === 1) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (Quality.level === 0) sun.castShadow = false;
    resize();
  }
}
let lastHud = '', advT = 0;
function tickHud() {
  if (Game.mode === 'menu') return;
  UI.refreshHeart();
  advT += 0.12; if (advT > 1.5) { advT = 0; Advisor.tick(); }
  if (Game.mode === 'battle') {
    UI.refreshRaiders();
    const pct = Game.pulseCd > 0 ? (1 - Game.pulseCd / Math.max(15, PULSE_CD * (1 - 0.12 * (Game.buffs.pulse || 0)))) * 100 : 100;
    const st = `${Math.round(pct)}`;
    if (st !== lastHud) { lastHud = st; $('pulse-ring').style.setProperty('--p', `${pct}%`); $('btn-pulse').disabled = Game.pulseCd > 0; }
  }
  const s = Game.selected;
  if (s && s !== Game.nest && isEco(s) && !$('panel').classList.contains('hidden')) {
    const btn = $('p-actions').querySelector('[data-a="collect"]');
    if (btn) { btn.textContent = `Collect ${fmt(s.stored)} coins`; btn.disabled = s.stored < 1; }
  }
}

/* ------------------------------------------------------------------ */
/* 19. Test hooks                                                       */
/* ------------------------------------------------------------------ */
window.render_game_to_text = () => JSON.stringify({
  coords: 'ground 1600x1600, origin top-left, x right, y toward camera; cells of 40',
  mode: Game.mode, paused: Game.paused, battle: Game.battle, coins: Math.floor(Game.coins),
  nest: { level: Game.nest.level, royal: Game.royal, hp: Math.ceil(Game.nest.hp), maxHp: Game.nest.maxHp, upCost: nestUpCost(), buildHalf: NestCfg.buildHalf(Game.nest.level), soldiers: Game.nest.soldiers.length },
  ants: Game.ants, power: kingdomPower(), hero: Game.hero ? { hp: Math.ceil(Game.hero.hp), dead: Game.hero.dead } : null, queen: !!Game.queen,
  placing: Game.placing ? (Game.placing.move ? `move:${Game.placing.move.type}` : Game.placing.type) : null,
  ghost: Game.ghost.visible ? { gx: Game.ghost.gx, gy: Game.ghost.gy, ok: Game.ghost.ok, why: Game.ghost.why } : null,
  selected: Game.selected === Game.nest ? 'nest' : Game.selected ? { type: Game.selected.type, level: Game.selected.level } : null,
  workers: Game.workers.map((w) => w.state), jobs: Game.jobs.length,
  counts: Object.fromEntries(SHOP_ORDER.map((k) => [k, countOf(k)]).filter(([, n]) => n)),
  buildings: Game.buildings.filter((b) => b.type !== 'wall').slice(0, 40).map((b) => ({ type: b.type, lvl: b.level, state: b.state, gx: b.gx, gy: b.gy, hp: Math.ceil(b.hp), dead: b.dead || undefined, stored: isEco(b) ? Math.floor(b.stored) : undefined })),
  enemies: Game.enemies.slice(0, 30).map((e) => ({ type: e.type, x: Math.round(e.x), y: Math.round(e.y), hp: Math.ceil(e.hp), elite: e.elite || undefined })),
  advisor: !$('advisor').classList.contains('hidden') ? $('adv-text').textContent : null,
  toSpawn: Game.spawnQueue.length, pulseCd: +Game.pulseCd.toFixed(1), stats: Game.stats,
});
window.advanceTime = (ms, skipRender) => { const steps = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < steps; i++) update(STEP); if (!skipRender) render(); };
window.__roothold = { Game, BUILD, NestCfg, BattleCfg, ENEMY, WALL_TIERS, WallCfg, placeBuilding, startBattle, upgradeNest, upgradeBuilding, upgradeAllWalls, collectFarm, triggerPulse, restoreBase, endBattle, validatePlacement, canBuildType, limitOf, toScreen, newGame, continueGame, finishAllJobs, selectBuildType, UI, Cam, countOf, upgradeCost, maxLevelOf, upgradeAnt, kingdomPower, Advisor, Jungle, MenuScene, ANTS, makeBattle };

/* ------------------------------------------------------------------ */
/* 20. Boot                                                             */
/* ------------------------------------------------------------------ */
function loadImage(src) { return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
function checkRotate() { const portrait = window.innerHeight > window.innerWidth * 1.1 && Math.min(window.innerWidth, window.innerHeight) < 700; $('rotate').classList.toggle('hidden', !portrait); }
(async function boot() {
  loadSettings();
  if (Settings.quality === 'low') Quality.level = 0;
  resize(); checkRotate();
  window.addEventListener('resize', () => { resize(); checkRotate(); });
  UI.init();
  const sdkReady = Platform.init().then(() => Platform.loadingStart());
  buildGround(null);
  buildDecor();
  WallRender.init();
  rebuildNest(true); refreshBuildArea(); setupMoundAnts();
  applyQualitySetting();
  requestAnimationFrame(frame);
  Loading.set(15, 'The colony is waking up...');
  const homeArt = ['bg', 'queen', 'leader', 'soldiers', 'worker', 'beetle', 'mantis', 'spider', 'fog'].map((n) => loadImage(`assets/home/${n}.webp`).then(() => Loading.set(Loading.p + 6)));
  const img = await loadImage('assets/ground.jpg');
  if (img) buildGround(img);
  Loading.set(Loading.p + 8, 'Painting the kingdom...');
  try { renderThumbnails(); } catch (e) { console.warn('thumbs', e); }
  await Promise.all(homeArt);
  const bootT0 = performance.now();
  await new Promise((r) => { const t = () => { const k = Math.min(1, (performance.now() - bootT0) / 1400); Loading.set(Loading.p + (100 - Loading.p) * k * 0.2); if (k < 1) requestAnimationFrame(t); else r(); }; t(); });
  Loading.set(100, 'Welcome, little ruler.');
  await new Promise((r) => setTimeout(r, 500));
  if (location.search.includes('debug')) $('debug').classList.remove('hidden');
  await sdkReady;
  Platform.loadingStop();
  // Browsers only allow sound after the player touches the page. Try first; if the
  // audio is still locked, wait for one tap on the kingdom image, then open the home
  // screen so its music plays from the very first second.
  Audio.init();
  if (!Audio.ctx || Audio.ctx.state !== 'running') {
    $('loading').classList.add('gate');
    await new Promise((res) => {
      const go = () => { document.removeEventListener('pointerdown', go); document.removeEventListener('keydown', go); Audio.init(); goFull(); res(); };
      document.addEventListener('pointerdown', go); document.addEventListener('keydown', go);
    });
    $('loading').classList.remove('gate');
    Audio.sfx('click');
  }
  showMenu();
  Loading.close();
})();
// phones/tablets outside CrazyGames: go full screen and lock to landscape
function goFull() {
  if (IS_CRAZY || !matchMedia('(pointer: coarse)').matches) return;
  const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!rq || document.fullscreenElement) return;
  try { const p = rq.call(el); if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && Game.mode !== 'menu') { saveGame(); if (Game.mode === 'battle' && !Game.paused) UI.openPause(); } });
window.addEventListener('beforeunload', () => { if (Game.mode !== 'menu') saveGame(); });
setInterval(() => { if (Game.mode === 'build') saveGame(); }, 15000);

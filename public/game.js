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
const SAVE_KEY = 'roothold_v5_save', OLD_SAVE_KEY = 'roothold_v4_save', LEGACY_SAVE_KEY = 'roothold_v3_save';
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
    count: 3, soldierHp: 170, soldierDmg: 17, reach: 190, respawn: 5,
    desc: 'Fire ant soldiers rush out to bite nearby ground raiders. Grows stronger as your Nest levels up.' },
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
  lighttower: { name: 'Glowfly Beacon', short: 'Beacon', cat: 'resource', kind: 'light', size: 1, unlock: 5, base: 2, step: 10, max: 10, cost: 280, hp: 580,
    radius: 175, aura: 0.12, desc: 'Enchanted crystal lantern tower. Lights up at Night to illuminate raiders and empower nearby defenses.' },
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
  'farm', 'lighttower', 'fungus', 'granary', 'dew', 'nectar', 'brood', 'amber', 'jelly'];
const lvMul = {
  dmg: (l) => 1.21 ** (l - 1),
  hp: (l) => 1.28 ** (l - 1),
  rangeAdd: (l) => (l - 1) * 4,
  upCost: (def, l) => Math.round(def.cost * 1.7 * 1.56 ** l / 10) * 10,      // cost to go l -> l+1
};
// Lv 1-10 coin income remains classic; after Lv 10 it gently tapers so reaching Lv 100 feels earned
function lateEcoMul() {
  const L = typeof Game !== 'undefined' && Game.nest ? Game.nest.level : 1;
  return L <= 10 ? 1 : Math.max(0.60, 1 - (L - 10) * 0.0044);
}
// coin producers: rate per second and storage
const ProdCfg = { rate: (def, l) => def.rate * 1.3 ** (l - 1) * lateEcoMul(), cap: (def, l) => Math.round(def.capBase * 1.45 ** (l - 1)) };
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

/* ---- Visual & Tactical Upgrade Milestones (Lv 1..10 & Wall Tiers) ---- */
const MATERIAL_OF = {
  spitter: 'organic', catapult: 'wood', resin: 'resin', stinger: 'amber', barracks: 'stone',
  mortar: 'stone', lantern: 'amber', lens: 'crystal',
  thorn: 'wood', spore: 'organic', sap: 'resin', snap: 'organic', ember: 'stone',
  web: 'organic', rockfall: 'stone', amberspike: 'amber',
  farm: 'organic', lighttower: 'crystal', fungus: 'organic', granary: 'wood',
  dew: 'crystal', nectar: 'amber', brood: 'organic', amber: 'amber', jelly: 'amber',
};
const WALL_MAT_OF = ['wood', 'wood', 'stone', 'stone', 'stone', 'resin', 'stone', 'amber', 'metal', 'crystal', 'metal', 'amber'];
const DESTROY_PROFILE = {
  wood:    { colors: ['#7d552c', '#54351a', '#a97b48', '#446b24'], glow: false, sfx: 'break_wood',    rubbleCol: 0x5c3e20 },
  stone:   { colors: ['#8d8a84', '#66635e', '#b5b1a8', '#484540'], glow: false, sfx: 'break_stone',   rubbleCol: 0x6c6862 },
  crystal: { colors: ['#9fe2ff', '#d6f4ff', '#4ea8d8', '#ffffff'], glow: true,  sfx: 'break_crystal', rubbleCol: 0x5a98b8 },
  amber:   { colors: ['#f4b43e', '#ffd978', '#b86812', '#fff0b8'], glow: true,  sfx: 'break_amber',   rubbleCol: 0x9c6218 },
  resin:   { colors: ['#e0901c', '#f4b43e', '#7d440c', '#ffd27a'], glow: true,  sfx: 'break_resin',   rubbleCol: 0x7a4610 },
  metal:   { colors: ['#4a566b', '#7b8aa2', '#262d3a', '#d8e4f4'], glow: false, sfx: 'break_metal',   rubbleCol: 0x3b4456 },
  organic: { colors: ['#5f8c36', '#7b5832', '#b9d86a', '#4a3520'], glow: false, sfx: 'break_organic', rubbleCol: 0x4b5828 },
};
const BLD_PERKS = {
  spitter:    [[3, 'Reinforced gland & bark collar'], [5, 'Twin Venom Split: bonus acid bolt hits nearby raiders'], [10, 'Royal Corrode: armor-piercing acid shots']],
  catapult:   [[3, 'Tri-beam timber frame'], [5, 'Concussion Rocks: impacts stun ground raiders 0.4s'], [10, 'Cluster Shrapnel: bursts secondary pebbles']],
  resin:      [[3, 'Pressurized dual-pipe reservoir'], [5, 'Goo Surge: wider splash radius & stronger slow'], [10, 'Boiling Sap: resin burns raiders over time']],
  stinger:    [[3, 'Tri-fin dorsal turret'], [5, 'Piercing Needles: skewers 1 extra raider'], [10, 'Heartseeker: +35% crit damage vs flyers & bosses']],
  barracks:   [[3, 'Fortified stone garrison'], [5, 'Vanguard Ants: +18% HP & cleave strikes'], [10, 'Ignis Elite: soldier bites ignite raiders']],
  mortar:     [[3, 'Iron-hooped crater breech'], [5, 'Shockwave Shell: +18 splash radius'], [10, 'Solar Seed: blasts ignite scorched earth']],
  lantern:    [[3, 'Triple-rune crystal cage'], [5, 'Arc Cascade: +1 lightning chain target'], [10, 'Tempest Conduit: primary arc stuns briefly']],
  lens:       [[3, 'Dual reflector facets'], [5, 'Rapid Focus: beam reaches peak heat 30% faster'], [10, 'Solar Flare: periodic radiant pulse along beam']],
  thorn:      [[3, 'Barbed iron-wood spikes'], [5, 'Wide Thicket: +20% burst radius'], [10, 'Auto-Rearms once per battle']],
  spore:      [[3, 'Twin glowing puffcaps'], [5, 'Dense Miasma: +20% cloud radius'], [10, 'Auto-Rearms once per battle']],
  sap:        [[3, 'Deep amber basin'], [5, 'Bog Trap: +20% mire radius'], [10, 'Auto-Rearms once per battle']],
  snap:       [[3, 'Serrated obsidian jaws'], [5, 'Bonecrusher: stuns target for 2.0s'], [10, 'Auto-Rearms once per battle']],
  ember:      [[3, 'Magma hearthstones'], [5, 'Wildfire Blast: +20% scorch radius'], [10, 'Auto-Rearms once per battle']],
  web:        [[3, 'Silver silk anchors'], [5, 'Sky Canopy: +20% snare radius'], [10, 'Auto-Rearms once per battle']],
  rockfall:   [[3, 'Counterweight boulder rig'], [5, 'Landslide: +20% avalanche radius'], [10, 'Auto-Rearms once per battle']],
  amberspike: [[3, 'Faceted crystal tines'], [5, '+1 Extra strike charge per battle'], [10, 'Auto-Rearms once per battle']],
  farm:       [[3, 'Shaded leaf pergola'], [5, 'Sweet Bloom: +10% honeydew output'], [10, 'Golden Harvest: +20% total output']],
  lighttower: [[3, 'Mirror prism halo'], [5, 'Wide Beacon: +25 aura radius'], [10, 'Solar Sanctum: +6% extra night damage aura']],
  fungus:     [[3, 'Tiered spore shelves'], [5, 'Fertile Mycelium: +10% output'], [10, 'Crown Spores: +20% total output']],
  granary:    [[3, 'Armored grain silo'], [5, 'War Chest: +4% bonus battle reward'], [10, 'Imperial Vault: +10% bonus battle reward']],
  dew:        [[3, 'Crystal mist chalice'], [5, 'Mist Reach: wider building heal radius'], [10, 'Spring of Life: +25% faster healing']],
  nectar:     [[3, 'Warm amber distillery'], [5, 'Pure Syrup: +10% output'], [10, 'Royal Vintage: +20% total output']],
  brood:      [[3, 'Heated royal nursery'], [5, 'Battle Born: +4% extra soldier power'], [10, 'Swarm Matron: +10% extra soldier power']],
  amber:      [[3, 'Heavy crane & ore rails'], [5, 'Deep Vein: +10% output'], [10, 'Heartstone Lode: +20% total output']],
  jelly:      [[3, 'Crown filigree cauldrons'], [5, 'Royal Elixir: +3% extra damage & coins'], [10, 'Ambrosia Aura: +8% extra damage & coins']],
};

/* ---- Colony ants ---- */
function antNestScale(L = (typeof Game !== 'undefined' && Game.nest ? Game.nest.level : 1), r = (typeof Game !== 'undefined' ? Game.royal : 0)) {
  return (1 + 0.055 * Math.max(0, L - 1) + 0.0005 * Math.max(0, L - 1) ** 2) * (1 + 0.03 * (r || 0));
}
const ANTS = {
  worker: { name: 'Worker Ants', unlock: 1, max: 25, img: 'worker', cost: (l) => Math.round(320 * 1.33 ** (l - 1) / 10) * 10,
    desc: 'They build, upgrade and clear the wild land. Higher levels work faster and make every coin building produce more.' },
  soldier: { name: 'Soldier Ants', unlock: 3, max: 30, img: 'soldier', cost: (l) => Math.round(540 * 1.3 ** (l - 1) / 10) * 10,
    desc: 'Guards that pour out of the nest to fight raiders who come close. Automatically grow stronger with every Nest level, plus Colony training.' },
  leader: { name: 'War Leader', unlock: 25, max: 40, img: 'leader', cost: (l) => Math.round(6000 * 1.2 ** (l - 1) / 100) * 100,
    desc: 'A champion ant who charges into the biggest fights and smashes groups of raiders. Scales with Nest growth and comes back after a short rest if defeated.' },
  queen: { name: 'The Queen', unlock: 100, max: 999, img: 'queen', cost: (l) => Math.round(150000 * 1.14 ** (l - 1) / 100) * 100,
    desc: 'At Nest Lv 100 the Queen joins battle. She spits royal acid, heals buildings near the nest and makes every defense stronger.' },
};
const AntCfg = {
  workSpeed: (l) => 1 + 0.12 * (l - 1),
  prodBonus: (l) => 0.03 * (l - 1),
  soldierCount: (l) => Math.min(10, 2 + Math.floor(l / 3)),
  soldierHp: (l, nl) => Math.round(115 * 1.11 ** (l - 1) * antNestScale(nl)),
  soldierDmg: (l, nl) => Math.round(11 * 1.10 ** (l - 1) * antNestScale(nl)),
  barracksBonus: (l) => 0.04 * (l - 1),
  leaderHp: (l, nl) => {
    const lv = nl ?? (typeof Game !== 'undefined' && Game.nest ? Game.nest.level : 25);
    const r = typeof Game !== 'undefined' ? (Game.royal || 0) : 0;
    return Math.round(1850 * 1.10 ** (l - 1) * (1 + Math.max(0, lv - 25) * 0.025) * (1 + r * 0.03));
  },
  leaderDmg: (l, nl) => {
    const lv = nl ?? (typeof Game !== 'undefined' && Game.nest ? Game.nest.level : 25);
    const r = typeof Game !== 'undefined' ? (Game.royal || 0) : 0;
    return Math.round(88 * 1.095 ** (l - 1) * (1 + Math.max(0, lv - 25) * 0.025) * (1 + r * 0.03));
  },
  queenHp: (l) => Math.round(8200 * 1.10 ** (l - 1) * (1 + 0.04 * (typeof Game !== 'undefined' ? (Game.royal || 0) : 0))),
  queenDmg: (l) => Math.round(250 * 1.10 ** (l - 1) * (1 + 0.04 * (typeof Game !== 'undefined' ? (Game.royal || 0) : 0))),
  queenAura: (l) => 0.01 * l,
};

/* ---- Raiders ---- */
// target: any | defense | wall | nest
const ENEMY = {
  beetle: { name: 'Shell Beetle', hp: 115, speed: 78, dmg: 19, hitRate: 1.0, target: 'any', coin: 2, size: 22, scale: 1.45, from: 1, cost: 1 },
  spider: { name: 'Wolf Spider', hp: 78, speed: 128, dmg: 13, hitRate: 0.7, target: 'defense', coin: 2, size: 26, scale: 1.3, from: 3, cost: 1, burst: true },
  termite: { name: 'Blast Termite', hp: 65, speed: 102, dmg: 0, hitRate: 1, target: 'wall', coin: 3, size: 18, scale: 1.45, from: 5, cost: 1.5, blast: 360, blastR: 62 },
  wasp: { name: 'Raider Wasp', hp: 96, speed: 104, dmg: 14, hitRate: 0.8, target: 'defense', coin: 3, size: 22, scale: 1.25, from: 6, cost: 1.5, air: true },
  weevil: { name: 'Armored Weevil', hp: 720, speed: 44, dmg: 44, hitRate: 1.2, target: 'defense', coin: 7, size: 34, scale: 1.5, from: 8, cost: 4 },
  bombardier: { name: 'Bombardier Beetle', hp: 205, speed: 70, dmg: 34, hitRate: 1.6, target: 'defense', coin: 5, size: 24, scale: 1.4, from: 12, cost: 2.5, ranged: 135 },
  mantis: { name: 'Blade Mantis', hp: 440, speed: 92, dmg: 62, hitRate: 0.9, target: 'any', coin: 8, size: 30, scale: 1.4, from: 16, cost: 4 },
  centipede: { name: 'Swift Centipede', hp: 580, speed: 112, dmg: 42, hitRate: 0.7, target: 'any', coin: 8, size: 32, scale: 1.3, from: 20, cost: 4 },
  dragonfly: { name: 'Hawk Dragonfly', hp: 350, speed: 150, dmg: 32, hitRate: 0.8, target: 'defense', coin: 7, size: 30, scale: 1.3, from: 24, cost: 3, air: true },
  scorpion: { name: 'Dusk Scorpion', hp: 1550, speed: 50, dmg: 125, hitRate: 1.4, target: 'nest', coin: 16, size: 40, scale: 1.55, from: 26, cost: 8 },
  pillbug: { name: 'Iron Pillbug', hp: 1020, speed: 62, dmg: 55, hitRate: 1.2, target: 'defense', coin: 10, size: 30, scale: 1.45, from: 34, cost: 5, armor: 0.5 },
  rhino: { name: 'Rhino Beetle', hp: 3600, speed: 40, dmg: 195, hitRate: 1.6, target: 'wall', coin: 22, size: 44, scale: 1.6, from: 44, cost: 10, wallMul: 3 },
  locust: { name: 'Locust Swarm', hp: 210, speed: 136, dmg: 19, hitRate: 0.7, target: 'any', coin: 4, size: 18, scale: 1.1, from: 55, cost: 1.2, air: true },
  stag: { name: 'Stag Beetle Warlord', hp: 2950, speed: 40, dmg: 96, hitRate: 1.5, target: 'nest', coin: 60, size: 50, scale: 2.3, boss: true },
  hornet: { name: 'Hornet Queen', hp: 2400, speed: 62, dmg: 68, hitRate: 1.0, target: 'defense', coin: 60, size: 46, scale: 2.0, boss: true, air: true },
  tyrant: { name: 'Centipede Tyrant', hp: 4200, speed: 58, dmg: 120, hitRate: 1.1, target: 'nest', coin: 80, size: 54, scale: 2.4, boss: true },
};
const RAID_WEIGHTS = { beetle: 5, spider: 3, termite: 1.8, wasp: 2, weevil: 1.3, bombardier: 1.4, mantis: 1.2, centipede: 1.2, dragonfly: 1.3, scorpion: 0.8, pillbug: 1, rhino: 0.5, locust: 2.2 };

/* ---- War Army: Coin-Recruited & Upgradable PvP Squad (Isolated from Home Colony) ---- */
const SPECIES_PORTRAITS = {
  beetle: 'assets/home/beetle.webp',
  spider: 'assets/home/spider.webp',
  termite: 'assets/creatures/termite.webp',
  wasp: 'assets/creatures/wasp.webp',
  weevil: 'assets/creatures/weevil.webp',
  bombardier: 'assets/creatures/bombardier.webp',
  mantis: 'assets/home/mantis.webp',
  centipede: 'assets/creatures/centipede.webp',
  dragonfly: 'assets/creatures/dragonfly.webp',
  scorpion: 'assets/creatures/scorpion.webp',
  pillbug: 'assets/creatures/pillbug.webp',
  rhino: 'assets/creatures/rhino.webp',
  locust: 'assets/creatures/locust.webp',
  stag: 'assets/creatures/stag.webp',
  hornet: 'assets/creatures/hornet.webp',
  tyrant: 'assets/creatures/tyrant.webp',
};

const TroopCapCfg = {
  warArmyCap(L, r = 0) {
    return Math.min(40, 6 + Math.floor(Math.max(0, (L || 1) - 1) * 0.45) + (r || 0));
  },
  pveMaxArmySlots(L, ants = {}, buildings = []) {
    const solLv = ants.soldier || 0;
    let total = solLv > 0 ? AntCfg.soldierCount(solLv) : 0;
    for (const b of buildings) {
      if (b && b.type === 'barracks') total += BUILD.barracks.count + Math.floor(((b.level || 1) - 1) / 3);
    }
    if ((ants.leader || 0) > 0) total += 1;
    if ((ants.queen || 0) > 0) total += 1;
    return Math.max(total, L >= 3 ? 2 : 0);
  },
  snapshot(L = 1, royal = 0, ants = {}, buildings = []) {
    const nl = clamp(Number(L) || 1, 1, MAX_NEST);
    const isMaxNest = nl >= MAX_NEST;
    const nextNestLevel = isMaxNest ? MAX_NEST : nl + 1;
    const nextRoyalRank = (royal || 0) + 1;
    const warCap = this.warArmyCap(nl, royal || 0);
    const nextWarCap = isMaxNest ? this.warArmyCap(MAX_NEST, nextRoyalRank) : this.warArmyCap(nextNestLevel, royal || 0);
    const pveMax = this.pveMaxArmySlots(nl, ants || {}, buildings || []);
    const pveCur = pveMax;
    const cost = isMaxNest ? RoyalCfg.cost(royal || 0) : NestCfg.cost(nl);
    return { nestLevel: nl, nextNestLevel, isMaxNest, royalRank: royal || 0, nextRoyalRank, cost, warCap, nextWarCap, warGain: nextWarCap - warCap, pveCur, pveMax };
  },
};

const CreatureUnlockCfg = {
  order: ['beetle', 'spider', 'wasp', 'weevil', 'bombardier', 'mantis', 'dragonfly', 'scorpion'],
  species: {
    beetle:     { nestReq: 1,  slotCost: 1, role: 'Vanguard Striker', recruitCost: 120,  upgradeBase: 180 },
    spider:     { nestReq: 2,  slotCost: 1, role: 'Fast Skirmisher',  recruitCost: 180,  upgradeBase: 260 },
    wasp:       { nestReq: 4,  slotCost: 1, role: 'Sky Striker',      recruitCost: 240,  upgradeBase: 340 },
    weevil:     { nestReq: 6,  slotCost: 2, role: 'Armored Tank',     recruitCost: 420,  upgradeBase: 580 },
    bombardier: { nestReq: 9,  slotCost: 2, role: 'Siege Spitter',    recruitCost: 560,  upgradeBase: 760 },
    mantis:     { nestReq: 12, slotCost: 2, role: 'Blade Duelist',    recruitCost: 720,  upgradeBase: 980 },
    dragonfly:  { nestReq: 15, slotCost: 2, role: 'Storm Flyer',      recruitCost: 920,  upgradeBase: 1250 },
    scorpion:   { nestReq: 20, slotCost: 3, role: 'Nest Breaker',     recruitCost: 1350, upgradeBase: 1800 },
  },
  isEligible(k) { return !!this.species[k]; },
  portraitOf(k) { return SPECIES_PORTRAITS[k] || ''; },
  status(k, g = typeof Game !== 'undefined' ? Game : null) {
    const cfg = this.species[k], def = ENEMY[k];
    if (!cfg || !def) return null;
    const nl = g && g.nest ? (g.nest.level || 1) : 1;
    return { key: k, cfg, def, nestReq: cfg.nestReq, unlocked: nl >= cfg.nestReq };
  },
};

const DualArmyCfg = {
  maxUnitLevel: 10,
  dismissRefundRate: 0.5,
};

const DualArmy = {
  ensureState(g = typeof Game !== 'undefined' ? Game : null) {
    if (!g) return { pvpTroops: {}, unitLevels: {}, formation: 'wedge' };
    if (!g.army || typeof g.army !== 'object') g.army = { pvpTroops: {}, unitLevels: {}, formation: 'wedge' };
    if (!g.army.pvpTroops || typeof g.army.pvpTroops !== 'object') g.army.pvpTroops = {};
    if (!g.army.unitLevels || typeof g.army.unitLevels !== 'object') g.army.unitLevels = {};
    for (const k of CreatureUnlockCfg.order) {
      g.army.pvpTroops[k] = Math.max(0, Math.floor(Number(g.army.pvpTroops[k]) || 0));
      g.army.unitLevels[k] = clamp(Math.floor(Number(g.army.unitLevels[k]) || 1), 1, DualArmyCfg.maxUnitLevel);
    }
    return g.army;
  },
  isSpeciesUnlocked(k, g = typeof Game !== 'undefined' ? Game : null) {
    const cfg = CreatureUnlockCfg.species[k];
    if (!cfg) return false;
    const nl = g && g.nest ? (g.nest.level || 1) : 1;
    return nl >= cfg.nestReq;
  },
  unitCfg(k) {
    const cfg = CreatureUnlockCfg.species[k], def = ENEMY[k];
    if (!cfg || !def) return null;
    return Object.assign({}, cfg, { key: k, name: def.name });
  },
  slotCost(k) {
    const cfg = CreatureUnlockCfg.species[k];
    return cfg ? cfg.slotCost : 1;
  },
  unitLevel(k, g = typeof Game !== 'undefined' ? Game : null) {
    const a = this.ensureState(g);
    return clamp(Math.floor(Number(a.unitLevels[k]) || 1), 1, DualArmyCfg.maxUnitLevel);
  },
  unitUpgradeCost(k, curLv = 1) {
    const cfg = CreatureUnlockCfg.species[k];
    if (!cfg) return 999999;
    return Math.round((cfg.upgradeBase * Math.pow(1.45, Math.max(0, curLv - 1))) / 10) * 10;
  },
  unitStats(k, lvOverride = null, g = typeof Game !== 'undefined' ? Game : null) {
    const cfg = CreatureUnlockCfg.species[k], def = ENEMY[k];
    if (!cfg || !def) return null;
    const ulv = clamp(Math.floor(lvOverride || this.unitLevel(k, g)), 1, DualArmyCfg.maxUnitLevel);
    const hpMul = Math.pow(1.14, ulv - 1);
    const dmgMul = Math.pow(1.12, ulv - 1);
    const hp = Math.round(def.hp * 1.35 * hpMul);
    const dmg = Math.round((def.dmg || 16) * 1.25 * dmgMul);
    const power = Math.round(hp * 0.25 + dmg * 4.5 + cfg.slotCost * 35);
    return {
      key: k,
      name: def.name,
      role: cfg.role,
      nestReq: cfg.nestReq,
      slotCost: cfg.slotCost,
      recruitCost: cfg.recruitCost,
      unitLevel: ulv,
      maxUnitLevel: DualArmyCfg.maxUnitLevel,
      upgradeCost: ulv >= DualArmyCfg.maxUnitLevel ? 0 : this.unitUpgradeCost(k, ulv),
      hp,
      dmg,
      speed: def.speed,
      power,
      air: !!def.air,
      ranged: def.ranged || 0,
    };
  },
  ownedCount(k, g = typeof Game !== 'undefined' ? Game : null) {
    const a = this.ensureState(g);
    return Math.max(0, Math.floor(Number(a.pvpTroops[k]) || 0));
  },
  ownedSlots(g = typeof Game !== 'undefined' ? Game : null) {
    const a = this.ensureState(g);
    let total = 0;
    for (const k of CreatureUnlockCfg.order) total += (a.pvpTroops[k] || 0) * this.slotCost(k);
    return total;
  },
  totalOwnedUnits(g = typeof Game !== 'undefined' ? Game : null) {
    const a = this.ensureState(g);
    let total = 0;
    for (const k of CreatureUnlockCfg.order) total += (a.pvpTroops[k] || 0);
    return total;
  },
  warPower(_deployOnly = false, g = typeof Game !== 'undefined' ? Game : null) {
    const a = this.ensureState(g);
    let p = 0;
    for (const k of CreatureUnlockCfg.order) {
      const cnt = a.pvpTroops[k] || 0;
      if (cnt <= 0) continue;
      const st = this.unitStats(k, a.unitLevels[k], g);
      if (st) p += st.power * cnt;
    }
    return Math.round(p);
  },
  getPvPDeployForce(g = typeof Game !== 'undefined' ? Game : null) {
    const a = this.ensureState(g);
    const nl = g && g.nest ? g.nest.level : 1;
    const ry = g ? (g.royal || 0) : 0;
    return {
      troops: Object.assign({}, a.pvpTroops),
      unitLevels: Object.assign({}, a.unitLevels),
      usedSlots: this.ownedSlots(g),
      warCap: TroopCapCfg.warArmyCap(nl, ry),
      power: this.warPower(true, g),
    };
  },
  recruit(k) {
    if (Game.mode !== 'build') { UI.toast('Manage War Army between battles', true); return false; }
    const cfg = CreatureUnlockCfg.species[k], def = ENEMY[k];
    if (!cfg || !def) return false;
    if (!this.isSpeciesUnlocked(k, Game)) { UI.toast(`Unlocks at Nest Lv ${cfg.nestReq}`, true); Audio.sfx('deny'); return false; }
    const a = this.ensureState(Game);
    const warCap = TroopCapCfg.warArmyCap(Game.nest.level, Game.royal || 0);
    if (this.ownedSlots(Game) + cfg.slotCost > warCap) {
      UI.toast(`War Army slots full (${warCap}). Upgrade Nest to expand!`, true);
      Audio.sfx('deny');
      return false;
    }
    if (!canAfford(cfg.recruitCost)) {
      UI.toast(`Need ${fmt(cfg.recruitCost)} coins`, true);
      UI.flashShort();
      Audio.sfx('deny');
      return false;
    }
    pay(cfg.recruitCost);
    a.pvpTroops[k] = (a.pvpTroops[k] || 0) + 1;
    Audio.sfx('collect');
    UI.toast(`Recruited ${def.name} into War Army`);
    afterPowerChange();
    if (typeof UIShell !== 'undefined') UIShell.onArmyChanged();
    queueSave();
    if (typeof CloudSync !== 'undefined') CloudSync.queuePublish(1200);
    return true;
  },
  upgradeUnit(k) {
    if (Game.mode !== 'build') { UI.toast('Upgrade War Army between battles', true); return false; }
    const cfg = CreatureUnlockCfg.species[k], def = ENEMY[k];
    if (!cfg || !def) return false;
    if (!this.isSpeciesUnlocked(k, Game)) { UI.toast(`Unlocks at Nest Lv ${cfg.nestReq}`, true); Audio.sfx('deny'); return false; }
    const a = this.ensureState(Game);
    const curLv = a.unitLevels[k] || 1;
    if (curLv >= DualArmyCfg.maxUnitLevel) { UI.toast(`${def.name} is already Max Level`, true); Audio.sfx('deny'); return false; }
    const cost = this.unitUpgradeCost(k, curLv);
    if (!canAfford(cost)) { UI.toast(`Need ${fmt(cost)} coins`, true); UI.flashShort(); Audio.sfx('deny'); return false; }
    pay(cost);
    a.unitLevels[k] = curLv + 1;
    Audio.sfx('upgrade');
    UI.toast(`${def.name} upgraded to Lv ${a.unitLevels[k]}`);
    afterPowerChange();
    if (typeof UIShell !== 'undefined') UIShell.onArmyChanged();
    queueSave();
    if (typeof CloudSync !== 'undefined') CloudSync.queuePublish(1200);
    return true;
  },
  dismissTroop(k) {
    if (Game.mode !== 'build') return false;
    const cfg = CreatureUnlockCfg.species[k], def = ENEMY[k];
    if (!cfg || !def) return false;
    const a = this.ensureState(Game);
    if ((a.pvpTroops[k] || 0) <= 0) return false;
    a.pvpTroops[k] -= 1;
    const refund = Math.round(cfg.recruitCost * DualArmyCfg.dismissRefundRate);
    gainCoins(refund, NEST.x, NEST.y, 70, true);
    Audio.sfx('sell');
    afterPowerChange();
    if (typeof UIShell !== 'undefined') UIShell.onArmyChanged();
    queueSave();
    if (typeof CloudSync !== 'undefined') CloudSync.queuePublish(1200);
    return true;
  },
  applyPvPLosses(losses = {}) {
    const a = this.ensureState(Game);
    for (const k of CreatureUnlockCfg.order) {
      const lost = Math.max(0, Math.floor(Number(losses[k]) || 0));
      if (lost > 0) a.pvpTroops[k] = Math.max(0, (a.pvpTroops[k] || 0) - lost);
    }
    if (typeof UIShell !== 'undefined') UIShell.onArmyChanged();
    queueSave();
    if (typeof CloudSync !== 'undefined') CloudSync.queuePublish(800);
  },
};
const BattleCfg = {
  budget: (w) => Math.min(88, 6 + 1.8 * w),
  hpMul: (w) => (1 + 0.085 * (w - 1) + 0.00095 * (w - 1) ** 2) * Math.max(1, (6 + 1.8 * w) / 88) ** 0.65,
  dmgMul: (w) => 1 + 0.068 * (w - 1) + 0.0007 * (w - 1) ** 2,
  reward: (w) => Math.round(40 + 24 * w + 0.75 * w * w + (w > 40 ? 0.008 * (w - 40) ** 3 : 0)),
  coinMul: (w) => 1 + 0.18 * (w - 1),
  sides: (w) => (w < 3 ? 2 : w < 8 ? 3 : 4),
  eliteChance: (w) => (w < 25 ? 0 : Math.min(0.45, 0.05 + (w - 25) * 0.008)),
  bosses: (w) => { if (w === 25) return ['tyrant']; if (w % 10) return []; const k = w / 10; const order = w >= 50 ? ['stag', 'hornet', 'tyrant'] : ['stag', 'hornet']; const a = order[(k - 1) % order.length]; if (w < 80) return [a]; return [a, order[k % order.length]]; },
};
const SKILL_UNLOCK = { pulse: 5, soldier: 3, leader: 25, queen: 40 };
const PULSE_CD = 30, PULSE_R = 290;
const WORKER_SPEED = 360;

/* ------------------------------------------------------------------ */
/* 2. Helpers                                                           */
/* ------------------------------------------------------------------ */
const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
const IS_MOBILE = (() => {
  try {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const touch = (navigator.maxTouchPoints || 0) > 0;
    const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    return !!(ua || (coarse && touch));
  } catch (e) {
    return false;
  }
})();
const IS_IOS = (() => {
  try {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  } catch (e) {
    return false;
  }
})();
const _yieldStartup = () => new Promise((r) => setTimeout(r, 10));
let _booting = true;
const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    let rad = typeof r === 'number' ? r : (Array.isArray(r) && r.length ? r[0] : 0);
    rad = Math.max(0, Math.min(rad, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    this.moveTo(x + rad, y);
    this.lineTo(x + w - rad, y);
    this.quadraticCurveTo(x + w, y, x + w, y + rad);
    this.lineTo(x + w, y + h - rad);
    this.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    this.lineTo(x + rad, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - rad);
    this.lineTo(x, y + rad);
    this.quadraticCurveTo(x, y, x + rad, y);
    this.closePath();
    return this;
  };
}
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
  ctx: null, master: null, limiter: null, probe: null, sfxBus: null, musicBus: null, ambientBus: null,
  muted: false, platformMuted: false, adMuted: false, started: false, _activated: false,
  sfxEnds: [], bad: 0, lastRebuild: 0, _wdTimer: 0,
  markActivated() { this._activated = true; },
  init() {
    if (IS_MOBILE && !this._activated) return;
    if (this.ctx) {
      if (!this.adMuted && !document.hidden && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    this.ctx.onstatechange = () => {
      if (this.ctx && this.ctx.state === 'running') this.applyMute();
    };
    if (!this.adMuted && !document.hidden && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 4-second warm pink noise buffer for organic rain, wind, and night ambience
    this.pinkBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 4, this.ctx.sampleRate);
    const p = this.pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < p.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      p[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11));
      b6 = w * 0.115926;
    }
    this.buildGraph();
    this.applyMute();
    this.startMusic();
    WeatherAudio.init(this.ctx, this.ambientBus, this.pinkBuf);
    clearInterval(this._wdTimer);
    this._wdTimer = setInterval(() => this.watchdog(), 1000);
  },
  resume() {
    if (this.adMuted || document.hidden) return;
    if (!this.ctx && this._activated) this.init();
    if (this.ctx && this.ctx.state !== 'running' && (this._activated || !IS_MOBILE)) this.ctx.resume().catch(() => {});
  },
  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  },
  // master chain: buses -> master -> limiter -> speakers.
  // Probe sits AFTER the limiter so loud battle peaks never trigger false rebuilds.
  buildGraph() {
    const c = this.ctx;
    if (this.master) {
      try {
        this.master.disconnect(); this.limiter.disconnect();
        this.sfxLimiter && this.sfxLimiter.disconnect();
        this.musicLimiter && this.musicLimiter.disconnect();
        this.ambientBus && this.ambientBus.disconnect();
        this.sfxBus.disconnect(); this.musicBus.disconnect();
        this.probe && this.probe.disconnect();
      } catch (e) { /* ignore */ }
    }
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -4; this.limiter.knee.value = 12; this.limiter.ratio.value = 8; this.limiter.attack.value = 0.005; this.limiter.release.value = 0.2;
    this.sfxLimiter = c.createDynamicsCompressor();
    this.sfxLimiter.threshold.value = -14; this.sfxLimiter.knee.value = 8; this.sfxLimiter.ratio.value = 12; this.sfxLimiter.attack.value = 0.002; this.sfxLimiter.release.value = 0.14;
    this.musicLimiter = c.createDynamicsCompressor();
    this.musicLimiter.threshold.value = -2; this.musicLimiter.knee.value = 6; this.musicLimiter.ratio.value = 4; this.musicLimiter.attack.value = 0.006; this.musicLimiter.release.value = 0.16;
    this.master = c.createGain(); this.master.connect(this.limiter); this.limiter.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 0.6 * Settings.sfx; this.sfxBus.connect(this.sfxLimiter); this.sfxLimiter.connect(this.master);
    this.ambientBus = c.createGain(); this.ambientBus.gain.value = 0.85; this.ambientBus.connect(this.sfxBus);
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.5 * Settings.music; this.musicBus.connect(this.musicLimiter); this.musicLimiter.connect(this.master);
    this.probe = c.createAnalyser(); this.probe.fftSize = 256; this.limiter.connect(this.probe);
    this.probeBuf = new Float32Array(256); this.sfxEnds = []; this.bad = 0;
  },
  // Only rebuild on true NaN/Infinity runaway after 2 consecutive checks, never on loud battle transients.
  watchdog() {
    const c = this.ctx; if (!c) return;
    if (c.state !== 'running' && !document.hidden && !this.adMuted) {
      if (this._activated || !IS_MOBILE) c.resume().catch(() => {});
      return;
    }
    if (document.hidden || this.adMuted || c.state !== 'running') return;
    this.probe.getFloatTimeDomainData(this.probeBuf);
    let broken = false;
    for (let i = 0; i < this.probeBuf.length; i += 4) {
      const v = this.probeBuf[i];
      if (!Number.isFinite(v) || Math.abs(v) > 20) { broken = true; break; }
    }
    this.bad = broken ? this.bad + 1 : 0;
    const nowPerf = performance.now();
    if (this.bad >= 2 && nowPerf - this.lastRebuild > 4000) {
      this.bad = 0;
      this.lastRebuild = nowPerf;
      this.buildGraph();
      this.applyMute();
      if (this.started) Music.rebind(this.musicBus);
      WeatherAudio.rebind(this.ambientBus);
    }
  },
  pruneSfx(now) {
    let w = 0;
    for (let i = 0; i < this.sfxEnds.length; i++) {
      if (this.sfxEnds[i] > now) this.sfxEnds[w++] = this.sfxEnds[i];
    }
    this.sfxEnds.length = w;
  },
  busy(cap) {
    if (!this.ctx) return true;
    this.pruneSfx(this.ctx.currentTime);
    return this.sfxEnds.length >= cap;
  },
  trackSfx(endTime) {
    this.sfxEnds.push(endTime);
  },
  applyMute() {
    if (!this.master || !this.ctx) return;
    const on = !(this.muted || this.platformMuted || this.adMuted);
    this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.03);
    this.sfxBus.gain.setTargetAtTime(0.6 * Settings.sfx, this.ctx.currentTime, 0.06);
    this.musicBus.gain.setTargetAtTime(0.5 * Settings.music, this.ctx.currentTime, 0.08);
  },
  setAdMuted(flag) {
    this.adMuted = !!flag;
    this.applyMute();
    if (!this.ctx) return;
    if (this.adMuted && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!this.adMuted && !document.hidden && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  },
  tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0, bus } = {}) {
    if (!this.ctx || !Number.isFinite(freq) || freq <= 0) return;
    const isMusic = bus === this.musicBus;
    if (!isMusic && Game.mode === 'battle' && this.ctx.state !== 'running') return;
    if (!isMusic && this.busy(18)) return;
    const d = Math.max(0.02, dur), v = Math.max(0.0002, vol);
    const t = Math.max(this.ctx.currentTime, this.ctx.currentTime + delay);
    const att = Math.min(0.012, d * 0.3);
    const end = t + d + 0.05;
    if (!isMusic) this.trackSfx(end);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(bus || this.sfxBus);
    o.onended = () => { try { g.disconnect(); } catch (e) { /* ignore */ } };
    o.start(t); o.stop(end);
  },
  noise(dur, { vol = 0.3, freq = 900, q = 0.8, type = 'bandpass', delay = 0, sweep = 0 } = {}) {
    if (!this.ctx || !this.noiseBuf) return;
    if (Game.mode === 'battle' && this.ctx.state !== 'running') return;
    if (this.busy(18)) return;
    const d = Math.max(0.02, dur), v = Math.max(0.0002, vol);
    const t = Math.max(this.ctx.currentTime, this.ctx.currentTime + delay);
    const end = t + d + 0.05;
    this.trackSfx(end);
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type;
    const baseFreq = Math.max(30, freq);
    f.frequency.setValueAtTime(baseFreq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, baseFreq * sweep), t + d);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.onended = () => { try { g.disconnect(); f.disconnect(); } catch (e) { /* ignore */ } };
    s.start(t, Math.random() * 1.2); s.stop(end);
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
      case 'thunder':
        if (this.limit('thunder', 550)) {
          // Sharp lightning crack followed by deep rolling storm thunder
          this.noise(0.16, { vol: 0.34, freq: 2400, q: 0.9, sweep: 0.25 });
          this.noise(1.55, { vol: 0.44, freq: 200, q: 0.5, delay: 0.04, sweep: 0.32 });
          this.tone(54, 1.15, { type: 'sine', vol: 0.38, slide: 0.52, delay: 0.04 });
        }
        break;
      case 'distantThunder':
        if (this.limit('distThunder', 1800)) {
          this.noise(1.4, { vol: 0.16, freq: 135, q: 0.65, sweep: 0.42 });
          this.tone(44, 0.95, { type: 'sine', vol: 0.14, slide: 0.68 });
        }
        break;
      case 'bird':
        if (this.limit('bird', 900)) {
          const style = (Math.random() * 4) | 0;
          const pitchMul = 0.92 + Math.random() * 0.22;
          if (style === 0) {
            this.tone(2200 * pitchMul, 0.09, { type: 'sine', vol: 0.055, slide: 1.28 });
            this.tone(2650 * pitchMul, 0.11, { type: 'sine', vol: 0.06, slide: 1.22, delay: 0.14 });
          } else if (style === 1) {
            [1850, 2300, 2850].forEach((f, i) => this.tone(f * pitchMul, 0.075, { type: 'triangle', vol: 0.048, slide: 1.12, delay: i * 0.09 }));
          } else if (style === 2) {
            this.tone(3050 * pitchMul, 0.16, { type: 'sine', vol: 0.052, slide: 0.72 });
            this.tone(2450 * pitchMul, 0.12, { type: 'sine', vol: 0.045, slide: 1.18, delay: 0.22 });
          } else {
            this.tone(2650 * pitchMul, 0.06, { type: 'sine', vol: 0.05, slide: 1.1 });
            this.tone(2950 * pitchMul, 0.12, { type: 'sine', vol: 0.055, slide: 1.2, delay: 0.09 });
            this.tone(2750 * pitchMul, 0.08, { type: 'sine', vol: 0.04, slide: 0.88, delay: 0.25 });
          }
        }
        break;
      case 'breeze':
        if (this.limit('breeze', 1600)) {
          this.noise(1.15, { vol: 0.065, freq: 520 + Math.random() * 240, q: 1.1, sweep: 1.45 });
        }
        break;
      case 'windgust':
        if (this.limit('windgust', 2000)) {
          this.noise(1.5, { vol: 0.14, freq: 240, q: 1.4, sweep: 2.3 });
          this.noise(1.1, { vol: 0.09, freq: 560, q: 1.6, delay: 0.65, sweep: 0.44 });
        }
        break;
      case 'cricket':
        if (this.limit('cricket', 950)) {
          const pulses = 3 + ((Math.random() * 3) | 0);
          const f = 3900 + Math.random() * 480;
          for (let i = 0; i < pulses; i++) {
            this.tone(f, 0.036, { type: 'sine', vol: 0.026, slide: 1.03, delay: i * 0.058 });
          }
        }
        break;
      case 'owl':
        if (this.limit('owl', 3500)) {
          const base = 415 + Math.random() * 45;
          this.tone(base, 0.24, { type: 'sine', vol: 0.055, slide: 0.92 });
          this.tone(base * 0.94, 0.44, { type: 'sine', vol: 0.065, slide: 0.84, delay: 0.34 });
        }
        break;
      case 'fairy':
        if (this.limit('fairy', 1800)) {
          const root = 988 + Math.random() * 320;
          this.tone(root, 0.28, { type: 'sine', vol: 0.032 });
          this.tone(root * 1.5, 0.34, { type: 'sine', vol: 0.026, delay: 0.09 });
        }
        break;
      case 'skill': [392, 523, 659, 988].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', vol: 0.14, delay: i * 0.05 })); break;
      case 'tick': this.tone(880, 0.05, { type: 'triangle', vol: 0.08 }); break;
      case 'tab': this.tone(540, 0.05, { type: 'sine', vol: 0.07, slide: 1.15 }); break;
      case 'tut_step': [587, 784].forEach((f, i) => this.tone(f, 0.14, { type: 'triangle', vol: 0.08, delay: i * 0.07 })); break;
      case 'upgrade_big': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.34, { type: 'triangle', vol: 0.15, delay: i * 0.065 })); this.tone(130, 0.55, { type: 'sine', vol: 0.25 }); break;
      case 'build_wood': this.noise(0.11, { vol: 0.28, freq: 620, q: 2.2 }); this.tone(240, 0.12, { type: 'triangle', vol: 0.2, slide: 0.7 }); this.tone(360, 0.12, { type: 'triangle', vol: 0.14, delay: 0.08 }); break;
      case 'build_stone': this.noise(0.14, { vol: 0.34, freq: 340, q: 1.4 }); this.tone(135, 0.18, { type: 'triangle', vol: 0.26, slide: 0.55 }); break;
      case 'build_crystal': [988, 1318, 1760].forEach((f, i) => this.tone(f, 0.22, { type: 'sine', vol: 0.09, delay: i * 0.05 })); break;
      case 'build_amber': [698, 932, 1175].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.1, delay: i * 0.05 })); break;
      case 'build_resin': this.noise(0.1, { vol: 0.18, freq: 720, q: 2.5, sweep: 0.65 }); this.tone(310, 0.16, { type: 'sine', vol: 0.18, slide: 1.25 }); break;
      case 'build_metal': this.tone(740, 0.16, { type: 'triangle', vol: 0.14, slide: 0.85 }); this.tone(1120, 0.22, { type: 'sine', vol: 0.08, delay: 0.04 }); this.noise(0.08, { vol: 0.16, freq: 2400, q: 3 }); break;
      case 'build_organic': this.noise(0.12, { vol: 0.2, freq: 880, q: 1.8, sweep: 1.3 }); this.tone(290, 0.15, { type: 'sine', vol: 0.15, slide: 1.15 }); break;
      case 'break_wood': if (this.limit('bw', 60)) { this.noise(0.28, { vol: 0.36, freq: 480, q: 1.2, sweep: 0.45 }); this.tone(160, 0.18, { type: 'square', vol: 0.07, slide: 0.45 }); } break;
      case 'break_stone': if (this.limit('bs', 60)) { this.noise(0.42, { vol: 0.44, freq: 240, q: 0.7, sweep: 0.35 }); this.tone(72, 0.34, { type: 'sine', vol: 0.34, slide: 0.5 }); } break;
      case 'break_crystal': if (this.limit('bc', 60)) { this.noise(0.22, { vol: 0.24, freq: 3600, q: 2.2, sweep: 0.55 }); [1480, 1175, 880].forEach((f, i) => this.tone(f, 0.16, { type: 'sine', vol: 0.09, delay: i * 0.035 })); } break;
      case 'break_amber': if (this.limit('ba', 60)) { this.noise(0.28, { vol: 0.28, freq: 2200, q: 1.6, sweep: 0.4 }); [988, 740, 440].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.1, delay: i * 0.04 })); } break;
      case 'break_resin': if (this.limit('br', 60)) { this.noise(0.24, { vol: 0.26, freq: 920, q: 2.4, sweep: 0.38 }); this.tone(210, 0.2, { type: 'sine', vol: 0.18, slide: 0.4 }); } break;
      case 'break_metal': if (this.limit('bm', 60)) { this.noise(0.26, { vol: 0.3, freq: 1850, q: 1.4, sweep: 0.5 }); this.tone(420, 0.28, { type: 'triangle', vol: 0.15, slide: 0.55 }); } break;
      case 'break_organic': if (this.limit('bo', 60)) { this.noise(0.24, { vol: 0.26, freq: 1100, q: 1.8, sweep: 0.45 }); this.tone(190, 0.18, { type: 'sine', vol: 0.16, slide: 0.5 }); } break;
      case 'leaf':
        this.noise(0.46, { vol: 0.24, freq: 520, q: 0.85, sweep: 2.2 });
        this.noise(0.36, { vol: 0.16, freq: 1180, q: 1.4, delay: 0.12, sweep: 0.48 });
        this.noise(0.42, { vol: 0.18, freq: 720, q: 0.9, delay: 0.92, sweep: 0.52 });
        break;
    }
  },
  startMusic() { if (!this.ctx || this.started) return; this.started = true; Music.start(this.ctx, this.musicBus, this.noiseBuf); },
};

/* ---------- Advisor Speaker Metadata ---------- */
const ADVISOR_SPEAKERS = {
  queen:   { name: 'Queen Myrra', cls: 'speaker-queen' },
  leader:  { name: 'Commander Karth', cls: 'speaker-leader' },
  builder: { name: 'Fore-Ant Pip', cls: 'speaker-builder' },
};

const WeatherAudio = {
  ctx: null, bus: null, buf: null, ready: false,
  rainGain: null, windGain: null, nightGain: null,
  _birdT: 1.8, _breezeT: 4.5, _gustT: 3.0, _cricketT: 1.4, _owlT: 5.5, _fairyT: 4.0, _rumbleT: 4.5,
  init(ctx, bus, pinkBuf) {
    if (!ctx || !bus || !pinkBuf || this.ready) return;
    this.ctx = ctx; this.bus = bus; this.buf = pinkBuf;
    this.ready = true;
    this._buildBeds();
  },
  _buildBeds() {
    const c = this.ctx;
    if (!c || !this.bus || !this.buf) return;
    try {
      this._out && this._out.disconnect();
      this._lfo && this._lfo.stop();
      this._srcRain && this._srcRain.stop();
      this._srcWind && this._srcWind.stop();
      this._srcNight && this._srcNight.stop();
    } catch (e) { /* ignore */ }

    const out = c.createGain();
    out.gain.value = 1;
    out.connect(this.bus);
    this._out = out;

    // 1. Rain patter bed: warm lowpour + gentle high raindrop sheen
    const rSrc = c.createBufferSource(); rSrc.buffer = this.buf; rSrc.loop = true;
    const rLow = c.createBiquadFilter(); rLow.type = 'lowpass'; rLow.frequency.value = 820;
    const rHigh = c.createBiquadFilter(); rHigh.type = 'bandpass'; rHigh.frequency.value = 2650; rHigh.Q.value = 0.5;
    const rHighGain = c.createGain(); rHighGain.gain.value = 0.34;
    const rainGain = c.createGain(); rainGain.gain.value = 0;
    rSrc.connect(rLow).connect(rainGain);
    rSrc.connect(rHigh).connect(rHighGain).connect(rainGain);
    rainGain.connect(out);
    rSrc.start(c.currentTime, 0.1);
    this._srcRain = rSrc; this.rainGain = rainGain;

    // 2. Wind bed: LFO-modulated bandpass sweeping naturally
    const wSrc = c.createBufferSource(); wSrc.buffer = this.buf; wSrc.loop = true;
    const wFlt = c.createBiquadFilter(); wFlt.type = 'bandpass'; wFlt.frequency.value = 340; wFlt.Q.value = 1.15;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.16;
    const lfoGain = c.createGain(); lfoGain.gain.value = 125;
    lfo.connect(lfoGain).connect(wFlt.frequency);
    const windGain = c.createGain(); windGain.gain.value = 0;
    wSrc.connect(wFlt).connect(windGain).connect(out);
    wSrc.start(c.currentTime, 1.3);
    lfo.start(c.currentTime);
    this._srcWind = wSrc; this._lfo = lfo; this.windGain = windGain;

    // 3. Night forest air bed
    const nSrc = c.createBufferSource(); nSrc.buffer = this.buf; nSrc.loop = true;
    const nFlt = c.createBiquadFilter(); nFlt.type = 'bandpass'; nFlt.frequency.value = 1150; nFlt.Q.value = 0.65;
    const nightGain = c.createGain(); nightGain.gain.value = 0;
    nSrc.connect(nFlt).connect(nightGain).connect(out);
    nSrc.start(c.currentTime, 2.4);
    this._srcNight = nSrc; this.nightGain = nightGain;
  },
  rebind(bus) {
    this.bus = bus;
    if (this.ready) this._buildBeds();
  },
  update(dt) {
    if (!this.ready || !Audio.ctx) return;
    const c = Audio.ctx;
    const active = Game.mode !== 'menu' && !Game.paused && !document.hidden && !Platform.adBusy && !Audio.muted && !Audio.platformMuted && !Audio.adMuted && Settings.sfx > 0.01 && c.state === 'running';

    let kind = 'spring';
    if (typeof Weather !== 'undefined') {
      if (Weather.isRainFX && Weather.isRainFX()) kind = 'rain';
      else if (Weather.isNightFX && Weather.isNightFX()) kind = 'night';
    }

    const tRain = !active ? 0 : (kind === 'rain' ? 0.38 : 0);
    const tWind = !active ? 0 : (kind === 'rain' ? 0.30 : (kind === 'night' ? 0.06 : 0.075));
    const tNight = !active ? 0 : (kind === 'night' ? 0.065 : 0);

    const now = c.currentTime;
    this.rainGain.gain.setTargetAtTime(tRain, now, 0.45);
    this.windGain.gain.setTargetAtTime(tWind, now, 0.55);
    this.nightGain.gain.setTargetAtTime(tNight, now, 0.55);

    if (!active) return;

    if (kind === 'spring') {
      this._birdT -= dt;
      if (this._birdT <= 0) {
        this._birdT = rand(2.6, 5.8);
        Audio.sfx('bird');
      }
      this._breezeT -= dt;
      if (this._breezeT <= 0) {
        this._breezeT = rand(5.2, 9.6);
        Audio.sfx('breeze');
      }
    } else if (kind === 'rain') {
      this._gustT -= dt;
      if (this._gustT <= 0) {
        this._gustT = rand(4.4, 8.2);
        Audio.sfx('windgust');
      }
      this._rumbleT -= dt;
      if (this._rumbleT <= 0) {
        this._rumbleT = rand(6.0, 11.5);
        Audio.sfx('distantThunder');
      }
    } else if (kind === 'night') {
      this._cricketT -= dt;
      if (this._cricketT <= 0) {
        this._cricketT = rand(2.1, 4.6);
        Audio.sfx('cricket');
      }
      this._owlT -= dt;
      if (this._owlT <= 0) {
        this._owlT = rand(7.5, 13.5);
        Audio.sfx('owl');
      }
      this._fairyT -= dt;
      if (this._fairyT <= 0) {
        this._fairyT = rand(4.8, 9.5);
        Audio.sfx('fairy');
      }
      this._breezeT -= dt;
      if (this._breezeT <= 0) {
        this._breezeT = rand(6.5, 11.5);
        Audio.sfx('breeze');
      }
    }
  },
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
  ctx: null, out: null, wet: null, conv: null, irBuf: null, cur: null, want: null, timer: 0, noise: null,
  getIR(ctx) {
    if (this.irBuf && this.irBuf.sampleRate === ctx.sampleRate) return this.irBuf;
    const len = Math.floor(ctx.sampleRate * 1.1), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.irBuf = ir;
    return ir;
  },
  start(ctx, bus, noise) {
    this.ctx = ctx; this.noise = noise;
    this.out = ctx.createGain(); this.out.connect(bus);
    this.conv = ctx.createConvolver(); this.conv.buffer = this.getIR(ctx);
    this.wet = ctx.createGain(); this.wet.gain.value = 0.32; this.wet.connect(this.conv).connect(bus);
    Ambience.start(ctx, bus, noise);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 45);
  },
  rebind(bus) {
    const c = this.ctx;
    if (this.cur) { try { this.cur.gain.disconnect(); } catch (e) { /* ignore */ } }
    try { this.out && this.out.disconnect(); this.wet && this.wet.disconnect(); this.conv && this.conv.disconnect(); } catch (e) { /* ignore */ }
    this.out = c.createGain(); this.out.connect(bus);
    this.conv = c.createConvolver(); this.conv.buffer = this.getIR(c);
    this.wet = c.createGain(); this.wet.gain.value = 0.32; this.wet.connect(this.conv).connect(bus);
    Ambience.stop();
    Ambience.start(c, bus, this.noise);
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
    if (this.cur) {
      const old = this.cur.gain;
      try {
        old.gain.cancelScheduledValues(now);
        old.gain.setValueAtTime(Math.max(0.0001, old.gain.value), now);
        old.gain.linearRampToValueAtTime(0, now + 1.2);
      } catch (e) { /* ignore */ }
      setTimeout(() => { try { old.disconnect(); } catch (e) { /* ignore */ } }, 1400);
    }
    const g = c.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 1.0); g.connect(this.out);
    const send = c.createGain(); send.gain.value = TRACKS[name].wet; g.connect(send).connect(this.wet);
    this.cur = { name, def: TRACKS[name], gain: g, step: 0, t: now + 0.08 };
  },
  tick() {
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') return;
    const w = this.desired();
    if (!this.cur || this.cur.name !== w) this.play(w);
    const s = this.cur, d = s.def, stepDur = 60 / d.bpm / d.sub;
    const now = this.ctx.currentTime;
    if (s.t < now - 0.35) {
      const skip = Math.ceil((now + 0.03 - s.t) / stepDur);
      s.step += skip;
      s.t += skip * stepDur;
    }
    if (s.t < now + 0.015) s.t = now + 0.02;
    let guard = 0;
    while (s.t < now + 0.42 && guard < 20) {
      const bar = Math.floor(s.step / d.steps) % d.bars, st = s.step % d.steps;
      try { d.play(I, s.gain, s.t, bar, st, stepDur, s.step); } catch (e) { /* never break the game for music */ }
      s.step++; s.t += stepDur; guard++;
    }
  },
};

/* instruments: each one is a tiny synth voice */
const I = {
  clean(src, ...nodes) {
    src.onended = () => { for (const n of nodes) { try { n && n.disconnect(); } catch (e) { /* ignore */ } } };
    return src;
  },
  env(g, t, a, peak, dec, sus = 0.0001) {
    const att = Math.max(0.001, a), d = Math.max(0.01, dec), p = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p, t + att);
    g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + att + d);
  },
  osc(type, f, t, end, out, detune = 0) {
    const o = Music.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    o.connect(out);
    o.start(t); o.stop(Math.max(t + 0.01, end));
    return o;
  },
  gain(out) { const g = Music.ctx.createGain(); g.connect(out); return g; },
  lp(out, f, q = 0.7) { const b = Music.ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; },
  harp(out, t, f, vol = 0.12) { const g = this.gain(out); const l = this.lp(g, 2600); l.frequency.setValueAtTime(3400, t); l.frequency.exponentialRampToValueAtTime(700, t + 1.2); this.env(g, t, 0.004, vol, 1.6); this.clean(this.osc('triangle', f, t, t + 1.8, l), l, g); this.osc('sine', f * 2, t, t + 0.6, l); },
  bell(out, t, f, vol = 0.06) { const c = Music.ctx; const g = this.gain(out); this.env(g, t, 0.003, vol, 2.2); const car = this.clean(this.osc('sine', f, t, t + 2.4, g), g); const mod = c.createOscillator(); mod.frequency.value = f * 3.5; const mg = c.createGain(); mg.gain.setValueAtTime(f * 1.8, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.4); mod.connect(mg).connect(car.frequency); this.clean(mod, mg); mod.start(t); mod.stop(t + 2.4); },
  flute(out, t, f, dur, vol = 0.09) {
    const c = Music.ctx, d = Math.max(0.06, dur), v0 = Math.max(0.0002, vol);
    const g = this.gain(out);
    const tAtt = t + Math.min(0.07, d * 0.35);
    const tSus = Math.max(tAtt + 0.01, t + d - 0.05);
    const end = tSus + 0.25;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v0, tAtt); g.gain.setValueAtTime(v0, tSus); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const lp = this.lp(g, f * 3);
    const o = this.clean(this.osc('sine', f, t, end, g), g, lp);
    const o2 = this.osc('triangle', f, t, end, lp); o2.detune.value = 3;
    const v = c.createOscillator(); v.frequency.value = 5.2; const vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.35, d * 0.8)); v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); this.clean(v, vg); v.start(t); v.stop(end);
    if (Music.noise) {
      const n = c.createBufferSource(); n.buffer = Music.noise; n.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 4; const ng = c.createGain(); this.env(ng, t, 0.03, v0 * 0.25, 0.25); n.connect(bp).connect(ng).connect(out); this.clean(n, bp, ng); n.start(t, Math.random() * 0.8); n.stop(t + 0.4);
    }
  },
  pad(out, t, fs, dur, vol = 0.035, cut = 900) {
    const d = Math.max(0.2, dur), v0 = Math.max(0.0002, vol);
    const g = this.gain(out);
    const tAtt = t + Math.min(0.7, d * 0.45);
    const tSus = Math.max(tAtt + 0.01, t + d);
    const end = tSus + 1.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v0, tAtt); g.gain.setValueAtTime(v0, tSus); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const l = this.lp(g, cut); let lastO = null;
    for (const f of fs) { this.osc('sawtooth', f, t, end, l, -7); lastO = this.osc('sawtooth', f, t, end, l, 7); }
    if (lastO) this.clean(lastO, l, g);
  },
  choir(out, t, fs, dur, vol = 0.05) {
    const c = Music.ctx, d = Math.max(0.2, dur), v0 = Math.max(0.0002, vol);
    const g = this.gain(out);
    const tAtt = t + Math.min(0.9, d * 0.45);
    const tSus = Math.max(tAtt + 0.01, t + d);
    const end = tSus + 1.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v0, tAtt); g.gain.setValueAtTime(v0, tSus); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 720; f1.Q.value = 5; const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 6; f1.connect(g); f2.connect(g);
    const mix = c.createGain(); mix.gain.value = 2.4; mix.connect(f1); mix.connect(f2);
    let lastO = null;
    for (const f of fs) for (const det of [-9, 0, 9]) lastO = this.osc('sawtooth', f, t, end, mix, det);
    if (lastO) this.clean(lastO, mix, f1, f2, g);
  },
  strings(out, t, f, vol = 0.05, len = 0.14) { const g = this.gain(out); this.env(g, t, 0.006, vol, len); const l = this.lp(g, 2000, 1.2); this.osc('sawtooth', f, t, t + len + 0.1, l, -5); this.clean(this.osc('sawtooth', f, t, t + len + 0.1, l, 5), l, g); },
  brass(out, t, fs, dur, vol = 0.05) {
    const d = Math.max(0.08, dur), v = Math.max(0.0002, vol), sus = Math.max(0.0002, v * 0.6);
    const g = this.gain(out), end = t + d + 0.18;
    const tAtt = t + Math.min(0.04, d * 0.25);
    const tDec = t + Math.min(0.22, d * 0.7);
    const tSus = Math.max(tDec + 0.005, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, tAtt);
    g.gain.exponentialRampToValueAtTime(sus, tDec);
    g.gain.setValueAtTime(sus, tSus);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    const l = this.lp(g, 500, 2);
    l.frequency.setValueAtTime(500, t);
    l.frequency.exponentialRampToValueAtTime(2600, t + Math.min(0.06, d * 0.4));
    l.frequency.exponentialRampToValueAtTime(1300, Math.min(end - 0.02, t + Math.max(0.12, Math.min(0.4, d))));
    let lastO = null;
    for (const f of fs) { this.osc('sawtooth', f, t, end, l, -4); lastO = this.osc('square', f * 0.5, t, end, l, 4); }
    if (lastO) this.clean(lastO, l, g);
  },
  horn(out, t, f, dur, vol = 0.07) { this.brass(out, t, [f], dur, vol); },
  pizz(out, t, f, vol = 0.16) { const g = this.gain(out); this.env(g, t, 0.004, vol, 0.32); const l = this.lp(g, 900); this.clean(this.osc('triangle', f, t, t + 0.4, l), l, g); this.osc('sine', f * 0.5, t, t + 0.4, l); },
  bass(out, t, f, dur, vol = 0.14) { const g = this.gain(out); this.env(g, t, 0.01, vol, dur); const lp = this.lp(g, 300); this.clean(this.osc('sine', f, t, t + dur + 0.1, g), g, lp); this.osc('triangle', f, t, t + dur + 0.1, lp); },
  marimba(out, t, f, vol = 0.08) { const g = this.gain(out); this.env(g, t, 0.002, vol, 0.45); this.clean(this.osc('sine', f, t, t + 0.5, g), g); const g2 = this.gain(out); this.env(g2, t, 0.002, vol * 0.4, 0.08); this.clean(this.osc('sine', f * 4, t, t + 0.12, g2), g2); },
  noiseHit(out, t, { vol, type = 'highpass', f = 6000, q = 0.7, dec = 0.05 }) { if (!Music.noise) return; const c = Music.ctx; const n = c.createBufferSource(); n.buffer = Music.noise; n.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); this.env(g, t, 0.002, vol, dec); n.connect(b).connect(g).connect(out); this.clean(n, b, g); n.start(t, Math.random() * 1.2); n.stop(t + dec + 0.05); },
  kick(out, t, vol = 0.3) { const g = this.gain(out); this.env(g, t, 0.002, vol, 0.32); const o = this.clean(this.osc('sine', 130, t, t + 0.4, g), g); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); },
  taiko(out, t, vol = 0.35, f = 92) { const g = this.gain(out); this.env(g, t, 0.003, vol, 0.6); const o = this.clean(this.osc('sine', f, t, t + 0.7, g), g); o.frequency.exponentialRampToValueAtTime(f * 0.58, t + 0.3); this.noiseHit(out, t, { vol: vol * 0.35, type: 'lowpass', f: 500, dec: 0.18 }); },
  snare(out, t, vol = 0.12) { this.noiseHit(out, t, { vol, type: 'highpass', f: 1400, dec: 0.14 }); const g = this.gain(out); this.env(g, t, 0.002, vol * 0.6, 0.08); this.clean(this.osc('triangle', 210, t, t + 0.12, g), g); },
  shaker(out, t, vol = 0.03) { this.noiseHit(out, t, { vol, f: 7000, dec: 0.045 }); },
  wood(out, t, vol = 0.05) { const g = this.gain(out); this.env(g, t, 0.001, vol, 0.06); this.clean(this.osc('sine', 1250, t, t + 0.09, g), g); },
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
  g: null, ws: null, lfo: null, birdTimer: 0, gen: 0,
  stop() {
    this.gen++;
    clearTimeout(this.birdTimer);
    try { this.ws && this.ws.stop(); this.lfo && this.lfo.stop(); } catch (e) { /* ignore */ }
    try { this.g && this.g.disconnect(); } catch (e) { /* ignore */ }
    this.ws = null; this.lfo = null; this.g = null;
  },
  start(ctx, bus, noise) {
    this.stop();
    const myGen = this.gen;
    const g = ctx.createGain(); g.gain.value = 0.5; g.connect(bus); this.g = g;
    const ws = ctx.createBufferSource(); ws.buffer = noise; ws.loop = true; this.ws = ws;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 480; wf.Q.value = 0.4;
    const wg = ctx.createGain(); wg.gain.value = 0.03; ws.connect(wf).connect(wg).connect(g); ws.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; this.lfo = lfo;
    const lg = ctx.createGain(); lg.gain.value = 0.018; lfo.connect(lg).connect(wg.gain); lfo.start();
    const bird = () => {
      if (myGen !== this.gen) return;
      const calm = Game.mode === 'menu' || Game.mode === 'build';
      if (calm && ctx.state === 'running' && this.g) {
        const t = ctx.currentTime, base = 2200 + Math.random() * 1800, n = 2 + (Math.random() * 4 | 0);
        for (let i = 0; i < n; i++) {
          const o = ctx.createOscillator(), e = ctx.createGain(), tt = t + i * (0.09 + Math.random() * 0.05);
          o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), tt);
          o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.7), tt + 0.07);
          e.gain.setValueAtTime(0.0001, tt); e.gain.exponentialRampToValueAtTime(0.018, tt + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
          o.connect(e).connect(this.g); o.onended = () => { try { e.disconnect(); } catch (err) { /* ignore */ } }; o.start(tt); o.stop(tt + 0.1);
        }
      }
      this.birdTimer = setTimeout(bird, 2500 + Math.random() * 6000);
    };
    this.birdTimer = setTimeout(bird, 1800);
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

function withTimeout(promise, ms, fallback) {
  let timer = 0;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((res) => { timer = setTimeout(() => res(fallback), ms); }),
  ]).finally(() => clearTimeout(timer));
}

const Platform = {
  sdk: null,
  initialized: false,
  _initPromise: null,
  environment: 'disabled',
  loadingActive: false,
  playing: false,
  adblock: false,
  adsDisabled: false,
  adBusy: false,
  _adPrevPaused: false,
  _adHooks: new Set(),
  onAdStateChange(fn) {
    if (typeof fn === 'function') this._adHooks.add(fn);
    return () => this._adHooks.delete(fn);
  },
  _notifyAdState() {
    const ok = this.canShowAds();
    for (const fn of this._adHooks) { try { fn(ok); } catch (e) { /* ignore */ } }
  },
  init() {
    if (this._initPromise) return this._initPromise;
    this._initPromise = (async () => {
      let sdk = window.CrazyGames && window.CrazyGames.SDK;
      if (!sdk) {
        const tag = document.querySelector('script[src*="crazygames-sdk"]');
        if (tag && !tag.dataset.cgDone) {
          await new Promise((res) => {
            const done = () => { tag.dataset.cgDone = '1'; res(); };
            tag.addEventListener('load', done, { once: true });
            tag.addEventListener('error', done, { once: true });
            setTimeout(done, 1800);
          });
          sdk = window.CrazyGames && window.CrazyGames.SDK;
        }
      }
      if (!sdk) {
        this.environment = 'disabled';
        this.adsDisabled = true;
        this.initialized = true;
        return;
      }
      try {
        const initRes = await withTimeout(sdk.init(), 2500, '__cg_timeout');
        if (initRes === '__cg_timeout') throw new Error('CrazyGames SDK init timed out');
        this.initialized = true;
        this.environment = sdk.environment || 'disabled';
        if (this.environment === 'disabled') {
          this.sdk = null;
          this.adsDisabled = true;
          return;
        }
        this.sdk = sdk;
        this.adsDisabled = false;
        const follow = (s) => { Audio.platformMuted = !!(s && s.muteAudio); Audio.applyMute(); };
        try {
          if (sdk.game && sdk.game.settings) follow(sdk.game.settings);
          if (sdk.game && typeof sdk.game.addSettingsChangeListener === 'function') sdk.game.addSettingsChangeListener(follow);
        } catch (e) { /* ignore */ }
        await withTimeout(this.refreshAdblock(), 1500, false);
      } catch (e) {
        this.sdk = null;
        this.environment = 'disabled';
        this.adsDisabled = true;
        this.initialized = true;
      } finally {
        this._notifyAdState();
      }
    })();
    return this._initPromise;
  },
  async refreshAdblock() {
    if (!CRAZY_ADS_ENABLED || !this.sdk || !this.sdk.ad || typeof this.sdk.ad.hasAdblock !== 'function') {
      this.adblock = false;
      return false;
    }
    try {
      this.adblock = !!(await withTimeout(this.sdk.ad.hasAdblock(), 1500, false));
    } catch (e) {
      this.adblock = false;
    }
    this._notifyAdState();
    return this.adblock;
  },
  canShowAds() {
    return !!(CRAZY_ADS_ENABLED && this.sdk && this.environment !== 'disabled' && !this.adsDisabled && !this.adblock && this.sdk.ad);
  },
  markAdsDisabled() {
    if (this.adsDisabled) return;
    this.adsDisabled = true;
    this._notifyAdState();
  },
  call(fn) { try { if (this.sdk) fn(this.sdk); } catch (e) { /* ignore */ } },
  loadingStart() {
    if (this.loadingActive) return;
    this.loadingActive = true;
    this.call((s) => s.game && s.game.loadingStart && s.game.loadingStart());
  },
  loadingStop() {
    if (!this.loadingActive) return;
    this.loadingActive = false;
    this.call((s) => s.game && s.game.loadingStop && s.game.loadingStop());
  },
  gameplayStart() {
    if (this.playing) return;
    this.playing = true;
    this.call((s) => s.game && s.game.gameplayStart && s.game.gameplayStart());
  },
  gameplayStop() {
    if (!this.playing) return;
    this.playing = false;
    this.call((s) => s.game && s.game.gameplayStop && s.game.gameplayStop());
  },
  syncGameplay() {
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    const active = typeof Game !== 'undefined' && typeof UI !== 'undefined'
      && (Game.mode === 'build' || Game.mode === 'battle' || Game.mode === 'pvp')
      && !Game.paused && !this.adBusy && !UI.anyModal();
    if (active) this.gameplayStart();
    else {
      this.gameplayStop();
      try { if (typeof resetPointerState === 'function') resetPointerState(); } catch (e) { /* pre-init */ }
    }
  },
  beginAdPause() {
    this._adPrevPaused = !!Game.paused;
    this.adBusy = true;
    Game.paused = true;
    Audio.setAdMuted(true);
    this.gameplayStop();
  },
  endAdPause() {
    this.adBusy = false;
    const pauseOpen = $('pause') && !$('pause').classList.contains('hidden');
    Game.paused = pauseOpen ? true : this._adPrevPaused;
    this._adPrevPaused = false;
    Audio.setAdMuted(false);
    this.syncGameplay();
  },
  happytime() { this.call((s) => s.game && s.game.happytime && s.game.happytime()); },
};
const IS_CRAZY = document.body.dataset.build === 'crazygames';
const CRAZY_ADS_ENABLED = document.body.dataset.ads === 'true';

const CrazyAds = {
  MIDGAME_COOLDOWN_MS: 180000,
  REWARDED_COOLDOWN_MS: 60000,
  BOOT_GRACE_MS: 120000,
  _bootAt: Date.now(),
  _pending: false,
  lastMidgameAt: 0,
  lastRewardedAt: 0,
  lastAnyAdAt: 0,
  resRewardClaimed: false,
  lastResult: null,
  parseError(err, data) {
    const raw = (data && (data.code || data.reason || data.message))
      || (err && (err.code || err.reason || err.message))
      || (typeof err === 'string' ? err : '');
    const code = String(raw).trim().toLowerCase();
    if (code === 'adsdisabled' || code.includes('adsdisabled')) Platform.markAdsDisabled();
    else if (code === 'adblock' || code.includes('adblock')) {
      Platform.adblock = true;
      Platform._notifyAdState();
    }
    return code;
  },
  shopAmount() {
    const base = BattleCfg.reward(Game.battle) * lateEcoMul() * 0.85;
    return Math.max(200, Math.round(base / 10) * 10);
  },
  resultBonus(d) {
    if (!d) return 0;
    const base = (d.reward || 0) + (d.battleCoins || 0);
    return d.won ? Math.max(50, base) : Math.max(150, Math.round(base * 1.5));
  },
  canOfferRewarded() {
    if (!Platform.canShowAds() || this._pending) return false;
    return (Date.now() - this.lastRewardedAt) >= this.REWARDED_COOLDOWN_MS;
  },
  canShowMidgame() {
    if (!Platform.canShowAds() || this._pending) return false;
    if (Game.mode === 'menu' || Game.mode === 'battle') return false;
    const now = Date.now();
    if ((now - this._bootAt) < this.BOOT_GRACE_MS) return false;
    if ((now - this.lastAnyAdAt) < this.MIDGAME_COOLDOWN_MS) return false;
    const played = (Game.stats && ((Game.stats.wins || 0) + (Game.stats.losses || 0))) || 0;
    return Game.battle >= 2 || played >= 2;
  },
  requestRewarded(onReward, onDone) {
    if (!Platform.canShowAds() || this._pending || !(Platform.sdk && Platform.sdk.ad && typeof Platform.sdk.ad.requestAd === 'function')) {
      if (typeof onDone === 'function') onDone(false, 'unavailable');
      return;
    }
    this._pending = true;
    this.refreshAdUI();
    let settled = false;
    let started = false;
    const finishError = (err, data) => {
      if (settled) return;
      settled = true;
      this._pending = false;
      if (started || Platform.adBusy) Platform.endAdPause();
      const code = this.parseError(err, data);
      if (code === 'adcooldown') UI.toast('Reward ad is cooling down. Try again soon.');
      else if (code === 'adsdisabled') UI.toast('Video rewards are unavailable right now.');
      else if (code === 'adblock') UI.toast('Disable adblock to watch optional reward ads.', true);
      else UI.toast('No ad available right now. Continue without watching.');
      this.refreshAdUI();
      if (typeof onDone === 'function') onDone(false, code);
    };
    try {
      Platform.sdk.ad.requestAd('rewarded', {
        adStarted: () => {
          if (settled) return;
          started = true;
          Platform.beginAdPause();
        },
        adFinished: () => {
          if (settled) return;
          settled = true;
          this._pending = false;
          const now = Date.now();
          this.lastAnyAdAt = now;
          this.lastRewardedAt = now;
          if (started || Platform.adBusy) Platform.endAdPause();
          try {
            if (typeof onReward === 'function') onReward();
          } finally {
            this.refreshAdUI();
            if (typeof onDone === 'function') onDone(true);
          }
        },
        adError: (err, data) => finishError(err, data),
      });
    } catch (err) {
      finishError(err);
    }
  },
  maybeMidgame(onContinue) {
    const done = typeof onContinue === 'function' ? onContinue : () => {};
    if (!this.canShowMidgame() || !(Platform.sdk && Platform.sdk.ad && typeof Platform.sdk.ad.requestAd === 'function')) {
      done();
      return;
    }
    this._pending = true;
    this.refreshAdUI();
    let settled = false;
    let started = false;
    const resume = (ok) => {
      if (settled) return;
      settled = true;
      this._pending = false;
      if (started || Platform.adBusy) Platform.endAdPause();
      if (ok) {
        const now = Date.now();
        this.lastAnyAdAt = now;
        this.lastMidgameAt = now;
      }
      this.refreshAdUI();
      done();
    };
    try {
      Platform.sdk.ad.requestAd('midgame', {
        adStarted: () => {
          if (settled) return;
          started = true;
          Platform.beginAdPause();
        },
        adFinished: () => resume(true),
        adError: (err, data) => {
          this.parseError(err, data);
          resume(false);
        },
      });
    } catch (err) {
      this.parseError(err);
      resume(false);
    }
  },
  claimShopReward() {
    if (!this.canOfferRewarded()) { this.refreshAdUI(); return; }
    this.requestRewarded(() => {
      const amt = this.shopAmount();
      gainCoins(amt, NEST.x, NEST.y, 150);
      Audio.sfx('collect');
      saveGame();
      afterPowerChange && afterPowerChange();
      UI.refreshCoins(false);
      if ($('shop') && !$('shop').classList.contains('hidden')) {
        $('shop-coins').textContent = fmt(Game.coins);
        UI.renderShop();
      }
      UI.toast(`Royal treasury: +${fmt(amt)} coins!`);
    });
  },
  claimDailyDouble() {
    const st = Daily.state();
    if (!st.ready || Daily._claiming || !this.canOfferRewarded()) { this.refreshAdUI(); return; }
    this.requestRewarded(() => {
      const cur = Daily.state();
      if (!cur.ready || Daily._claiming) return;
      Daily.claim(2);
    });
  },
  claimResultReward() {
    if (this.resRewardClaimed || !this.lastResult || !this.canOfferRewarded()) { this.refreshAdUI(); return; }
    const d = this.lastResult;
    const bonus = this.resultBonus(d);
    if (bonus <= 0) return;
    this.requestRewarded(() => {
      if (this.resRewardClaimed) return;
      this.resRewardClaimed = true;
      gainCoins(bonus, NEST.x, NEST.y, 160);
      Audio.sfx('win');
      Audio.sfx('collect');
      saveGame();
      afterPowerChange && afterPowerChange();
      UI.refreshCoins(false);
      const totalCoins = (d.reward || 0) + (d.battleCoins || 0) + bonus;
      const statsEl = $('res-stats');
      if (statsEl && statsEl.firstElementChild && statsEl.firstElementChild.firstElementChild) {
        statsEl.firstElementChild.firstElementChild.textContent = `+${fmt(totalCoins)}`;
      }
      UI.toast(`Victory bonus: +${fmt(bonus)} coins!`);
    });
  },
  refreshAdUI() {
    const offer = this.canOfferRewarded();
    const shopOpen = $('shop') && !$('shop').classList.contains('hidden');
    const shopBtn = $('btn-shop-ad');
    if (shopBtn) {
      const showShop = offer && shopOpen;
      shopBtn.classList.toggle('hidden', !showShop);
      shopBtn.disabled = !showShop || this._pending;
      if (showShop) shopBtn.textContent = `Watch Ad · +${fmt(this.shopAmount())} Coins`;
    }
    const dailyOpen = $('daily') && !$('daily').classList.contains('hidden');
    const dailyBtn = $('daily-ad');
    if (dailyBtn) {
      const st = Daily.state();
      const showDaily = offer && dailyOpen && st.ready && !Daily._claiming;
      dailyBtn.classList.toggle('hidden', !showDaily);
      dailyBtn.disabled = !showDaily || this._pending;
      if (showDaily) dailyBtn.textContent = `Watch Ad · 2× (${fmt(Daily.amount(st.idx) * 2)})`;
    }
    const resOpen = $('result') && !$('result').classList.contains('hidden');
    const resBtn = $('btn-result-ad');
    if (resBtn) {
      const showRes = offer && resOpen && !this.resRewardClaimed && !!this.lastResult;
      resBtn.classList.toggle('hidden', !showRes);
      resBtn.disabled = !showRes || this._pending;
      if (showRes) {
        const bonus = this.resultBonus(this.lastResult);
        resBtn.textContent = this.lastResult.won
          ? `Watch Ad · +${fmt(bonus)} Bonus Coins`
          : `Watch Ad · +${fmt(bonus)} Rebuild Coins`;
      }
    }
    const contBtn = $('btn-continue-build');
    if (contBtn) contBtn.disabled = this._pending;
    const dailyClose = $('daily-close');
    if (dailyClose) dailyClose.disabled = this._pending;
    if ($('daily-claim') && this._pending) $('daily-claim').disabled = true;
    else if (dailyOpen && !Daily._claiming) $('daily-claim').disabled = !Daily.state().ready;
  },
};

/* ------------------------------------------------------------------ */
/* 5. Three.js scene                                                    */
/* ------------------------------------------------------------------ */
const T3 = THREE;
const canvas3d = $('game3d');
const overlay = $('overlay');
const octx = overlay.getContext('2d');
const stage = $('stage');
let DPR = 1, SCALE = 1, OVERLAY_DPR = 1;

const renderer = new T3.WebGLRenderer({ canvas: canvas3d, antialias: !(IS_MOBILE || isMobile), stencil: false, powerPreference: (IS_MOBILE || isMobile) ? 'default' : 'high-performance' });
let webglLost = false;
canvas3d.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  webglLost = true;
  if (typeof resetPointerState === 'function') resetPointerState();
  if (typeof Game !== 'undefined' && (Game.mode === 'battle' || Game.mode === 'pvp') && !Game.paused) {
    Game.paused = true;
    if (typeof Platform !== 'undefined') Platform.syncGameplay();
  }
}, false);
canvas3d.addEventListener('webglcontextrestored', () => {
  webglLost = false;
  if (typeof Game !== 'undefined') Game.wallsDirty = true;
  if (sun && sun.shadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  applyQualitySetting();
  resize();
  if (typeof render === 'function') render();
}, false);
renderer.shadowMap.enabled = !(IS_MOBILE || isMobile) && !(IS_IOS && IS_CRAZY);
renderer.shadowMap.type = IS_MOBILE ? T3.PCFShadowMap : T3.PCFSoftShadowMap;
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

scene.fog = new T3.FogExp2(0x150e08, 0.00004);
const hemiLight = new T3.HemisphereLight(0xfff0d2, 0x3a2814, 1.05);
scene.add(hemiLight);
const sun = new T3.DirectionalLight(0xffe0b0, 2.5);
sun.position.set(-700, 1200, -540);
sun.castShadow = !(IS_MOBILE || isMobile) && !(IS_IOS && IS_CRAZY);
sun.shadow.mapSize.set(IS_MOBILE ? 768 : 2048, IS_MOBILE ? 768 : 2048);
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 1.4;
scene.add(sun); scene.add(sun.target);
const fill = new T3.DirectionalLight(0x9fb8ff, 0.35); fill.position.set(700, 500, 900); scene.add(fill);
const nestGlow = new T3.PointLight(0xffcb66, 0, 840, 1.15); nestGlow.position.set(0, 150, 25); scene.add(nestGlow);
const arenaNightLight = new T3.PointLight(0x88b4ff, 0, 740, 1.3); arenaNightLight.position.set(0, 280, 20); scene.add(arenaNightLight);
const nightLightPool = Array.from({ length: (IS_IOS && IS_CRAZY) ? 2 : IS_MOBILE ? 4 : 8 }, () => {
  const l = new T3.PointLight(0xffd26e, 0, 340, 1.15);
  l.position.set(0, 65, 0);
  scene.add(l);
  return l;
});

const V = (x, y, h = 0) => new T3.Vector3(x - W / 2, h, y - H / 2);
function place(obj, x, y, h = 0) { obj.position.set(x - W / 2, h, y - H / 2); }

function getViewportSize() {
  const vp = $('viewport');
  const vw = Math.max(1, (vp && vp.clientWidth) || window.innerWidth || 1280);
  const vh = Math.max(1, (vp && vp.clientHeight) || window.innerHeight || 720);
  return { vw, vh };
}

function resize() {
  const { vw, vh } = getViewportSize();
  // fit a 1280x720 safe area, then grow the logical view to fill the real screen
  // so the game uses the device's own aspect ratio (no black bars)
  SCALE = Math.min(vw / 1280, vh / 720) || 1;
  VIEW_W = Math.round(vw / SCALE); VIEW_H = Math.round(vh / SCALE);
  stage.style.width = `${VIEW_W}px`; stage.style.height = `${VIEW_H}px`;
  canvas3d.style.width = overlay.style.width = `${VIEW_W}px`; canvas3d.style.height = overlay.style.height = `${VIEW_H}px`;
  stage.style.transform = `translate(${-VIEW_W * SCALE / 2}px, ${-VIEW_H * SCALE / 2}px) scale(${SCALE})`;
  const mobile = IS_MOBILE || isMobile;
  const root = document.documentElement;
  let mobScale = 1;
  if (mobile) {
    root.setAttribute('data-mobile', '1');
    let tier = 'wide';
    if (vh > vw * 1.02) {
      tier = 'portrait';
      mobScale = Math.min(1.32, Math.max(1.08, 0.48 / SCALE));
    } else if (vw >= 900 && vh >= 520) {
      tier = 'tablet';
      mobScale = Math.min(1.14, Math.max(1.0, 0.88 / SCALE));
    } else if (vw <= 720) {
      tier = 'narrow';
      mobScale = Math.min(1.22, Math.max(1.06, 0.58 / SCALE));
    } else if (vw <= 860) {
      tier = 'standard';
      mobScale = Math.min(1.18, Math.max(1.04, 0.60 / SCALE));
    } else {
      tier = 'wide';
      mobScale = Math.min(1.14, Math.max(1.0, 0.62 / SCALE));
    }
    root.setAttribute('data-mob-tier', tier);
  } else {
    root.removeAttribute('data-mob-tier');
  }
  const ds = root.style; ds.setProperty('--s', SCALE); ds.setProperty('--lw', VIEW_W); ds.setProperty('--lh', VIEW_H); ds.setProperty('--ms', mobScale);
  const maxDpr = (IS_IOS && IS_CRAZY) ? 1.0 : mobile ? (Quality.level === 2 ? 1.25 : Quality.level === 1 ? 1.05 : 0.9) : (Quality.level === 2 ? 2 : Quality.level === 1 ? 1.25 : 1);
  const rawDpr = Math.max(0.75, Math.min(maxDpr, (window.devicePixelRatio || 1) * SCALE));
  if (mobile) {
    const px = Math.max(1, VIEW_W * VIEW_H);
    const mobilePxBudget = (IS_IOS && IS_CRAZY) ? 340000 : IS_CRAZY ? 520000 : 720000;
    DPR = Math.max(0.5, Math.min(rawDpr, Math.sqrt(mobilePxBudget / px)));
  } else {
    DPR = rawDpr;
  }
  OVERLAY_DPR = (IS_IOS && IS_CRAZY) ? Math.min(DPR, 0.85) : mobile ? Math.min(DPR, 1.0) : DPR;
  const idleCanvas = mobile && (!_worldInited || (typeof Game !== 'undefined' && Game.mode === 'menu') || vh > vw * 1.02);
  if (idleCanvas) {
    renderer.setPixelRatio(1);
    renderer.setSize(2, 2, false);
    overlay.width = 2; overlay.height = 2;
  } else {
    renderer.setPixelRatio(DPR);
    renderer.setSize(VIEW_W, VIEW_H, false);
    overlay.width = Math.round(VIEW_W * OVERLAY_DPR); overlay.height = Math.round(VIEW_H * OVERLAY_DPR);
  }
  if (typeof Game !== 'undefined' && Game.nest) { Cam.fit = fitZoomFor(Game.nest.level); clampPan(); }
  if (typeof LeafTransitionController !== 'undefined' && LeafTransitionController.isBusy && LeafTransitionController.isBusy()) {
    LeafTransitionController._syncLayout();
  }
  if (typeof UI !== 'undefined') {
    if (UI.shopEdges && $('shop') && !$('shop').classList.contains('hidden')) requestAnimationFrame(UI.shopEdges);
    if (UI.colonyEdges && $('colony') && !$('colony').classList.contains('hidden')) requestAnimationFrame(UI.colonyEdges);
    if (UI.questsEdges && $('quests') && !$('quests').classList.contains('hidden')) requestAnimationFrame(UI.questsEdges);
    if (UI.skinsEdges && $('skins') && !$('skins').classList.contains('hidden')) requestAnimationFrame(UI.skinsEdges);
    if (UI.notifEdges && $('notifications') && !$('notifications').classList.contains('hidden')) requestAnimationFrame(UI.notifEdges);
    if (UI.creaturesEdges && $('creatures') && !$('creatures').classList.contains('hidden')) requestAnimationFrame(UI.creaturesEdges);
    if (UI.armyBarracksEdges && $('army-hub') && !$('army-hub').classList.contains('hidden')) requestAnimationFrame(UI.armyBarracksEdges);
    if (UI.pvpRivalsEdges && $('pvp-arena') && !$('pvp-arena').classList.contains('hidden')) requestAnimationFrame(UI.pvpRivalsEdges);
    if (UI.pvpRaidsEdges && $('pvp-arena') && !$('pvp-arena').classList.contains('hidden')) requestAnimationFrame(UI.pvpRaidsEdges);
  }
}

/* camera framing: zooms out as the buildable area grows with the nest (both vertical and horizontal landscape fit) */
function fitZoomFor(L) {
  const h = NestCfg.buildHalf(L);
  const vFit = ((2 * h * CS + 170) * 0.8 + 70) / VIEW_H;
  const hFit = (2 * h * CS + 260) / VIEW_W;
  return Math.max(vFit, hFit);
}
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

/* ---------- Texture downscaling & Ground ---------- */
function downscaleImageToTexture(img, { maxSize = 512, srgb = true, wrapS, wrapT, repeatX, repeatY, anisotropy } = {}) {
  const w0 = img.naturalWidth || img.videoWidth || img.width || 256;
  const h0 = img.naturalHeight || img.videoHeight || img.height || 256;
  const scale = Math.min(1, maxSize / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(img, 0, 0, w, h);
  const tex = new T3.Texture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = T3.LinearFilter;
  tex.magFilter = T3.LinearFilter;
  if (wrapS) tex.wrapS = wrapS;
  if (wrapT) tex.wrapT = wrapT;
  if (repeatX && repeatY) tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = T3.SRGBColorSpace;
  if (anisotropy) tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  if (typeof renderer !== 'undefined' && renderer.initTexture) renderer.initTexture(tex);
  cv.width = 0; cv.height = 0;
  return tex;
}
if (T3.TextureLoader && !T3.TextureLoader.prototype._rootholdDownscale) {
  const _origLoadTex = T3.TextureLoader.prototype.load;
  T3.TextureLoader.prototype._rootholdDownscale = true;
  T3.TextureLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    const tex = new T3.Texture();
    tex.generateMipmaps = false;
    tex.minFilter = T3.LinearFilter;
    tex.magFilter = T3.LinearFilter;
    _origLoadTex.call(this, url, (loaded) => {
      try {
        const img = loaded && loaded.image;
        if (img) {
          const maxSide = /ground|sky|bg/i.test(String(url)) ? 1024 : 512;
          const w0 = img.naturalWidth || img.width || 256;
          const h0 = img.naturalHeight || img.height || 256;
          const sc = Math.min(1, maxSide / Math.max(w0, h0));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(w0 * sc));
          cv.height = Math.max(1, Math.round(h0 * sc));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          tex.image = cv;
          tex.generateMipmaps = false;
          tex.minFilter = T3.LinearFilter;
          tex.needsUpdate = true;
          if (typeof renderer !== 'undefined' && renderer.initTexture) renderer.initTexture(tex);
          cv.width = 0; cv.height = 0;
          if (loaded.dispose) loaded.dispose();
        }
      } catch (e) { /* fallback */ }
      if (typeof onLoad === 'function') onLoad(tex);
    }, onProgress, onError);
    return tex;
  };
}
let groundMesh = null, groundTex = null, groundGeo = null, gridMesh = null, gridGeo = null, gridMat = null, gridTex = null, borderMesh = null;
const buildEdge = { visible: false };
function buildGround(img) {
  const size = 6000;
  if (!groundGeo) groundGeo = new T3.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  let mat;
  if (img) {
    if (groundTex) { groundTex.dispose(); groundTex = null; }
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    groundTex = downscaleImageToTexture(img, {
      maxSize: (IS_IOS && IS_CRAZY) ? 512 : 1024,
      srgb: true,
      wrapS: T3.MirroredRepeatWrapping,
      wrapT: T3.MirroredRepeatWrapping,
      repeatX: size / 1100,
      repeatY: size / 733,
      anisotropy: (IS_MOBILE || isMobile) ? Math.min(2, maxAniso) : maxAniso,
    });
    if (groundMesh && groundMesh.material) {
      groundMesh.material.map = groundTex;
      groundMesh.material.color.setHex(0xd8c8b0);
      groundMesh.material.needsUpdate = true;
      mat = groundMesh.material;
    } else {
      mat = new T3.MeshStandardMaterial({ map: groundTex, roughness: 1, color: 0xd8c8b0 });
    }
  } else {
    mat = (groundMesh && groundMesh.material) || new T3.MeshStandardMaterial({ color: 0x4a3420, roughness: 1 });
  }
  if (!groundMesh) {
    groundMesh = new T3.Mesh(groundGeo, mat);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);
  }
  if (!borderMesh) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(256, 256, 150, 256, 256, 256);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(8,4,2,0.75)');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    const t = new T3.CanvasTexture(cv);
    t.generateMipmaps = false; t.minFilter = T3.LinearFilter;
    if (renderer.initTexture) renderer.initTexture(t);
    cv.width = 0; cv.height = 0;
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
  t.generateMipmaps = false; t.minFilter = T3.LinearFilter;
  if (renderer.initTexture) renderer.initTexture(t);
  cv.width = 0; cv.height = 0;
  return t;
}
// The placement grid only appears while you are placing something. The territory edge is the jungle itself.
function refreshBuildArea() {
  const L = Game.nest.level, h = NestCfg.buildHalf(L), size = h * 2 * CS;
  if (!gridTex) gridTex = makeGridTexture();
  gridTex.repeat.set(h * 2, h * 2);
  if (!gridGeo) gridGeo = new T3.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  if (!gridMat) gridMat = new T3.MeshBasicMaterial({ map: gridTex, transparent: true, depthWrite: false, opacity: 0 });
  if (!gridMesh) {
    gridMesh = new T3.Mesh(gridGeo, gridMat);
    gridMesh.position.y = 0.8; gridMesh.renderOrder = 1; gridMesh.visible = false; scene.add(gridMesh);
  }
  gridMesh.scale.set(size, 1, size);
  Jungle.setHalf(h, false);
  Cam.fit = fitZoomFor(L);
}

/* ---------- Jungle: dense wild land around the territory ---------- */
// Every prop belongs to a "ring" (the territory half-size that clears it). When the nest grows,
// worker ants walk out, cut the plants on the new ring and the land opens up.
const Jungle = {
  props: [], meshes: [], half: 0, floorHalf: 0, floorTarget: 0, falling: [], clearing: null, ready: false,
  init() {
    if (this.ready) return;
    const MJ = MODELS.JG;
    const sway = (m, str, mode) => (IS_MOBILE ? m : MODELS.attachWindSway(m, str, mode));
    const defs = {
      blade: { geo: MJ.blade, mat: sway(MODELS.attachNightRim(new T3.MeshStandardMaterial({ roughness: 0.85 }), 0.54, 0x5effd6), 1.15, 'stem'), shadow: false },
      stem: { geo: MJ.stem, mat: sway(MODELS.attachNightRim(new T3.MeshStandardMaterial({ color: 0x4e7d2a, roughness: 0.8 }), 0.36, 0x4ee8cc), 0.45, 'stem'), shadow: true },
      leaf: { geo: MJ.leaf, mat: sway(MODELS.attachNightRim(new T3.MeshStandardMaterial({ roughness: 0.75, side: T3.DoubleSide }), 0.60, 0x58ffe0), 0.95, 'leaf'), shadow: true },
      flat: { geo: MODELS.GEO.leaf, mat: MODELS.attachNightRim(new T3.MeshStandardMaterial({ roughness: 0.9, side: T3.DoubleSide }), 0.36, 0x6ad8ff), shadow: false },
      rock: { geo: MJ.rock, mat: MODELS.attachNightRim(new T3.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 0.28, 0x78c8ff), shadow: true },
      peb: { geo: MJ.peb, mat: MODELS.attachNightRim(new T3.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 0.24, 0x78c8ff), shadow: false },
      mstem: { geo: MJ.cyl, mat: MODELS.attachNightRim(new T3.MeshStandardMaterial({ color: 0xeadfc8, roughness: 0.8 }), 0.25, 0x7ce6ff), shadow: true },
      cap: { geo: MJ.cap, mat: sway(MODELS.attachNightRim(new T3.MeshStandardMaterial({ roughness: 0.6 }), 0.18, 0x6affcc), 0.18, 'stem'), shadow: true },
      stick: { geo: MJ.stick, mat: MODELS.attachNightRim(new T3.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.9 }), 0.24, 0x68c4ff), shadow: true },
    };
    this.mats = {};
    this.baseCols = {};
    for (const k in defs) {
      this.mats[k] = defs[k].mat;
      this.baseCols[k] = defs[k].mat.color.getHex();
    }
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
    const jMul = (IS_IOS && IS_CRAZY) ? 0.11 : IS_MOBILE ? 0.25 : 1;
    const rx = () => rand(C - EXT * CS, C + EXT * CS);
    const outside = (x, y) => ringOf(x, y) > 8;
    // grass clumps
    for (let n = 0; n < area * 1.05 * jMul; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), tall = pr.need > 20 ? 1.25 : 1;
      const k = (IS_IOS && IS_CRAZY) ? 3 + (n % 2) : (IS_MOBILE ? 4 : 5) + (n % 4);
      for (let i = 0; i < k; i++) { col.setHSL(rand(0.2, 0.29), rand(0.45, 0.62), rand(0.2, 0.34)); push(pr, 'blade', x + rand(-14, 14), y + rand(-12, 12), 0, rand(-0.35, 0.35), rand(0, 6), rand(-0.35, 0.35), rand(1.6, 2.8), rand(16, 40) * tall, rand(1.6, 2.8), col.getHex()); }
    }
    // big leafy plants and ferns
    for (let n = 0; n < area * 0.2 * jMul; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), fern = n % 3 === 0, big = rand(0.8, 1.5) * (pr.need > 20 ? 1.3 : 1);
      const hgt = fern ? 6 : rand(26, 52) * big;
      if (!fern) push(pr, 'stem', x, y, 0, 0, 0, 0, 2.2 * big, hgt, 2.2 * big);
      const nl = fern ? (IS_MOBILE ? 5 : 7) : 3 + (n % 3);
      for (let i = 0; i < nl; i++) {
        col.setHSL(rand(0.22, 0.3), rand(0.5, 0.7), rand(0.22, 0.36));
        const a = i / nl * Math.PI * 2 + rand(-0.3, 0.3), ls = (fern ? rand(30, 44) : rand(46, 74)) * big;
        push(pr, 'leaf', x, y, fern ? 2 : hgt * rand(0.6, 1), 0, a, fern ? rand(0.25, 0.5) : rand(0.35, 0.8), ls, 1, ls * 0.55, col.getHex());
      }
    }
    // rocks, boulders and pebbles (paduru)
    for (let n = 0; n < area * 0.07 * jMul; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), s = Math.random() < 0.8 ? rand(10, 24) : rand(28, 52);
      col.setHSL(rand(0.06, 0.1), rand(0.04, 0.14), rand(0.34, 0.52));
      push(pr, 'rock', x, y, s * 0.3, rand(0, 3), rand(0, 6), 0, s, s * rand(0.55, 0.85), s * rand(0.8, 1.1), col.getHex());
      for (let i = 0; i < 3; i++) { const ps = rand(2, 6); push(pr, 'peb', x + rand(-s * 1.6, s * 1.6), y + rand(-s * 1.4, s * 1.4), ps * 0.2, rand(0, 3), rand(0, 3), 0, ps, ps * 0.6, ps, col.getHex()); }
    }
    for (let n = 0; n < area * 0.35 * jMul; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y), ps = rand(2, 5.5);
      col.setHSL(rand(0.06, 0.1), rand(0.05, 0.15), rand(0.3, 0.5));
      push(pr, 'peb', x, y, ps * 0.2, rand(0, 3), rand(0, 3), 0, ps, ps * 0.6, ps, col.getHex());
    }
    // mushrooms
    const capCols = [0xb8341c, 0xc8823a, 0xe8d8b0, 0x9a5a7a];
    for (let n = 0; n < area * 0.05 * jMul; n++) {
      const x = rx(), y = rx(); if (!outside(x, y)) continue;
      const pr = newProp(x, y);
      for (let i = 0; i < 1 + (n % 3); i++) { const s = rand(8, 20), ox = x + rand(-14, 14), oy = y + rand(-14, 14); push(pr, 'mstem', ox, oy, 0, 0, 0, 0, s * 0.22, s * 1.1, s * 0.22); push(pr, 'cap', ox, oy, s * 1.05, 0, 0, 0, s * 0.8, s * 0.55, s * 0.8, capCols[n % 4]); }
    }
    // fallen sticks and dry leaves
    for (let n = 0; n < area * 0.04 * jMul; n++) { const x = rx(), y = rx(); if (!outside(x, y)) continue; const pr = newProp(x, y); push(pr, 'stick', x, y, 2.2, 0, rand(0, 6), rand(-0.05, 0.05), rand(40, 120), 2.2, 2.2); }
    for (let n = 0; n < area * 0.25 * jMul; n++) { const x = rx(), y = rx(); if (!outside(x, y)) continue; const pr = newProp(x, y); col.setHSL(rand(0.05, 0.13), rand(0.45, 0.7), rand(0.2, 0.36)); const s = rand(18, 40); push(pr, 'flat', x, y, 1.1, rand(-0.12, 0.12), rand(0, 6), rand(-0.12, 0.12), s, 1, s * 0.9, col.getHex()); }
    // build instanced meshes
    this.group = new T3.Group(); scene.add(this.group);
    this.mesh = {};
    for (const k in defs) {
      const list = parts[k]; if (!list.length) continue;
      const im = new T3.InstancedMesh(defs[k].geo, defs[k].mat, list.length);
      list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.color !== undefined) im.setColorAt(i, col.setHex(it.color)); });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = IS_MOBILE ? false : defs[k].shadow; im.receiveShadow = !(IS_IOS && IS_CRAZY); im.frustumCulled = false;
      this.group.add(im); this.mesh[k] = im;
    }
    // jungle floor: dark moss everywhere outside the cleared territory
    this.floorCv = document.createElement('canvas'); this.floorCv.width = this.floorCv.height = (IS_MOBILE || isMobile) ? 256 : 512;
    this.floorTex = new T3.CanvasTexture(this.floorCv); this.floorTex.colorSpace = T3.SRGBColorSpace;
    this.floorTex.generateMipmaps = false; this.floorTex.minFilter = T3.LinearFilter;
    const fs = EXT * 2 * CS + 400;
    this.floor = new T3.Mesh(new T3.PlaneGeometry(fs, fs).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: this.floorTex, transparent: true, depthWrite: false }));
    this.floor.position.y = 0.5; this.floor.renderOrder = 0; scene.add(this.floor);
    this.floorSize = fs;
    this.ready = true;
  },
  drawFloor(h) {
    const g = this.floorCv.getContext('2d'), N = this.floorCv.width, k = N / this.floorSize;
    g.clearRect(0, 0, N, N);
    g.fillStyle = 'rgba(26,38,12,0.62)'; g.fillRect(0, 0, N, N);
    const specks = Quality.level === 0 ? 50 : 120;
    for (let i = 0; i < specks; i++) { g.fillStyle = `rgba(${(i & 1) ? '40,58,18' : '18,26,8'},0.35)`; g.beginPath(); g.arc(((i * 97) % N), ((i * 193) % N), 6 + (i % 11), 0, 6.283); g.fill(); }
    g.save();
    g.globalCompositeOperation = 'destination-out';
    const half = h * CS * k, c = N / 2;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(c - half - 4, c - half - 4, half * 2 + 8, half * 2 + 8);
    g.fillStyle = '#000'; g.fillRect(c - half + 2, c - half + 2, half * 2 - 4, half * 2 - 4);
    g.restore();
    this.floorTex.needsUpdate = true; this.floorHalf = h;
    this._lastFloorT = Game.time;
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
  _m: new T3.Matrix4(), _r: new T3.Matrix4(), _t: new T3.Matrix4(), _q: new T3.Quaternion(), _ax: new T3.Vector3(), _zeroPos: new T3.Vector3(0, 0, 0), _sTmp: new T3.Vector3(1, 1, 1),
  writeProp(pr, scale, tilt) {
    const bx = pr.x - W / 2, bz = pr.y - H / 2;
    this._ax.set(Math.cos(pr.ax), 0, Math.sin(pr.ax));
    this._q.setFromAxisAngle(this._ax, tilt);
    // pivot = T(b) * R * S * T(-b)
    this._sTmp.set(scale, scale, scale);
    this._r.compose(this._zeroPos, this._q, this._sTmp);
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
    if (Math.abs(this.floorHalf - this.floorTarget) > 0.01) {
      const nextH = lerp(this.floorHalf, this.floorTarget, 0.1) + (this.floorTarget > this.floorHalf ? 0.02 : -0.02);
      if (Math.abs(nextH - this.floorTarget) <= 0.04) this.drawFloor(this.floorTarget);
      else if (now - (this._lastFloorT || 0) > 0.14) this.drawFloor(nextH);
    }
  },
};
function buildDecor() {
  Jungle.init();
  // a few large far props past the jungle edge
  const decor = new T3.Group(); scene.add(decor);
  const decorCount = IS_MOBILE ? 18 : 40;
  for (let i = 0; i < decorCount; i++) {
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
const PART = makeParticles((IS_IOS && IS_CRAZY) ? 200 : IS_MOBILE ? 350 : 1000, new T3.MeshStandardMaterial({ roughness: 0.8 }));
const GLOW = makeParticles((IS_IOS && IS_CRAZY) ? 140 : IS_MOBILE ? 250 : 600, new T3.MeshBasicMaterial({ transparent: true, blending: T3.AdditiveBlending, depthWrite: false }));
PART.mesh.castShadow = !(IS_IOS && IS_CRAZY);
const _m4 = new T3.Matrix4(), _q = new T3.Quaternion(), _e = new T3.Euler(), _s = new T3.Vector3(), _p = new T3.Vector3();
const COLOR_CACHE = Object.create(null);
function cachedColor(c) {
  let out = COLOR_CACHE[c];
  if (!out) { out = new T3.Color(c); COLOR_CACHE[c] = out; }
  return out;
}
function burst(x, y, h, n, colors, speed, life, { up = 1, size = [2, 4.5], glow = false, grav = 520 } = {}) {
  const sys = glow ? GLOW : PART;
  const qScale = Quality.level === 2 ? 1 : Quality.level === 1 ? 0.65 : 0.35;
  const count = Math.max(1, Math.round(n * qScale));
  const cap = Math.round(sys.max * qScale);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, sp = speed * rand(0.3, 1);
    sys.list.push({ x: x - W / 2, y: h, z: y - H / 2, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rand(0.3, 1) * speed * up, life: life * rand(0.6, 1.1), max: life, s: rand(size[0], size[1]), c: cachedColor(colors[i % colors.length]), rx: rand(0, 6), ry: rand(0, 6), grav: glow ? grav * 0.15 : grav });
  }
  if (sys.list.length > cap) sys.list.splice(0, sys.list.length - cap);
}
function updateParticles(dt) {
  for (const sys of [PART, GLOW]) {
    let w = 0;
    for (let i = 0; i < sys.list.length; i++) {
      const p = sys.list[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.5) { p.y = 0.5; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rx += dt * 6; p.ry += dt * 5;
      const k = Math.sqrt(clamp(p.life / p.max, 0, 1));
      _e.set(p.rx, p.ry, 0); _q.setFromEuler(_e); _s.setScalar(p.s * k); _p.set(p.x, p.y, p.z);
      _m4.compose(_p, _q, _s); sys.mesh.setMatrixAt(w, _m4); sys.mesh.setColorAt(w, p.c);
      sys.list[w++] = p;
    }
    sys.list.length = w;
    sys.mesh.count = w;
    sys.mesh.instanceMatrix.needsUpdate = true;
    if (sys.mesh.instanceColor) sys.mesh.instanceColor.needsUpdate = true;
  }
}

/* ---------- Rings, beams, range indicator (pooled for zero-GC battle perf) ---------- */
const rings = [], RING_POOL = [];
function allocRing() {
  for (let i = 0; i < RING_POOL.length; i++) if (!RING_POOL[i].busy) { RING_POOL[i].busy = true; RING_POOL[i].m.visible = true; return RING_POOL[i]; }
  const m = new T3.Mesh(MODELS.GEO.ring, new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: T3.AdditiveBlending }));
  m.visible = false; scene.add(m);
  const slot = { m, busy: true }; if (RING_POOL.length < 36) RING_POOL.push(slot); return slot;
}
function addRing(x, y, r0, r1, color, life, h = 2) {
  const slot = allocRing();
  slot.m.material.color.setHex(color); slot.m.material.opacity = 0.9;
  place(slot.m, x, y, h); slot.m.scale.setScalar(r0);
  rings.push({ slot, m: slot.m, r0, r1, life, max: life });
}
function updateRings(dt) {
  let w = 0;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]; r.life -= dt;
    if (r.life <= 0) { r.m.visible = false; r.slot.busy = false; if (!RING_POOL.includes(r.slot)) { scene.remove(r.m); r.m.material.dispose(); } continue; }
    const t = 1 - r.life / r.max;
    r.m.scale.setScalar(lerp(r.r0, r.r1, ease(t)));
    r.m.material.opacity = 0.9 * (1 - t);
    rings[w++] = r;
  }
  rings.length = w;
}
// short-lived glowing line segments (lantern arcs, lens beams, lightning bolts)
const BEAM_GEO = new T3.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const beams = [], BEAM_POOL = [];
function allocBeam() {
  for (let i = 0; i < BEAM_POOL.length; i++) if (!BEAM_POOL[i].busy) { BEAM_POOL[i].busy = true; BEAM_POOL[i].m.visible = true; return BEAM_POOL[i]; }
  const m = new T3.Mesh(BEAM_GEO, new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: T3.AdditiveBlending, depthWrite: false }));
  m.visible = false; scene.add(m);
  const slot = { m, busy: true }; if (BEAM_POOL.length < 32) BEAM_POOL.push(slot); return slot;
}
const _beamPa = new T3.Vector3(), _beamPb = new T3.Vector3();
function addBeam(a, b, color, life, width = 2.4) {
  const slot = allocBeam(), m = slot.m;
  m.material.color.setHex(color); m.material.opacity = 0.95;
  _beamPa.set(a.x - W / 2, a.h, a.y - H / 2);
  _beamPb.set(b.x - W / 2, b.h, b.y - H / 2);
  m.position.copy(_beamPa); m.lookAt(_beamPb); m.scale.set(width, width, _beamPa.distanceTo(_beamPb));
  beams.push({ slot, m, life, max: life, w: width });
}
function updateBeams(dt) {
  let w = 0;
  for (let i = 0; i < beams.length; i++) {
    const b = beams[i]; b.life -= dt;
    if (b.life <= 0) { b.m.visible = false; b.slot.busy = false; if (!BEAM_POOL.includes(b.slot)) { scene.remove(b.m); b.m.material.dispose(); } continue; }
    const k = clamp(b.life / b.max, 0, 1);
    b.m.material.opacity = 0.95 * k;
    b.m.scale.x = b.m.scale.y = b.w * (0.5 + 0.5 * k);
    beams[w++] = b;
  }
  beams.length = w;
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
  firstPrep: 'pending', _prepReadyHinted: false,
  nest: null,
  buildings: [], enemies: [], shots: [], floaters: [], workers: [], jobs: [], corpses: [], destroying: [],
  spawnQueue: [], battleTime: 0, battleStats: null,
  placing: null, ghost: { gx: 0, gy: 0, ok: false, visible: false, why: '' },
  selected: null, pulseCd: 0, shake: 0, time: 0,
  skills: { soldier: 0, leader: 0, queen: 0 },
  buffTimers: { soldierRally: 0 },
  stats: { kills: 0, wins: 0, losses: 0, best: 0, bestPower: 0, seen: {}, trapsPlaced: 0, wallsBuilt: 0, wallsUpgraded: 0, buildingsBuilt: 0, bossKills: 0, lv25BossKilled: 0, skillsUsed: 0, stormsWon: 0, nightsWon: 0, flawlessWins: 0, maxCombo: 0, seasonsWon: {} },
  nextId: 1, dirtyField: true, wallsDirty: true, saveT: 0,
  ants: { worker: 1, soldier: 0, leader: 0, queen: 0 }, royal: 0, hero: null, queen: null, power: 0,
  buffs: { reward: 0, heal: 0, soldier: 0, pulse: 0, dmg: 0, coin: 0 }, advisorFlags: {},
  skins: {
    unlocked: { nest: ['default'], queen: ['default'], leader: ['default'], soldier: ['default'] },
    equipped: { nest: 'default', queen: 'default', leader: 'default', soldier: 'default' },
  },
  questsClaimed: {}, achClaimed: {}, storyClaimed: {}, storySeen: {},
  weekly: { week: '', bestPower: 0, wins: 0, bosses: 0 },
  daily: null,
  selectedBattleMode: 'colony',
  profile: { level: 1, xp: 0, name: 'Sovereign' },
  army: { pvpTroops: {}, unitLevels: {}, formation: 'wedge' },
  pvp: { rating: 1000, wins: 0, losses: 0, lastRivalIdx: -1, rivals: [] },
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
let nestObj = null, nestTier = 0, nestSkin = 'default';
function rebuildNest(force = false) {
  const t = NestCfg.tier(Game.nest.level);
  const sk = (Game.skins && Game.skins.equipped && Game.skins.equipped.nest) || 'default';
  if (!force && nestObj && t === nestTier && sk === nestSkin) return;
  if (nestObj) scene.remove(nestObj);
  nestObj = MODELS.nest(t, sk); nestTier = t; nestSkin = sk;
  place(nestObj, NEST.x, NEST.y);
  scene.add(nestObj);
}
const MODEL_KEY = { farm: 'aphidFarm' };
function visLevel(l) { return clamp(Math.round(l || 1), 1, 10); }   // model stage 1..10
const BuildFX = {
  _init() {
    if (this._ready) return;
    this._ready = true;
    this._pitGeo = new T3.CylinderGeometry(1, 1.08, 2.2, 14).translate(0, 1.1, 0);
    this._stakeGeo = new T3.CylinderGeometry(1.3, 1.9, 20, 6).translate(0, 10, 0);
    this._railGeo = new T3.BoxGeometry(1, 2.0, 2.2);
    this._ringGeo = new T3.RingGeometry(0.84, 1.0, 28).rotateX(-Math.PI / 2);
    this._pitMat = new T3.MeshStandardMaterial({ color: 0x4c3622, roughness: 0.95 });
    this._stakeMat = new T3.MeshStandardMaterial({ color: 0x7d552c, roughness: 0.85 });
    this._railMat = new T3.MeshStandardMaterial({ color: 0x9c7244, roughness: 0.8 });
    this._ringMatBuild = new T3.MeshBasicMaterial({ color: 0x9ccc55, transparent: true, opacity: 0.5, depthWrite: false, side: T3.DoubleSide });
    this._ringMatUpgrade = new T3.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.58, depthWrite: false, side: T3.DoubleSide });
    this._ringMatBuild._shared = true;
    this._ringMatUpgrade._shared = true;
  },
  attach(b) {
    this.clear(b);
    if (!b || b.type === 'wall') return;
    this._init();
    const def = BUILD[b.type] || { size: 2 };
    const r = def.size * CS * 0.44;
    const g = new T3.Group();
    const pit = new T3.Mesh(this._pitGeo, this._pitMat);
    pit.scale.set(r * 0.92, 1, r * 0.92); pit.receiveShadow = true; g.add(pit);
    const stakes = [], rails = [];
    const off = r * 0.72;
    for (const [sx, sz] of [[-off, -off], [off, -off], [off, off], [-off, off]]) {
      const st = new T3.Mesh(this._stakeGeo, this._stakeMat);
      st.position.set(sx, -12, sz); st.castShadow = true; g.add(st); stakes.push(st);
    }
    const span = off * 2;
    for (const [rx, rz, ry] of [[0, -off, 0], [0, off, 0], [-off, 0, Math.PI / 2], [off, 0, Math.PI / 2]]) {
      const rl = new T3.Mesh(this._railGeo, this._railMat);
      rl.position.set(rx, 8, rz); rl.rotation.y = ry; rl.scale.set(span, 0.01, 1); g.add(rl); rails.push(rl);
    }
    const ringMat = b.state === 'upgrade' ? this._ringMatUpgrade : this._ringMatBuild;
    const ring = new T3.Mesh(this._ringGeo, ringMat);
    ring.position.y = 1.6; ring.scale.setScalar(r * 1.05); g.add(ring);
    place(g, b.x, b.y);
    scene.add(g);
    b.siteFx = { g, pit, stakes, rails, ring, ringMat, span, r };
  },
  sync(b, t) {
    const fx = b && b.siteFx;
    if (!fx) return;
    if (b.state !== 'build' && b.state !== 'upgrade') { this.clear(b); return; }
    const k = clamp(b.work / Math.max(0.01, b.need), 0, 1);
    const rise = Math.min(1, k * 2.4);
    fx.pit.scale.set(fx.r * (0.95 - 0.12 * k), 1 - 0.5 * k, fx.r * (0.95 - 0.12 * k));
    for (let i = 0; i < fx.stakes.length; i++) {
      fx.stakes[i].position.y = lerp(-12, 0, rise);
    }
    const rk = clamp((k - 0.15) / 0.5, 0.01, 1);
    for (let i = 0; i < fx.rails.length; i++) {
      fx.rails[i].scale.set(fx.span, rk, 1);
      fx.rails[i].position.y = lerp(4, 11, rise);
    }
    const pulse = 0.94 + 0.08 * Math.sin(t * 7 + b.id);
    fx.ring.scale.setScalar(fx.r * (0.85 + 0.35 * k) * pulse);
  },
  clear(b) {
    if (!b || !b.siteFx) return;
    scene.remove(b.siteFx.g);
    b.siteFx = null;
  },
};
const _safeDisposeMat = (m) => { if (m && m.dispose && !m._shared && !(m.userData && m.userData._shared)) m.dispose(); };
function disposeObj(obj) {
  if (!obj) return;
  scene.remove(obj);
  const ud = obj.userData;
  if (!ud) return;
  if (ud.mats) { ud.mats.forEach(_safeDisposeMat); ud.mats = null; }
  if (ud.glowMat && ud.baseEI !== undefined) { _safeDisposeMat(ud.glowMat); ud.glowMat = null; }
  if (ud.nightPools) { ud.nightPools.forEach((p) => _safeDisposeMat(p.mat)); ud.nightPools = null; }
  if (ud.nightHalos) { ud.nightHalos.forEach((h) => _safeDisposeMat(h.mat)); ud.nightHalos = null; }
  _safeDisposeMat(ud.lampBulbMat);
  _safeDisposeMat(ud.lampHaloMat);
  _safeDisposeMat(ud.lampDiscMat);
  if (ud.lampLights) {
    ud.lampLights.forEach((l) => {
      _safeDisposeMat(l.bulbMat);
      _safeDisposeMat(l.haloMat);
      _safeDisposeMat(l.discMat);
    });
    ud.lampLights = null;
  }
}
function setBuildingModel(b) {
  if (b.obj) disposeObj(b.obj);
  if (b.type === 'wall') { b.obj = null; Game.wallsDirty = true; return; }
  const def = BUILD[b.type];
  const o = MODELS.building(MODEL_KEY[b.type] || b.type, visLevel(b.level));
  MODELS.adorn(o, b.level, def.size);
  b.obj = o;
  place(o, b.x, b.y);
  if (o.userData.turret) o.userData.turret.rotation.y = -b.ang;
  scene.add(o);
}
function makeAntObj(kind, scale) {
  const sk = (Game.skins && Game.skins.equipped && Game.skins.equipped[kind]) || 'default';
  const o = MODELS.ant(kind, sk);
  o.scale.setScalar(scale); o.rotation.order = 'YXZ'; scene.add(o); return o;
}
function reskinAll() {
  rebuildNest(true);
  for (const u of [Game.hero, Game.queen]) {
    if (!u) continue;
    const vis = u.obj.visible;
    scene.remove(u.obj);
    u.obj = makeAntObj(u.kind, u.kind === 'leader' ? 2.0 : 2.3);
    u.obj.visible = vis;
  }
  const replaceSoldiers = (list, scale) => {
    for (const s of list) {
      const vis = s.obj.visible;
      scene.remove(s.obj);
      s.obj = makeAntObj('soldier', scale);
      s.obj.visible = vis;
    }
  };
  if (Game.nest) replaceSoldiers(Game.nest.soldiers, 1.5);
  for (const b of Game.buildings) if (b.soldiers.length) replaceSoldiers(b.soldiers, 1.45);
  if (typeof syncQueenPortrait === 'function') syncQueenPortrait();
}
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
  group: new T3.Group(), mats: [], dark: [], baseMats: [], baseDark: [], geos: null,
  _cPostNight: new T3.Color(0x4a7aa6), _cLinkNight: new T3.Color(0x23646c), _cEmNight: new T3.Color(0x123244),
  init() {
    if (this.geos) return;
    scene.add(this.group);
    this.geos = {
      cyl: new T3.CylinderGeometry(0.5, 0.56, 1, 8).translate(0, 0.5, 0),
      rock: new T3.IcosahedronGeometry(0.62, 0).translate(0, 0.5, 0),
      box: new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      link: new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      spike: new T3.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0),
      plinth: new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      cap: new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      crest: new T3.CylinderGeometry(0.18, 0.54, 1, 6).translate(0, 0.5, 0),
    };
    this.mats = WALL_TIERS.map((t) => MODELS.attachNightRim(new T3.MeshStandardMaterial({ color: t.color, roughness: t.rough, metalness: t.metal || 0, emissive: t.emissive || 0, emissiveIntensity: 0.8, flatShading: !!t.flat }), 0.34, 0x82d8ff));
    this.dark = WALL_TIERS.map((t) => { const c = new T3.Color(t.color).multiplyScalar(0.72); return MODELS.attachNightRim(new T3.MeshStandardMaterial({ color: c, roughness: t.rough, metalness: t.metal || 0, emissive: t.emissive || 0, emissiveIntensity: 0.5, flatShading: !!t.flat }), 0.24, 0x56e4c8); });
    this.baseMats = this.mats.map((m) => ({ c: m.color.clone(), e: m.emissive.clone(), ei: m.emissiveIntensity, hasE: m.emissive.getHex() !== 0 }));
    this.baseDark = this.dark.map((m) => ({ c: m.color.clone(), e: m.emissive.clone(), ei: m.emissiveIntensity, hasE: m.emissive.getHex() !== 0 }));
  },
  syncNight(nk) {
    if (!this.mats.length) return;
    for (let i = 0; i < this.mats.length; i++) {
      const m = this.mats[i], bm = this.baseMats[i];
      m.color.copy(bm.c);
      if (nk > 0.001) m.color.lerp(this._cPostNight, (bm.hasE ? 0.14 : 0.28) * nk);
      if (!bm.hasE) {
        m.emissive.copy(bm.e).lerp(this._cEmNight, nk);
        m.emissiveIntensity = nk * 0.42;
      } else {
        m.emissive.copy(bm.e);
        m.emissiveIntensity = bm.ei * (1 + 0.35 * nk);
      }
      const d = this.dark[i], bd = this.baseDark[i];
      d.color.copy(bd.c);
      if (nk > 0.001) d.color.lerp(this._cLinkNight, (bd.hasE ? 0.16 : 0.32) * nk);
      if (!bd.hasE) {
        d.emissive.copy(bd.e).lerp(this._cEmNight, nk);
        d.emissiveIntensity = nk * 0.32;
      } else {
        d.emissive.copy(bd.e);
        d.emissiveIntensity = bd.ei * (1 + 0.28 * nk);
      }
    }
  },
  post(t) { return 26 + t * 1.6; },
  _wM: new T3.Matrix4(), _wQ: new T3.Quaternion(), _wE: new T3.Euler(), _wP: new T3.Vector3(), _wS: new T3.Vector3(),
  rebuild() {
    while (this.group.children.length) { const c = this.group.children.pop(); c.dispose && c.dispose(); }
    const walls = Game.buildings.filter((b) => b.type === 'wall' && !b.dead);
    const by = {};
    for (const w of walls) (by[w.level] = by[w.level] || []).push(w);
    const at = (gx, gy) => { const s = inGrid(gx, gy) ? occ[idx(gx, gy)] : null; return s && s.type === 'wall' ? s : null; };
    const m = this._wM, q = this._wQ, e = this._wE, p = this._wP, s = this._wS;
    for (const tier in by) {
      const list = by[tier], t = Number(tier), T = WALL_TIERS[t - 1];
      const ph = this.post(t);
      const pw = T.geo === 'cyl' ? 15 : T.geo === 'rock' ? 22 : 20;
      const posts = new T3.InstancedMesh(this.geos[T.geo], this.mats[t - 1], list.length);
      const links = [], spikes = [], plinths = [], caps = [], crests = [];
      list.forEach((w, i) => {
        e.set(0, (w.id * 1.7) % 6.28 * (T.geo === 'box' ? 0 : 1), 0); q.setFromEuler(e);
        p.set(w.x - W / 2, 0, w.y - H / 2); s.set(pw, ph, pw);
        m.compose(p, q, s); posts.setMatrixAt(i, m);
        if (t >= 3) plinths.push([w.x, w.y, pw + 7, 4 + t * 0.35]);
        if (t >= 5) caps.push([w.x, w.y, pw + 4.5, ph - 1]);
        const r = at(w.gx + 1, w.gy), d = at(w.gx, w.gy + 1);
        if (r) links.push([w.x + CS / 2, w.y, CS - 8, Math.min(t, r.level), 0]);
        if (d) links.push([w.x, w.y + CS / 2, CS - 8, Math.min(t, d.level), 1]);
        if (T.spikes) {
          crests.push([w.x, w.y, ph + 3]);
          for (const [ox, oz] of [[-7, -7], [7, -7], [7, 7], [-7, 7]]) spikes.push([w.x + ox, w.y + oz, ph + 2]);
        }
      });
      posts.castShadow = !isMobile; posts.receiveShadow = true; this.group.add(posts);
      if (plinths.length) {
        const pm = new T3.InstancedMesh(this.geos.plinth, this.dark[t - 1], plinths.length);
        plinths.forEach(([x, y, w2, h2], i) => { q.identity(); p.set(x - W / 2, 0, y - H / 2); s.set(w2, h2, w2); m.compose(p, q, s); pm.setMatrixAt(i, m); });
        pm.receiveShadow = true; this.group.add(pm);
      }
      if (caps.length) {
        const cm = new T3.InstancedMesh(this.geos.cap, this.dark[t - 1], caps.length);
        caps.forEach(([x, y, w2, y2], i) => { q.identity(); p.set(x - W / 2, y2, y - H / 2); s.set(w2, 4.5, w2); m.compose(p, q, s); cm.setMatrixAt(i, m); });
        cm.castShadow = !isMobile; cm.receiveShadow = true; this.group.add(cm);
      }
      if (links.length) {
        const lm = new T3.InstancedMesh(this.geos.link, this.dark[t - 1], links.length);
        const thick = t >= 6 ? 15 : 12;
        links.forEach(([x, y, len, lt, dir], i) => {
          q.identity(); p.set(x - W / 2, 0, y - H / 2); const lh = this.post(lt) * (lt >= 6 ? 0.80 : 0.72);
          s.set(dir ? thick : len, lh, dir ? len : thick); m.compose(p, q, s); lm.setMatrixAt(i, m);
        });
        lm.castShadow = !isMobile; lm.receiveShadow = true; this.group.add(lm);
      }
      if (spikes.length) {
        const sm = new T3.InstancedMesh(this.geos.spike, this.mats[t - 1], spikes.length);
        spikes.forEach(([x, y, y2], i) => { q.identity(); p.set(x - W / 2, y2, y - H / 2); s.set(4.5, 9 + (t - 7) * 1.2, 4.5); m.compose(p, q, s); sm.setMatrixAt(i, m); });
        sm.castShadow = !isMobile; this.group.add(sm);
      }
      if (crests.length) {
        const crm = new T3.InstancedMesh(this.geos.crest, this.mats[t - 1], crests.length);
        crests.forEach(([x, y, y2], i) => { q.identity(); p.set(x - W / 2, y2, y - H / 2); s.set(7.5, 13 + (t - 7) * 2.0, 7.5); m.compose(p, q, s); crm.setMatrixAt(i, m); });
        crm.castShadow = !isMobile; this.group.add(crm);
      }
    }
    this.syncNight(typeof Weather !== 'undefined' ? Weather.nightK : 0);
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
    BuildFX.attach(b);
    Game.jobs.push({ kind: 'build', b, x: b.x, y: b.y, r: def.size * CS * 0.5 });
    assignWorkers();
    const mk = MATERIAL_OF[type] || 'wood';
    Audio.sfx(`build_${mk}`);
    burst(b.x, b.y, 2, 12, (DESTROY_PROFILE[mk] && DESTROY_PROFILE[mk].colors) || ['#6b4f2e', '#8a6a3e', '#3e2c18'], 95, 0.55);
    addRing(b.x, b.y, 6, def.size * CS * 0.6 + 14, 0xf4d27a, 0.4);
  }
  if (!free) {
    if (type === 'wall') Game.stats.wallsBuilt = (Game.stats.wallsBuilt || 0) + 1;
    else Game.stats.buildingsBuilt = (Game.stats.buildingsBuilt || 0) + 1;
    if (def.kind === 'trap') Game.stats.trapsPlaced = (Game.stats.trapsPlaced || 0) + 1;
    if (typeof Quests !== 'undefined') Quests.refreshBadge();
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
  if (b.siteFx) place(b.siteFx.g, b.x, b.y);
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
    Game.stats.wallsUpgraded = (Game.stats.wallsUpgraded || 0) + 1;
    if (typeof Quests !== 'undefined') Quests.refreshBadge();
    if (!quiet) { Audio.sfx(b.level >= 8 ? 'upgrade_big' : 'upgrade'); burst(b.x, b.y, 20, 12, ['#f4d27a', '#fff2c2'], 130, 0.55, { glow: true }); }
  } else {
    b.state = 'upgrade'; b.work = 0; b.need = 1.6 + b.level * 0.25;
    BuildFX.attach(b);
    Game.jobs.push({ kind: 'upgrade', b, x: b.x, y: b.y, r: b.size * CS * 0.5 });
    assignWorkers();
    Audio.sfx(`build_${MATERIAL_OF[b.type] || 'wood'}`);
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
  if (N.level === SKILL_UNLOCK.pulse) { news.unshift('Swarm Burst (Q) unlocked'); fresh.push('Swarm Burst skill'); }
  if (N.level === SKILL_UNLOCK.queen) { news.unshift("Queen's Decree (3) unlocked"); fresh.push("Queen's Decree skill"); }
  if (half > before.half) news.push('Workers are clearing new land');
  if (NestCfg.bldMaxLv(N.level) > before.cap) news.push(`Buildings up to Lv ${NestCfg.bldMaxLv(N.level)}`);
  if (NestCfg.wallMaxTier(N.level) > before.wall) news.push(`${WALL_TIERS[NestCfg.wallMaxTier(N.level) - 1].name} unlocked`);
  if (NestCfg.tier(N.level) > before.tier) news.push('The nest grows grander');
  UI.banner(`Nest Level ${N.level}`, news.slice(0, 3).join(' · ') || 'Stronger nest guard, ants and more health');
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
  if (typeof syncHeroes === 'function') syncHeroes();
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
  if (k === 'queen') syncQueenPortrait();
  afterPowerChange();
  UI.renderColony(); UI.refreshAll();
  queueSave();
  return true;
}
function queenConceptArt() {
  const eq = (Game.skins && Game.skins.equipped && Game.skins.equipped.queen) || 'default';
  if (eq !== 'default' && MODELS.SKINS.queen[eq] && MODELS.SKINS.queen[eq].art) return MODELS.SKINS.queen[eq].art;
  const qlv = (Game.ants && Game.ants.queen) || 0;
  if (qlv >= 15 && MODELS.SKINS.queen.royalviolet) return MODELS.SKINS.queen.royalviolet.art;
  if (qlv >= 5 && MODELS.SKINS.queen.moonjade) return MODELS.SKINS.queen.moonjade.art;
  if (qlv >= 1 && MODELS.SKINS.queen.sunfire) return MODELS.SKINS.queen.sunfire.art;
  return (MODELS.SKINS.queen.default && MODELS.SKINS.queen.default.art) || 'assets/queen.webp';
}
function syncQueenPortrait() {
  const src = queenConceptArt();
  const adv = document.querySelector('#advisor .adv-portrait img');
  if (adv && adv.getAttribute('src') !== src) adv.setAttribute('src', src);
  const daily = document.querySelector('#daily .daily-head img');
  if (daily && daily.getAttribute('src') !== src) daily.setAttribute('src', src);
}
function lightRadiusOf(b) { return BUILD.lighttower.radius + (b.level - 1) * 14 + (b.level >= 5 ? 25 : 0); }
function lightAuraBonus(x, y) {
  if (typeof Weather === 'undefined' || !Weather.isNightFX()) return 0;
  let best = 0;
  for (const b of Game.buildings) {
    if (b.dead || b.state === 'build' || b.type !== 'lighttower') continue;
    if (dist(x, y, b.x, b.y) <= lightRadiusOf(b)) {
      const bonus = BUILD.lighttower.aura + 0.02 * (b.level - 1) + (b.level >= 10 ? 0.06 : 0);
      if (bonus > best) best = bonus;
    }
  }
  return best;
}
function computeBuffs() {
  const B = { reward: 0, heal: 0, soldier: 0, pulse: 0, dmg: 0, coin: 0 };
  for (const b of Game.buildings) {
    if (b.dead || b.state === 'build') continue;
    if (b.type === 'granary') B.reward += BuffCfg.granary(b.level) + (b.level >= 5 ? 0.04 : 0) + (b.level >= 10 ? 0.06 : 0);
    else if (b.type === 'dew') B.heal += BuffCfg.dew(b.level) * (b.level >= 10 ? 1.25 : 1);
    else if (b.type === 'brood') { B.soldier += BuffCfg.brood(b.level) + (b.level >= 5 ? 0.04 : 0) + (b.level >= 10 ? 0.06 : 0); B.pulse += b.level; }
    else if (b.type === 'jelly') {
      const j = BuffCfg.jelly(b.level) + (b.level >= 5 ? 0.03 : 0) + (b.level >= 10 ? 0.05 : 0);
      B.dmg += j; B.coin += j;
    }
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
  if (typeof Leaderboard !== 'undefined' && Leaderboard.syncWeekly) Leaderboard.syncWeekly(p);
  UI.refreshPower && UI.refreshPower();
  if (typeof UIShell !== 'undefined' && UIShell.refreshHUD) UIShell.refreshHUD();
  if (typeof Quests !== 'undefined') Quests.refreshBadge();
  if (typeof Story !== 'undefined') Story.refreshBadge();
  clearTimeout(powerT); powerT = setTimeout(() => Leaderboard.submit(Game.stats.bestPower), 2500);
  if (typeof CloudSync !== 'undefined') CloudSync.queuePublish(2200);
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
  BuildFX.clear(b);
  if (b.obj) disposeObj(b.obj);
  if (b.type === 'wall') Game.wallsDirty = true;
  rebuildOcc();
  if (Game.selected === b) UI.closePanel();
}
function isEco(b) { return BUILD[b.type].kind === 'eco'; }
function prodRate(b) {
  const wMul = typeof Weather !== 'undefined' ? Weather.ecoMul() : 1;
  const lvEco = b.level >= 10 ? 1.20 : b.level >= 5 ? 1.10 : 1;
  return ProdCfg.rate(BUILD[b.type], b.level) * (1 + AntCfg.prodBonus(Game.ants.worker)) * wMul * lvEco;
}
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
    b.state = 'ready'; b.pop = 0.52;
    BuildFX.clear(b);
    const mk = MATERIAL_OF[b.type] || 'wood', dp = DESTROY_PROFILE[mk];
    Audio.sfx('build'); Audio.sfx(`build_${mk}`);
    burst(b.x, b.y, 12, 22, dp ? dp.colors : ['#f4d27a', '#8a6a3e', '#9ccc55'], 155, 0.65, { glow: !!(dp && dp.glow) });
    addRing(b.x, b.y, 8, 66, 0x9ccc55, 0.45);
  } else if (job.kind === 'upgrade') {
    b.level++; b.state = 'ready'; b.pop = 0.58; applyLevelStats(b);
    BuildFX.clear(b);
    setBuildingModel(b);
    const mk = MATERIAL_OF[b.type] || 'wood', dp = DESTROY_PROFILE[mk];
    const milestone = b.level === 3 || b.level === 5 || b.level === 10;
    Audio.sfx(milestone ? 'upgrade_big' : 'upgrade');
    burst(b.x, b.y, 22, milestone ? 34 : 24, ['#f4d27a', '#f4b43e', '#fff2c2', ...(dp ? dp.colors.slice(0, 2) : [])], milestone ? 200 : 165, 0.78, { glow: true });
    addRing(b.x, b.y, 10, milestone ? 105 : 82, milestone ? 0xffe488 : 0xf4b43e, 0.62);
    if (b.level === 5 || b.level === 10) {
      const perks = BLD_PERKS[b.type] || [];
      const hit = perks.find(([lv]) => lv === b.level);
      if (hit) UI.toast(`${BUILD[b.type].name} Lv ${b.level}: ${hit[1]}`);
    }
    if (Game.selected === b) UI.openPanel(b);
  }
  assignWorkers();
  queueSave();
}
function finishAllJobs() { for (const j of [...Game.jobs]) finishJob(j); Jungle.finishClear(true); for (const b of Game.buildings) { BuildFX.clear(b); if (b.obj && b.state === 'ready') b.obj.scale.setScalar(BS); } }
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
      if (Math.random() < dt * 5) {
        Audio.sfx('dig');
        const leafy = w.job.kind === 'clear';
        const mk = !leafy && w.job.b ? MATERIAL_OF[w.job.b.type] : null;
        const dp = mk && DESTROY_PROFILE[mk];
        const cols = leafy ? ['#5f9a34', '#88b43c', '#3f6d22'] : (dp ? dp.colors : ['#7a5a38', '#5d4426', '#a1824c']);
        burst(w.x + rand(-6, 6), w.y + rand(-6, 6), leafy ? 8 : 5, 3, cols, 70, 0.42, { glow: !!(dp && dp.glow) });
      }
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
  if ((Game.mode === 'menu' && !Game.buildings.length) || Game.mode === 'pvp') return;
  const data = { v: 5, coins: Math.floor(Game.coins), nest: Game.nest.level, royal: Game.royal, battle: Game.battle, retry: Game.retry || 0, stats: Game.stats,
    ants: Game.ants, tips: Advisor.seen, tut: Advisor.tut,
    firstPrep: Game.firstPrep || 'done',
    skins: Game.skins, questsClaimed: Game.questsClaimed, achClaimed: Game.achClaimed,
    storyClaimed: Game.storyClaimed, storySeen: Game.storySeen, weekly: Game.weekly,
    daily: Game.daily || Daily.read(),
    profile: Game.profile,
    army: Game.army,
    pvp: Game.pvp ? { rating: Game.pvp.rating || 1000, wins: Game.pvp.wins || 0, losses: Game.pvp.losses || 0, lastRivalIdx: Game.pvp.lastRivalIdx ?? -1 } : undefined,
    selectedBattleMode: Game.selectedBattleMode || 'colony',
    season: typeof Weather !== 'undefined' ? Weather.cur : 'spring',
    seasonLeft: typeof Weather !== 'undefined' ? Weather.left : 2,
    b: Game.buildings.map((b) => [b.type, b.gx, b.gy, b.level, Math.floor(b.stored || 0)]) };
  Store.set(SAVE_KEY, JSON.stringify(data));
}
function readSave() {
  try {
    const d = JSON.parse(Store.get(SAVE_KEY) || 'null');
    if (d && d.v === 5) return d;
    const v4 = JSON.parse(Store.get(OLD_SAVE_KEY) || 'null');
    if (v4 && v4.v === 4) return Object.assign(v4, { v: 5 });
    const o = JSON.parse(Store.get(LEGACY_SAVE_KEY) || 'null');           // carry a V3 kingdom forward
    if (o && o.v === 3) return Object.assign(o, { v: 5, royal: 0, ants: null, tips: {}, tut: 99 });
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
function startBattle(skipTransition = false) {
  if (Game.mode !== 'build') return;
  Audio.init();
  if (!skipTransition && typeof LeafTransitionController !== 'undefined') {
    if (LeafTransitionController.isBusy()) return;
    Game.placing = null; clearGhost(); UI.closePanel(); UI.closeShop();
    if ($('prep-modal')) $('prep-modal').classList.add('hidden');
    if ($('prep-bar')) $('prep-bar').classList.add('hidden');
    const w = Game.battle;
    const sDef = typeof Weather !== 'undefined' ? Weather.def() : null;
    const sub = `Battle ${w}` + (sDef && sDef.id !== 'spring' ? ` · ${sDef.season}` : '');
    Audio.sfx('leaf');
    LeafTransitionController.play({
      mode: 'toDefense',
      title: 'DEFEND THE KINGDOM!',
      subtitle: sub,
      onCovered: () => {
        startBattle(true);
        syncVisuals();
        renderer.render(scene, camera);
      },
    });
    return;
  }
  finishAllJobs();
  Game.placing = null; clearGhost(); UI.closePanel(); UI.closeShop();
  if ($('prep-modal')) $('prep-modal').classList.add('hidden');
  if (Game.firstPrep === 'preparing' || Game.firstPrep === 'pending') {
    Game.firstPrep = 'done';
    UI.refreshPrepBar();
    saveGame();
  }
  const w = Game.battle;
  Game.spawnQueue = makeBattle(w);
  Game.battleTime = 0;
  Game.battleStats = { coins: 0, kills: 0, lost: 0, total: Math.max(1, Game.buildings.filter((b) => b.type !== 'wall' && BUILD[b.type].kind !== 'trap').length), count: Game.spawnQueue.length };
  Game.nest.hp = Game.nest.maxHp;
  for (const b of Game.buildings) {
    b.armed = true; b.sapT = 0; b.beamT = 0; b.beamTarget = null; b.cd = rand(0, 0.3); b.respawnT = 0; b.cloudT = 0; b.fallT = 0;
    b.rearmT = 0; b.rearmedOnce = false;
    b.charges = (BUILD[b.type].charges || 0) + (b.type === 'amberspike' ? (b.level >= 5 ? 1 : 0) + (b.level >= 10 ? 1 : 0) : 0);
  }
  computeBuffs();
  Game.nest.respawnT = 0;
  Game.advisorFlags = {};
  Game.pulseCd = 6;
  Game.skills = { soldier: 0, leader: 0, queen: 0 };
  Game.buffTimers = { soldierRally: 0 };
  Game.mode = 'battle';
  if (typeof Weather !== 'undefined') { Weather._previewNight = false; Weather.apply(); }
  rebuildOcc(); refreshFields();
  Audio.sfx('horn');
  const boss = Game.spawnQueue.find((q) => ENEMY[q.type].boss);
  const sDef = typeof Weather !== 'undefined' ? Weather.def() : null;
  const wTag = sDef && sDef.id !== 'spring' ? ` · ${sDef.season}: ${sDef.name}` : '';
  UI.banner(`Battle ${w}`, (boss ? `${ENEMY[boss.type].name} is coming` : `${Game.spawnQueue.length} raiders from ${BattleCfg.sides(w)} sides`) + wTag);
  if (boss) setTimeout(() => Audio.sfx('boss'), 2500);
  const nu = Game.spawnQueue.find((q) => !Game.stats.seen[q.type]);
  if (nu) Advisor.say('enemy', { what: ENEMY[nu.type].name }, true);
  else if (boss) Advisor.say('boss', { what: ENEMY[boss.type].name }, true);
  for (const q of Game.spawnQueue) Game.stats.seen[q.type] = 1;
  syncHeroes();
  UI.refreshAll();
}
const ELITE_RING_MAT = new T3.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55, depthWrite: false });
ELITE_RING_MAT._shared = true;
const _ELITE_TINT = new T3.Color(0x6a2a10);
function spawnEnemy(type, ang, elite = false) {
  const def = ENEMY[type], w = Game.battle;
  const p = spawnPoint(ang);
  const hp = def.hp * BattleCfg.hpMul(w) * (def.boss ? 1 + 0.015 * Math.max(0, w - 10) : 1) * (1 - Math.min(0.5, 0.08 * (Game.retry || 0))) * (elite ? 2.2 : 1);
  const spMul = typeof Weather !== 'undefined' ? Weather.enemySpeedMul() : 1;
  const e = {
    id: Game.nextId++, type, x: p.x, y: p.y, ang: Math.atan2(NEST.y - p.y, NEST.x - p.x),
    hp, maxHp: hp, dmgMul: BattleCfg.dmgMul(w), speed: def.speed * rand(0.92, 1.08) * spMul,
    slowT: 0, slowF: 1, hitT: 0, knock: 0, walk: rand(0, 6), atkT: rand(0.1, 0.5), attacking: false, target: null, blocker: null,
    ox: rand(-9, 9), oy: rand(-9, 9), elite, burnT: 0, burnDps: 0, stunT: 0,
  };
  if (elite) e.dmgMul *= 1.5;
  e.scale = def.scale * (elite ? 1.15 : 1);
  e.obj = MODELS.enemy(type); e.obj.scale.setScalar(e.scale); e.obj.rotation.order = 'YXZ';
  if (elite) {   // veteran raider: dark-gold shell and a smouldering aura
    e.obj.userData.mats.forEach((m, i) => { m.color.lerp(_ELITE_TINT, 0.35); e.obj.userData.baseEmissive[i] = 0x3a1600; e.obj.userData.baseEI[i] = 0.5; });
    const ring = new T3.Mesh(MODELS.GEO.torus, ELITE_RING_MAT);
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
  gainCoins(def.coin * BattleCfg.coinMul(Game.battle) * lateEcoMul() * (e.elite ? 2.5 : 1) * (1 + (Game.buffs.coin || 0)), e.x, e.y, enemyHeight(e) + 20);
  Audio.sfx('die'); Audio.sfx('coin');
  const h = enemyHeight(e);
  burst(e.x, e.y, h + 8, def.boss ? 70 : 14, ['#2a211b', '#9ccc55', '#5a4a3e', '#c9b27a'], def.boss ? 260 : 150, def.boss ? 1.2 : 0.6);
  burst(e.x, e.y, h + 10, def.boss ? 40 : 8, ['#fff1b8', '#ffd36a', '#ff9a3c'], def.boss ? 300 : 170, 0.45, { glow: true, size: [1.6, 3.4], grav: 300 });
  addRing(e.x, e.y, 4, def.boss ? 120 : 26 + def.size * 0.6, 0xd9c49a, 0.35, 1.5);
  if (e.elite) { addRing(e.x, e.y, 6, 70, 0xffc24a, 0.55); addFloater('ELITE DOWN', e.x, e.y, h + 50, '#ffcf6a', 1.2, 18); }
  if (def.boss) {
    Game.shake = 16; addRing(e.x, e.y, 20, 220, 0xff9a3c, 1.0); FX.flash(0.55); FX.slowmo(1.1, 0.3);
    Game.stats.bossKills = (Game.stats.bossKills || 0) + 1;
    if (Game.battle >= 25) Game.stats.lv25BossKilled = 1;
    Game.weekly.bosses = (Game.weekly.bosses || 0) + 1;
    if (typeof Quests !== 'undefined') Quests.refreshBadge();
  }
  FX.kill(e);
  if (e.obj.userData.aura) e.obj.userData.aura.visible = false;
  Game.corpses.push({ obj: e.obj, t: 0, air: !!def.air, h, scale: e.scale });
}
function damageStructure(s, dmg) {
  if (s.dead || Game.mode !== 'battle') return;
  s.hp -= dmg; s.hitT = 0.25;
  if (s.type === 'nest') {
    s.flash = 0.2; Audio.sfx('nesthit'); FX.hurt(dmg / s.maxHp);
    if (s.hp < s.maxHp * 0.4 && !Game.advisorFlags.low) { Game.advisorFlags.low = 1; Advisor.say(Game.nest.level >= SKILL_UNLOCK.pulse && Game.pulseCd <= 0 ? 'swarm' : 'lownest', {}, true); }
    if (s.hp <= 0) { s.hp = 0; endBattle(false); }
    return;
  }
  if (s.hp <= 0) destroyStructure(s);
}
function destroyStructure(s) {
  s.dead = true; s.hp = 0;
  BuildFX.clear(s);
  if (s.obj) s.obj.visible = false;
  for (const sd of s.soldiers) scene.remove(sd.obj);
  s.soldiers = [];
  const matKey = s.type === 'wall' ? (WALL_MAT_OF[(s.level || 1) - 1] || 'stone') : (MATERIAL_OF[s.type] || 'wood');
  const prof = DESTROY_PROFILE[matKey] || DESTROY_PROFILE.wood;
  if (s.type === 'wall' && !Game.advisorFlags.wall) { Game.advisorFlags.wall = 1; Advisor.say('wall'); }
  if (s.type === 'wall') {
    Audio.sfx(prof.sfx);
    burst(s.x, s.y, 14, 18, prof.colors, 165, 0.72, { glow: prof.glow });
    addRing(s.x, s.y, 4, 24, prof.rubbleCol, 0.32);
    const T = WALL_TIERS[(s.level || 1) - 1] || WALL_TIERS[0];
    if (WallRender.geos && WallRender.mats[s.level - 1]) {
      const pw = T.geo === 'cyl' ? 15 : T.geo === 'rock' ? 22 : 20;
      const wreck = new T3.Mesh(WallRender.geos[T.geo], WallRender.mats[s.level - 1]);
      wreck.scale.set(pw, WallRender.post(s.level), pw);
      place(wreck, s.x, s.y);
      scene.add(wreck);
      Game.destroying.push({ obj: wreck, t: 0, dur: 0.55, rx: rand(-1, 1) * 1.1, rz: rand(-1, 1) * 1.1, sy0: WallRender.post(s.level), sx0: pw });
    }
  } else {
    Audio.sfx('crash'); Audio.sfx(prof.sfx); Game.shake = Math.max(Game.shake, 4.5);
    burst(s.x, s.y, 22, 38, prof.colors, 235, 0.92, { glow: prof.glow });
    addRing(s.x, s.y, 8, (BUILD[s.type]?.size || 2) * CS * 0.58 + 18, prof.rubbleCol, 0.45);
    if (s.obj) {
      const wreck = s.obj.clone(true);
      wreck.visible = true;
      place(wreck, s.x, s.y);
      scene.add(wreck);
      Game.destroying.push({ obj: wreck, t: 0, dur: 0.7, rx: rand(-0.9, 0.9), rz: rand(-0.9, 0.9), sy0: BS, sx0: BS });
    }
    const rg = new T3.Group();
    const rMat = RUBBLE_MATS[prof.rubbleCol] || (RUBBLE_MATS[prof.rubbleCol] = MODELS.mat(prof.rubbleCol, { rough: 0.92 }));
    const count = 4;
    for (let i = 0; i < count; i++) {
      const c = new T3.Mesh(MODELS.GEO.rock, rMat);
      const a = (i / count) * Math.PI * 2 + rand(-0.3, 0.3), d = rand(6, 16);
      c.position.set(Math.cos(a) * d, rand(2, 5), Math.sin(a) * d);
      c.scale.set(rand(8, 15), rand(4, 8), rand(8, 14));
      c.rotation.set(rand(0, 2), rand(0, 6), rand(0, 2));
      rg.add(c);
    }
    place(rg, s.x, s.y);
    scene.add(rg);
    s.rubble = rg;
    if (Game.battleStats) Game.battleStats.lost++;
  }
  rebuildOcc();
  if (s.type === 'wall') Game.wallsDirty = true;
}
function updateDestroying(dt) {
  if (!Game.destroying.length) return;
  for (const d of Game.destroying) {
    d.t += dt;
    const k = clamp(d.t / d.dur, 0, 1);
    const e = k * k;
    d.obj.rotation.x = d.rx * e * 0.95;
    d.obj.rotation.z = d.rz * e * 0.95;
    d.obj.position.y = -e * 28;
    const scY = Math.max(0.15, 1 - e * 0.78);
    d.obj.scale.set(d.sx0 * (1 + 0.08 * e), d.sy0 * scY, d.sx0 * (1 + 0.08 * e));
  }
  const keep = [];
  for (const d of Game.destroying) {
    if (d.t >= d.dur) scene.remove(d.obj);
    else keep.push(d);
  }
  Game.destroying = keep;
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
const _mwV = new T3.Vector3(), _mwOut = { x: 0, y: 0, h: 40 };
function muzzleWorld(b) {
  const ud = b.obj.userData;
  if (!ud.turret || !ud.muzzle) { _mwOut.x = b.x; _mwOut.y = b.y; _mwOut.h = 40; return _mwOut; }
  b.obj.updateMatrixWorld(true);
  _mwV.copy(ud.muzzle); ud.turret.localToWorld(_mwV);
  _mwOut.x = _mwV.x + W / 2; _mwOut.y = _mwV.z + H / 2; _mwOut.h = _mwV.y;
  return _mwOut;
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
  const def = BUILD[b.type];
  const dmg = def.dmg * lvMul.dmg(b.level) * (typeof Weather !== 'undefined' ? Weather.dmgMul(b.type) : 1) * (1 + lightAuraBonus(b.x, b.y));
  const m = muzzleWorld(b);
  const th = enemyHeight(t) + 10 * ENEMY[t.type].scale;
  if (b.type === 'catapult' || b.type === 'mortar') {
    const flight = b.type === 'mortar' ? 1.1 : 0.55;
    const lead = t.slowF * t.speed * flight * 0.6, a = t.ang;
    const extraSplash = b.type === 'mortar' && b.level >= 5 ? 18 : 0;
    addShot({
      kind: b.type === 'mortar' ? 'seed' : 'pebble',
      x0: m.x, y0: m.y, h0: m.h, x1: t.x + Math.cos(a) * lead, y1: t.y + Math.sin(a) * lead, h1: 4,
      t: 0, dur: flight, dmg, splash: def.splash + (b.level - 1) * 2 + extraSplash, arc: b.type === 'mortar' ? 260 : 130,
      stun: b.type === 'catapult' && b.level >= 5 ? 0.4 : 0,
      cluster: b.type === 'catapult' && b.level >= 10,
      burn: b.type === 'mortar' && b.level >= 10 ? 22 * lvMul.dmg(b.level) : 0,
    });
    Audio.sfx(b.type === 'mortar' ? 'mortar' : 'throw');
    if (b.type === 'mortar') burst(m.x, m.y, m.h, 8, ['#8a7a66', '#c9b27a'], 90, 0.5);
  } else if (b.type === 'spitter') {
    const pierce = b.level >= 10;
    addShot({ kind: 'acid', x: m.x, y: m.y, h: m.h, target: t, th, speed: def.speed, dmg, pierce });
    if (b.level >= 5) {
      const t2 = pickTarget(b.x, b.y, rangeOf(b), def.air, { exclude: [t] });
      if (t2) addShot({ kind: 'acid', x: m.x, y: m.y, h: m.h, target: t2, th: enemyHeight(t2) + 10 * ENEMY[t2.type].scale, speed: def.speed, dmg: dmg * 0.55, pierce });
    }
    Audio.sfx('spit');
    burst(m.x, m.y, m.h, 3, ['#b8f06a', '#e9ffb0'], 60, 0.25, { glow: true, size: [1.5, 3] });
  } else if (b.type === 'resin') {
    const wide = b.level >= 5 ? 1.25 : 1, slow = b.level >= 5 ? def.slow * 0.85 : def.slow;
    addShot({ kind: 'resin', x: m.x, y: m.y, h: m.h, target: t, th, speed: def.speed, dmg, slow, slowTime: def.slowTime, splash: def.splash * wide, burn: b.level >= 10 ? 14 * lvMul.dmg(b.level) : 0 });
    Audio.sfx('resin');
  } else if (b.type === 'stinger') {
    const bonusAirBoss = b.level >= 10 && (ENEMY[t.type].air || ENEMY[t.type].boss) ? 1.35 : 1;
    addShot({ kind: 'needle', x: m.x, y: m.y, h: m.h, target: t, th, speed: def.speed, dmg: dmg * (ENEMY[t.type].air ? def.airBonus : 1) * bonusAirBoss, skewer: b.level >= 5 });
    Audio.sfx('sting');
  } else if (b.type === 'lantern') {
    const hits = [t];
    let cur = t;
    const chainCap = def.chain + Math.floor((b.level - 1) / 4) + (b.level >= 5 ? 1 : 0) + (typeof Weather !== 'undefined' ? Weather.lanternChain() : 0);
    for (let i = 1; i < chainCap; i++) {
      let nx = null, nd = 150;
      for (const e of Game.enemies) { if (e.dead || hits.includes(e)) continue; const d = dist(cur.x, cur.y, e.x, e.y); if (d < nd) { nd = d; nx = e; } }
      if (!nx) break; hits.push(nx); cur = nx;
    }
    let from = { x: m.x, y: m.y, h: m.h };
    hits.forEach((e, i) => {
      const to = { x: e.x, y: e.y, h: enemyHeight(e) + 12 };
      addBeam(from, to, 0xeaff7a, 0.16, 2.6); addBeam(from, to, 0xffffff, 0.1, 1);
      burst(to.x, to.y, to.h, 5, ['#eaff7a', '#ffffff'], 90, 0.25, { glow: true });
      if (i === 0 && b.level >= 10) e.stunT = Math.max(e.stunT, 0.35);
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
  const rampT = b.level >= 5 ? 2.1 : 3.0;
  const ramp = 1 + (def.ramp - 1) * clamp(b.beamT / rampT, 0, 1);
  const dps = def.dmg * lvMul.dmg(b.level) * ramp * (typeof Weather !== 'undefined' ? Weather.dmgMul('lens') : 1) * (1 + lightAuraBonus(b.x, b.y));
  t.hp -= dps * dt; t.hitT = 0.06;
  b.cd -= dt;
  if (b.cd <= 0) {
    b.cd = 0.08;
    const m = muzzleWorld(b), to = { x: t.x, y: t.y, h: enemyHeight(t) + 12 };
    addBeam(m, to, ramp > 4 ? 0xffffff : 0xffe08a, 0.1, 1.6 + ramp * 0.6);
    burst(to.x, to.y, to.h, 2, ['#ffe08a', '#fff'], 60, 0.2, { glow: true });
    Audio.sfx('beam');
    if (Settings.numbers && Math.random() < 0.15) addFloater(fmt(dps * 0.4), t.x, t.y, to.h + 20, '#ffe08a', 0.5, 13);
    if (b.level >= 10 && Math.random() < 0.18) {
      addRing(to.x, to.y, 4, 72, 0xfff0b0, 0.3);
      for (const o of Game.enemies) if (!o.dead && o !== t && dist(o.x, o.y, to.x, to.y) <= 72) damageEnemy(o, dps * 0.18, '#fff0b0');
    }
  }
  if (t.hp <= 0) killEnemy(t);
}
function checkTrapRearm(b, dt) {
  if (b.armed || b.level < 10 || b.rearmedOnce) return;
  if (b.sapT > 0 || b.cloudT > 0 || b.fallT > 0) return;
  if (!b.rearmT) b.rearmT = 6.0;
  b.rearmT -= dt;
  if (b.rearmT <= 0) {
    b.armed = true; b.rearmedOnce = true; b.rearmT = 0; b.pop = 0.55;
    if (b.type === 'amberspike') b.charges = (BUILD.amberspike.charges || 2) + 2;
    Audio.sfx('upgrade');
    addRing(b.x, b.y, 4, 38, 0xffd36a, 0.4);
    burst(b.x, b.y, 8, 12, ['#ffd36a', '#fff2c2'], 90, 0.45, { glow: true });
  }
}
function updateTrap(b, dt) {
  const def = BUILD[b.type];
  const rMul = b.level >= 5 ? 1.20 : 1.0;
  if (b.type === 'thorn') {
    if (!b.armed) { checkTrapRearm(b, dt); return; }
    for (const e of Game.enemies) {
      if (e.dead || ENEMY[e.type].air) continue;
      if (dist(e.x, e.y, b.x, b.y) < 22) {
        b.armed = false; b.pop = 0.6;
        const rad = def.radius * rMul;
        Audio.sfx('trap');
        burst(b.x, b.y, 6, 18, ['#8a5a2a', '#c9b27a', '#3e2c18'], 180, 0.5);
        addRing(b.x, b.y, 6, rad, 0xd89a5a, 0.35);
        for (const o of Game.enemies) if (!o.dead && !ENEMY[o.type].air && dist(o.x, o.y, b.x, b.y) <= rad) damageEnemy(o, def.dmg * lvMul.dmg(b.level), '#ffb08a');
        break;
      }
    }
  } else if (b.type === 'sap') {
    const rad = def.radius * rMul;
    if (b.armed) {
      for (const e of Game.enemies) if (!e.dead && !ENEMY[e.type].air && dist(e.x, e.y, b.x, b.y) < 26) { b.armed = false; b.sapT = def.duration * (1 + 0.12 * (b.level - 1)); Audio.sfx('resin'); addRing(b.x, b.y, 6, rad, 0xf4b43e, 0.4); break; }
    } else if (b.sapT > 0) {
      b.sapT -= dt;
      for (const e of Game.enemies) if (!e.dead && !ENEMY[e.type].air && dist(e.x, e.y, b.x, b.y) <= rad) { e.slowF = Math.min(e.slowF, def.slow); e.slowT = Math.max(e.slowT, 0.25); }
    } else checkTrapRearm(b, dt);
  } else updateTrap2(b, dt, def, rMul);
}
function groundNear(x, y, r) { return Game.enemies.filter((e) => !e.dead && !ENEMY[e.type].air && dist(e.x, e.y, x, y) <= r + ENEMY[e.type].size * 0.3); }
function stepsOn(b, r, air = false) { return Game.enemies.some((e) => !e.dead && !!ENEMY[e.type].air === air && dist(e.x, e.y, b.x, b.y) < r); }
function updateTrap2(b, dt, def, rMul = 1.0) {
  const m = lvMul.dmg(b.level);
  const rad = (def.radius || 40) * rMul;
  if (b.type === 'spore') {
    if (b.armed && stepsOn(b, 24)) { b.armed = false; b.pop = 0.6; b.cloudT = def.duration * (1 + 0.12 * (b.level - 1)); Audio.sfx('splat'); addRing(b.x, b.y, 6, rad, 0xb8d86a, 0.5); }
    if (b.cloudT > 0) {
      b.cloudT -= dt;
      if (Math.random() < dt * 14) burst(b.x + rand(-rad, rad) * 0.6, b.y + rand(-rad, rad) * 0.6, rand(6, 26), 2, ['#c9d88a', '#9fb85a', '#e6efc0'], 30, 1.0, { size: [3, 6] });
      for (const e of groundNear(b.x, b.y, rad)) { e.hp -= def.dps * m * dt * (1 + Game.buffs.dmg); e.hitT = Math.max(e.hitT, 0.03); if (e.hp <= 0) killEnemy(e); }
    } else checkTrapRearm(b, dt);
  } else if (b.type === 'snap') {
    if (!b.armed) { checkTrapRearm(b, dt); return; }
    const near = groundNear(b.x, b.y, def.radius);
    if (near.length) {
      const big = near.sort((p, q) => q.maxHp - p.maxHp)[0];
      b.armed = false; b.pop = 0.7; Audio.sfx('trap'); Game.shake = Math.max(Game.shake, 4);
      burst(big.x, big.y, 10, 22, ['#6f8f2a', '#c9e07a', '#3e2c18'], 200, 0.5);
      damageEnemy(big, def.dmg * m, '#c9e07a', { pierce: true }); big.stunT = Math.max(big.stunT, b.level >= 5 ? 2.0 : 1.2);
    }
  } else if (b.type === 'ember') {
    if (!b.armed) { checkTrapRearm(b, dt); return; }
    if (!stepsOn(b, 24)) return;
    b.armed = false; b.pop = 0.7; Audio.sfx('explode'); Game.shake = Math.max(Game.shake, 3); FX.flash(0.18, '#ffb060');
    burst(b.x, b.y, 6, 36, ['#ff9a3c', '#ffd36a', '#ff5a1a', '#3e2c18'], 230, 0.7, { glow: true });
    addRing(b.x, b.y, 6, rad, 0xff7a2a, 0.45);
    for (const e of groundNear(b.x, b.y, rad)) { damageEnemy(e, def.dmg * m, '#ffb08a'); e.burnT = def.burnTime; e.burnDps = Math.max(e.burnDps, def.burn * m); }
  } else if (b.type === 'web') {
    if (!b.armed) { checkTrapRearm(b, dt); return; }
    const fl = Game.enemies.filter((e) => !e.dead && ENEMY[e.type].air && dist(e.x, e.y, b.x, b.y) <= rad);
    if (!fl.length) return;
    b.armed = false; b.pop = 0.6; Audio.sfx('resin');
    addRing(b.x, b.y, 40, rad, 0xf2f2e6, 0.5);
    for (const e of fl) { damageEnemy(e, def.dmg * m, '#f2f2e6'); e.stunT = Math.max(e.stunT, def.stun * (1 + 0.1 * (b.level - 1))); burst(e.x, e.y, enemyHeight(e), 8, ['#ffffff', '#e8e4d4'], 60, 0.6); }
  } else if (b.type === 'rockfall') {
    if (b.armed && stepsOn(b, 26)) { b.armed = false; b.fallT = def.delay; Audio.sfx('dig'); }
    if (b.fallT > 0) {
      b.fallT -= dt;
      if (b.fallT <= 0) {
        b.pop = 0.8; Audio.sfx('boom'); Audio.sfx('crash'); Game.shake = Math.max(Game.shake, 9); FX.flash(0.15, '#fff0d0');
        burst(b.x, b.y, 60, 40, ['#8d8a84', '#6b5130', '#a1824c', '#5a5650'], 260, 0.8);
        addRing(b.x, b.y, 8, rad, 0xb8b0a0, 0.55);
        for (const e of groundNear(b.x, b.y, rad)) { damageEnemy(e, def.dmg * m, '#e0d6c4'); e.stunT = Math.max(e.stunT, 0.8); }
      }
    } else checkTrapRearm(b, dt);
  } else if (b.type === 'amberspike') {
    b.cd -= dt;
    if (b.charges <= 0) { checkTrapRearm(b, dt); return; }
    if (b.cd > 0 || !stepsOn(b, 26)) return;
    b.charges--; b.cd = 1.3; b.pop = 0.5; if (b.charges <= 0) b.armed = false;
    Audio.sfx('trap');
    burst(b.x, b.y, 8, 16, ['#f4b43e', '#ffd36a', '#c9821c'], 170, 0.45, { glow: true });
    addRing(b.x, b.y, 6, def.radius, 0xf4b43e, 0.35);
    for (const e of groundNear(b.x, b.y, def.radius)) damageEnemy(e, def.dmg * m, '#ffd36a');
  }
}
function dewHeal(b, dt) {
  const hp = BuffCfg.dew(b.level) * (b.level >= 10 ? 1.25 : 1) * dt;
  const rad = b.level >= 5 ? 340 : 260;
  const N = Game.nest;
  if (N.hp > 0 && N.hp < N.maxHp && dist(b.x, b.y, N.x, N.y) < 420) N.hp = Math.min(N.maxHp, N.hp + hp);
  for (const o of Game.buildings) if (!o.dead && o.hp < o.maxHp && dist(b.x, b.y, o.x, o.y) < rad) o.hp = Math.min(o.maxHp, o.hp + hp * 0.6);
  if (Math.random() < dt * 3) burst(b.x, b.y, 40, 2, ['#bfe8ff', '#ffffff'], 40, 0.6, { glow: true, size: [1.5, 3] });
}
function updateBarracks(b, dt) {
  const def = BUILD.barracks, L = b.level;
  const rally = Game.buffTimers.soldierRally > 0 ? 1.65 : 1;
  const nestMul = antNestScale();
  const boost = 1 + AntCfg.barracksBonus(Math.max(1, Game.ants.soldier)) + (Game.buffs.soldier || 0);
  const hpBonus = L >= 5 ? 1.18 : 1;
  updateSquad(b, dt, {
    want: def.count + Math.floor((L - 1) / 3),
    hp: def.soldierHp * lvMul.hp(L) * nestMul * boost * hpBonus,
    dmg: def.soldierDmg * lvMul.dmg(L) * nestMul * boost * rally,
    reach: def.reach, respawn: def.respawn, ring: 52, door: 34, scale: 1.45,
    cleave: L >= 5, ignite: L >= 10,
  });
}
function updateNestSquad(dt) {
  const lv = Game.ants.soldier, N = Game.nest;
  if (!lv && !N.soldiers.length) return;
  const rally = Game.buffTimers.soldierRally > 0 ? 1.65 : 1;
  const boost = 1 + (Game.buffs.soldier || 0);
  const r = MODELS.NEST_R[nestTier - 1] * NestCfg.scale(N.level);
  const baseLv = Math.max(1, lv);
  updateSquad(N, dt, { want: lv ? AntCfg.soldierCount(lv) : 0, hp: AntCfg.soldierHp(baseLv) * boost, dmg: AntCfg.soldierDmg(baseLv) * boost * rally, reach: r + 190, respawn: 6, ring: r + 26, door: r, scale: 1.5 });
}
function updateSquad(b, dt, o) {
  const rally = Game.buffTimers.soldierRally > 0;
  let coreCount = 0;
  b.soldiers = b.soldiers.filter((s) => {
    if (s.tempT !== undefined) {
      s.tempT -= dt;
      if (s.tempT <= 0) { scene.remove(s.obj); burst(s.x, s.y, 10, 6, ['#ffd36a', '#ef7a3c'], 90, 0.4, { glow: true }); s.dead = true; return false; }
    }
    if (s.hp <= 0) {
      burst(s.x, s.y, 6, 12, ['#8e2414', '#3a0e06', '#6b4f2e'], 110, 0.5);
      Game.corpses.push({ obj: s.obj, t: 0, air: false, h: 0, scale: o.scale });
      s.dead = true;
      if (s.tempT === undefined) b.respawnT = o.respawn;
      return false;
    }
    if (s.tempT === undefined) coreCount++;
    return true;
  });
  if (coreCount < o.want) {
    b.respawnT = (b.respawnT || 0) - dt;
    if (b.respawnT <= 0) {
      b.respawnT = 0.8;
      const s = { id: Game.nextId++, x: b.x, y: b.y + o.door, ang: Math.PI / 2, hp: o.hp, maxHp: o.hp, cd: 0, target: null, walk: 0, idx: coreCount, dead: false };
      s.obj = makeAntObj('soldier', o.scale);
      b.soldiers.push(s);
      burst(s.x, s.y, 4, 6, ['#6b4f2e', '#8a6a3e'], 70, 0.35);
    }
  }
  for (const s of b.soldiers) {
    s.cd -= dt;
    if (s.target && (s.target.dead || dist(s.target.x, s.target.y, b.x, b.y) > o.reach + (rally ? 110 : 50))) s.target = null;
    if (!s.target) {
      let best = null, bd = Infinity;
      for (const e of Game.enemies) { if (e.dead || ENEMY[e.type].air) continue; const d = dist(e.x, e.y, b.x, b.y); if (d < o.reach + (rally ? 80 : 0) && d < bd) { bd = d; best = e; } }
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
        if (s.cd <= 0) {
          s.cd = rally ? 0.38 : 0.62;
          const strikeDmg = s.tempT !== undefined ? o.dmg * 1.25 : o.dmg;
          damageEnemy(e, strikeDmg, rally ? '#ffd36a' : '#ffb08a');
          if (o.ignite && !e.dead) { e.burnT = Math.max(e.burnT, 2.0); e.burnDps = Math.max(e.burnDps, strikeDmg * 0.35); }
          if (o.cleave) { for (const x2 of groundNear(e.x, e.y, 32)) if (x2 !== e) damageEnemy(x2, strikeDmg * 0.45, '#ffd36a'); }
          s.lunge = 1; burst(lerp(s.x, e.x, 0.6), lerp(s.y, e.y, 0.6), 8, 3, ['#ffcf6a', '#ff8a4a'], 70, 0.25, { glow: true });
        }
        tx = null;
      } else s.fighting = false;
    } else {
      s.fighting = false;
      const a = (s.idx / Math.max(1, o.want)) * Math.PI * 2;
      tx = b.x + Math.cos(a) * o.ring; ty = b.y + Math.sin(a) * o.ring;
      if (s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.05 * dt);
    }
    if (tx != null) {
      const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy), sp = (rally ? 265 : 190) * dt;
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
  addShot({ kind: 'guard', x: NEST.x, y: NEST.y, h, target: t, th: enemyHeight(t) + 10, speed: 760, dmg: nestGuardDmg() * (1 + lightAuraBonus(NEST.x, NEST.y)) });
  Game.shots[Game.shots.length - 1].obj.scale.setScalar(0.9);
  Audio.sfx('spit');
}
const RUBBLE_MATS = Object.create(null);
const SEED_MAT = MODELS.mat(0x6a4a22, { rough: 0.6 });
SEED_MAT._shared = true;
function addShot(s) {
  s.obj = MODELS.projectile(s.kind === 'guard' ? 'acid' : s.kind === 'seed' ? 'pebble' : s.kind);
  if (s.kind === 'seed') { s.obj.scale.setScalar(2); s.obj.children[0].material = SEED_MAT; }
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
        for (const e of Game.enemies) {
          if (e.dead || ENEMY[e.type].air) continue;
          if (dist(e.x, e.y, s.x1, s.y1) <= s.splash + ENEMY[e.type].size * 0.3) {
            if (s.stun) e.stunT = Math.max(e.stunT, s.stun);
            if (s.burn) { e.burnT = Math.max(e.burnT, 3.0); e.burnDps = Math.max(e.burnDps, s.burn); }
            damageEnemy(e, s.dmg, '#ffe0a6');
          }
        }
        if (s.cluster) {
          for (let ci = 0; ci < 3; ci++) {
            const ca = (ci / 3) * Math.PI * 2 + rand(-0.3, 0.3);
            addShot({ kind: 'pebble', x0: s.x1, y0: s.y1, h0: 14, x1: s.x1 + Math.cos(ca) * 44, y1: s.y1 + Math.sin(ca) * 44, h1: 3, t: 0, dur: 0.26, dmg: s.dmg * 0.34, splash: 32, arc: 48 });
          }
        }
      }
    } else {
      if (s.target && !s.target.dead) { s.tx = s.target.x; s.ty = s.target.y; s.th = enemyHeight(s.target) + 10 * ENEMY[s.target.type].scale; }
      else if (s.tx === undefined) { s.done = true; continue; }
      const dx = s.tx - s.x, dy = s.ty - s.y, dh = s.th - s.h, d = Math.hypot(dx, dy, dh), step = s.speed * dt;
      if (d <= step + 4) {
        s.done = true;
        const tgt = s.target && !s.target.dead ? s.target : null;
        if (s.kind === 'acid' || s.kind === 'guard') { Audio.sfx('splat'); burst(s.tx, s.ty, s.th, 6, ['#b8f06a', '#7fc23a', '#e9ffb0'], 90, 0.35, { glow: true, size: [1.5, 3.5] }); if (tgt) damageEnemy(tgt, s.dmg, '#d4ff8a', { pierce: !!s.pierce }); }
        else if (s.kind === 'needle') {
          burst(s.tx, s.ty, s.th, 5, ['#ffd36a', '#fff2c2'], 110, 0.3, { glow: true });
          if (tgt) damageEnemy(tgt, s.dmg, '#ffd36a');
          if (s.skewer) {
            const extra = Game.enemies.find((e) => !e.dead && e !== tgt && dist(e.x, e.y, s.tx, s.ty) <= 46);
            if (extra) damageEnemy(extra, s.dmg * 0.65, '#ffd36a');
          }
        }
        else if (s.kind === 'resin') {
          Audio.sfx('splat');
          burst(s.tx, s.ty, s.th, 8, ['#f4b43e', '#ffd36a', '#c9821c'], 80, 0.4);
          addRing(s.tx, s.ty, 4, s.splash, 0xf4b43e, 0.3);
          for (const e of Game.enemies) if (!e.dead && dist(e.x, e.y, s.tx, s.ty) <= s.splash) {
            e.slowT = Math.max(e.slowT, s.slowTime); e.slowF = Math.min(e.slowF, s.slow);
            if (s.burn) { e.burnT = Math.max(e.burnT, 2.5); e.burnDps = Math.max(e.burnDps, s.burn); }
            damageEnemy(e, s.dmg, '#ffd36a');
          }
        }
      } else { s.x += dx / d * step; s.y += dy / d * step; s.h += dh / d * step; }
    }
  }
  for (const s of Game.shots) if (s.done) scene.remove(s.obj);
  Game.shots = Game.shots.filter((s) => !s.done);
}

/* ---------- Swarm Burst & Hero Abilities ---------- */
function triggerPulse() {
  if (Game.mode !== 'battle' || Game.paused) return;
  if (Game.nest.level < SKILL_UNLOCK.pulse) { UI.toast(`Swarm Burst unlocks at Nest Lv ${SKILL_UNLOCK.pulse}`, true); Audio.sfx('deny'); return; }
  if (Game.pulseCd > 0) { UI.toast(`Swarm Burst ready in ${Math.ceil(Game.pulseCd)}s`); return; }
  Game.pulseCd = Math.max(15, PULSE_CD * (1 - 0.12 * (Game.buffs.pulse || 0)));
  Game.stats.skillsUsed = (Game.stats.skillsUsed || 0) + 1;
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
  if (typeof Quests !== 'undefined') Quests.refreshBadge();
}
function triggerHeroSkill(kind) {
  if (Game.mode !== 'battle' || Game.paused) return;
  if (kind === 'soldier') {
    if (Game.ants.soldier <= 0 && countOf('barracks') <= 0) { UI.toast('Recruit Soldier Ants in Colony or build a Barracks', true); Audio.sfx('deny'); return; }
    if (Game.skills.soldier > 0) { UI.toast(`Soldier Rally ready in ${Math.ceil(Game.skills.soldier)}s`); return; }
    Game.skills.soldier = 18;
    Game.buffTimers.soldierRally = 8;
    Game.stats.skillsUsed = (Game.stats.skillsUsed || 0) + 1;
    const N = Game.nest;
    const healList = (arr) => { for (const s of arr) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.5); };
    healList(N.soldiers);
    for (const b of Game.buildings) healList(b.soldiers);
    const lv = Math.max(1, Game.ants.soldier), hp = AntCfg.soldierHp(lv) * 1.4;
    const r = MODELS.NEST_R[nestTier - 1] * NestCfg.scale(N.level) + 22;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rand(-0.2, 0.2);
      const s = { id: Game.nextId++, x: N.x + Math.cos(a) * r, y: N.y + Math.sin(a) * r, ang: a, hp, maxHp: hp, cd: 0, target: null, walk: 0, idx: i, dead: false, tempT: 10 };
      s.obj = makeAntObj('soldier', 1.65);
      N.soldiers.push(s);
    }
    Audio.sfx('skill'); Game.shake = Math.max(Game.shake, 4);
    addRing(NEST.x, NEST.y, 18, 220, 0xef7a3c, 0.65);
    burst(NEST.x, NEST.y, 26, 28, ['#ef7a3c', '#ffd36a', '#fff2c2'], 220, 0.7, { glow: true });
    UI.toast('Soldier Rally! +65% Damage & 3 Vanguard Guards');
  } else if (kind === 'leader') {
    if (Game.ants.leader <= 0 || !Game.hero) { UI.toast('Recruit War Leader in Colony (Nest Lv 25)', true); Audio.sfx('deny'); return; }
    if (Game.skills.leader > 0) { UI.toast(`Earthshatter Slam ready in ${Math.ceil(Game.skills.leader)}s`); return; }
    Game.skills.leader = 22;
    Game.stats.skillsUsed = (Game.stats.skillsUsed || 0) + 1;
    const H = Game.hero;
    if (H.dead) { H.dead = false; H.hp = Math.round(H.maxHp * 0.6); H.obj.visible = true; }
    else H.hp = Math.min(H.maxHp, H.hp + Math.round(H.maxHp * 0.25));
    const tgt = pickTarget(H.x, H.y, 580, false, { groundOnly: true }) || pickTarget(NEST.x, NEST.y, 700, false, { groundOnly: true });
    if (tgt) { H.x = tgt.x; H.y = tgt.y; }
    H.lunge = 1.4;
    const cx = H.x, cy = H.y;
    const dmg = AntCfg.leaderDmg(Game.ants.leader) * 4.5 * (1 + RoyalCfg.dmg * Game.royal);
    for (const e of Game.enemies) {
      if (e.dead || ENEMY[e.type].air) continue;
      if (dist(e.x, e.y, cx, cy) <= 175) {
        e.stunT = Math.max(e.stunT, 2.4);
        e.knock = 1;
        damageEnemy(e, dmg, '#ffd36a', { pierce: true });
      }
    }
    Audio.sfx('boom'); Audio.sfx('skill'); Game.shake = 12; FX.flash(0.22, '#ffd36a');
    addRing(cx, cy, 12, 175, 0xf4b43e, 0.6);
    burst(cx, cy, 24, 42, ['#f4b43e', '#fff2c2', '#8a5a2a'], 280, 0.8, { glow: true });
    UI.toast('Earthshatter Slam! Raiders stunned');
  } else if (kind === 'queen') {
    if (Game.nest.level < SKILL_UNLOCK.queen) { UI.toast(`Queen's Decree unlocks at Nest Lv ${SKILL_UNLOCK.queen}`, true); Audio.sfx('deny'); return; }
    if (Game.skills.queen > 0) { UI.toast(`Royal Decree ready in ${Math.ceil(Game.skills.queen)}s`); return; }
    Game.skills.queen = 26;
    Game.stats.skillsUsed = (Game.stats.skillsUsed || 0) + 1;
    const N = Game.nest;
    N.hp = Math.min(N.maxHp, N.hp + Math.round(N.maxHp * 0.1));
    for (const b of Game.buildings) if (!b.dead && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.1));
    const ox = Game.queen ? Game.queen.x : NEST.x, oy = Game.queen ? Game.queen.y : NEST.y;
    const oh = Game.queen ? 42 : MODELS.NEST_HT[nestTier - 1] * NestCfg.scale(N.level) + 12;
    const dmg = Game.ants.queen ? AntCfg.queenDmg(Game.ants.queen) * 1.9 : NestCfg.guard(N.level) * 5.2 * (1 + RoyalCfg.dmg * Game.royal);
    const list = [...Game.enemies].filter((e) => !e.dead).sort((a, b) => dist(a.x, a.y, NEST.x, NEST.y) - dist(b.x, b.y, NEST.x, NEST.y)).slice(0, 10);
    for (const e of list) {
      const th = enemyHeight(e) + 14;
      addBeam({ x: ox, y: oy, h: oh }, { x: e.x, y: e.y, h: th }, 0xe0aaff, 0.35, 3.6);
      burst(e.x, e.y, th, 10, ['#e0aaff', '#ffe39a', '#ffffff'], 120, 0.45, { glow: true });
      e.slowF = Math.min(e.slowF, 0.6); e.slowT = Math.max(e.slowT, 3.0);
      damageEnemy(e, dmg, '#e0aaff', { pierce: true });
    }
    if (Game.queen) Game.queen.lunge = 1.2;
    Audio.sfx('skill'); Audio.sfx('pulse'); Game.shake = Math.max(Game.shake, 7); FX.flash(0.24, '#e0aaff');
    addRing(ox, oy, 18, 250, 0xe0aaff, 0.7);
    burst(ox, oy, oh, 30, ['#e0aaff', '#ffd36a', '#ffffff'], 240, 0.7, { glow: true });
    UI.toast("Queen's Royal Decree! Nest healed & barrage unleashed");
  }
  if (typeof Quests !== 'undefined') Quests.refreshBadge();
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
  if (!moundAnts.length || nestTier < 1) return;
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
  if (typeof Weather !== 'undefined') Weather.update(dt);
  for (const f of Game.floaters) { f.h += 40 * dt; f.life -= dt; }
  Game.floaters = Game.floaters.filter((f) => f.life > 0);
  Game.shake = Math.max(0, Game.shake - dt * 30);
  updateCorpses(dt);
  updateDestroying(dt);
  updateMoundAnts(dt);
  if (Game.mode === 'menu' || Game.paused) return;
  if (Game.mode === 'pvp') { PvPArena.update(dt); return; }
  updateWorkers(dt);
  updateHeroes(dt);
  if (Game.mode === 'build' || Game.mode === 'result') { updateBuildings(dt); return; }
  if (Game.mode !== 'battle') return;
  Game.battleTime += dt;
  if (Game.pulseCd > 0) Game.pulseCd = Math.max(0, Game.pulseCd - dt);
  for (const k in Game.skills) if (Game.skills[k] > 0) Game.skills[k] = Math.max(0, Game.skills[k] - dt);
  if (Game.buffTimers.soldierRally > 0) Game.buffTimers.soldierRally = Math.max(0, Game.buffTimers.soldierRally - dt);
  while (Game.spawnQueue.length && Game.spawnQueue[0].t <= Game.battleTime) { const s = Game.spawnQueue.shift(); spawnEnemy(s.type, s.ang, s.elite); }
  if (Game.dirtyField) refreshFields();
  updateBuildings(dt);
  updateEnemies(dt);
  if (Game.mode !== 'battle') return;
  updateNestGuard(dt);
  updateNestSquad(dt);
  updateShots(dt);
  if (Game.nest.level >= SKILL_UNLOCK.pulse && Game.pulseCd <= 0 && !Game.advisorFlags.swarm && Game.enemies.some((e) => dist(e.x, e.y, NEST.x, NEST.y) < PULSE_R * 0.8)) { Game.advisorFlags.swarm = 1; Advisor.say('swarm'); }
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
  for (const c of Game.corpses) if (c.t > 1.0) disposeObj(c.obj);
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
    reward = Math.round(BattleCfg.reward(w) * lateEcoMul() * (0.6 + 0.4 * intact) * (1 + (Game.buffs.reward || 0)));
    Game.stats.wins++; Game.battle++; Game.retry = 0; Game.stats.best = Math.max(Game.stats.best, w);
    if (intact >= 0.95) Game.stats.flawlessWins = (Game.stats.flawlessWins || 0) + 1;
    if (typeof Weather !== 'undefined') {
      const sid = Weather.cur;
      if (sid === 'rain' || sid === 'storm') Game.stats.stormsWon = (Game.stats.stormsWon || 0) + 1;
      if (sid === 'night') Game.stats.nightsWon = (Game.stats.nightsWon || 0) + 1;
      Game.stats.seasonsWon[sid] = (Game.stats.seasonsWon[sid] || 0) + 1;
      Weather.advance();
    }
    Game.weekly.wins = (Game.weekly.wins || 0) + 1;
    Audio.sfx('win'); Platform.happytime();
    afterPowerChange();
  } else {
    reward = Math.round(BattleCfg.reward(w) * lateEcoMul() * 0.3);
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
  Platform.gameplayStop();
  setTimeout(() => UI.showResult(won, { w, reward, battleCoins, kills: st.kills, lost: st.lost, total: st.total, intact }), won ? 700 : 1300);
  UI.refreshAll();
}
function restoreBase() {
  for (const e of Game.enemies) disposeObj(e.obj);
  for (const c of Game.corpses) disposeObj(c.obj);
  for (const d of Game.destroying) disposeObj(d.obj);
  Game.enemies = []; Game.corpses = []; Game.destroying = []; Game.spawnQueue = [];
  for (const b of Game.buildings) {
    if (b.rubble) { disposeObj(b.rubble); b.rubble = null; }
    BuildFX.clear(b);
    b.dead = false; b.hp = b.maxHp; b.armed = true; b.sapT = 0; b.beamTarget = null;
    b.rearmT = 0; b.rearmedOnce = false;
    if (b.obj) { b.obj.visible = true; b.obj.scale.setScalar(BS); }
    for (const s of b.soldiers) disposeObj(s.obj);
    b.soldiers = [];
  }
  for (const s of Game.nest.soldiers) disposeObj(s.obj);
  Game.nest.soldiers = [];
  Game.nest.hp = Game.nest.maxHp; Game.nest.flash = 0;
  for (const u of [Game.hero, Game.queen]) if (u) { const h = heroHome(u.kind); Object.assign(u, { x: h.x, y: h.y, dead: false, hp: u.maxHp, target: null }); u.obj.visible = true; }
  Game.skills = { soldier: 0, leader: 0, queen: 0 };
  Game.buffTimers = { soldierRally: 0 };
  Game.battleStats = null;
  rebuildOcc(); Game.wallsDirty = true;
  Game.mode = 'build';
  if (typeof Weather !== 'undefined') { Weather._previewNight = false; Weather.apply(); }
  UI.refreshAll();
  if (typeof Story !== 'undefined') Story.maybeNotify();
  Platform.syncGameplay();
  queueSave();
}

/* ------------------------------------------------------------------ */
/* Battle juice: combo chains, hit flashes, hurt vignette, slow motion   */
/* ------------------------------------------------------------------ */
const FX = {
  combo: 0, comboT: 0, slowT: 0, slowK: 1, hurtV: 0,
  kill(e) {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 1.8;
    if (this.combo > (Game.stats.maxCombo || 0)) Game.stats.maxCombo = this.combo;
    if (this.combo >= 3) {
      const el = $('combo'); el.classList.remove('hidden', 'pop'); void el.offsetWidth; el.classList.add('pop');
      $('combo-n').textContent = `x${this.combo}`;
      el.classList.toggle('hot', this.combo >= 10);
    }
    if (this.combo === 5 || this.combo === 10 || (this.combo >= 20 && this.combo % 10 === 0)) {
      const bonus = Math.round(BattleCfg.coinMul(Game.battle) * lateEcoMul() * this.combo * 3);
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
function syncNightAura(ud, nk, pulse, active = true) {
  if (!ud) return;
  const k = active ? nk : 0;
  if (ud.nightPools) {
    for (let i = 0; i < ud.nightPools.length; i++) {
      const p = ud.nightPools[i];
      const op = p.baseOp * k * pulse;
      p.mat.opacity = op;
      p.mesh.visible = op > 0.004;
      if (p.mesh.visible) {
        const r = p.baseR * (0.95 + 0.07 * pulse);
        p.mesh.scale.set(r, 1, r);
      }
    }
  }
  if (ud.nightHalos) {
    for (let i = 0; i < ud.nightHalos.length; i++) {
      const h = ud.nightHalos[i];
      const op = h.baseOp * k * pulse;
      h.mat.opacity = op;
      h.sprite.visible = op > 0.004;
      if (h.sprite.visible) {
        const s = h.baseS * (0.94 + 0.10 * pulse);
        h.sprite.scale.set(s, s, 1);
      }
    }
  }
  if (ud.glowMat && ud.baseEI !== undefined) {
    ud.glowMat.emissiveIntensity = ud.baseEI * (1 + 1.1 * k * pulse);
  }
}
const _beaconSlots = Array.from({ length: 24 }, () => ({ b: null, col: 0, h: 0, r: 0, i: 0 }));
const _activeBeacons = [], _secBeacons = [], _poolBeacons = [];
function _cmpBeacon(a, b) {
  return Math.hypot((a.b.x - W / 2) - Cam.x, (a.b.y - H / 2) - Cam.z) - Math.hypot((b.b.x - W / 2) - Cam.x, (b.b.y - H / 2) - Cam.z);
}
function syncVisuals() {
  const t = Game.time;
  const nk = typeof Weather !== 'undefined' ? Weather.nightK : 0;
  const nightOn = nk > 0.015;
  const windy = typeof Weather !== 'undefined' && Game.mode === 'battle' && Weather.cur === 'rain';
  const waveSp = windy ? 6.2 : 2.4, waveAmp = windy ? 0.58 : 0.3;
  if (Game.wallsDirty) WallRender.rebuild();
  if (gridMesh) { gridMesh.material.opacity = lerp(gridMesh.material.opacity, Game.placing && Game.mode === 'build' ? 1 : 0, 0.15); gridMesh.visible = gridMesh.material.opacity > 0.02; }
  Jungle.update();
  if (nestObj) {
    const N = Game.nest, ud = nestObj.userData;
    const pulse = N.flash > 0 ? 1 + Math.sin(t * 40) * 0.012 : 1;
    nestObj.scale.setScalar(NestCfg.scale(N.level) * pulse);
    if (ud.sac) ud.sac.scale.setScalar(5 * (1 + Math.sin(t * 3) * 0.12));
    if (ud.flag) ud.flag.rotation.y = Math.sin(t * waveSp) * waveAmp;
    if (ud.halo) { ud.halo.rotation.y = t * 0.4; ud.halo.position.y = ud.haloY + Math.sin(t * 1.3) * 2; }
    if (ud.banners) ud.banners.forEach((f, i) => { f.rotation.y = Math.sin(t * (waveSp * 0.92) + i) * waveAmp; });
    if (ud.adorn) ud.adorn.forEach((f, i) => { if (f.userData.wave) f.rotation.y = Math.sin(t * (waveSp * 1.04) + i) * (waveAmp * 1.15); });
    syncNightAura(ud, nk, 0.92 + 0.08 * Math.sin(t * 2.2), true);
  }
  const hideTraps = Game.mode === 'battle' || Game.mode === 'pvp';
  _activeBeacons.length = 0;
  _secBeacons.length = 0;
  let bPoolIdx = 0;
  for (const b of Game.buildings) {
    if (b.siteFx) BuildFX.sync(b, t);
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
    if (b.type === 'spitter' && ud.turret) ud.turret.position.y = (ud.turretY ?? (20 + visLevel(b.level) * 2.2)) - b.recoil * 2;
    if (ud.orb) { const k = 1 + Math.sin(t * 5 + b.id) * 0.08 + b.recoil * 0.3; ud.orb.scale.set(8 * k, 9 * k, 8 * k); }
    if (ud.drop) { if (ud.dropY0 === undefined) ud.dropY0 = ud.drop.position.y; ud.drop.position.y = ud.dropY0 + Math.sin(t * 2 + b.id) * 1.5; }
    if (ud.flag) ud.flag.rotation.y = Math.sin(t * (waveSp * 1.05) + b.id) * (waveAmp * 1.15);
    if (ud.orbSpin) { ud.orbSpin.rotation.y = t * 1.2 + b.id; ud.orbSpin.position.y = ud.orbSpin.userData.y0 + Math.sin(t * 2 + b.id) * 2; }
    if (ud.adorn) ud.adorn.forEach((f, i) => { if (f.userData.wave) f.rotation.y = Math.sin(t * (waveSp * 1.05) + b.id + i) * (waveAmp * 1.15); });
    if (ud.tank) ud.tank.scale.set(ud.tank.scale.x, (ud.tankH ?? (15 + visLevel(b.level) * 1.4)) * (1 + Math.sin(t * 2 + b.id) * 0.03), ud.tank.scale.z);
    const pulse = 0.88 + 0.12 * Math.sin(t * 3.6 + b.id);
    const activeGlow = b.state !== 'build' && (!hideTraps || def.kind !== 'trap' || !b.armed);
    syncNightAura(ud, nk, pulse, activeGlow);
    if (b.type === 'lighttower' && ud.lampBulbMat) {
      const lit = nightOn && b.state !== 'build';
      const lPulse = 0.88 + 0.12 * Math.sin(t * 4.5 + b.id);
      const lk = b.state === 'build' ? 0 : nk;
      ud.lampBulbMat.emissiveIntensity = b.state === 'build' ? 0.12 : lerp(0.45 * lPulse, 2.75 * lPulse, lk);
      ud.lampHaloMat.opacity = b.state === 'build' ? 0.02 : lerp(0.10, 0.62 * lPulse, lk);
      if (ud.lampHalo) { const hs = lerp(24, 42 * (0.95 + 0.08 * lPulse), lk); ud.lampHalo.scale.set(hs, hs, 1); }
      const dOp = 0.45 * lPulse * lk;
      ud.lampDiscMat.opacity = dOp;
      ud.lampDisc.visible = dOp > 0.004;
      if (ud.lampDisc.visible) {
        const dr = (lightRadiusOf(b) * 1.48) / BS * (0.96 + 0.05 * lPulse);
        ud.lampDisc.scale.set(dr, 1, dr);
      }
      if (lit && bPoolIdx < _beaconSlots.length) {
        const sl = _beaconSlots[bPoolIdx++];
        sl.b = b; sl.col = 0xffd26e; sl.h = (ud.lampH || 58) * BS; sl.r = lightRadiusOf(b) + 175; sl.i = 5.8 + 0.7 * Math.sin(t * 4.2 + b.id);
        _activeBeacons.push(sl);
      }
    } else if (nightOn && b.state !== 'build' && (b.type === 'lantern' || b.type === 'amber' || b.type === 'jelly' || b.type === 'dew') && bPoolIdx < _beaconSlots.length) {
      const sl = _beaconSlots[bPoolIdx++];
      sl.b = b; sl.col = b.type === 'lantern' ? 0x76ff78 : b.type === 'dew' ? 0x7ae8ff : 0xffc856; sl.h = 46 * BS; sl.r = 220; sl.i = b.type === 'lantern' ? 3.2 : 2.2;
      _secBeacons.push(sl);
    }
  }
  _poolBeacons.length = 0;
  for (let i = 0; i < _activeBeacons.length; i++) _poolBeacons.push(_activeBeacons[i]);
  if (_poolBeacons.length < nightLightPool.length) {
    for (let i = 0; i < _secBeacons.length; i++) _poolBeacons.push(_secBeacons[i]);
  }
  if (nightOn && _poolBeacons.length > nightLightPool.length) _poolBeacons.sort(_cmpBeacon);
  for (let i = 0; i < nightLightPool.length; i++) {
    const l = nightLightPool[i];
    if (nightOn && i < _poolBeacons.length) {
      const s = _poolBeacons[i];
      l.position.set(s.b.x - W / 2, s.h, s.b.y - H / 2);
      l.color.setHex(s.col);
      l.distance = s.r;
      l.intensity = s.i * nk;
    } else {
      l.intensity = 0;
    }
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
    if (ud.aura) { ud.aura.rotation.z = t; }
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
  const syncSoldierObj = (s) => {
    place(s.obj, s.x, s.y); s.obj.rotation.y = -s.ang;
    const ud = s.obj.userData;
    ud.body.position.x = (s.lunge || 0) * 6;
    ud.body.rotation.z = s.fighting ? Math.sin(t * 14 + s.id) * 0.15 : 0;
    animateLegs(s.obj, s.moving ? s.walk : t * 12, s.moving ? 0.6 : 0.15, s.moving || s.fighting);
  };
  for (let i = 0; i < Game.nest.soldiers.length; i++) syncSoldierObj(Game.nest.soldiers[i]);
  for (let i = 0; i < Game.buildings.length; i++) {
    const arr = Game.buildings[i].soldiers;
    for (let j = 0; j < arr.length; j++) syncSoldierObj(arr[j]);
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
    else if (b && b.type === 'lighttower') showRange(b.x, b.y, lightRadiusOf(b), true);
    else if (b && BUILD[b.type].radius) showRange(b.x, b.y, BUILD[b.type].radius, true);
    else if (Game.selected === Game.nest) showRange(NEST.x, NEST.y, NestCfg.guardRange, true);
    else rangeGroup.visible = false;
  }
  applyCamera(Game.shake);
}

/* ---------- Overlay: bars, coin bubbles, floaters ---------- */
const _v = new T3.Vector3(), _scrPt = { sx: 0, sy: 0 };
function toScreen(x, y, h) {
  _v.set(x - W / 2, h, y - H / 2).project(camera);
  _scrPt.sx = (_v.x + 1) / 2 * VIEW_W;
  _scrPt.sy = (1 - _v.y) / 2 * VIEW_H;
  return _scrPt;
}
function bar(sx, sy, w, h, frac, color, back = 'rgba(0,0,0,0.6)') {
  octx.fillStyle = back; octx.fillRect(sx - w / 2 - 1, sy - 1, w + 2, h + 2);
  octx.fillStyle = color; octx.fillRect(sx - w / 2, sy, w * clamp(frac, 0, 1), h);
}
function coinGlyph(x, y, r) {
  if (Quality.level <= 1) {
    octx.fillStyle = '#f4b43e'; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
    octx.strokeStyle = '#7a4a06'; octx.lineWidth = 1.4; octx.stroke();
    return;
  }
  const g = octx.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, '#ffe58a'); g.addColorStop(1, '#d08a14');
  octx.fillStyle = g; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
  octx.strokeStyle = '#7a4a06'; octx.lineWidth = 1.5; octx.stroke();
  octx.fillStyle = '#9a5e08'; octx.beginPath(); octx.ellipse(x, y + r * 0.15, r * 0.28, r * 0.4, 0, 0, Math.PI * 2); octx.fill();
  octx.beginPath(); octx.arc(x, y - r * 0.4, r * 0.2, 0, Math.PI * 2); octx.fill();
}
function drawOverlay() {
  const oDpr = OVERLAY_DPR || DPR;
  octx.setTransform(oDpr, 0, 0, oDpr, 0, 0);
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
  if (Game.mode === 'pvp' && PvPArena.match && !PvPArena.match.ended) {
    for (const u of PvPArena.match.allies) {
      if (u.dead || u.hp >= u.maxHp) continue;
      const def = ENEMY[u.species];
      const uh = (def && def.air ? 56 : 18) + (def ? def.size * 0.65 : 18);
      const s = toScreen(u.x, u.y, uh);
      bar(s.sx, s.sy, 28 * zk, 4, u.hp / Math.max(1, u.maxHp), '#7cf59a');
    }
    for (const d of PvPArena.match.defenders) {
      if (d.dead || d.hp >= d.maxHp) continue;
      const s = toScreen(d.x, d.y, 26);
      bar(s.sx, s.sy, 22 * zk, 3, d.hp / Math.max(1, d.maxHp), '#ff8652');
    }
  }
  for (const b of Game.buildings) {
    if (b.dead) continue;
    if (b.state === 'build' || b.state === 'upgrade') {
      const s = toScreen(b.x, b.y, 80);
      bar(s.sx, s.sy, 46, 6, b.work / Math.max(0.01, b.need), '#9ccc55');
      octx.font = '700 11px "Alegreya Sans", sans-serif'; octx.textAlign = 'center'; octx.fillStyle = '#e8f6c8';
      octx.fillText(b.state === 'build' ? (Game.workers.some((w) => w.job && w.job.b === b && w.state === 'work') ? 'Building' : 'Workers coming') : 'Upgrading', s.sx, s.sy - 4);
    }
    if (b.hp < b.maxHp && (Game.mode === 'battle' || Game.mode === 'pvp')) { const s = toScreen(b.x, b.y, b.type === 'wall' ? 44 : 70); bar(s.sx, s.sy, (b.type === 'wall' ? 26 : 44) * zk, 4, b.hp / b.maxHp, b.type === 'wall' ? '#c9b27a' : '#9ccc55'); }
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
  if ((Game.mode === 'battle' || Game.mode === 'pvp') && Game.nest.hp < Game.nest.maxHp) {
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
const THUMBS = {}, SKIN_THUMBS = {};
const THUMB_H8 = { stinger: 90, resin: 55, barracks: 50, farm: 50, lighttower: 62, lantern: 80, lens: 70, mortar: 40, thorn: 16, sap: 10, spore: 18, snap: 22, ember: 12, web: 40, rockfall: 30, amberspike: 18, fungus: 50, granary: 70, dew: 70, nectar: 60, brood: 50, amber: 60, jelly: 60 };
const THUMB_SMALL = { lighttower: 1, thorn: 1, sap: 1, spore: 1, snap: 1, ember: 1, web: 1, rockfall: 1, amberspike: 1 };
const _THUMB_SRGB = (() => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) t[i] = Math.round(Math.pow(i / 255, 1 / 2.2) * 255); return t; })();
function setupThumbRig(size = IS_MOBILE ? 96 : 160) {
  const sc = new T3.Scene();
  sc.add(new T3.HemisphereLight(0xfff0d2, 0x3a2814, 1.35));
  const dl = new T3.DirectionalLight(0xffe0b0, 2.45); dl.position.set(-200, 300, 200); sc.add(dl);
  const rim = new T3.DirectionalLight(0x9fc4ff, 0.7); rim.position.set(180, 120, -180); sc.add(rim);
  const cam = new T3.PerspectiveCamera(30, 1, 1, 3000);
  if (IS_MOBILE) {
    const rt = new T3.WebGLRenderTarget(size, size, { format: T3.RGBAFormat, type: T3.UnsignedByteType, depthBuffer: true, stencilBuffer: false });
    const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    const ctx = cv.getContext('2d');
    const imgData = ctx.createImageData(size, size);
    const pxBuf = new Uint8Array(size * size * 4);
    const _prevCC = new T3.Color();
    const shoot = (obj, key, radius, hgt, bag = THUMBS) => {
      sc.add(obj);
      const d = radius * 3.6;
      cam.position.set(d * 0.55, hgt * 0.5 + d * 0.62, d * 0.75); cam.lookAt(0, hgt * 0.42, 0);
      const prevRT = renderer.getRenderTarget();
      const prevCA = renderer.getClearAlpha();
      const prevCC = renderer.getClearColor(_prevCC);
      const prevExp = renderer.toneMappingExposure;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.toneMappingExposure = 1.15;
      renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, pxBuf);
      renderer.setRenderTarget(prevRT);
      renderer.setClearColor(prevCC, prevCA);
      renderer.toneMappingExposure = prevExp;
      const dst = imgData.data;
      const row = size * 4;
      for (let y = 0; y < size; y++) {
        const sOff = (size - 1 - y) * row;
        const dOff = y * row;
        for (let x = 0; x < row; x += 4) {
          const a = pxBuf[sOff + x + 3];
          dst[dOff + x + 3] = a;
          if (a) {
            dst[dOff + x] = _THUMB_SRGB[pxBuf[sOff + x]];
            dst[dOff + x + 1] = _THUMB_SRGB[pxBuf[sOff + x + 1]];
            dst[dOff + x + 2] = _THUMB_SRGB[pxBuf[sOff + x + 2]];
          } else {
            dst[dOff + x] = dst[dOff + x + 1] = dst[dOff + x + 2] = 0;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      bag[key] = cv.toDataURL('image/png');
      sc.remove(obj);
    };
    return { rt, cv, sc, cam, shoot };
  }
  const r = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (r.domElement) r.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault(), false);
  r.setSize(size, size); r.setPixelRatio(1);
  r.toneMapping = T3.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.outputColorSpace = T3.SRGBColorSpace;
  const shoot = (obj, key, radius, hgt, bag = THUMBS) => {
    sc.add(obj);
    const d = radius * 3.6;
    cam.position.set(d * 0.55, hgt * 0.5 + d * 0.62, d * 0.75); cam.lookAt(0, hgt * 0.42, 0);
    r.render(sc, cam);
    bag[key] = r.domElement.toDataURL('image/png');
    sc.remove(obj);
  };
  return { r, sc, cam, shoot };
}
function disposeRig(rig) {
  if (!rig) return;
  try {
    if (rig.rt) {
      rig.rt.dispose();
      if (rig.cv) { rig.cv.width = 1; rig.cv.height = 1; }
      return;
    }
    if (!rig.r) return;
    rig.r.dispose();
    if (rig.r.forceContextLoss) rig.r.forceContextLoss();
    if (rig.r.domElement) { rig.r.domElement.width = 1; rig.r.domElement.height = 1; }
  } catch (e) { /* ignore */ }
}
function prepBldThumbModel(k, lv) {
  const o = MODELS.building(MODEL_KEY[k] || k, visLevel(lv));
  if (BUILD[k]) MODELS.adorn(o, lv, BUILD[k].size);
  if (o.userData.turret && k !== 'lantern') o.userData.turret.rotation.y = k === 'catapult' ? Math.PI * 0.75 : -Math.PI * 0.25;
  if (o.userData.spikes) o.userData.spikes.position.y = 0;
  if (k === 'lighttower' && o.userData.lampBulbMat) {
    o.userData.lampBulbMat.emissiveIntensity = 1.9;
    if (o.userData.lampHaloMat) o.userData.lampHaloMat.opacity = 0.42;
    if (o.userData.lampDiscMat) o.userData.lampDiscMat.opacity = 0.25;
  }
  return o;
}
function shootWallThumb(rig, t) {
  if (!WallRender.geos) WallRender.init();
  const i = clamp((t | 0) - 1, 0, WALL_TIERS.length - 1), tier = i + 1;
  const T = WALL_TIERS[i], ph = WallRender.post(tier);
  const g = new T3.Group();
  const pw = T.geo === 'cyl' ? 15 : T.geo === 'rock' ? 22 : 20;
  for (let j = -1; j <= 1; j++) {
    const p = new T3.Mesh(WallRender.geos[T.geo], WallRender.mats[i]); p.scale.set(pw, ph, pw); p.position.x = j * CS; g.add(p);
    if (tier >= 3) { const pl = new T3.Mesh(WallRender.geos.plinth, WallRender.dark[i]); pl.scale.set(pw + 7, 4 + tier * 0.35, pw + 7); pl.position.x = j * CS; g.add(pl); }
    if (tier >= 5) { const cp = new T3.Mesh(WallRender.geos.cap, WallRender.dark[i]); cp.scale.set(pw + 4.5, 4.5, pw + 4.5); cp.position.set(j * CS, ph - 1, 0); g.add(cp); }
    if (T.spikes) {
      const cr = new T3.Mesh(WallRender.geos.crest, WallRender.mats[i]); cr.scale.set(7.5, 13 + (tier - 7) * 2.0, 7.5); cr.position.set(j * CS, ph + 3, 0); g.add(cr);
      for (const [ox, oz] of [[-7, -7], [7, -7], [7, 7], [-7, 7]]) {
        const sp = new T3.Mesh(WallRender.geos.spike, WallRender.mats[i]); sp.scale.set(4.5, 9 + (tier - 7) * 1.2, 4.5); sp.position.set(j * CS + ox, ph + 2, oz); g.add(sp);
      }
    }
  }
  const l = new T3.Mesh(WallRender.geos.link, WallRender.dark[i]);
  l.scale.set(CS * 2, ph * (tier >= 6 ? 0.80 : 0.72), tier >= 6 ? 15 : 12); g.add(l);
  g.rotation.y = 0.5;
  rig.shoot(g, `wall${tier}`, 42, ph + (T.spikes ? 14 : 0));
  disposeObj(g);
}
function shootNestThumb(rig, l) {
  const tier = clamp(l | 0, 1, 10);
  const nm = MODELS.nest(tier);
  rig.shoot(nm, `nest${tier}`, MODELS.NEST_R[tier - 1] * (tier >= 8 ? 1.5 : 1.25), MODELS.NEST_HT[tier - 1] + (tier >= 5 ? 40 : 0));
  disposeObj(nm);
}
async function renderThumbnails() {
  const rig = setupThumbRig((IS_MOBILE || isMobile) ? 96 : 160);
  const { shoot } = rig;
  for (const k of SHOP_ORDER) {
    if (k === 'wall') continue;
    const o = prepBldThumbModel(k, 1);
    shoot(o, `${k}|1`, THUMB_SMALL[k] ? 20 : k === 'stinger' ? 30 : 32, THUMB_H8[k] || 34);
    THUMBS[k] = THUMBS[`${k}|1`];
    disposeObj(o);
    await _yieldStartup();
  }
  for (let i = 0; i < WALL_TIERS.length; i++) {
    shootWallThumb(rig, i + 1);
    await _yieldStartup();
  }
  for (let l = 1; l <= 10; l++) {
    shootNestThumb(rig, l);
    await _yieldStartup();
  }
  disposeRig(rig);
}
let _lvThumbRig = null, _lvThumbTimer = 0;
function _scheduleThumbRigDispose() {
  clearTimeout(_lvThumbTimer);
  _lvThumbTimer = setTimeout(() => {
    if (_lvThumbRig) { disposeRig(_lvThumbRig); _lvThumbRig = null; }
  }, 1500);
}
function thumbOf(type, level = 1) {
  if (type === 'wall') {
    const key = `wall${level}`;
    if (THUMBS[key]) return THUMBS[key];
    try {
      if (!_lvThumbRig) _lvThumbRig = setupThumbRig(IS_MOBILE ? 96 : 160);
      shootWallThumb(_lvThumbRig, level);
      _scheduleThumbRigDispose();
      return THUMBS[key] || '';
    } catch (e) { return ''; }
  }
  if (type === 'nest') {
    const tier = NestCfg.tier(level), key = `nest${tier}`;
    if (THUMBS[key]) return THUMBS[key];
    try {
      if (!_lvThumbRig) _lvThumbRig = setupThumbRig(IS_MOBILE ? 96 : 160);
      shootNestThumb(_lvThumbRig, tier);
      _scheduleThumbRigDispose();
      return THUMBS[key] || '';
    } catch (e) { return ''; }
  }
  const vl = visLevel(level);
  const key = `${type}|${vl}`;
  if (THUMBS[key]) return THUMBS[key];
  try {
    if (!_lvThumbRig) _lvThumbRig = setupThumbRig(IS_MOBILE ? 96 : 160);
    const o = prepBldThumbModel(type, vl);
    const rad = (THUMB_SMALL[type] ? 20 : type === 'stinger' ? 30 : 32) * (1 + (vl - 1) * 0.025);
    const hgt = (THUMB_H8[type] || 34) * (1 + (vl - 1) * 0.035);
    _lvThumbRig.shoot(o, key, rad, hgt);
    disposeObj(o);
    _scheduleThumbRigDispose();
    return THUMBS[key];
  } catch (e) {
    return THUMBS[type] || '';
  }
}

/* ------------------------------------------------------------------ */
/* 21. Queen advisor & Interactive Guided Kingdom Tour                */
/* ------------------------------------------------------------------ */
const ADVICE = {
  tut_traps: 'Tip: Traps stay hidden until raiders step near them! Upgrade traps to Lv 10 so they re-arm mid-battle.',
  nestReady: 'We have enough coins to grow the nest! Tap the Nest button below for more land and new unlocks.',
  unlock: 'The nest has grown! {what} can now be constructed in the Shop.',
  land: 'Workers are marching out to clear the wild roots! Our territory just expanded.',
  clear: 'New land is cleared! Move outer turrets closer to the tree line where raiders emerge.',
  boss: 'Brace yourselves! {what} leads the next wave. Upgrade walls and focus towers before battle.',
  enemy: 'Scout report: a new raider is approaching — {what}! Watch its movement and adapt.',
  farmsFull: 'Our honeydew farms are brimming with coins! Tap them to collect before storage fills up.',
  wall: 'A wall has breached! Upgrade fences between waves so their masonry holds the line.',
  lownest: 'The nest is taking heavy damage! Rally the soldiers to defend the heart of the kingdom!',
  swarm: 'Raiders are swarming the nest! Trigger Swarm Burst now to drive them back!',
  colony: 'Strengthen the brood! Visit the Colony screen to train faster workers and fierce soldiers.',
  leader: 'A mighty War Leader awaits recruitment! Open Colony to summon our frontline champion.',
  queen: 'Level 100! I take the field myself. Recruit me in Colony and ascend through Royal Ranks!',
  lose: 'We retreated this wave, but your kingdom is restored for free. Strengthen defenses and strike back!',
};
const ADVICE_META = {
  tut_traps: { speaker: 'builder', emotion: 'calm' },
  nestReady: { speaker: 'builder', emotion: 'excited' },
  unlock: { speaker: 'builder', emotion: 'excited' },
  land: { speaker: 'builder', emotion: 'excited' },
  clear: { speaker: 'leader', emotion: 'calm' },
  boss: { speaker: 'leader', emotion: 'urgent' },
  enemy: { speaker: 'leader', emotion: 'urgent' },
  farmsFull: { speaker: 'builder', emotion: 'calm' },
  wall: { speaker: 'leader', emotion: 'fearful' },
  lownest: { speaker: 'queen', emotion: 'fearful' },
  swarm: { speaker: 'queen', emotion: 'angry' },
  colony: { speaker: 'queen', emotion: 'calm' },
  leader: { speaker: 'leader', emotion: 'excited' },
  queen: { speaker: 'queen', emotion: 'excited' },
  lose: { speaker: 'queen', emotion: 'sad' },
};
const TOUR_STEPS = [
  {
    speaker: 'queen',
    title: "Queen's Nest",
    text: "Welcome, sovereign! This Nest is the heart of your empire. Keep it standing against raiders—tap it anytime to inspect stats or grow.",
    worldPt: () => ({ x: NEST.x, y: NEST.y, h: 25 }),
    rw: 120,
    rh: 104,
    dir: 'down',
    hint: "Queen's Nest",
  },
  {
    speaker: 'builder',
    title: 'Royal Treasury',
    text: 'Coins fuel your empire. Earn them from Honeydew Farms and victories, then spend them on towers, Home Colony ants, and War Army creatures.',
    el: () => $('coins-box'),
    dir: 'up',
    hint: 'Coins & Economy',
  },
  {
    speaker: 'builder',
    title: 'Kingdom Command Menu',
    text: 'This vertical menu holds Shop (B), Colony Guards (C), Coin-Recruited War Army, Skins (K), and your Raid Log.',
    el: () => $('hub-wrap'),
    glowId: 'hub-wrap',
    dir: 'left',
    hint: 'Shop · Colony · War Army · Skins · Raids',
  },
  {
    speaker: 'leader',
    title: 'War Army & Home Colony',
    text: 'Inside War Army you buy Battle Creatures with coins, upgrade them with coins, and enter real-player War without risking Home Colony guards.',
    el: () => document.querySelector('#hub-wrap .hub-card[data-hub="army"]') || $('hub-wrap'),
    glowEl: () => document.querySelector('#hub-wrap .hub-card[data-hub="army"]'),
    glowId: 'hub-wrap',
    dir: 'left',
    hint: 'Buy & Upgrade War Creatures',
  },
  {
    speaker: 'queen',
    title: 'Quests, Story & Seasons',
    text: 'Claim Quest coins (J), read Chronicles (L), collect Daily Gifts, and check the upcoming battle Weather before you fight.',
    els: () => [$('btn-weather'), $('btn-quests'), $('btn-story'), $('btn-daily')],
    dir: 'up',
    hint: 'Weather, Quests, Story & Daily Gifts',
  },
  {
    speaker: 'queen',
    title: 'Grow the Nest',
    text: 'Tap Nest (N) here to expand your territory, add workers, raise War Army slot caps, and unlock new towers and War creatures.',
    el: () => $('btn-nest'),
    glowId: 'btn-nest',
    dir: 'down',
    hint: 'Nest Upgrade (N)',
  },
  {
    speaker: 'leader',
    title: 'Protect Colony or Launch War!',
    text: 'Switch between Protect (wave defense) and War (attack matched player nests) here, then press Start Battle / Attack War (Space)!',
    els: () => [$('battle-mode-switch'), $('btn-battle')],
    glowId: 'battle-mode-switch',
    dir: 'down',
    hint: 'Switch Protect / War · Start Battle',
  },
];
function speakerPortrait(speaker) {
  if (speaker === 'queen') return queenConceptArt();
  if (speaker === 'leader') {
    const eq = (Game.skins && Game.skins.equipped && Game.skins.equipped.leader) || 'default';
    return (MODELS.SKINS.leader && MODELS.SKINS.leader[eq] && MODELS.SKINS.leader[eq].art) || 'assets/leader.webp';
  }
  return 'assets/worker.webp';
}
const Tutorial = {
  _lastKey: '',
  targetFor(step) {
    return (step >= 0 && step < TOUR_STEPS.length) ? TOUR_STEPS[step] : null;
  },
  reposition() {
    const layer = $('tut-layer'), spot = $('tut-spot'), arrow = $('tut-arrow');
    if (!layer || !spot || !arrow) return;
    if (Game.mode !== 'build' || Advisor.tut < 0 || Advisor.tut >= TOUR_STEPS.length || (typeof UI !== 'undefined' && UI.anyModal())) {
      layer.classList.add('hidden');
      this._lastKey = '';
      return;
    }
    const spec = this.targetFor(Advisor.tut);
    if (!spec) {
      layer.classList.add('hidden');
      this._lastKey = '';
      return;
    }
    const vw = VIEW_W || 1280, vh = VIEW_H || 720;
    const sr = stage.getBoundingClientRect();
    const inv = vw / (sr.width || vw * SCALE || 1);
    let rx = 0, ry = 0, rw = 0, rh = 0;
    let isWorld = false;
    const domList = spec.els ? spec.els().filter(Boolean) : (spec.el ? [spec.el()].filter(Boolean) : []);
    if (domList.length) {
      let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
      for (const el of domList) {
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        minL = Math.min(minL, (r.left - sr.left) * inv);
        minT = Math.min(minT, (r.top - sr.top) * inv);
        maxR = Math.max(maxR, (r.right - sr.left) * inv);
        maxB = Math.max(maxB, (r.bottom - sr.top) * inv);
      }
      if (!Number.isFinite(minL)) { layer.classList.add('hidden'); return; }
      rx = minL - 6;
      ry = minT - 6;
      rw = (maxR - minL) + 12;
      rh = (maxB - minT) + 12;
    } else if (spec.worldPt) {
      isWorld = true;
      const wp = spec.worldPt();
      const sN = toScreen(wp.x, wp.y, wp.h || 18);
      rw = spec.rw || 110;
      rh = spec.rh || 96;
      rx = clamp(sN.sx - rw / 2, 24, vw - rw - 24);
      ry = clamp(sN.sy - rh / 2, 74, vh - rh - 108);
    } else {
      layer.classList.add('hidden');
      return;
    }
    layer.classList.remove('hidden');
    spot.classList.toggle('canvas-mode', isWorld);
    spot.style.transition = isWorld ? 'none' : '';
    arrow.style.transition = isWorld ? 'none' : '';
    spot.style.left = `${Math.round(rx)}px`;
    spot.style.top = `${Math.round(ry)}px`;
    spot.style.width = `${Math.round(rw)}px`;
    spot.style.height = `${Math.round(rh)}px`;
    const dir = spec.dir || 'down';
    const leftEdgeFlip = dir === 'left' && rx < vw * 0.35;
    arrow.className = `tut-arrow ${dir}`;
    arrow.setAttribute('title', spec.hint || '');
    const ax = leftEdgeFlip ? Math.min(vw - 28, rx + rw + 24) : (dir === 'left' ? Math.max(28, rx - 24) : clamp(rx + rw / 2, 36, vw - 36));
    const ay = dir === 'left'
      ? clamp(ry + rh / 2, 48, vh - 48)
      : (dir === 'up' ? Math.min(vh - 28, ry + rh + 24) : Math.max(28, ry - 24));
    arrow.style.left = `${Math.round(ax)}px`;
    arrow.style.top = `${Math.round(ay)}px`;
    const key = `${Advisor.tut}|${spec.hint}`;
    if (key !== this._lastKey) {
      this._lastKey = key;
      Audio.sfx('tut_step');
    }
  },
};
const Advisor = {
  queue: [], showing: false, lastT: -99, seen: {}, tut: 99, hideT: null, closeT: null, lastMsg: null,
  isTouring() {
    return this.tut >= 0 && this.tut < TOUR_STEPS.length;
  },
  syncTutHighlight() {
    ['btn-nest', 'btn-battle', 'hub-wrap', 'battle-mode-switch'].forEach((id) => {
      const el = $(id);
      if (el) el.classList.remove('tut-glow');
    });
    document.querySelectorAll('#hub-wrap .hub-card.tut-glow').forEach((el) => el.classList.remove('tut-glow'));
    const adv = $('advisor');
    const modalOpen = typeof UI !== 'undefined' && UI.anyModal();
    if (!this.isTouring()) {
      if (adv) adv.classList.remove('tour-active');
      if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
      Tutorial.reposition();
      return;
    }
    if (Game.mode !== 'build' || modalOpen) {
      if (adv && adv.classList.contains('tour-active')) {
        adv.classList.remove('show');
        adv.classList.add('hidden');
      }
      if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
      Tutorial.reposition();
      return;
    }
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    const step = TOUR_STEPS[this.tut];
    const glowTarget = step && step.glowEl ? step.glowEl() : (step && step.glowId ? $(step.glowId) : null);
    if (glowTarget) glowTarget.classList.add('tut-glow');
    if (adv) {
      clearTimeout(this.closeT);
      adv.classList.add('tour-active');
      if (adv.classList.contains('hidden')) {
        adv.classList.remove('hidden');
        void adv.offsetWidth;
        adv.classList.add('show');
      }
    }
    Tutorial.reposition();
  },
  showTourStep(idx) {
    if (Game.mode !== 'build') return;
    if (idx >= TOUR_STEPS.length) { this.finishTour(); return; }
    this.tut = Math.max(0, idx);
    const step = TOUR_STEPS[this.tut];
    const sp = ADVISOR_SPEAKERS[step.speaker] || ADVISOR_SPEAKERS.queen;
    const adv = $('advisor');
    clearTimeout(this.hideT);
    clearTimeout(this.closeT);
    this.showing = true;
    this.lastT = performance.now() / 1000;
    this.lastMsg = { key: `tour${this.tut}`, text: step.text, speaker: step.speaker };
    adv.classList.remove('speaker-queen', 'speaker-leader', 'speaker-builder');
    adv.classList.add(sp.cls, 'tour-active');
    const img = $('adv-portrait-img') || document.querySelector('#advisor .adv-portrait img');
    if (img) img.setAttribute('src', speakerPortrait(step.speaker));
    if ($('adv-name')) $('adv-name').textContent = `${sp.name} · ${step.title}`;
    if ($('adv-step')) {
      $('adv-step').textContent = `${this.tut + 1} / ${TOUR_STEPS.length}`;
      $('adv-step').classList.remove('hidden');
    }
    $('adv-text').textContent = step.text;
    if ($('adv-hint')) $('adv-hint').textContent = 'Guided Tour';
    if ($('adv-skip')) $('adv-skip').classList.remove('hidden');
    if ($('adv-next')) {
      $('adv-next').textContent = this.tut === TOUR_STEPS.length - 1 ? 'Start Playing!' : 'Next →';
      $('adv-next').classList.remove('hidden');
    }
    if (!(typeof UI !== 'undefined' && UI.anyModal())) {
      adv.classList.remove('hidden');
      void adv.offsetWidth;
      adv.classList.add('show');
    }
    this.syncTutHighlight();
  },
  nextTutorial() {
    if (!this.isTouring()) return;
    if (this.tut + 1 >= TOUR_STEPS.length) this.finishTour();
    else this.showTourStep(this.tut + 1);
  },
  finishTour() {
    this.tut = 99;
    this.queue = [];
    this.showing = false;
    this.syncTutHighlight();
    this.hide();
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    if (Game.firstPrep === 'pending' && Game.battle === 1 && !(Game.stats && Game.stats.wins > 0)) {
      UI.openFirstBattlePrep();
      return;
    }
    saveGame();
    UI.toast('Tour complete! Build your base and start Battle 1!');
  },
  skipTutorial() {
    this.tut = 99;
    this.queue = [];
    this.showing = false;
    this.syncTutHighlight();
    this.hide();
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    if (Game.firstPrep === 'pending') Game.firstPrep = 'done';
    UI.refreshPrepBar();
    saveGame();
    UI.toast('Tutorial skipped. Have fun defending the nest!');
  },
  replayTutorial() {
    this.seen = {};
    this.tut = 0;
    this.queue = [];
    if (Game.mode === 'build') setTimeout(() => this.showTourStep(0), 180);
  },
  say(key, vars = {}, urgent = false) {
    if (this.isTouring()) return;
    if (!Settings.tips && !key.startsWith('tut')) return;
    if (['colony', 'leader', 'queen', 'tut_traps'].includes(key) && this.seen[key]) return;
    let text = ADVICE[key] || key;
    for (const k in vars) text = text.replace(`{${k}}`, vars[k]);
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      text = text.replace('Press Start Battle', 'Tap Start Battle');
    }
    const meta = ADVICE_META[key] || { speaker: 'queen' };
    if (this.queue.some((q) => q.text === text)) return;
    this.seen[key] = (this.seen[key] || 0) + 1;
    const item = { key, text, speaker: meta.speaker };
    if (urgent) this.queue.unshift(item); else this.queue.push(item);
    if (this.queue.length > 4) this.queue.length = 4;
    this.pump();
  },
  pump() {
    if (this.isTouring() || this.showing || !this.queue.length || Game.mode === 'menu') return;
    const now = performance.now() / 1000;
    if (now - this.lastT < 1.2) { setTimeout(() => this.pump(), 1300); return; }
    const m = this.queue.shift();
    this.showing = true; this.lastT = now; this.lastMsg = m;
    const sp = ADVISOR_SPEAKERS[m.speaker] || ADVISOR_SPEAKERS.queen;
    const adv = $('advisor');
    clearTimeout(this.closeT);
    adv.classList.remove('speaker-queen', 'speaker-leader', 'speaker-builder', 'tour-active');
    adv.classList.add(sp.cls);
    const img = $('adv-portrait-img') || document.querySelector('#advisor .adv-portrait img');
    if (img) img.setAttribute('src', speakerPortrait(m.speaker));
    if ($('adv-name')) $('adv-name').textContent = sp.name;
    if ($('adv-step')) $('adv-step').classList.add('hidden');
    $('adv-text').textContent = m.text;
    if ($('adv-hint')) $('adv-hint').textContent = 'Tap to dismiss';
    if ($('adv-skip')) $('adv-skip').classList.add('hidden');
    if ($('adv-next')) $('adv-next').classList.add('hidden');
    adv.classList.remove('hidden'); void adv.offsetWidth; adv.classList.add('show');
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    Audio.sfx('click');
    clearTimeout(this.hideT);
    const dur = Math.max(4800, m.text.length * 68);
    this.hideT = setTimeout(() => this.hide(), dur);
  },
  hide() {
    clearTimeout(this.hideT);
    clearTimeout(this.closeT);
    const adv = $('advisor');
    adv.classList.remove('show', 'tour-active');
    this.closeT = setTimeout(() => {
      adv.classList.add('hidden');
      if ($('adv-step')) $('adv-step').classList.add('hidden');
      if ($('adv-skip')) $('adv-skip').classList.add('hidden');
      if ($('adv-next')) $('adv-next').classList.add('hidden');
      if ($('adv-hint')) $('adv-hint').textContent = 'Tap to dismiss';
      this.showing = false;
      if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
      setTimeout(() => this.pump(), 900);
    }, 300);
  },
  clear() {
    this.queue = [];
    this.hide();
    Tutorial.reposition();
  },
  tick() {
    if (Game.mode !== 'build') { this.syncTutHighlight(); return; }
    if (this.tut === -1) {
      if (typeof UI !== 'undefined' && UI.anyModal()) return;
      this.showTourStep(0);
      return;
    }
    if (this.isTouring()) {
      const adv = $('advisor');
      if (adv && !adv.classList.contains('tour-active') && !(typeof UI !== 'undefined' && UI.anyModal())) {
        this.showTourStep(this.tut);
        return;
      }
      this.syncTutHighlight();
      return;
    }
    this.syncTutHighlight();
    return this.ambient();
  },
  ambient() {
    if (Game.mode !== 'build' || this.showing || this.isTouring()) return;
    const t = performance.now() / 1000;
    if (t - this.lastT < 25) return;
    const N = Game.nest;
    if (!this.seen.tut_traps && Game.buildings.some((b) => BUILD[b.type] && BUILD[b.type].kind === 'trap')) { this.say('tut_traps'); return; }
    if (N.level < MAX_NEST && Game.coins >= NestCfg.cost(N.level) && (this.seen.nestReady || 0) < 3) { this.say('nestReady'); return; }
    const eco = Game.buildings.filter((b) => isEco(b) && b.state === 'ready');
    if (eco.length && eco.every((b) => b.stored >= prodCap(b) - 1) && (this.seen.farmsFull || 0) < 3) { this.say('farmsFull'); return; }
    if (N.level >= 5 && !this.seen.colony && Game.coins >= antUpCost('worker')) { this.say('colony'); return; }
    if (Game.battle % 10 === 0 && (this.seen['boss' + Game.battle] !== 1)) { this.seen['boss' + Game.battle] = 1; const b = BattleCfg.bosses(Game.battle)[0]; if (b) this.say('boss', { what: ENEMY[b].name }); }
  },
};

/* ------------------------------------------------------------------ */
/* 22. Leaderboard (CrazyGames + Weekly Kingdom Power Ranks)          */
/* ------------------------------------------------------------------ */
const Leaderboard = {
  user: null, last: 0, busy: false,
  LEAGUES: [
    { name: 'Bronze Ant', min: 0, tag: '0+ Power' },
    { name: 'Amber Guard', min: 5000, tag: '5K+ Power' },
    { name: 'Emerald Crown', min: 25000, tag: '25K+ Power' },
    { name: 'Royal Sovereign', min: 100000, tag: '100K+ Power' },
  ],
  getWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const wn = Math.ceil(((d - y0) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(wn).padStart(2, '0')}`;
  },
  weekResetLabel() {
    const now = new Date();
    const day = (now.getUTCDay() + 6) % 7;
    const nextMon = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (7 - day));
    const hrs = Math.max(1, Math.ceil((nextMon - now.getTime()) / 3600000));
    const days = Math.floor(hrs / 24), remH = hrs % 24;
    return days > 0 ? `${days}d ${remH}h left` : `${remH}h left`;
  },
  syncWeekly(power = 0) {
    const wk = this.getWeekKey();
    if (!Game.weekly || Game.weekly.week !== wk) Game.weekly = { week: wk, bestPower: 0, wins: 0, bosses: 0 };
    if (power > (Game.weekly.bestPower || 0)) Game.weekly.bestPower = power;
  },
  leagueOf(power) {
    let cur = this.LEAGUES[0];
    for (const lg of this.LEAGUES) if (power >= lg.min) cur = lg;
    return cur;
  },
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
    this.syncWeekly(score);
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
/* 22a-ext. Cloud Sync, Commander XP & Player-Matched War Arena      */
/* ------------------------------------------------------------------ */
const CloudSync = {
  _pubTimer: null,
  _hooked: false,
  _busy: false,
  _crazyBootTried: false,
  status() {
    if (window.RootholdCloud && typeof window.RootholdCloud.getStatus === 'function') {
      return window.RootholdCloud.getStatus();
    }
    return {
      ready: false,
      signedIn: false,
      uid: '',
      displayName: (Game.profile && Game.profile.name) || 'Sovereign',
      photoURL: '',
      platform: IS_CRAZY ? 'crazygames' : 'web',
      isCrazyGames: !!IS_CRAZY,
      anonBlocked: false,
    };
  },
  isSignedIn() {
    return !!this.status().signedIn;
  },
  hookAuth() {
    if (this._hooked) return;
    this._hooked = true;
    const bind = () => {
      if (!window.RootholdCloud) return;
      if (Game.profile && Game.profile.name) {
        window.RootholdCloud.setPreferredName(Game.profile.name);
      }
      if (IS_CRAZY && !this._crazyBootTried) {
        this._crazyBootTried = true;
        void this.ensureCrazyGamesSession();
      }
    };
    window.addEventListener('roothold:cloud-auth', (ev) => {
      const st = (ev && ev.detail) || this.status();
      if (st && st.signedIn && Game.mode === 'build') {
        this.queuePublish(1200);
      }
      if (typeof UIShell !== 'undefined') {
        UIShell.refreshHUD();
        const modal = $('pvp-arena');
        if (modal && !modal.classList.contains('hidden')) UIShell.renderPvPArena(false);
      }
    });
    if (window.RootholdCloud) bind();
    else setTimeout(bind, 900);
  },
  async ensureCrazyGamesSession() {
    if (!IS_CRAZY || !window.RootholdCloud) return false;
    try {
      const name = (Leaderboard.user && Leaderboard.user.username)
        || (Game.profile && Game.profile.name)
        || 'Sovereign';
      const st = await window.RootholdCloud.ensureCrazyGamesSession(name);
      if (st && st.signedIn && Game.mode === 'build') {
        this.queuePublish(1000);
      }
      return !!(st && st.signedIn);
    } catch (e) {
      return false;
    }
  },
  async signIn() {
    if (IS_CRAZY) return this.ensureCrazyGamesSession();
    if (!window.RootholdCloud) { UI.toast('Cloud matchmaking unavailable right now.', true); return false; }
    try {
      await window.RootholdCloud.signInWithGoogle();
      await this.publishNow(true);
      if (typeof UIShell !== 'undefined') UIShell.refreshHUD();
      return true;
    } catch (e) {
      UI.toast('Sign in cancelled or failed.', true);
      return false;
    }
  },
  async signOut() {
    if (IS_CRAZY || !window.RootholdCloud) return;
    try { await window.RootholdCloud.signOutUser(); } catch (e) { /* ignore */ }
  },
  buildSnapshot() {
    DualArmy.ensureState(Game);
    PvPArena.ensureState(Game);
    const cname = (Leaderboard.user && Leaderboard.user.username)
      || (Game.profile && Game.profile.name)
      || this.status().displayName
      || 'Sovereign';
    return {
      commanderName: cname,
      nestLevel: Game.nest ? Game.nest.level : 1,
      royal: Game.royal || 0,
      power: kingdomPower(),
      rating: Game.pvp ? (Game.pvp.rating || 1000) : 1000,
      warPower: DualArmy.warPower(true, Game),
      wins: Game.pvp ? (Game.pvp.wins || 0) : 0,
      losses: Game.pvp ? (Game.pvp.losses || 0) : 0,
      formation: 'wedge',
      warTroops: Object.assign({}, Game.army.pvpTroops),
      unitLevels: Object.assign({}, Game.army.unitLevels),
      ants: Object.assign({}, Game.ants),
      buildings: Game.buildings.map((b) => [b.type, b.gx, b.gy, b.level]),
      matchable: Game.buildings.length > 0 || (Game.nest && Game.nest.level > 1) || DualArmy.totalOwnedUnits(Game) > 0,
    };
  },
  queuePublish(delayMs = 2000) {
    if (Game.mode !== 'build') return;
    clearTimeout(this._pubTimer);
    this._pubTimer = setTimeout(() => { void this.publishNow(false); }, delayMs);
  },
  async publishNow(force = false) {
    if (!window.RootholdCloud || this._busy || Game.mode === 'menu' || Game.mode === 'pvp') return false;
    if (IS_CRAZY && !this.isSignedIn()) await this.ensureCrazyGamesSession();
    if (!this.isSignedIn()) return false;
    this._busy = true;
    let ok = false;
    try {
      ok = await window.RootholdCloud.publishBaseSnapshot(this.buildSnapshot(), force);
    } catch (e) { ok = false; }
    this._busy = false;
    return ok;
  },
};

function grantProfileXP(amount) {
  const add = Math.max(0, Math.round(amount || 0));
  if (!add) return;
  if (!Game.profile) Game.profile = { level: 1, xp: 0, name: 'Sovereign' };
  Game.profile.xp = (Game.profile.xp || 0) + add;
  let need = Math.round(120 * Math.pow(1.18, Math.max(0, (Game.profile.level || 1) - 1)));
  let leveled = false;
  while (Game.profile.xp >= need) {
    Game.profile.xp -= need;
    Game.profile.level = (Game.profile.level || 1) + 1;
    need = Math.round(120 * Math.pow(1.18, Math.max(0, Game.profile.level - 1)));
    leveled = true;
  }
  if (leveled) UI.toast(`Commander reached Lv ${Game.profile.level}!`);
  if (typeof UIShell !== 'undefined' && UIShell.refreshHUD) UIShell.refreshHUD();
}

function createWarUnitModel(species) {
  try {
    const obj = MODELS.enemy(species);
    obj.rotation.order = 'YXZ';
    return obj;
  } catch (e) {
    return makeAntObj('soldier', 1.45);
  }
}

const PvPArena = {
  MAX_TIME: 120,
  match: null,
  _savedBase: null,
  _busy: false,
  _fetching: false,
  ensureState(g = typeof Game !== 'undefined' ? Game : null) {
    if (!g) return { rating: 1000, wins: 0, losses: 0, lastRivalIdx: -1, rivals: [] };
    if (!g.pvp || typeof g.pvp !== 'object') g.pvp = { rating: 1000, wins: 0, losses: 0, lastRivalIdx: -1, rivals: [] };
    if (!Array.isArray(g.pvp.rivals)) g.pvp.rivals = [];
    return g.pvp;
  },
  getRivals() {
    const p = this.ensureState(Game);
    return p.rivals || [];
  },
  _normalizeBaseDoc(doc, idx) {
    const nl = clamp(Number(doc.nestLevel) || 1, 1, MAX_NEST);
    const rw = Math.max(80, Math.round(120 + nl * 35 + (doc.rating || 1000) * 0.08));
    const buildings = Array.isArray(doc.buildings) ? doc.buildings : [];
    const defCount = buildings.filter((b) => Array.isArray(b) && BUILD[b[0]] && (BUILD[b[0]].kind === 'def' || BUILD[b[0]].kind === 'troop')).length;
    const wallCount = buildings.filter((b) => Array.isArray(b) && b[0] === 'wall').length;
    const lg = Leaderboard.leagueOf(doc.power || nl * 1000);
    return {
      idx,
      uid: doc.uid || '',
      name: doc.commanderName || 'Sovereign',
      platform: doc.platform || 'web',
      nestLevel: nl,
      royal: Number(doc.royal) || 0,
      power: Number(doc.power) || nl * 1000,
      rating: Number(doc.rating) || 1000,
      warPower: Number(doc.warPower) || 0,
      rewardCoins: rw,
      tier: nl >= 25 ? 'Empire' : nl >= 10 ? 'Citadel' : 'Outpost',
      league: lg.name,
      troops: doc.warTroops || {},
      unitLevels: doc.unitLevels || {},
      ants: doc.ants || { soldier: 1 },
      buildings,
      defenseCount: defCount,
      wallCount,
    };
  },
  refreshRivals() {
    const p = this.ensureState(Game);
    return p.rivals || [];
  },
  async refreshRivalsAsync(force = false) {
    const p = this.ensureState(Game);
    if (this._fetching && !force) return p.rivals;
    if (IS_CRAZY && !CloudSync.isSignedIn()) await CloudSync.ensureCrazyGamesSession();
    if (!window.RootholdCloud || !CloudSync.isSignedIn()) {
      p.rivals = [];
      return p.rivals;
    }
    this._fetching = true;
    try {
      const list = await window.RootholdCloud.fetchMatchingBases({
        nestLevel: Game.nest ? Game.nest.level : 1,
        rating: p.rating || 1000,
        warPower: DualArmy.warPower(true, Game),
        force,
      });
      p.rivals = Array.isArray(list) ? list.map((d, i) => this._normalizeBaseDoc(d, i)) : [];
    } catch (e) {
      if (force) p.rivals = [];
    }
    this._fetching = false;
    return p.rivals;
  },
  async startDirectWarMatch() {
    if (Game.mode !== 'build' || this._busy) return;
    DualArmy.ensureState(Game);
    const totalOwned = DualArmy.totalOwnedUnits(Game);
    if (totalOwned <= 0) {
      UI.toast('Buy creatures in War Army with coins before entering War!', true);
      if (typeof UIShell !== 'undefined') UIShell.openArmyHub();
      return;
    }
    this._busy = true;
    try {
      UI.toast('Searching for a matched kingdom...');
      if (IS_CRAZY && !CloudSync.isSignedIn()) await CloudSync.ensureCrazyGamesSession();
      void CloudSync.publishNow(false);
      const rivals = await this.refreshRivalsAsync(true);
      if (rivals && rivals.length) {
        this._busy = false;
        this.startMatch(0);
        return;
      }
      this._busy = false;
      if (typeof UIShell !== 'undefined') UIShell.openPvPArena('match');
      else UI.toast('No matching player kingdom found right now.', true);
    } catch (e) {
      this._busy = false;
      if (typeof UIShell !== 'undefined') UIShell.openPvPArena('match');
    }
  },
  async startRevengeMatch(uid) {
    if (Game.mode !== 'build' || !uid || !window.RootholdCloud) return;
    if (DualArmy.totalOwnedUnits(Game) <= 0) {
      UI.toast('Buy creatures in War Army first!', true);
      if (typeof UIShell !== 'undefined') UIShell.openArmyHub();
      return;
    }
    try {
      UI.toast('Scouting rival kingdom...');
      const doc = await window.RootholdCloud.getBaseByUid(uid);
      if (!doc) { UI.toast('Rival base not found or protected right now.', true); return; }
      const rival = this._normalizeBaseDoc(doc, 0);
      if (typeof UIShell !== 'undefined') UIShell.closeAllModals();
      this._launchLoadedMatch(rival);
    } catch (e) {
      UI.toast('Could not load rival base.', true);
    }
  },
  startMatch(idx = 0) {
    if (Game.mode !== 'build') return;
    const rivals = this.getRivals();
    const rival = rivals[idx] || rivals[0];
    if (!rival) {
      if (typeof UIShell !== 'undefined') UIShell.openPvPArena('match');
      return;
    }
    if (DualArmy.totalOwnedUnits(Game) <= 0) {
      UI.toast('Buy creatures in War Army first!', true);
      if (typeof UIShell !== 'undefined') UIShell.openArmyHub();
      return;
    }
    if (typeof UIShell !== 'undefined') UIShell.closeAllModals();
    this._launchLoadedMatch(rival);
  },
  _captureBaseBackup() {
    return {
      coins: Game.coins,
      nestLevel: Game.nest.level,
      royal: Game.royal,
      battle: Game.battle,
      ants: Object.assign({}, Game.ants),
      buffs: Object.assign({}, Game.buffs),
      weatherCur: typeof Weather !== 'undefined' ? Weather.cur : 'spring',
      b: Game.buildings.map((b) => [b.type, b.gx, b.gy, b.level, b.stored || 0]),
    };
  },
  _restoreBaseBackup() {
    const bk = this._savedBase;
    if (!bk) return;
    this._savedBase = null;
    clearWorld();
    Game.coins = bk.coins;
    Game.royal = bk.royal;
    Game.battle = bk.battle;
    Game.ants = Object.assign({ worker: 1, soldier: 0, leader: 0, queen: 0 }, bk.ants);
    Game.nest = makeNest(bk.nestLevel);
    applyNestStats();
    rebuildNest(true);
    refreshBuildArea();
    Jungle.finishClear(true);
    Jungle.setHalf(NestCfg.buildHalf(Game.nest.level), false);
    for (const [type, gx, gy, level, stored] of bk.b) {
      if (!BUILD[type]) continue;
      const b = placeBuilding(type, gx, gy, { free: true, silent: true });
      if (!b) continue;
      b.level = clamp(level | 0, 1, type === 'wall' ? 12 : 10);
      b.stored = stored || 0;
      b.hp = 0; b.maxHp = 1; applyLevelStats(b); b.hp = b.maxHp;
      if (type !== 'wall') setBuildingModel(b);
    }
    Game.wallsDirty = true;
    rebuildOcc();
    syncWorkers();
    setupMoundAnts();
    syncHeroes();
    syncQueenPortrait();
    computeBuffs();
    Cam.tx = 0; Cam.tz = 40; Cam.user = 1;
    Game.mode = 'build';
    Game.paused = false;
    if (typeof Weather !== 'undefined') { Weather._previewNight = false; Weather.cur = bk.weatherCur || 'spring'; Weather.apply(false); }
    UI.closePanel();
    UI.refreshAll();
    Platform.syncGameplay();
    queueSave();
  },
  _launchLoadedMatch(rival, skipTransition = false) {
    if (!skipTransition && typeof LeafTransitionController !== 'undefined' && !LeafTransitionController.isBusy()) {
      Audio.sfx('leaf');
      LeafTransitionController.play({
        mode: 'toDefense',
        title: `RAIDING ${String(rival.name || 'RIVAL').toUpperCase()}`,
        subtitle: `Nest Lv ${rival.nestLevel} · Real Player Kingdom`,
        onCovered: () => {
          this._launchLoadedMatch(rival, true);
          syncVisuals();
          renderer.render(scene, camera);
        },
      });
      return;
    }
    this._savedBase = this._captureBaseBackup();
    const force = DualArmy.getPvPDeployForce(Game);
    clearWorld();
    Game.nest = makeNest(clamp(rival.nestLevel || 1, 1, MAX_NEST));
    Game.royal = rival.royal || 0;
    applyNestStats();
    rebuildNest(true);
    refreshBuildArea();
    Jungle.finishClear(true);
    Jungle.setHalf(NestCfg.buildHalf(Game.nest.level), false);

    const bList = Array.isArray(rival.buildings) ? rival.buildings : [];
    for (const row of bList) {
      if (!Array.isArray(row)) continue;
      const [type, gx, gy, lv] = row;
      if (!BUILD[type]) continue;
      const b = placeBuilding(type, gx, gy, { free: true, silent: true });
      if (!b) continue;
      b.level = clamp(lv | 0, 1, type === 'wall' ? 12 : 10);
      b.hp = 0; b.maxHp = 1; applyLevelStats(b); b.hp = b.maxHp;
      b.armed = true; b.cd = rand(0.1, 0.5);
      if (type !== 'wall') setBuildingModel(b);
    }
    Game.wallsDirty = true;
    rebuildOcc();
    refreshFields();

    const allies = [];
    const initialAlly = {};
    const edgeR = Math.min((GRID / 2) * CS - 40, NestCfg.buildHalf(Game.nest.level) * CS + 140);
    let idxCounter = 0;
    for (const sp of CreatureUnlockCfg.order) {
      const cnt = force.troops[sp] || 0;
      if (cnt <= 0) continue;
      initialAlly[sp] = cnt;
      const st = DualArmy.unitStats(sp, force.unitLevels[sp], Game);
      if (!st) continue;
      for (let i = 0; i < cnt; i++) {
        const ang = (idxCounter / Math.max(1, DualArmy.totalOwnedUnits(Game))) * Math.PI * 2 + rand(-0.18, 0.18);
        idxCounter++;
        const x = clamp(NEST.x + Math.cos(ang) * edgeR, 40, W - 40);
        const y = clamp(NEST.y + Math.sin(ang) * edgeR, 40, H - 40);
        const obj = createWarUnitModel(sp);
        const def = ENEMY[sp];
        const scale = (def ? def.scale : 1.35) * 0.96;
        obj.scale.setScalar(scale);
        place(obj, x, y, st.air ? 48 : 0);
        scene.add(obj);
        allies.push({
          id: Game.nextId++,
          species: sp,
          hp: st.hp,
          maxHp: st.hp,
          dmg: st.dmg,
          speed: st.speed,
          ranged: st.ranged || (sp === 'bombardier' ? 140 : 0),
          air: !!st.air,
          x, y,
          ang: Math.atan2(NEST.y - y, NEST.x - x),
          walk: rand(0, 6),
          cd: rand(0, 0.4),
          hitT: 0,
          dead: false,
          obj,
          scale,
        });
      }
    }

    const defenders = [];
    const rivalSolLv = (rival.ants && rival.ants.soldier) || 1;
    const guardCount = Math.min(8, AntCfg.soldierCount(rivalSolLv));
    const gHp = AntCfg.soldierHp(rivalSolLv, Game.nest.level);
    const gDmg = AntCfg.soldierDmg(rivalSolLv, Game.nest.level);
    for (let i = 0; i < guardCount; i++) {
      const ang = (i / Math.max(1, guardCount)) * Math.PI * 2;
      const gx = NEST.x + Math.cos(ang) * 105;
      const gy = NEST.y + Math.sin(ang) * 105;
      const obj = makeAntObj('soldier', 1.45);
      place(obj, gx, gy, 0);
      defenders.push({
        x: gx, y: gy, hp: gHp, maxHp: gHp, dmg: gDmg, speed: 120, cd: rand(0, 0.5), dead: false, obj, ang: 0, walk: rand(0, 6),
      });
    }

    const totalTargets = Math.max(1, Game.buildings.filter((b) => b.type !== 'wall' && BUILD[b.type].kind !== 'trap').length + 1);
    this.match = {
      rival,
      allies,
      defenders,
      initialAlly,
      totalInit: allies.length,
      time: 0,
      rallyCd: 0,
      rallyBuffT: 0,
      volleyCd: 0,
      totalTargets,
      destroyedTargets: 0,
      nestDestroyed: false,
      ended: false,
    };

    Cam.tx = 0; Cam.tz = 40; Cam.user = 1;
    Game.mode = 'pvp';
    Game.paused = false;
    Game.speed = 1;
    $('btn-speed').textContent = '1×';
    if (typeof Weather !== 'undefined') { Weather._previewNight = false; Weather.cur = 'spring'; Weather.apply(false); }
    UI.refreshAll();
    if (typeof UIShell !== 'undefined') UIShell.refreshPvPHud();
    Platform.syncGameplay();
    Audio.sfx('horn');
    UI.banner(`War vs ${rival.name}`, `Nest Lv ${rival.nestLevel} · ${allies.length} War Creatures Deployed`);
  },
  counts() {
    const m = this.match;
    if (!m) return { ally: 0, enemy: 0, destructionPct: 0, stars: 0, time: 0, maxTime: this.MAX_TIME, rallyCd: 0, volleyCd: 0 };
    let aliveAlly = 0;
    for (const u of m.allies) if (!u.dead) aliveAlly++;
    let aliveDef = 0;
    for (const d of m.defenders) if (!d.dead) aliveDef++;
    for (const b of Game.buildings) if (!b.dead && BUILD[b.type] && BUILD[b.type].kind === 'def') aliveDef++;
    const pct = clamp(Math.round((m.destroyedTargets / Math.max(1, m.totalTargets)) * 100), 0, 100);
    let stars = 0;
    if (pct >= 50) stars++;
    if (m.nestDestroyed || pct >= 75) stars++;
    if (pct >= 100) stars++;
    return {
      ally: aliveAlly,
      enemy: aliveDef,
      destructionPct: pct,
      stars: Math.min(3, stars),
      time: m.time,
      maxTime: this.MAX_TIME,
      rallyCd: m.rallyCd,
      volleyCd: m.volleyCd,
    };
  },
  _cleanupMatchMeshes() {
    const m = this.match;
    if (!m) return;
    for (const u of m.allies) if (u.obj) disposeObj(u.obj);
    for (const d of m.defenders) if (d.obj) scene.remove(d.obj);
    for (const s of Game.shots) scene.remove(s.obj);
    Game.shots = [];
  },
  update(dt) {
    const m = this.match;
    if (!m || m.ended) return;
    m.time += dt;
    if (m.rallyCd > 0) m.rallyCd = Math.max(0, m.rallyCd - dt);
    if (m.rallyBuffT > 0) m.rallyBuffT = Math.max(0, m.rallyBuffT - dt);
    if (m.volleyCd > 0) m.volleyCd = Math.max(0, m.volleyCd - dt);

    const dmgBoost = m.rallyBuffT > 0 ? 1.35 : 1;
    const spdBoost = m.rallyBuffT > 0 ? 1.35 : 1;

    // Ally War Creatures AI
    for (const u of m.allies) {
      if (u.dead) continue;
      if (u.cd > 0) u.cd -= dt;
      let target = null;
      let targetIsNest = false;
      let bestD = Infinity;
      for (const b of Game.buildings) {
        if (b.dead || (BUILD[b.type] && BUILD[b.type].kind === 'trap')) continue;
        if (b.type === 'wall' && u.air) continue;
        const dd = dist(u.x, u.y, b.x, b.y) - (b.type === 'wall' ? 0 : 120);
        if (dd < bestD) { bestD = dd; target = b; targetIsNest = false; }
      }
      if (!Game.nest.dead) {
        const dn = dist(u.x, u.y, NEST.x, NEST.y) - (target ? 0 : 200);
        if (!target || dn < bestD - 40) { target = Game.nest; targetIsNest = true; }
      }
      if (!target) continue;
      const reach = (u.ranged > 0 ? u.ranged : (targetIsNest ? 95 : 42));
      const d = dist(u.x, u.y, target.x, target.y);
      const wantAng = Math.atan2(target.y - u.y, target.x - u.x);
      u.ang += angDiff(u.ang, wantAng) * Math.min(1, dt * 10);
      if (d > reach) {
        const step = u.speed * spdBoost * dt;
        u.x = clamp(u.x + Math.cos(u.ang) * step, 24, W - 24);
        u.y = clamp(u.y + Math.sin(u.ang) * step, 24, H - 24);
        u.walk += dt * (u.speed * 0.12);
      } else if (u.cd <= 0) {
        u.cd = 0.85;
        const hitDmg = u.dmg * dmgBoost;
        target.hp -= hitDmg;
        if (u.ranged > 0) addBeam({ x: u.x, y: u.y, h: u.air ? 48 : 22 }, { x: target.x, y: target.y, h: 32 }, 0xffb347, 0.16, 2.2);
        else addRing(target.x, target.y, 4, 24, 0xffd36a, 0.22, 4);
        if (target.hp <= 0 && !target.dead) {
          target.dead = true;
          m.destroyedTargets++;
          if (targetIsNest) m.nestDestroyed = true;
          else if (target.type !== 'wall') {
            if (target.obj) target.obj.visible = false;
            burst(target.x, target.y, 24, 18, ['#8d8a84', '#f4b43e', '#5a4a3e'], 190, 0.7);
          } else {
            Game.wallsDirty = true;
          }
          addRing(target.x, target.y, 8, targetIsNest ? 160 : 54, 0xff9a3c, 0.5, 2);
          Audio.sfx('break_stone');
        }
      }
      const def = ENEMY[u.species];
      place(u.obj, u.x, u.y, u.air ? 48 + Math.sin(m.time * 5 + u.id) * 4 : 0);
      u.obj.rotation.y = -u.ang + Math.PI / 2;
      if (def) animateLegs(u.obj, u.walk, 0.35, d > reach);
    }

    // Rival defending towers + Nest guard
    for (const b of Game.buildings) {
      if (b.dead) continue;
      const def = BUILD[b.type];
      if (!def || def.kind !== 'def') continue;
      if (b.cd > 0) b.cd -= dt;
      if (b.cd > 0) continue;
      const range = def.range + lvMul.rangeAdd(b.level);
      let prey = null, bestD = Infinity;
      for (const u of m.allies) {
        if (u.dead || (u.air && !def.air)) continue;
        const dd = dist(b.x, b.y, u.x, u.y);
        if (dd <= range && dd < bestD) { bestD = dd; prey = u; }
      }
      if (prey) {
        b.cd = def.rate;
        b.ang = Math.atan2(prey.y - b.y, prey.x - b.x);
        if (b.obj && b.obj.userData && b.obj.userData.turret) b.obj.userData.turret.rotation.y = -b.ang;
        const tdmg = def.dmg * lvMul.dmg(b.level);
        prey.hp -= tdmg;
        addBeam({ x: b.x, y: b.y, h: 46 }, { x: prey.x, y: prey.y, h: prey.air ? 48 : 18 }, 0x9cf06a, 0.16, 2.0);
        if (prey.hp <= 0) {
          prey.dead = true;
          prey.obj.visible = false;
          burst(prey.x, prey.y, 16, 10, ['#9ccc55', '#ffd36a'], 120, 0.45);
        }
      }
    }

    // Rival Nest guard attack & Garrison soldiers
    if (!Game.nest.dead) {
      Game.nest.cd = Math.max(0, (Game.nest.cd || 0) - dt);
      if (Game.nest.cd <= 0) {
        let prey = null, bestD = Infinity;
        for (const u of m.allies) {
          if (u.dead) continue;
          const dd = dist(NEST.x, NEST.y, u.x, u.y);
          if (dd <= NestCfg.guardRange && dd < bestD) { bestD = dd; prey = u; }
        }
        if (prey) {
          Game.nest.cd = NestCfg.guardRate;
          prey.hp -= nestGuardDmg();
          addBeam({ x: NEST.x, y: NEST.y, h: 58 }, { x: prey.x, y: prey.y, h: prey.air ? 48 : 18 }, 0xffd36a, 0.18, 2.4);
          if (prey.hp <= 0) { prey.dead = true; prey.obj.visible = false; }
        }
      }
    }

    for (const d of m.defenders) {
      if (d.dead) continue;
      if (d.cd > 0) d.cd -= dt;
      let prey = null, bestD = Infinity;
      for (const u of m.allies) {
        if (u.dead || u.air) continue;
        const dd = dist(d.x, d.y, u.x, u.y);
        if (dd < bestD) { bestD = dd; prey = u; }
      }
      if (!prey) continue;
      d.ang = Math.atan2(prey.y - d.y, prey.x - d.x);
      if (bestD > 36) {
        d.x += Math.cos(d.ang) * d.speed * dt;
        d.y += Math.sin(d.ang) * d.speed * dt;
        d.walk += dt * 10;
      } else if (d.cd <= 0) {
        d.cd = 0.75;
        prey.hp -= d.dmg;
        if (prey.hp <= 0) { prey.dead = true; prey.obj.visible = false; }
      }
      place(d.obj, d.x, d.y, 0);
      d.obj.rotation.y = -d.ang + Math.PI / 2;
      animateLegs(d.obj, d.walk, 0.35, bestD > 36);
    }

    const c = this.counts();
    if (c.destructionPct >= 100) this.finish('win');
    else if (c.ally <= 0) this.finish(m.nestDestroyed || c.destructionPct >= 50 ? 'win' : 'lose');
    else if (m.time >= this.MAX_TIME) this.finish(m.nestDestroyed || c.destructionPct >= 50 ? 'win' : 'time');
  },
  triggerRally() {
    const m = this.match;
    if (!m || m.ended || m.rallyCd > 0) return;
    m.rallyCd = 12;
    m.rallyBuffT = 5.0;
    Audio.sfx('skill');
    for (const u of m.allies) {
      if (u.dead) continue;
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2);
      addRing(u.x, u.y, 4, 34, 0xffd36a, 0.45, u.air ? 48 : 2);
    }
    UI.toast('War Rally! +35% Speed & Damage + Heal');
  },
  triggerVolley() {
    const m = this.match;
    if (!m || m.ended || m.volleyCd > 0) return;
    m.volleyCd = 15;
    Audio.sfx('pulse');
    let tx = NEST.x, ty = NEST.y;
    for (const b of Game.buildings) {
      if (!b.dead && BUILD[b.type] && BUILD[b.type].kind === 'def') { tx = b.x; ty = b.y; break; }
    }
    addRing(tx, ty, 12, 160, 0x9ccc55, 0.7, 4);
    burst(tx, ty, 30, 32, ['#9ccc55', '#ffd36a', '#fff1b8'], 240, 0.9, { glow: true });
    const vDmg = Math.round(280 + DualArmy.warPower(true, Game) * 0.25);
    for (const b of Game.buildings) {
      if (b.dead || (BUILD[b.type] && BUILD[b.type].kind === 'trap')) continue;
      if (dist(tx, ty, b.x, b.y) <= 160) {
        b.hp -= vDmg;
        if (b.hp <= 0) {
          b.dead = true;
          m.destroyedTargets++;
          if (b.type === 'wall') Game.wallsDirty = true;
          else if (b.obj) b.obj.visible = false;
        }
      }
    }
    if (!Game.nest.dead && dist(tx, ty, NEST.x, NEST.y) <= 160) {
      Game.nest.hp -= vDmg;
      if (Game.nest.hp <= 0) { Game.nest.dead = true; m.destroyedTargets++; m.nestDestroyed = true; }
    }
    UI.toast('Swarm Volley launched!');
  },
  retreat() {
    if (!this.match || this.match.ended) return;
    this.finish('retreat');
  },
  finish(reason) {
    const m = this.match;
    if (!m || m.ended) return;
    m.ended = true;
    const c = this.counts();
    const won = reason !== 'retreat' && (m.nestDestroyed || c.destructionPct >= 50);
    const losses = {};
    const surviving = {};
    for (const sp of CreatureUnlockCfg.order) { initialCountCheck: {
      const init = m.initialAlly[sp] || 0;
      if (!init) break initialCountCheck;
      surviving[sp] = 0;
    } }
    for (const u of m.allies) {
      if (!u.dead) surviving[u.species] = (surviving[u.species] || 0) + 1;
    }
    let totalLost = 0;
    for (const sp of CreatureUnlockCfg.order) {
      const init = m.initialAlly[sp] || 0;
      if (!init) continue;
      const surv = surviving[sp] || 0;
      const lost = Math.max(0, init - surv);
      losses[sp] = lost;
      totalLost += lost;
    }
    const lootScale = won ? Math.max(0.5, c.destructionPct / 100) : Math.max(0.15, (c.destructionPct / 100) * 0.45);
    const coinsEarned = Math.round(m.rival.rewardCoins * lootScale);
    const delta = won ? Math.round(14 + c.stars * 6) : -Math.max(4, Math.round(10 - c.stars * 2));
    PvPArena.ensureState(Game);
    Game.pvp.rating = Math.max(400, (Game.pvp.rating || 1000) + delta);
    if (won) Game.pvp.wins++; else Game.pvp.losses++;

    // Restore player coins & apply loot/losses onto real backup state before exit
    if (this._savedBase) {
      this._savedBase.coins += coinsEarned;
      Game.coins = this._savedBase.coins;
    } else {
      Game.coins += coinsEarned;
    }
    DualArmy.applyPvPLosses(losses);
    grantProfileXP(won ? 65 + c.stars * 20 : 25);
    Audio.sfx(won ? 'win' : 'lose');

    if (window.RootholdCloud && CloudSync.isSignedIn() && m.rival.uid) {
      void window.RootholdCloud.recordRaidReport({
        defenderUid: m.rival.uid,
        defenderName: m.rival.name,
        defenderPlatform: m.rival.platform || 'web',
        defenderNestLevel: m.rival.nestLevel || 1,
        won,
        destructionPct: c.destructionPct,
        stars: c.stars,
        coinsLooted: coinsEarned,
        ratingDelta: delta,
        durationSec: Math.round(m.time),
        attackerName: (Game.profile && Game.profile.name) || 'Sovereign',
      }).catch(() => {});
    }

    Platform.gameplayStop();
    if (typeof UIShell !== 'undefined') {
      UIShell.showPvPResult({
        won,
        reason,
        stars: c.stars,
        destructionPct: c.destructionPct,
        nestDestroyed: m.nestDestroyed,
        duration: Math.round(m.time),
        coinsEarned,
        delta,
        rating: Game.pvp.rating,
        totalInit: m.totalInit,
        totalLost,
        initialAlly: m.initialAlly,
        surviving,
        losses,
        rival: m.rival,
      });
    }
  },
  exitArena(nextWar = false) {
    if ($('pvp-result')) $('pvp-result').classList.add('hidden');
    this._cleanupMatchMeshes();
    this.match = null;
    this._restoreBaseBackup();
    saveGame();
    if (nextWar) {
      setTimeout(() => { void this.startDirectWarMatch(); }, 220);
    }
  },
};

/* ------------------------------------------------------------------ */
/* 22b. Dynamic Seasons & Wave Weather                                */
/* ------------------------------------------------------------------ */
const Weather = {
  ORDER: ['spring', 'rain', 'night'],
  SEASONS: {
    spring: { id: 'spring', season: 'Enchanted Day', name: 'Sunlit', ico: '☀', sky: 0x1d140c, fog: 0x1e140c, fogD: 0.000030, sunC: 0xffe6b8, sunI: 2.6, hemiSky: 0xfff4da, hemiGnd: 0x423018, hemiI: 1.15, fillC: 0x9fb8ff, fillI: 0.42, glowI: 0, arenaI: 0, exp: 1.24, ground: 0xe0d2ba, eco: 1.1, speed: 1.0, chain: 0, note: 'Sunlit clearing · Farms +10% Coins' },
    rain: { id: 'rain', season: 'Monsoon', name: 'Tempest Rain', ico: '🌧', sky: 0x121e2e, fog: 0x17293c, fogD: 0.000050, sunC: 0xc2e2ff, sunI: 2.02, hemiSky: 0xaad4f8, hemiGnd: 0x2c4054, hemiI: 1.22, fillC: 0x9fb8ff, fillI: 0.72, glowI: 1.0, arenaI: 0, exp: 1.2, ground: 0xb6cadc, eco: 1.0, speed: 0.86, chain: 1, note: 'Rain, Wind & Lightning · Raiders -14% Speed · Lanterns +15% Dmg' },
    night: { id: 'night', season: 'Starlight', name: 'Fairy Night', ico: '🌙', sky: 0x0d1736, fog: 0x112446, fogD: 0.000058, sunC: 0xb6d6ff, sunI: 1.06, hemiSky: 0x76adff, hemiGnd: 0x17484b, hemiI: 0.90, fillC: 0x7ce0ff, fillI: 0.66, glowI: 5.2, arenaI: 3.4, exp: 1.16, ground: 0x5c80b6, eco: 1.0, speed: 1.02, chain: 1, note: 'Moonlit Clearing & Fireflies · Light Towers ON · Traps +12% Dmg' },
  },
  cur: 'spring', left: 2, boltT: 3.5, flashT: 0,
  nightK: 0, targetNight: 0, _previewNight: false, _appliedNightK: -1,
  _curTheme: null, _targetTheme: null, _cTmp: new T3.Color(), _cTmp2: new T3.Color(), _baseShared: null,
  rainMesh: null, rainPos: null, splashMesh: null, splashData: null, windMesh: null, windData: null,
  fogMeshes: [], windVel: 0.2, targetWind: 0.2, gustT: 3.5, windGust: 0,
  flyMesh: null, flyData: null, moonMoteMesh: null, moonMoteData: null, pollenMesh: null, pollenData: null,
  _m: new T3.Matrix4(), _q: new T3.Quaternion(), _e: new T3.Euler(), _p: new T3.Vector3(), _s: new T3.Vector3(),
  def() { return this.SEASONS[this.cur] || this.SEASONS.spring; },
  isNightFX() { return (Game.mode === 'battle' || this._previewNight) && this.cur === 'night'; },
  setPreview(on) {
    this._previewNight = !!on;
    if (on) this.cur = 'night';
    this.apply(false);
  },
  ecoMul() { return (Game.mode === 'battle' ? this.def() : this.SEASONS.spring).eco; },
  enemySpeedMul() { return this.def().speed; },
  lanternChain() { return this.def().chain; },
  dmgMul(type) {
    const id = this.cur;
    if (id === 'rain') {
      if (type === 'lens') return 0.88;
      if (type === 'lantern') return 1.15;
    }
    if (id === 'night') {
      if (type === 'lantern') return 1.15;
      if (BUILD[type] && BUILD[type].kind === 'trap') return 1.12;
    }
    return 1;
  },
  initFX() {
    if (this.rainMesh) return;
    const rg = new T3.BoxGeometry(1.1, 24, 1.1);
    const rm = new T3.MeshBasicMaterial({ color: 0xb8e0ff, transparent: true, opacity: 0.36, depthWrite: false });
    this.rainMesh = new T3.InstancedMesh(rg, rm, 320);
    this.rainMesh.frustumCulled = false; this.rainMesh.visible = false;
    this.rainPos = Array.from({ length: 320 }, () => ({ x: rand(-900, 900), y: rand(0, 420), z: rand(-900, 900), sp: rand(560, 780) }));
    scene.add(this.rainMesh);

    const spg = new T3.RingGeometry(1.4, 3.8, 10).rotateX(-Math.PI / 2);
    const spm = new T3.MeshBasicMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.45, depthWrite: false });
    this.splashMesh = new T3.InstancedMesh(spg, spm, 80);
    this.splashMesh.frustumCulled = false; this.splashMesh.visible = false;
    this.splashData = Array.from({ length: 80 }, () => ({ x: 0, z: 0, life: 0, dur: 0.28 }));
    this._splashIdx = 0;
    scene.add(this.splashMesh);

    const wg = new T3.BoxGeometry(7, 1.2, 3.6);
    const wm = new T3.MeshBasicMaterial({ color: 0x9ccc55, transparent: true, opacity: 0.65, depthWrite: false });
    this.windMesh = new T3.InstancedMesh(wg, wm, 45);
    this.windMesh.frustumCulled = false; this.windMesh.visible = false;
    this.windData = Array.from({ length: 45 }, () => ({ x: rand(-850, 850), y: rand(12, 160), z: rand(-850, 850), sp: rand(260, 420), ph: rand(0, 6.28) }));
    scene.add(this.windMesh);

    const fogGeo = new T3.PlaneGeometry(920, 480).rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const fm = new T3.MeshBasicMaterial({ map: MODELS.TEX.softGlow, color: 0xbfd8ec, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new T3.Mesh(fogGeo, fm);
      const a = (i / 6) * Math.PI * 2;
      const dist0 = 620 + (i % 2) * 180;
      mesh.position.set(Math.cos(a) * dist0, 14 + (i % 3) * 14, Math.sin(a) * dist0);
      mesh.rotation.y = rand(0, 6.28);
      mesh.visible = false;
      scene.add(mesh);
      this.fogMeshes.push({ mesh, mat: fm, bx: mesh.position.x, bz: mesh.position.z, by: mesh.position.y, ph: rand(0, 6.28), sp: rand(0.12, 0.24) });
    }

    const fg = new T3.PlaneGeometry(14, 14).rotateX(-PITCH);
    const fm = new T3.MeshBasicMaterial({ map: MODELS.TEX.softGlow, color: 0xffffff, transparent: true, opacity: 0.0, blending: T3.AdditiveBlending, depthWrite: false });
    this.flyMesh = new T3.InstancedMesh(fg, fm, 125);
    this.flyMesh.frustumCulled = false; this.flyMesh.visible = false;
    const flyPal = [0xffdc64, 0xffbe42, 0xfff094, 0x7cff96, 0x58f7c4, 0xaaff70, 0x82e6ff];
    const fc = new T3.Color();
    this.flyData = Array.from({ length: 125 }, (_, i) => {
      fc.setHex(flyPal[i % flyPal.length]);
      this.flyMesh.setColorAt(i, fc);
      return { x: rand(-860, 860), y: rand(10, 125), z: rand(-860, 860), ph: rand(0, 6.28), sp: rand(0.45, 1.15), sp2: rand(0.7, 1.4), amp: rand(22, 44), sz: rand(0.85, 1.45) };
    });
    if (this.flyMesh.instanceColor) this.flyMesh.instanceColor.needsUpdate = true;
    scene.add(this.flyMesh);

    const mg = new T3.PlaneGeometry(9.5, 9.5).rotateX(-PITCH);
    const mm = new T3.MeshBasicMaterial({ map: MODELS.TEX.softGlow, color: 0xffffff, transparent: true, opacity: 0.0, blending: T3.AdditiveBlending, depthWrite: false });
    this.moonMoteMesh = new T3.InstancedMesh(mg, mm, 85);
    this.moonMoteMesh.frustumCulled = false; this.moonMoteMesh.visible = false;
    const motePal = [0x9ceeff, 0x7cf8d0, 0xffe488, 0xb2d8ff];
    this.moonMoteData = Array.from({ length: 85 }, (_, i) => {
      fc.setHex(motePal[i % motePal.length]);
      this.moonMoteMesh.setColorAt(i, fc);
      return { x: rand(-780, 780), y: rand(8, 185), z: rand(-780, 780), ph: rand(0, 6.28), sp: rand(0.38, 0.95), rise: rand(8, 18) };
    });
    if (this.moonMoteMesh.instanceColor) this.moonMoteMesh.instanceColor.needsUpdate = true;
    scene.add(this.moonMoteMesh);

    const pg = new T3.SphereGeometry(1.7, 5, 5);
    const pm = new T3.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: 0.6, blending: T3.AdditiveBlending, depthWrite: false });
    this.pollenMesh = new T3.InstancedMesh(pg, pm, 48);
    this.pollenMesh.frustumCulled = false; this.pollenMesh.visible = false;
    this.pollenData = Array.from({ length: 48 }, () => ({ x: rand(-700, 700), y: rand(10, 120), z: rand(-700, 700), ph: rand(0, 6.28), sp: rand(0.45, 0.95) }));
    scene.add(this.pollenMesh);
  },
  syncDensity() {
    if (!this.rainMesh) return;
    const active = Game.mode === 'battle';
    const rainCap = Quality.level === 2 ? 320 : Quality.level === 1 ? 160 : 75;
    const splashCap = Quality.level === 2 ? 80 : Quality.level === 1 ? 45 : 20;
    const windCap = Quality.level === 2 ? 45 : Quality.level === 1 ? 26 : 12;
    const flyCap = Quality.level === 2 ? 125 : Quality.level === 1 ? 75 : 32;
    const moteCap = Quality.level === 2 ? 85 : Quality.level === 1 ? 48 : 22;
    const polCap = Quality.level === 2 ? 48 : Quality.level === 1 ? 26 : 12;
    this.rainMesh.count = active && this.cur === 'rain' ? rainCap : 0;
    this.rainMesh.visible = this.rainMesh.count > 0;
    if (this.splashMesh) {
      this.splashMesh.count = active && this.cur === 'rain' ? splashCap : 0;
      this.splashMesh.visible = this.splashMesh.count > 0;
    }
    this.windMesh.count = active && this.cur === 'rain' ? windCap : 0;
    this.windMesh.visible = this.windMesh.count > 0;
    const showNightParts = this.nightK > 0.01 && (this.isNightFX() || this.targetNight === 0);
    this.flyMesh.count = showNightParts ? flyCap : 0;
    this.flyMesh.visible = this.flyMesh.count > 0;
    if (this.moonMoteMesh) {
      this.moonMoteMesh.count = showNightParts ? moteCap : 0;
      this.moonMoteMesh.visible = this.moonMoteMesh.count > 0;
    }
    this.pollenMesh.count = (!active || this.cur === 'spring') && Game.mode !== 'menu' && this.nightK < 0.5 ? polCap : 0;
    this.pollenMesh.visible = this.pollenMesh.count > 0;
  },
  _ensureBaseShared() {
    if (this._baseShared || !MODELS.matsShared) return;
    this._baseShared = {};
    for (const k in MODELS.matsShared) {
      const m = MODELS.matsShared[k];
      if (!m) continue;
      this._baseShared[k] = { c: m.color.clone(), e: m.emissive ? m.emissive.clone() : null, ei: m.emissiveIntensity || 0 };
    }
  },
  syncNightMaterials(nk) {
    if (Math.abs(nk - this._appliedNightK) < 0.0005) return;
    this._appliedNightK = nk;
    MODELS.NIGHT_UNIFORMS.uNightK.value = nk;
    this._ensureBaseShared();
    const C = this._cTmp, C2 = this._cTmp2;
    if (this._baseShared) {
      const shift = {
        dirt: [0x3d5c86, 0.28, 0x102a3d, 0.22],
        dirtDark: [0x24425e, 0.30, 0x0b2030, 0.20],
        stone: [0x5882aa, 0.24, 0x153448, 0.20],
        stoneDark: [0x325874, 0.28, 0x0d2838, 0.20],
        twig: [0x3b5c78, 0.24, 0x0e2636, 0.18],
        twigDark: [0x2a455a, 0.24, 0x091d2b, 0.18],
        leafM: [0x248b78, 0.42, 0x0a3430, 0.30],
        leafM2: [0x3ea88e, 0.38, 0x103c36, 0.28],
        leafDry: [0x4c7a88, 0.28, 0x0f2a36, 0.20],
      };
      for (const k in this._baseShared) {
        const m = MODELS.matsShared[k], b = this._baseShared[k];
        if (!m || !b) continue;
        m.color.copy(b.c);
        if (shift[k] && nk > 0.001) {
          const [tc, tw, ec, ew] = shift[k];
          m.color.lerp(C.setHex(tc), tw * nk);
          if (m.emissive && b.e) {
            m.emissive.copy(b.e).lerp(C2.setHex(ec), nk);
            m.emissiveIntensity = lerp(b.ei, ew, nk);
          }
        } else if (m.emissive && b.e) {
          m.emissive.copy(b.e);
          if (k === 'amberGlow' || k === 'acidGlow' || k === 'resinM') m.emissiveIntensity = b.ei * (1 + 0.95 * nk);
          else if (k === 'gold') m.emissiveIntensity = b.ei * (1 + 0.45 * nk);
          else m.emissiveIntensity = b.ei;
        }
      }
    }
    if (Jungle.ready && Jungle.mats) {
      const jm = Jungle.mats, jb = Jungle.baseCols;
      const setJ = (k, tc, w, ec, ei) => {
        const m = jm[k]; if (!m) return;
        m.color.setHex(jb[k]);
        if (nk > 0.001) m.color.lerp(C.setHex(tc), w * nk);
        m.emissive.setHex(nk > 0.001 ? ec : 0);
        m.emissiveIntensity = ei * nk;
      };
      setJ('leaf', 0x3ba89a, 0.68, 0x093034, 0.42);
      setJ('blade', 0x329892, 0.68, 0x082a2e, 0.38);
      setJ('stem', 0x1e6c64, 0.65, 0x062426, 0.28);
      setJ('flat', 0x4c829a, 0.60, 0x0a2232, 0.28);
      setJ('rock', 0x5c84b0, 0.32, 0x10283e, 0.22);
      setJ('peb', 0x587ea8, 0.32, 0x10283e, 0.20);
      setJ('mstem', 0x8cc8dc, 0.26, 0x143848, 0.20);
      setJ('cap', 0x4ad2be, 0.35, 0x1e7e6c, 0.48);
      setJ('stick', 0x446a88, 0.30, 0x0c2434, 0.18);
      if (Jungle.floor && Jungle.floor.material) {
        Jungle.floor.material.color.setHex(0xffffff);
        if (nk > 0.001) Jungle.floor.material.color.lerp(C.setHex(0x288c7e), 0.85 * nk);
      }
    }
    if (borderMesh && borderMesh.material) {
      borderMesh.material.color.setHex(0xffffff);
      if (nk > 0.001) borderMesh.material.color.lerp(C.setHex(0x183260), nk);
      borderMesh.material.opacity = lerp(1.0, 0.78, nk);
    }
    WallRender.syncNight(nk);
    if (this.flyMesh && this.flyMesh.material) this.flyMesh.material.opacity = 0.92 * nk;
    if (this.moonMoteMesh && this.moonMoteMesh.material) this.moonMoteMesh.material.opacity = 0.84 * nk;
  },
  _writeTheme(v) {
    scene.background.copy(v.sky);
    if (scene.fog) { scene.fog.color.copy(v.fog); scene.fog.density = v.fogD; }
    sun.color.copy(v.sunC);
    sun.intensity = v.sunI;
    hemiLight.color.copy(v.hemiSky);
    hemiLight.groundColor.copy(v.hemiGnd);
    hemiLight.intensity = v.hemiI;
    fill.color.copy(v.fillC);
    fill.intensity = v.fillI;
    nestGlow.intensity = v.glowI;
    arenaNightLight.intensity = v.arenaI;
    renderer.toneMappingExposure = v.exp;
    if (groundMesh && groundMesh.material) groundMesh.material.color.copy(v.ground);
  },
  _cloneTheme(t, battle) {
    return {
      sky: new T3.Color(t.sky), fog: new T3.Color(t.fog), fogD: t.fogD,
      sunC: new T3.Color(t.sunC), sunI: t.sunI,
      hemiSky: new T3.Color(t.hemiSky), hemiGnd: new T3.Color(t.hemiGnd), hemiI: t.hemiI,
      fillC: new T3.Color(t.fillC || 0x9fb8ff), fillI: t.fillI,
      glowI: t.glowI || 0, arenaI: battle ? (t.arenaI || 0) : 0,
      exp: t.exp, ground: new T3.Color(t.ground),
    };
  },
  load(d) {
    const raw = d && d.season === 'storm' ? 'rain' : (d && d.season);
    this.cur = raw && this.SEASONS[raw] ? raw : 'spring';
    this.left = d && d.seasonLeft ? clamp(d.seasonLeft, 1, 2) : 2;
    this.boltT = rand(3.2, 5.8);
    this._previewNight = false;
    this.apply(true);
  },
  advance() {
    this.left--;
    if (this.left <= 0) {
      const i = (this.ORDER.indexOf(this.cur) + 1) % this.ORDER.length;
      this.cur = this.ORDER[i];
      this.left = 2;
      const d = this.def();
      UI.toast(`${d.ico} Next Battle Forecast: ${d.season} (${d.name}) — ${d.note}`);
    }
    this.apply(false);
  },
  apply(instant = false) {
    this.initFX();
    const battle = Game.mode === 'battle' || this._previewNight;
    const v = battle ? this.def() : this.SEASONS.spring;
    const d = this.def();
    this.targetNight = v.id === 'night' ? 1 : 0;
    this._targetTheme = this._cloneTheme(v, battle);
    if (!this._curTheme || instant) {
      this._curTheme = this._cloneTheme(v, battle);
      this.nightK = this.targetNight;
      this._writeTheme(this._curTheme);
      this.syncNightMaterials(this.nightK);
    }
    this.syncDensity();
    const pill = $('btn-weather');
    if (pill) {
      pill.className = `weather-pill season-${battle ? d.id : 'spring'}`;
      $('weather-ico').textContent = battle ? d.ico : '☀';
      $('weather-season').textContent = battle ? d.season : `Next · ${d.season}`;
      $('weather-name').textContent = battle ? d.name : d.name;
      pill.title = battle
        ? `${d.season} (${d.name}): ${d.note} · ${this.left} battle${this.left === 1 ? '' : 's'} left`
        : `Build mode stays sunlit. Next battle weather: ${d.season} (${d.name}) — ${d.note}`;
    }
  },
  update(dt) {
    if (!this.rainMesh || Game.mode === 'menu') return;
    const battle = Game.mode === 'battle', t = Game.time;
    const rainActive = battle && this.cur === 'rain';
    // Wind sway uniforms & natural storm gusts
    this.targetWind = rainActive ? 1.05 : (this.isNightFX() ? 0.16 : 0.24);
    this.windVel = lerp(this.windVel, this.targetWind, Math.min(1, dt * 1.8));
    this.gustT -= dt;
    if (this.gustT <= 0) {
      this.gustT = rainActive ? rand(1.6, 3.8) : rand(4.5, 9.0);
      this.windGust = rainActive ? rand(0.45, 0.95) : rand(0.12, 0.30);
    } else {
      this.windGust = Math.max(0, this.windGust - dt * 0.28);
    }
    MODELS.NIGHT_UNIFORMS.uWindTime.value = t;
    MODELS.NIGHT_UNIFORMS.uWindAmp.value = this.windVel;
    MODELS.NIGHT_UNIFORMS.uWindGust.value = this.windGust;
    // Wet ground sheen during rain & dewy night
    if (groundMesh && groundMesh.material) {
      const targetRough = rainActive ? 0.42 : this.nightK > 0.3 ? 0.78 : 0.98;
      if (Math.abs(groundMesh.material.roughness - targetRough) > 0.004) {
        groundMesh.material.roughness = lerp(groundMesh.material.roughness, targetRough, Math.min(1, dt * 1.5));
      }
    }
    // Perimeter drifting volumetric mist planes
    if (this.fogMeshes && this.fogMeshes.length) {
      const targetFogOp = rainActive ? 0.14 : (this.nightK > 0.1 ? 0.11 * this.nightK : 0.035);
      const fogTint = rainActive ? 0xaecae6 : (this.nightK > 0.3 ? 0x6ea8d8 : 0xf4e4c4);
      for (const fm of this.fogMeshes) {
        fm.mat.opacity = lerp(fm.mat.opacity, targetFogOp, Math.min(1, dt * 1.6));
        fm.mesh.visible = fm.mat.opacity > 0.005;
        if (fm.mesh.visible) {
          fm.mat.color.setHex(fogTint);
          fm.mesh.position.x = fm.bx + Math.sin(t * fm.sp + fm.ph) * 85 - (rainActive ? 45 * Math.sin(t * 0.4 + fm.ph) : 0);
          fm.mesh.position.z = fm.bz + Math.cos(t * fm.sp * 0.8 + fm.ph) * 65;
        }
      }
    }
    if (this._curTheme && this._targetTheme) {
      const k = Math.min(1, dt * 3.2);
      const c = this._curTheme, tg = this._targetTheme;
      const nkDiff = Math.abs(this.nightK - this.targetNight);
      const sunDiff = Math.abs(c.sunI - tg.sunI);
      const hemiDiff = Math.abs(c.hemiI - tg.hemiI);
      const arenaDiff = Math.abs(c.arenaI - tg.arenaI);
      if (nkDiff > 0.0005 || sunDiff > 0.002 || hemiDiff > 0.002 || arenaDiff > 0.002 || Math.abs(c.exp - tg.exp) > 0.001 || !c.sky.equals(tg.sky)) {
        const done = nkDiff < 0.004 && sunDiff < 0.006 && hemiDiff < 0.006 && arenaDiff < 0.01 && Math.abs(c.exp - tg.exp) < 0.004;
        if (done) {
          this.nightK = this.targetNight;
          c.sky.copy(tg.sky); c.fog.copy(tg.fog); c.fogD = tg.fogD;
          c.sunC.copy(tg.sunC); c.sunI = tg.sunI;
          c.hemiSky.copy(tg.hemiSky); c.hemiGnd.copy(tg.hemiGnd); c.hemiI = tg.hemiI;
          c.fillC.copy(tg.fillC); c.fillI = tg.fillI;
          c.glowI = tg.glowI; c.arenaI = tg.arenaI;
          c.exp = tg.exp; c.ground.copy(tg.ground);
        } else {
          this.nightK = lerp(this.nightK, this.targetNight, k);
          c.sky.lerp(tg.sky, k); c.fog.lerp(tg.fog, k); c.fogD = lerp(c.fogD, tg.fogD, k);
          c.sunC.lerp(tg.sunC, k); c.sunI = lerp(c.sunI, tg.sunI, k);
          c.hemiSky.lerp(tg.hemiSky, k); c.hemiGnd.lerp(tg.hemiGnd, k); c.hemiI = lerp(c.hemiI, tg.hemiI, k);
          c.fillC.lerp(tg.fillC, k); c.fillI = lerp(c.fillI, tg.fillI, k);
          c.glowI = lerp(c.glowI, tg.glowI, k); c.arenaI = lerp(c.arenaI, tg.arenaI, k);
          c.exp = lerp(c.exp, tg.exp, k); c.ground.lerp(tg.ground, k);
        }
        this._writeTheme(c);
        this.syncNightMaterials(this.nightK);
        if ((this.flyMesh && this.flyMesh.visible) !== (this.nightK > 0.01 && (this.isNightFX() || this.targetNight === 0))) this.syncDensity();
      }
    }
    if (!battle) this.flashT = 0;
    else if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 5);
      sun.intensity = (this._curTheme ? this._curTheme.sunI : this.def().sunI) + this.flashT * 3.0;
    }
    if (this.rainMesh.visible) {
      const n = this.rainMesh.count;
      const windSkew = -0.24 - this.windGust * 0.14;
      this._e.set(0, 0, windSkew); this._q.setFromEuler(this._e); this._s.set(1, 1, 1);
      for (let i = 0; i < n; i++) {
        const r = this.rainPos[i];
        r.y -= r.sp * dt;
        r.x -= (165 + this.windGust * 120) * dt;
        r.z += 55 * dt;
        if (r.y < 0) {
          if (this.splashMesh && this.splashMesh.visible && Math.random() < 0.35) {
            const sp = this.splashData[this._splashIdx % this.splashMesh.count];
            this._splashIdx++;
            sp.x = r.x; sp.z = r.z; sp.life = sp.dur;
          }
          r.y = 420; r.x = Cam.x + rand(-820, 960); r.z = Cam.z + rand(-780, 760);
        }
        this._p.set(r.x, r.y, r.z);
        this._m.compose(this._p, this._q, this._s);
        this.rainMesh.setMatrixAt(i, this._m);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.splashMesh && this.splashMesh.visible) {
      const sn = this.splashMesh.count;
      this._q.identity();
      for (let i = 0; i < sn; i++) {
        const sp = this.splashData[i];
        if (sp.life > 0) {
          sp.life = Math.max(0, sp.life - dt);
          const p = 1 - sp.life / sp.dur;
          const sz = 0.6 + p * 2.1;
          this._p.set(sp.x, 1.5, sp.z); this._s.set(sz, 1, sz);
        } else {
          this._p.set(0, -40, 0); this._s.set(0.01, 0.01, 0.01);
        }
        this._m.compose(this._p, this._q, this._s);
        this.splashMesh.setMatrixAt(i, this._m);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.windMesh && this.windMesh.visible) {
      const n = this.windMesh.count;
      for (let i = 0; i < n; i++) {
        const w = this.windData[i];
        w.x -= w.sp * dt;
        w.z += w.sp * 0.25 * dt;
        w.y += Math.sin(t * 4 + w.ph) * 28 * dt;
        if (w.x < Cam.x - 900 || w.y < 6) {
          w.x = Cam.x + rand(650, 950); w.y = rand(18, 150); w.z = Cam.z + rand(-750, 750);
        }
        this._e.set(t * 4 + w.ph, t * 3, t * 5 + w.ph); this._q.setFromEuler(this._e);
        this._p.set(w.x, w.y, w.z); this._s.set(1, 1, 1);
        this._m.compose(this._p, this._q, this._s);
        this.windMesh.setMatrixAt(i, this._m);
      }
      this.windMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.flyMesh.visible) {
      const n = this.flyMesh.count;
      for (let i = 0; i < n; i++) {
        const f = this.flyData[i];
        const s = f.sz * (0.62 + 0.58 * Math.sin(t * 2.2 + f.ph));
        const px = f.x + Math.sin(t * f.sp + f.ph) * f.amp + Math.cos(t * 0.35 + f.ph) * 14;
        const py = f.y + Math.sin(t * f.sp2 + f.ph) * 14;
        const pz = f.z + Math.cos(t * f.sp * 0.85 + f.ph) * f.amp + Math.sin(t * 0.3 + f.ph) * 14;
        this._m.makeTranslation(px, py, pz);
        this._s.set(s, s, s);
        this._m.scale(this._s);
        this.flyMesh.setMatrixAt(i, this._m);
      }
      this.flyMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.moonMoteMesh && this.moonMoteMesh.visible) {
      const n = this.moonMoteMesh.count;
      for (let i = 0; i < n; i++) {
        const m = this.moonMoteData[i];
        m.y += m.rise * dt;
        if (m.y > 190) { m.y = 8; m.x = rand(-760, 760); m.z = rand(-760, 760); }
        const s = 0.6 + 0.55 * Math.sin(t * 2.6 + m.ph);
        this._m.makeTranslation(m.x + Math.cos(t * m.sp + m.ph) * 24, m.y, m.z + Math.sin(t * m.sp + m.ph) * 24);
        this._s.set(s, s, s);
        this._m.scale(this._s);
        this.moonMoteMesh.setMatrixAt(i, this._m);
      }
      this.moonMoteMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.pollenMesh && this.pollenMesh.visible) {
      const n = this.pollenMesh.count;
      for (let i = 0; i < n; i++) {
        const p = this.pollenData[i];
        const s = 0.55 + 0.45 * Math.sin(t * 1.8 + p.ph);
        this._m.makeTranslation(p.x + Math.sin(t * p.sp + p.ph) * 28, p.y + Math.sin(t * 1.1 + p.ph) * 10, p.z + Math.cos(t * p.sp + p.ph) * 24);
        this._s.set(s, s, s);
        this._m.scale(this._s);
        this.pollenMesh.setMatrixAt(i, this._m);
      }
      this.pollenMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.cur === 'rain' && battle && !Game.paused) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = rand(3.5, 6.8);
        this.strikeLightning();
      }
    }
  },
  strikeLightning() {
    const alive = Game.enemies.filter((e) => !e.dead);
    if (!alive.length) return;
    const target = alive[(Math.random() * alive.length) | 0];
    const tx = target.x, ty = target.y, th = enemyHeight(target) + 12;
    addBeam({ x: tx + rand(-50, 50), y: ty + rand(-50, 50), h: 520 }, { x: tx, y: ty, h: th }, 0xbce6ff, 0.24, 5.5);
    addBeam({ x: tx + rand(-25, 25), y: ty + rand(-25, 25), h: 520 }, { x: tx, y: ty, h: th }, 0xffffff, 0.16, 2.2);
    addRing(tx, ty, 6, 95, 0xa8d8ff, 0.45);
    burst(tx, ty, th, 16, ['#bce6ff', '#ffffff', '#e0aaff'], 220, 0.45, { glow: true });
    this.flashT = 1.0;
    FX.flash(0.22, '#d8ecff');
    Audio.sfx('thunder');
    Game.shake = Math.max(Game.shake, 5);
    const dmg = NestCfg.guard(Game.nest.level) * 5.2 * (1 + RoyalCfg.dmg * Game.royal);
    for (const e of Game.enemies) {
      if (!e.dead && dist(e.x, e.y, tx, ty) <= 85) {
        e.stunT = Math.max(e.stunT, 0.8);
        damageEnemy(e, dmg, '#bce6ff', { pierce: true });
      }
    }
  },
};

/* ------------------------------------------------------------------ */
/* 22c. Royal Armory: Nest & Hero 3D Skins                            */
/* ------------------------------------------------------------------ */
const SkinPreview = {
  r: null, sc: null, cam: null, holder: null, model: null, plinth: null, ring: null,
  active: false, raf: 0, yaw: 0.55, drag: false, lastX: 0, t: 0, lastT: 0, key: '', _bound: false,
  ensure() {
    if (this.r) return;
    const cv = $('skin-preview-canvas');
    if (!cv) return;
    const r = new T3.WebGLRenderer({ canvas: cv, antialias: !(IS_MOBILE || isMobile), alpha: true });
    r.setSize(380, 270, false);
    r.setPixelRatio((IS_MOBILE || isMobile) ? Math.min(1.0, window.devicePixelRatio || 1) : Math.min(2, window.devicePixelRatio || 1));
    r.toneMapping = T3.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.25;
    r.outputColorSpace = T3.SRGBColorSpace;
    const sc = new T3.Scene();
    sc.add(new T3.HemisphereLight(0xfff2d6, 0x382414, 1.45));
    const key = new T3.DirectionalLight(0xffe6ba, 2.55); key.position.set(-140, 260, 180); sc.add(key);
    const rim = new T3.DirectionalLight(0x9dc6ff, 0.95); rim.position.set(160, 140, -160); sc.add(rim);
    const warm = new T3.PointLight(0xffbe5a, 1.4, 420); warm.position.set(0, 70, 90); sc.add(warm);
    const plinth = new T3.Mesh(
      new T3.CylinderGeometry(108, 118, 8, 32),
      new T3.MeshStandardMaterial({ color: 0x3b2614, roughness: 0.78, metalness: 0.15 }),
    );
    plinth.position.y = -4;
    sc.add(plinth);
    const ring = new T3.Mesh(
      new T3.TorusGeometry(108, 2.2, 8, 40),
      new T3.MeshStandardMaterial({ color: 0xf4b43e, roughness: 0.3, metalness: 0.7, emissive: 0x5c3004, ei: 0.5 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0;
    sc.add(ring);
    const holder = new T3.Group();
    sc.add(holder);
    const cam = new T3.PerspectiveCamera(34, 380 / 270, 1, 2000);
    Object.assign(this, { r, sc, cam, holder, plinth, ring });

    if (!this._bound) {
      this._bound = true;
      cv.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.dispose();
      }, false);
      cv.addEventListener('pointerdown', (e) => {
        this.drag = true; this.lastX = e.clientX;
        try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.drag || !this.active) return;
        this.yaw += (e.clientX - this.lastX) * 0.012;
        this.lastX = e.clientX;
      });
      const end = () => { this.drag = false; };
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    }
  },
  dispose() {
    this.stop();
    if (this.model) { disposeObj(this.model); if (this.holder) this.holder.remove(this.model); this.model = null; }
    if (this.plinth) { this.plinth.geometry.dispose(); this.plinth.material.dispose(); this.plinth = null; }
    if (this.ring) { this.ring.geometry.dispose(); this.ring.material.dispose(); this.ring = null; }
    if (this.r) {
      try {
        if (this.r.forceContextLoss) this.r.forceContextLoss();
        this.r.dispose();
      } catch (e) { /* ignore */ }
      this.r = null;
    }
    const cv = $('skin-preview-canvas');
    if (cv && (IS_MOBILE || isMobile)) { cv.width = 1; cv.height = 1; }
    this.sc = null; this.cam = null; this.holder = null; this.key = '';
  },
  show(cat, id) {
    this.ensure();
    if (!this.r) return;
    const k = `${cat}:${id}:${nestTier || 6}`;
    if (this.key !== k) {
      this.key = k;
      if (this.model) { disposeObj(this.model); this.holder.remove(this.model); this.model = null; }
      const m = cat === 'nest' ? MODELS.nest(Math.max(5, nestTier || 6), id) : MODELS.ant(cat, id);
      const scVal = cat === 'nest' ? 0.92 : cat === 'queen' ? 1.85 : cat === 'leader' ? 2.0 : 2.15;
      m.scale.setScalar(scVal);
      m.position.y = 1;
      this.holder.add(m);
      this.model = m;
      if (cat === 'nest') { this.cam.position.set(0, 170, 300); this.cam.lookAt(0, 50, 0); }
      else if (cat === 'queen') { this.cam.position.set(0, 66, 134); this.cam.lookAt(0, 26, 0); }
      else if (cat === 'leader') { this.cam.position.set(0, 58, 120); this.cam.lookAt(0, 22, 0); }
      else { this.cam.position.set(0, 46, 98); this.cam.lookAt(0, 16, 0); }
      this.yaw = cat === 'nest' ? 0.42 : 0.65;
    }
    this.start();
  },
  set(cat, id, sk, view = '3d') {
    const cv = $('skin-preview-canvas'), art = $('skin-preview-art');
    const hint = $('skin-drag-hint'), toggle = $('skin-view-toggle');
    const hasArt = Boolean(sk && sk.art);
    if (toggle) {
      toggle.classList.toggle('hidden', !hasArt);
      toggle.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
    }
    if (view === 'art' && hasArt) {
      this.stop();
      if (cv) cv.classList.add('hidden');
      if (hint) hint.classList.add('hidden');
      if (art) { art.src = sk.art; art.classList.remove('hidden'); }
    } else {
      if (art) art.classList.add('hidden');
      if (cv) cv.classList.remove('hidden');
      if (hint) hint.classList.remove('hidden');
      this.show(cat, id);
    }
  },
  start() {
    if (this.active) return;
    this.active = true;
    this.lastT = performance.now();
    const loop = (now) => {
      if (!this.active) return;
      const dt = Math.min(0.05, (now - this.lastT) / 1000);
      this.lastT = now; this.t += dt;
      if (!this.drag) this.yaw += dt * 0.55;
      this.holder.rotation.y = this.yaw;
      if (this.model && this.model.userData) {
        const ud = this.model.userData;
        if (ud.qwings) ud.qwings.forEach((w, i) => { w.rotation.y = (i % 2 ? -0.35 : 0.35) + Math.sin(this.t * 4.5 + i) * 0.08; });
        if (ud.halo) ud.halo.rotation.y = this.t * 0.65;
        if (ud.flag) ud.flag.rotation.y = Math.sin(this.t * 2.8) * 0.16;
        if (ud.cape) ud.cape.rotation.x = Math.sin(this.t * 3.5) * 0.08;
        if (ud.adorn) ud.adorn.forEach((a) => {
          if (a.spin) a.obj.rotation.y += a.spin * dt;
          if (a.bob) a.obj.position.y = (a.y0 ?? a.obj.position.y) + Math.sin(this.t * 2.4) * a.bob;
        });
      }
      this.r.render(this.sc, this.cam);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  stop() {
    this.active = false;
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  },
};

const SkinsUI = {
  tab: 'nest',
  sel: { nest: 'default', queen: 'default', leader: 'default', soldier: 'default' },
  view: 'art',
  open(tab = null) {
    if (Game.mode === 'battle') return;
    if (tab && MODELS.SKINS[tab]) this.tab = tab;
    const eq = (Game.skins && Game.skins.equipped && Game.skins.equipped[this.tab]) || 'default';
    this.sel[this.tab] = eq;
    this.view = 'art';
    cancelPlacing(); UI.closePanel(); UI.closeShop();
    $('skins').classList.remove('hidden');
    Platform.syncGameplay();
    this.render();
    Audio.sfx('click');
  },
  close() {
    $('skins').classList.add('hidden');
    if (IS_MOBILE) SkinPreview.dispose();
    else SkinPreview.stop();
    Platform.syncGameplay();
  },
  select(id) {
    this.sel[this.tab] = id;
    this.view = 'art';
    Audio.sfx('click');
    this.render();
  },
  isOwned(cat, id) {
    if (id === 'default') return true;
    const arr = Game.skins && Game.skins.unlocked && Game.skins.unlocked[cat];
    return Array.isArray(arr) && arr.includes(id);
  },
  unlock(cat, id, silent = false) {
    if (!Game.skins) Game.skins = { unlocked: { nest: ['default'], queen: ['default'], leader: ['default'], soldier: ['default'] }, equipped: { nest: 'default', queen: 'default', leader: 'default', soldier: 'default' } };
    const arr = Game.skins.unlocked[cat] || (Game.skins.unlocked[cat] = ['default']);
    if (!arr.includes(id)) {
      arr.push(id);
      const sk = MODELS.SKINS[cat] && MODELS.SKINS[cat][id];
      if (!silent && sk) UI.toast(`New Skin Unlocked: ${sk.name}!`);
      saveGame();
      if (!$('skins').classList.contains('hidden')) this.render();
      return true;
    }
    return false;
  },
  equip(cat, id) {
    if (!this.isOwned(cat, id)) return;
    Game.skins.equipped[cat] = id;
    this.sel[cat] = id;
    reskinAll();
    if (cat === 'queen') syncQueenPortrait();
    Audio.sfx('upgrade');
    burst(NEST.x, NEST.y, 45, 22, ['#ffd36a', '#fff2c2', '#e0aaff'], 180, 0.65, { glow: true });
    this.render();
    saveGame();
  },
  buyOrEquip(cat, id) {
    if (this.isOwned(cat, id)) { this.equip(cat, id); return; }
    const sk = MODELS.SKINS[cat] && MODELS.SKINS[cat][id];
    if (!sk) return;
    const reqLv = sk.minNestLv || 1;
    if (Game.nest.level < reqLv) { UI.toast(`Requires Nest Lv ${reqLv}`, true); Audio.sfx('deny'); return; }
    if (!canAfford(sk.cost)) { UI.toast(`Need ${fmt(sk.cost)} coins`, true); UI.flashShort(); Audio.sfx('deny'); return; }
    pay(sk.cost);
    this.unlock(cat, id, true);
    this.equip(cat, id);
    UI.toast(`Equipped ${sk.name}`);
  },
  render() {
    $('skins-coins').textContent = fmt(Game.coins);
    $('skins-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.stab === this.tab));
    const cat = this.tab, catalog = MODELS.SKINS[cat] || {};
    const eq = (Game.skins && Game.skins.equipped && Game.skins.equipped[cat]) || 'default';
    if (!catalog[this.sel[cat]]) this.sel[cat] = eq;
    const selId = this.sel[cat];
    $('skins-grid').innerHTML = Object.entries(catalog).map(([id, sk]) => {
      const owned = this.isOwned(cat, id), isEq = eq === id, isSel = selId === id, poor = !owned && Game.coins < sk.cost;
      const reqLv = sk.minNestLv || 1, lvLocked = !owned && Game.nest.level < reqLv;
      const thumb = sk.art || SKIN_THUMBS[`${cat}:${id}`] || '';
      const badge = isEq ? 'Equipped' : owned ? 'Owned' : lvLocked ? `Lv ${reqLv}` : 'Unlocked';
      const feat = sk.features ? sk.features.split(' · ')[0] : sk.name;
      const costLine = isEq ? 'Active in Kingdom' : owned ? 'Ready to Equip' : lvLocked ? `Nest Lv ${reqLv} · ${fmt(sk.cost)}` : `${coinSpan}<span class="${poor ? 'cost-x' : ''}">${fmt(sk.cost)}</span>`;
      return `<div class="skin-card${isEq ? ' equipped' : owned ? ' owned' : ''}${isSel ? ' selected' : ''}${lvLocked ? ' locked' : ''}" data-select="${id}">
        <div class="skin-thumb-wrap">
          <img class="skin-thumb" src="${thumb}" alt="${sk.name}" referrerpolicy="no-referrer">
          <span class="skin-badge">${badge}</span>
        </div>
        <div class="skin-name">${sk.name}</div>
        <div class="skin-tag">${feat}</div>
        <div class="skin-cost-line${owned ? ' owned' : ''}">${costLine}</div>
      </div>`;
    }).join('');
    $('skins-grid').querySelectorAll('[data-select]').forEach((el) => { el.onclick = () => this.select(el.dataset.select); });

    const sk = catalog[selId] || Object.values(catalog)[0];
    if (sk) {
      const owned = this.isOwned(cat, selId), isEq = eq === selId, poor = !owned && Game.coins < sk.cost;
      const reqLv = sk.minNestLv || 1, lvLocked = !owned && Game.nest.level < reqLv;
      $('skin-preview-title').textContent = sk.name;
      $('skin-preview-features').textContent = sk.features || '';
      $('skin-preview-desc').textContent = sk.desc;
      $('skin-preview-badge').textContent = isEq ? 'Equipped' : owned ? 'Owned' : lvLocked ? `Nest Lv ${reqLv} Required` : 'Concept Art';
      $('skin-preview-hint').textContent = owned ? 'Concept art & 3D model update live in your kingdom' : lvLocked ? `Grow your Nest to Lv ${reqLv} first (${fmt(sk.cost)} coins)` : (sk.unlockHint || 'Unlock with Coins');
      const act = $('skin-preview-action');
      act.classList.remove('state-equipped', 'state-locked');
      if (isEq) { act.disabled = true; act.classList.add('state-equipped'); act.innerHTML = 'Equipped ✓'; }
      else if (owned) { act.disabled = false; act.innerHTML = 'Equip Skin'; }
      else if (lvLocked) { act.disabled = true; act.classList.add('state-locked'); act.innerHTML = `Requires Nest Lv ${reqLv}`; }
      else { act.disabled = false; act.innerHTML = `Unlock <span class="pc">${coinSpan}<span class="${poor ? 'cost-x' : ''}">${fmt(sk.cost)}</span></span>`; }
      SkinPreview.set(cat, selId, sk, this.view);
    }
    if (UI.skinsEdges) requestAnimationFrame(UI.skinsEdges);
  },
};

/* ------------------------------------------------------------------ */
/* 22d. Quests & Achievements                                         */
/* ------------------------------------------------------------------ */
const Quests = {
  tab: 'quests',
  QUESTS: [
    { id: 'q_traps10', title: "Trapper's Snare", desc: 'Place 10 traps around your kingdom clearing.', target: 10, val: () => Game.stats.trapsPlaced || 0, coins: 650, rewardTxt: '+650 Coins' },
    { id: 'q_walls25', title: 'Timber Bulwark', desc: 'Build 25 defensive walls.', target: 25, val: () => Game.stats.wallsBuilt || 0, coins: 500, rewardTxt: '+500 Coins' },
    { id: 'q_wallsUp15', title: 'Stone Mason', desc: 'Upgrade 15 wall sections to stronger tiers.', target: 15, val: () => Game.stats.wallsUpgraded || 0, coins: 900, rewardTxt: '+900 Coins' },
    { id: 'q_skills15', title: 'Heroic Tactician', desc: 'Activate Hero Abilities or Swarm Burst 15 times.', target: 15, val: () => Game.stats.skillsUsed || 0, coins: 1400, rewardTxt: '+1,400 Coins' },
    { id: 'q_night3', title: 'Lantern Watch', desc: 'Win 3 battles under Fairy Night skies.', target: 3, val: () => Game.stats.nightsWon || 0, coins: 1800, rewardTxt: '+1,800 Coins' },
    { id: 'q_storm2', title: 'Stormbreaker', desc: 'Win 2 battles during a Monsoon Tempest.', target: 2, val: () => Game.stats.stormsWon || 0, coins: 2200, rewardTxt: '+2,200 Coins' },
    { id: 'q_boss25', title: 'Tyrant Slayer', desc: 'Defeat the Lv 25 Boss wave.', target: 1, val: () => Game.stats.lv25BossKilled || 0, coins: 8500, rewardTxt: '+8,500 Coins' },
    { id: 'q_nest25', title: 'Growing Empire', desc: "Grow Queen's Nest to Level 25.", target: 25, val: () => (Game.nest ? Game.nest.level : 1), coins: 4500, rewardTxt: '+4,500 Coins' },
  ],
  ACHS: [
    { id: 'a_kills250', title: 'Colony Defender', desc: 'Defeat 250 raiders across all battles.', target: 250, val: () => Game.stats.kills || 0, coins: 800, rewardTxt: '+800 Coins' },
    { id: 'a_kills1500', title: 'Swarm Slayer', desc: 'Defeat 1,500 raiders across all battles.', target: 1500, val: () => Game.stats.kills || 0, coins: 4500, rewardTxt: '+4,500 Coins' },
    { id: 'a_combo15', title: 'Unbroken Chain', desc: 'Achieve a x15 kill chain in a single battle.', target: 15, val: () => Game.stats.maxCombo || 0, coins: 1200, rewardTxt: '+1,200 Coins' },
    { id: 'a_flawless5', title: 'Untouched Bastion', desc: 'Win 5 battles with at least 95% base intact.', target: 5, val: () => Game.stats.flawlessWins || 0, coins: 2400, rewardTxt: '+2,400 Coins' },
    { id: 'a_power25k', title: 'Ascendant Kingdom', desc: 'Reach 25,000 Kingdom Power.', target: 25000, val: () => Math.max(Game.power || 0, Game.stats.bestPower || 0), coins: 5000, rewardTxt: '+5,000 Coins' },
    { id: 'a_boss5', title: 'Bane of Titans', desc: 'Defeat 5 raid bosses.', target: 5, val: () => Game.stats.bossKills || 0, coins: 9000, rewardTxt: '+9,000 Coins' },
  ],
  readyCount() {
    let n = 0;
    for (const q of this.QUESTS) if (!Game.questsClaimed[q.id] && q.val() >= q.target) n++;
    for (const a of this.ACHS) if (!Game.achClaimed[a.id] && a.val() >= a.target) n++;
    return n;
  },
  refreshBadge() {
    const btn = $('btn-quests');
    if (btn) btn.classList.toggle('ready', this.readyCount() > 0);
  },
  open() {
    cancelPlacing(); UI.closePanel(); UI.closeShop();
    this.render();
    $('quests').classList.remove('hidden');
    Platform.syncGameplay();
    Audio.sfx('click');
  },
  render() {
    $('quests-coins').textContent = fmt(Game.coins);
    $('quests-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.qtab === this.tab));
    const list = this.tab === 'quests' ? this.QUESTS : this.ACHS;
    const bag = this.tab === 'quests' ? Game.questsClaimed : Game.achClaimed;
    $('quests-list').innerHTML = list.map((it) => {
      const cur = Math.min(it.target, it.val()), done = !!bag[it.id], ready = !done && cur >= it.target;
      const pct = Math.round(clamp(cur / it.target, 0, 1) * 100);
      let btn = '';
      if (done) btn = '<button class="btn-ghost small" disabled>Claimed ✓</button>';
      else if (ready) btn = `<button class="btn-primary" data-qclaim="${it.id}">Claim</button>`;
      else btn = `<button class="btn-ghost small" disabled>${fmt(cur)} / ${fmt(it.target)}</button>`;
      return `<div class="quest-row${done ? ' done' : ready ? ' ready' : ''}">
        <div class="quest-info">
          <div class="quest-title">${it.title}</div>
          <div class="quest-desc">${it.desc}</div>
          <div class="quest-bar"><div class="quest-bar-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="quest-side">
          <div class="quest-reward-tag">${it.rewardTxt}</div>
          ${btn}
        </div>
      </div>`;
    }).join('');
    $('quests-list').querySelectorAll('[data-qclaim]').forEach((el) => { el.onclick = () => this.claim(this.tab, el.dataset.qclaim); });
    if (UI.questsEdges) requestAnimationFrame(UI.questsEdges);
  },
  claim(tab, id) {
    const list = tab === 'quests' ? this.QUESTS : this.ACHS;
    const bag = tab === 'quests' ? Game.questsClaimed : Game.achClaimed;
    const it = list.find((x) => x.id === id);
    if (!it || bag[id] || it.val() < it.target) return;
    bag[id] = 1;
    gainCoins(it.coins, NEST.x, NEST.y, 120);
    if (it.skin) SkinsUI.unlock(it.skin[0], it.skin[1]);
    Audio.sfx('win'); Audio.sfx('collect');
    burst(NEST.x, NEST.y, 80, 26, ['#ffd36a', '#fff2c2', '#9ccc55'], 220, 0.75, { glow: true });
    this.render(); this.refreshBadge(); saveGame();
    UI.toast(`Completed "${it.title}"! +${fmt(it.coins)} coins`);
  },
};

/* ------------------------------------------------------------------ */
/* 22e. Story Mode: Queen Myrra's Chronicle & Painted Cutscenes       */
/* ------------------------------------------------------------------ */
const Story = {
  cur: 0,
  CHAPTERS: [
    {
      id: 'ch1', num: 1, title: 'Burrow Awakening', unlockBattle: 1, goalBattle: 11, boss: 'Stag Beetle Warlord · Battle 10',
      img: 'src/assets/images/cutscene_awakening_1796926175886.webp',
      text: 'Deep beneath sunlit moss, Queen Myrra awakens the First Brood. Scavenger beetles prowl the clearing edge. Build Honeydew Farms, raise Acid Spitters, and defeat the Stag Beetle Warlord at Battle 10 to secure our roots.',
      coins: 1500, rewardTxt: '+1,500 Coins · Royal War Chest',
    },
    {
      id: 'ch2', num: 2, title: "The Stag's Siege", unlockBattle: 11, goalBattle: 21, boss: 'Hornet Queen · Battle 20',
      img: 'src/assets/images/cutscene_stag_siege_1796926177259.webp',
      text: 'The Stag Warlord has fallen, yet the canopy stirs with darker wings. Armored weevils and buzzing wasps descend from every border before the Hornet Queen leads a fierce aerial assault at Battle 20.',
      coins: 3600, rewardTxt: '+3,600 Coins · Colony Tribute',
    },
    {
      id: 'ch3', num: 3, title: 'Tempest of Hornets', unlockBattle: 21, goalBattle: 26, boss: 'Centipede Tyrant · Battle 25',
      img: 'src/assets/images/cutscene_hornet_storm_1796926178777.webp',
      text: 'Monsoon rain and jagged lightning illuminate the jungle perimeter. Recruit your War Leader at Nest Lv 25 and unleash Hero Abilities when the dreaded Centipede Tyrant storms Battle 25.',
      coins: 7500, rewardTxt: '+7,500 Coins · Tempest Reserve',
    },
    {
      id: 'ch4', num: 4, title: 'Tyrant Below the Roots', unlockBattle: 26, goalBattle: 31, boss: 'Dusk Overlord · Battle 30',
      img: 'src/assets/images/cutscene_tyrant_roots_1796926178464.webp',
      text: 'Beneath the glowing mycelial caves, ancient broodlords rise. Weave Sap Pits with Firefly Lanterns and Glowfly Beacons to shatter the Battle 30 Siege Boss and reclaim the deep caverns.',
      coins: 12000, rewardTxt: '+12,000 Coins · Cavern Spoils',
    },
    {
      id: 'ch5', num: 5, title: 'Crown of RootHold', unlockBattle: 31, goalBattle: 41, boss: 'Citadel Siege · Battle 40',
      img: 'src/assets/images/cutscene_royal_ascension_1796926179081.webp',
      text: 'Dawn breaks over an unconquered golden ant citadel. Hold the walls through Battle 40 and ascend toward Nest Level 100 to crown Queen Myrra eternal sovereign of the forest floor.',
      coins: 22000, rewardTxt: '+22,000 Coins · Sovereign Bounty',
    },
  ],
  isUnlocked(i) {
    const ch = this.CHAPTERS[i]; if (!ch) return false;
    const bestBattle = Math.max(Game.battle || 1, (Game.stats.best || 0) + 1);
    return i === 0 || bestBattle >= ch.unlockBattle;
  },
  isCompleted(i) {
    const ch = this.CHAPTERS[i]; if (!ch) return false;
    const bestBattle = Math.max(Game.battle || 1, (Game.stats.best || 0) + 1);
    return bestBattle >= ch.goalBattle;
  },
  hasPending() {
    return this.CHAPTERS.some((ch, i) => (this.isUnlocked(i) && !Game.storySeen[ch.id]) || (this.isCompleted(i) && !Game.storyClaimed[ch.id]));
  },
  refreshBadge() {
    const btn = $('btn-story');
    if (btn) btn.classList.toggle('ready', this.hasPending());
  },
  open(idx = null) {
    if (idx === null) {
      let pick = 0;
      for (let i = this.CHAPTERS.length - 1; i >= 0; i--) if (this.isUnlocked(i)) { pick = i; break; }
      const unclaimed = this.CHAPTERS.findIndex((c, i) => this.isCompleted(i) && !Game.storyClaimed[c.id]);
      this.cur = unclaimed >= 0 ? unclaimed : pick;
    } else this.cur = clamp(idx, 0, this.CHAPTERS.length - 1);
    if (this.isUnlocked(this.cur)) Game.storySeen[this.CHAPTERS[this.cur].id] = 1;
    this.render();
    this.refreshBadge();
    $('story').classList.remove('hidden');
    Platform.syncGameplay();
    Audio.sfx('click');
    saveGame();
  },
  maybeNotify() {
    this.refreshBadge();
    const unclaimed = this.CHAPTERS.findIndex((c, i) => this.isCompleted(i) && !Game.storyClaimed[c.id]);
    if (unclaimed >= 0 && !UI.anyModal()) { this.open(unclaimed); return; }
    const fresh = this.CHAPTERS.findIndex((c, i) => i > 0 && this.isUnlocked(i) && !Game.storySeen[c.id]);
    if (fresh >= 0 && !UI.anyModal()) this.open(fresh);
  },
  render() {
    const i = this.cur, ch = this.CHAPTERS[i];
    const unlocked = this.isUnlocked(i), done = this.isCompleted(i), claimed = !!Game.storyClaimed[ch.id];
    $('story-progress').textContent = `Chapter ${ch.num} of ${this.CHAPTERS.length}`;
    $('story-chapters').innerHTML = this.CHAPTERS.map((c, idx) => {
      const u = this.isUnlocked(idx), d = this.isCompleted(idx), cl = !!Game.storyClaimed[c.id];
      return `<button class="story-chapter-btn${idx === i ? ' on' : ''}${!u ? ' locked' : ''}" data-ch="${idx}">
        Ch ${c.num} · ${c.title}
        <small>${!u ? `Unlocks Battle ${c.unlockBattle}` : cl ? 'Claimed ✓' : d ? 'Reward Ready!' : `Boss: Battle ${c.goalBattle - 1}`}</small>
      </button>`;
    }).join('');
    $('story-chapters').querySelectorAll('[data-ch]').forEach((el) => { el.onclick = () => this.open(Number(el.dataset.ch)); });
    const imgWrap = $('story-img').parentElement;
    imgWrap.classList.toggle('locked', !unlocked);
    $('story-img').src = ch.img;
    $('story-boss-tag').textContent = unlocked ? ch.boss : `Unlocks at Battle ${ch.unlockBattle}`;
    $('story-kicker').textContent = `Chapter ${ch.num} · ${unlocked ? (done ? 'Chapter Complete' : 'In Progress') : 'Locked'}`;
    $('story-title').textContent = ch.title;
    $('story-text').textContent = unlocked ? ch.text : `Advance through Battle ${ch.unlockBattle - 1} to unlock Queen Myrra's next painted chronicle chapter.`;
    $('story-goal').innerHTML = `Goal: <b>${done ? 'Boss Defeated ✓' : `Win Battle ${ch.goalBattle - 1}`}</b>`;
    $('story-reward').innerHTML = `Reward: <b>${ch.rewardTxt}${claimed ? ' (Claimed)' : ''}</b>`;
    $('story-prev').disabled = i <= 0;
    $('story-next').disabled = i >= this.CHAPTERS.length - 1;
    const claimBtn = $('story-claim');
    claimBtn.classList.toggle('hidden', !(done && !claimed));
    $('story-play').textContent = Game.mode === 'menu' ? 'Close' : 'Continue Chronicle';
  },
  claim() {
    const i = this.cur, ch = this.CHAPTERS[i];
    if (!this.isCompleted(i) || Game.storyClaimed[ch.id]) return;
    Game.storyClaimed[ch.id] = 1;
    if (Game.mode !== 'menu') gainCoins(ch.coins, NEST.x, NEST.y, 140);
    else Game.coins += ch.coins;
    if (ch.skin) SkinsUI.unlock(ch.skin[0], ch.skin[1]);
    Audio.sfx('win'); Audio.sfx('collect');
    if (Game.mode !== 'menu') burst(NEST.x, NEST.y, 100, 34, ['#ffd36a', '#fff2c2', '#e0aaff'], 260, 0.9, { glow: true });
    UI.toast(`Chapter ${ch.num} Reward: +${fmt(ch.coins)} coins!`);
    this.render(); this.refreshBadge(); saveGame();
  },
};

/* ------------------------------------------------------------------ */
/* 23. Painted home screen (fairy-tale intro) + kingdom loading screen   */
/* ------------------------------------------------------------------ */
const Home = {
  parts: [], raf: 0, played: false, sprites: null, _deferredPortrait: false,
  show() {
    const m = $('menu');
    const mobile = IS_MOBILE || isMobile;
    const { vw, vh } = getViewportSize();
    if (mobile && vh > vw * 1.02) {
      this._deferredPortrait = true;
      m.classList.add('menu-freed');
      return;
    }
    this._deferredPortrait = false;
    m.classList.remove('menu-freed');
    m.querySelectorAll('.h-ch img').forEach((im) => {
      if (im.dataset.hsrc && (!im.getAttribute('src') || im.getAttribute('src') === BLANK_IMG)) im.src = im.dataset.hsrc;
    });
    const cv = $('home-sparks');
    if (IS_IOS && IS_CRAZY) {
      if (cv) { cv.width = 1; cv.height = 1; }
    } else if (cv) {
      const tw = mobile ? 480 : 1280, th = mobile ? 270 : 720;
      if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    }
    m.classList.remove('play', 'skip'); void m.offsetWidth;
    m.classList.add('play'); if (this.played) m.classList.add('skip');
    if (!this.played) { const skip = () => { m.classList.add('skip'); m.removeEventListener('pointerdown', skip); }; m.addEventListener('pointerdown', skip); }
    this.played = true;
    if (!(IS_IOS && IS_CRAZY)) this.startFx();
  },
  hide() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (IS_MOBILE || isMobile) {
      const cv = $('home-sparks');
      if (cv) { cv.width = 1; cv.height = 1; }
      this.sprites = null;
      this.parts.length = 0;
      const m = $('menu');
      if (m) {
        m.classList.add('menu-freed');
        m.querySelectorAll('.h-ch img').forEach((im) => {
          const s = im.getAttribute('src');
          if (s && s !== BLANK_IMG) { im.dataset.hsrc = s; im.src = BLANK_IMG; }
        });
      }
    }
  },
  makeSprite(rgb) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const gctx = c.getContext('2d');
    const g = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, `rgba(${rgb},0.92)`);
    g.addColorStop(0.25, `rgba(${rgb},0.36)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    gctx.fillStyle = g; gctx.fillRect(0, 0, 32, 32);
    return c;
  },
  startFx() {
    const cv = $('home-sparks'), cx = cv.getContext('2d');
    if (!this.sprites) this.sprites = { fire: this.makeSprite('255,214,110'), pale: this.makeSprite('255,246,220') };
    const mobile = IS_MOBILE || isMobile;
    const count = mobile ? 36 : 70;
    if (!this.parts.length) for (let i = 0; i < count; i++) this.parts.push(this.spawn(true));
    let last = performance.now(), drawAt = 0;
    const step = (now) => {
      if (Game.mode !== 'menu' || $('menu').classList.contains('hidden')) { this.raf = 0; return; }
      if (mobile && (now - drawAt) < 40) { this.raf = requestAnimationFrame(step); return; }
      drawAt = now;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const sc = mobile ? (480 / 1280) : 1;
      cx.setTransform(sc, 0, 0, sc, 0, 0);
      cx.clearRect(0, 0, 1280, 720);
      cx.globalCompositeOperation = 'lighter';
      for (const p of this.parts) {
        p.t += dt; p.x += (p.vx + Math.sin(p.t * p.f) * 10) * dt; p.y += p.vy * dt;
        if (p.y < -20 || p.x > 1300 || p.x < -20) Object.assign(p, this.spawn(false));
        const tw = 0.55 + 0.45 * Math.sin(p.t * p.tw + p.ph);
        cx.globalAlpha = tw;
        const sz = p.r * 8, half = sz * 0.5;
        cx.drawImage(p.fire ? this.sprites.fire : this.sprites.pale, p.x - half, p.y - half, sz, sz);
      }
      cx.globalAlpha = 1;
      cx.globalCompositeOperation = 'source-over';
      this.raf = requestAnimationFrame(step);
    };
    if (!this.raf) this.raf = requestAnimationFrame(step);
  },
  spawn(any) {
    const fire = Math.random() < 0.35;
    return { x: Math.random() * 1280, y: any ? Math.random() * 720 : 730, vx: (Math.random() - 0.3) * 14, vy: -(8 + Math.random() * 22),
      r: fire ? 2 + Math.random() * 1.6 : 0.8 + Math.random() * 1.4, fire, t: 0, f: 0.4 + Math.random(), tw: 1 + Math.random() * 3, ph: Math.random() * 6 };
  },
};
let _launching = false;
async function launchGame(work) {
  if (_launching || _booting) return;
  _launching = true;
  const newBtn = $('btn-new'), contBtn = $('btn-continue');
  if (newBtn) newBtn.disabled = true;
  if (contBtn) contBtn.disabled = true;
  Home.hide();
  try {
    await work();
  } catch (e) {
    console.error('Failed to launch game:', e);
    if (typeof showMenu === 'function') showMenu();
    if (typeof UI !== 'undefined' && UI.toast) UI.toast('Failed to start kingdom. Please try again.', true);
  } finally {
    _launching = false;
    if (newBtn) newBtn.disabled = false;
    if (contBtn) contBtn.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* 24. Daily Royal Gifts: 7-day streak calendar                          */
/* ------------------------------------------------------------------ */
const DAILY_KEY = 'roothold_daily_v2';
const OLD_DAILY_KEY = 'roothold_daily_v1';
const Daily = {
  COOLDOWN_MS: 86400000,
  _claiming: false,
  _tick: 0,
  GIFTS: [
    { coins: 150, name: 'Seed Pouch' }, { coins: 250, name: 'Honeydew Jar' }, { coins: 400, name: 'Amber Chip' },
    { coins: 600, name: 'Nectar Barrel' }, { coins: 850, name: 'Royal Jelly' }, { coins: 1150, name: 'Golden Acorn' },
    { coins: 2000, name: 'Queen\'s Chest', big: true },
  ],
  dayNum(ts = Date.now()) {
    const d = new Date(ts);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  },
  msUntilTomorrow() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return Math.max(0, next.getTime() - now.getTime());
  },
  parseRaw(raw) {
    try {
      const p = JSON.parse(raw || 'null');
      if (p && typeof p === 'object') {
        if (typeof p.lastClaimAt === 'number') return { lastClaimAt: p.lastClaimAt, streak: Number(p.streak) || 0 };
        if (typeof p.day === 'number') {
          const today = this.dayNum();
          return { lastClaimAt: p.day === today ? Date.now() : 0, streak: p.day === today ? (Number(p.streak) || 1) : 0 };
        }
      }
    } catch (e) { /* ignore */ }
    return null;
  },
  read() {
    const candidates = [
      Game.daily && typeof Game.daily.lastClaimAt === 'number' ? Game.daily : null,
      this.parseRaw(Store.get(DAILY_KEY)),
      (() => { try { return this.parseRaw(window.localStorage.getItem(DAILY_KEY)); } catch (e) { return null; } })(),
      (() => { try { return this.parseRaw(Store.get(OLD_DAILY_KEY) || window.localStorage.getItem(OLD_DAILY_KEY)); } catch (e) { return null; } })(),
    ].filter(Boolean);
    let best = { lastClaimAt: 0, streak: 0 };
    for (const c of candidates) if ((c.lastClaimAt || 0) >= (best.lastClaimAt || 0)) best = { lastClaimAt: Number(c.lastClaimAt) || 0, streak: Number(c.streak) || 0 };
    return best;
  },
  write(d) {
    const clean = { lastClaimAt: Number(d.lastClaimAt) || 0, streak: Number(d.streak) || 0 };
    Game.daily = clean;
    const raw = JSON.stringify(clean);
    Store.set(DAILY_KEY, raw);
    try { window.localStorage.setItem(DAILY_KEY, raw); } catch (e) { /* storage off */ }
  },
  state() {
    const now = Date.now(), d = this.read(), last = d.lastClaimAt || 0;
    const today = this.dayNum(now), lastDay = last > 0 ? this.dayNum(last) : 0;
    let streak = Math.max(0, d.streak || 0);
    if (last > 0 && today - lastDay >= 2) streak = 0;
    const ready = last === 0 || today > lastDay;
    const remMs = ready ? 0 : this.msUntilTomorrow();
    const cycleDone = !ready && streak > 0 ? ((streak - 1) % 7) + 1 : 0;
    return { ready, remMs, idx: streak % 7, streak, cycleDone };
  },
  formatLeft(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${hh}h ${mm}m ${ss}s`;
  },
  mul() { return 1 + (Game.nest.level - 1) * 0.08 + Game.royal * 0.05; },
  amount(i) { return Math.round(this.GIFTS[i].coins * this.mul() / 10) * 10; },
  refreshBadge() { const st = this.state(); $('btn-daily').classList.toggle('ready', st.ready); },
  updateCountdown() {
    if ($('daily').classList.contains('hidden')) return;
    const st = this.state();
    const btn = $('daily-claim');
    if (this._claiming) {
      const nextMs = st.remMs || this.msUntilTomorrow();
      btn.disabled = true;
      btn.textContent = `Tomorrow · ${this.formatLeft(nextMs)}`;
      $('daily-streak').textContent = `Collected today! Tomorrow's royal gift unlocks in ${this.formatLeft(nextMs)}.`;
      return;
    }
    btn.disabled = !st.ready;
    btn.textContent = st.ready ? `Claim ${fmt(this.amount(st.idx))} coins` : `Tomorrow · ${this.formatLeft(st.remMs)}`;
    $('daily-streak').textContent = st.ready
      ? (st.idx === 0 && st.streak === 0 ? 'Claim one royal gift each calendar day. Day 7 holds the Queen\'s Chest.' : `Streak: ${st.streak} day${st.streak === 1 ? '' : 's'}. Today's gift is ready!`)
      : `Collected today! Streak: ${st.streak} day${st.streak === 1 ? '' : 's'}. Tomorrow's gift unlocks in ${this.formatLeft(st.remMs)}.`;
    if (st.ready && $('daily-grid').querySelectorAll('.day.cur').length === 0) this.renderGrid(st);
  },
  renderGrid(st) {
    const grid = $('daily-grid'); grid.innerHTML = '';
    this.GIFTS.forEach((g, i) => {
      const done = st.ready ? i < st.idx : i < st.cycleDone;
      const cur = st.ready && i === st.idx;
      const el = document.createElement('div');
      el.className = `day${done ? ' done' : ''}${cur ? ' cur' : ''}${g.big ? ' big' : ''}`;
      el.innerHTML = `<div class="day-n">Day ${i + 1}</div><div class="day-ico ${g.big ? 'chest' : 'coins'}"></div><div class="day-amt">${fmt(this.amount(i))}</div><div class="day-name">${g.name}</div>${done ? '<div class="day-tick">✓</div>' : ''}`;
      grid.appendChild(el);
    });
  },
  open() {
    syncQueenPortrait();
    const st = this.state();
    this.renderGrid(st);
    this.updateCountdown();
    CrazyAds.refreshAdUI();
    clearInterval(this._tick);
    this._tick = setInterval(() => { this.updateCountdown(); CrazyAds.refreshAdUI(); }, 1000);
    $('daily').classList.remove('hidden'); Platform.syncGameplay(); CrazyAds.refreshAdUI(); Audio.sfx('click');
  },
  close() {
    clearInterval(this._tick); this._tick = 0;
    this._claiming = false;
    $('daily').classList.add('hidden');
    CrazyAds.refreshAdUI();
    Platform.syncGameplay();
  },
  claim(mult = 1) {
    if (this._claiming) return;
    const st = this.state();
    if (!st.ready) { this.updateCountdown(); Audio.sfx('deny'); return; }
    this._claiming = true;
    $('daily-claim').disabled = true;
    const scale = mult > 1 ? mult : 1;
    const amt = this.amount(st.idx) * scale;
    this.write({ lastClaimAt: Date.now(), streak: st.streak + 1 });
    this.refreshBadge();
    CrazyAds.refreshAdUI();
    gainCoins(amt, NEST.x, NEST.y, 140);
    Audio.sfx('win'); Audio.sfx('collect');
    const tile = $('daily-grid').children[st.idx]; if (tile) tile.classList.add('claim');
    burst(NEST.x, NEST.y, 120, 40, ['#ffd36a', '#fff1b8', '#ffb340'], 260, 1.0, { glow: true, size: [2, 4], grav: 320 });
    this.updateCountdown();
    saveGame(); afterPowerChange && afterPowerChange();
    const tag = scale > 1 ? ` (${scale}×)` : '';
    setTimeout(() => { this.close(); UI.toast(`${this.GIFTS[st.idx].name}${tag}: +${fmt(amt)} coins`); this.refreshBadge(); }, 900);
  },
  // shown automatically a moment after entering the base
  maybeAuto() { setTimeout(() => { if (Game.mode === 'build' && this.state().ready && !Game.placing && Game.firstPrep !== 'preparing' && !UI.anyModal() && !Advisor.isTouring() && Advisor.tut >= TOUR_STEPS.length) this.open(); }, 2600); },
};

/* ------------------------------------------------------------------ */
/* 15. UI                                                               */
/* ------------------------------------------------------------------ */
const Quality = { level: (IS_IOS && IS_CRAZY) ? 0 : (IS_MOBILE ? 1 : 2), slow: 0 };
const coinSpan = '<span class="coin-ico"></span>';
const UI = {
  shopTab: 'defense', panelFor: null, toastT: null, bannerT: null, confirmCb: null, settingsFrom: 'menu',
  selectedBattleMode: 'colony',
  setBattleMode(mode) {
    this.selectedBattleMode = mode === 'war' ? 'war' : 'colony';
    Game.selectedBattleMode = this.selectedBattleMode;
    this.refreshBattleModeSwitch();
    queueSave();
  },
  refreshBattleModeSwitch() {
    const sw = $('battle-mode-switch');
    const isWar = (this.selectedBattleMode || Game.selectedBattleMode) === 'war';
    if ($('bm-sel-colony')) $('bm-sel-colony').classList.toggle('on', !isWar);
    if ($('bm-sel-war')) $('bm-sel-war').classList.toggle('on', isWar);
    if (sw) sw.classList.toggle('hidden', Game.mode !== 'build');
    const lbl = $('battle-btn-label');
    if (lbl) lbl.textContent = isWar ? 'Attack War' : 'Start Battle';
    if ($('btn-battle')) $('btn-battle').classList.toggle('war-mode', isWar);
    if ($('battle-btn-sub')) {
      if (isWar) {
        const owned = DualArmy.totalOwnedUnits(Game);
        $('battle-btn-sub').textContent = owned > 0 ? `War · ${owned} Creatures` : 'Buy War Army first';
      } else {
        const boss = BattleCfg.bosses(Game.battle).length > 0;
        $('battle-btn-sub').textContent = boss ? `Battle ${Game.battle} · Boss` : `Battle ${Game.battle}`;
      }
    }
  },
  launchSelectedBattle() {
    if (Game.mode !== 'build') return;
    if ((this.selectedBattleMode || Game.selectedBattleMode) === 'war') {
      void PvPArena.startDirectWarMatch();
    } else {
      startBattle();
    }
  },
  closeAllOverlays(exceptId = null) {
    if (exceptId !== 'panel') this.closePanel();
    if (exceptId !== 'shop') this.closeShop();
    ['daily', 'colony', 'story', 'quests', 'skins'].forEach((id) => {
      if (id !== exceptId && $(id)) $(id).classList.add('hidden');
    });
    if (typeof UIShell !== 'undefined' && UIShell.closeAllModals) UIShell.closeAllModals(exceptId);
  },
  init() {
    $('shop-close').onclick = () => { if (!CrazyAds._pending) this.closeShop(); };
    const unlock = () => {
      Audio.markActivated(); Audio.init(); Audio.resume();
      if (Audio.ctx && Audio.ctx.state === 'running') {
        document.removeEventListener('pointerdown', unlock, true);
        document.removeEventListener('touchstart', unlock, true);
        document.removeEventListener('touchend', unlock, true);
        document.removeEventListener('click', unlock, true);
        document.removeEventListener('keydown', unlock, true);
      }
    };
    document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    document.addEventListener('touchstart', unlock, { capture: true, passive: true });
    document.addEventListener('touchend', unlock, { capture: true, passive: true });
    document.addEventListener('click', unlock, { capture: true, passive: true });
    document.addEventListener('keydown', unlock, { capture: true, passive: true });
    $('shop').addEventListener('pointerdown', (e) => { if (e.target.id === 'shop' && !CrazyAds._pending) this.closeShop(); });
    $('btn-speed').onclick = () => toggleSpeed();
    if ($('btn-pause')) $('btn-pause').onclick = () => { Audio.init(); Audio.sfx('click'); this.openPause(); };
    $('btn-settings').onclick = () => { Audio.init(); if (Game.mode !== 'menu') { Game.paused = true; this.openSettings('game'); } else this.openSettings('menu'); };
    $('nest-box').onclick = () => selectNest();
    $('btn-nest').onclick = () => { if (Game.mode !== 'build') return; if (Game.selected === Game.nest) upgradeNest(); else selectNest(); };
    if ($('bm-sel-colony')) $('bm-sel-colony').onclick = () => { Audio.init(); Audio.sfx('click'); this.setBattleMode('colony'); };
    if ($('bm-sel-war')) $('bm-sel-war').onclick = () => { Audio.init(); Audio.sfx('click'); this.setBattleMode('war'); };
    $('btn-battle').onclick = () => { Audio.init(); this.launchSelectedBattle(); };
    if ($('prep-open-shop')) $('prep-open-shop').onclick = () => { Audio.init(); Audio.sfx('click'); this.closeFirstBattlePrep(true); };
    if ($('prep-dismiss')) $('prep-dismiss').onclick = () => { Audio.init(); Audio.sfx('click'); this.closeFirstBattlePrep(false); };
    if ($('prep-modal')) $('prep-modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'prep-modal') this.closeFirstBattlePrep(false); });
    if ($('prep-chip-def')) $('prep-chip-def').onclick = () => { Audio.init(); Audio.sfx('click'); this.shopTab = 'defense'; this.openShop(); };
    if ($('prep-chip-wall')) $('prep-chip-wall').onclick = () => { Audio.init(); Audio.sfx('click'); this.shopTab = 'wall'; this.openShop(); };
    if ($('prep-go-battle')) $('prep-go-battle').onclick = () => { Audio.init(); startBattle(); };
    $('btn-pulse').onclick = () => triggerPulse();
    $('chip-cancel').onclick = () => cancelPlacing();
    $('p-close').onclick = () => this.closePanel();
    $('btn-daily').onclick = () => { Audio.init(); Daily.open(); };
    $('daily-claim').onclick = () => { if (!CrazyAds._pending) Daily.claim(1); };
    $('daily-ad').onclick = () => { Audio.init(); CrazyAds.claimDailyDouble(); };
    $('daily-close').onclick = () => { if (!CrazyAds._pending) Daily.close(); };
    $('daily').addEventListener('pointerdown', (e) => { if (e.target.id === 'daily' && !CrazyAds._pending) Daily.close(); });
    $('btn-shop-ad').onclick = () => { Audio.init(); CrazyAds.claimShopReward(); };
    $('btn-result-ad').onclick = () => { Audio.init(); CrazyAds.claimResultReward(); };
    Platform.onAdStateChange(() => CrazyAds.refreshAdUI());
    $('colony-close').onclick = () => { $('colony').classList.add('hidden'); if (typeof UIShell !== 'undefined') UIShell.syncRightHud(); Platform.syncGameplay(); };
    $('colony').addEventListener('pointerdown', (e) => { if (e.target.id === 'colony') { $('colony').classList.add('hidden'); if (typeof UIShell !== 'undefined') UIShell.syncRightHud(); Platform.syncGameplay(); } });
    $('advisor').onclick = () => { if (!Advisor.isTouring()) Advisor.hide(); };
    if ($('adv-skip')) $('adv-skip').onclick = (e) => { e.stopPropagation(); Audio.sfx('click'); Advisor.skipTutorial(); };
    if ($('adv-next')) $('adv-next').onclick = (e) => { e.stopPropagation(); Audio.sfx('click'); Advisor.nextTutorial(); };
    $('btn-signin').onclick = () => Leaderboard.signIn();
    // Hero skills, Weather, Story, Quests, Skins
    $('btn-skill-soldier').onclick = () => { Audio.init(); triggerHeroSkill('soldier'); };
    $('btn-skill-leader').onclick = () => { Audio.init(); triggerHeroSkill('leader'); };
    $('btn-skill-queen').onclick = () => { Audio.init(); triggerHeroSkill('queen'); };
    $('btn-weather').onclick = () => {
      Audio.init(); Audio.sfx('click');
      const d = Weather.def();
      if (Game.mode === 'battle') UI.toast(`${d.ico} ${d.season} (${d.name}): ${d.note} · ${Weather.left} battle${Weather.left === 1 ? '' : 's'} left`);
      else UI.toast(`☀ Build mode is always daytime. Next battle: ${d.ico} ${d.season} (${d.name}) — ${d.note}`);
    };
    $('skins-close').onclick = () => SkinsUI.close();
    $('skins').addEventListener('pointerdown', (e) => { if (e.target.id === 'skins') SkinsUI.close(); });
    $('skins-tabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { SkinsUI.tab = b.dataset.stab; SkinsUI.view = 'art'; Audio.sfx('click'); SkinsUI.render(); }; });
    $('skin-preview-action').onclick = () => SkinsUI.buyOrEquip(SkinsUI.tab, SkinsUI.sel[SkinsUI.tab]);
    $('skin-view-toggle').querySelectorAll('button').forEach((b) => { b.onclick = () => { SkinsUI.view = b.dataset.view; Audio.sfx('click'); SkinsUI.render(); }; });
    $('btn-quests').onclick = () => { Audio.init(); Quests.open(); };
    $('quests-close').onclick = () => { $('quests').classList.add('hidden'); Platform.syncGameplay(); };
    $('quests').addEventListener('pointerdown', (e) => { if (e.target.id === 'quests') { $('quests').classList.add('hidden'); Platform.syncGameplay(); } });
    $('quests-tabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { Quests.tab = b.dataset.qtab; Audio.sfx('click'); Quests.render(); }; });
    $('btn-story').onclick = () => { Audio.init(); Story.open(); };
    $('btn-menu-story').onclick = () => { Audio.init(); Story.open(); };
    $('story-close').onclick = () => { $('story').classList.add('hidden'); Platform.syncGameplay(); };
    $('story-play').onclick = () => { $('story').classList.add('hidden'); Platform.syncGameplay(); };
    $('story-prev').onclick = () => Story.open(Story.cur - 1);
    $('story-next').onclick = () => Story.open(Story.cur + 1);
    $('story-claim').onclick = () => Story.claim();
    $('story').addEventListener('pointerdown', (e) => { if (e.target.id === 'story') { $('story').classList.add('hidden'); Platform.syncGameplay(); } });
    const tips = $('set-tips'); tips.onchange = () => { Settings.tips = tips.checked; saveSettings(); if (!tips.checked) Advisor.clear(); };
    // themed scrollbar that fades in only while scrolling
    this.shopEdges = this.bindScroll($('shop-grid'));
    this.questsEdges = this.bindScroll($('quests-list'));
    this.skinsEdges = this.bindScroll($('skins-grid'));
    this.colonyEdges = this.bindScroll($('colony-grid'));
    this.notifEdges = this.bindScroll($('notif-list'));
    this.creaturesEdges = this.bindScroll($('creatures-grid'));
    this.armyBarracksEdges = this.bindScroll($('army-barracks-grid'));
    this.pvpRivalsEdges = this.bindScroll($('pvp-rivals-grid'));
    this.pvpRaidsEdges = this.bindScroll($('pvp-raids-list'));
    // menu
    $('btn-new').onclick = () => { if (_booting || _launching) return; Audio.init(); Audio.sfx('click'); tryLockLandscape(); if (readSave()) this.confirm('Start a new kingdom?', 'Your saved base will be replaced.', () => launchGame(newGame)); else launchGame(newGame); };
    $('btn-continue').onclick = () => { if (_booting || _launching) return; Audio.init(); Audio.sfx('click'); tryLockLandscape(); launchGame(continueGame); };
    $('rotate').onclick = () => tryLockLandscape();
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
    if ($('btn-replay-tut')) $('btn-replay-tut').onclick = () => {
      Audio.sfx('click');
      $('settings').classList.add('hidden');
      $('pause').classList.add('hidden');
      Game.paused = false;
      Platform.syncGameplay();
      if (Game.mode === 'menu') {
        UI.toast('Start or continue your kingdom to replay the tutorial');
        return;
      }
      if (Game.mode !== 'build') { UI.toast('Tutorial can be replayed between battles', true); return; }
      Advisor.replayTutorial();
    };
    $('set-quality').querySelectorAll('button').forEach((b) => { b.onclick = () => { Settings.quality = b.dataset.q; saveSettings(); applyQualitySetting(); this.syncSettings(); }; });
    $('set-done').onclick = () => { $('settings').classList.add('hidden'); if (this.settingsFrom === 'pause') $('pause').classList.remove('hidden'); else if (this.settingsFrom === 'game') { Game.paused = Platform.adBusy; Audio.resume(); } Platform.syncGameplay(); Tutorial.reposition(); };
    $('set-mainmenu').onclick = () => { $('settings').classList.add('hidden'); toMainMenu(); };
    $('controls-done').onclick = () => { $('controls').classList.add('hidden'); if (this.settingsFrom === 'pause') $('pause').classList.remove('hidden'); Platform.syncGameplay(); Tutorial.reposition(); };
    // pause
    $('btn-resume').onclick = () => this.closePause();
    $('btn-pause-settings').onclick = () => { $('pause').classList.add('hidden'); this.openSettings('pause'); };
    $('btn-pause-controls').onclick = () => { $('pause').classList.add('hidden'); this.openControls('pause'); };
    $('btn-pause-menu').onclick = () => { $('pause').classList.add('hidden'); toMainMenu(); };
    // result + confirm
    $('btn-continue-build').onclick = () => {
      if (CrazyAds._pending) return;
      if (typeof LeafTransitionController !== 'undefined' && LeafTransitionController.isBusy()) return;
      Audio.sfx('click');
      CrazyAds.maybeMidgame(() => {
        if (typeof LeafTransitionController !== 'undefined') {
          Audio.sfx('leaf');
          LeafTransitionController.play({
            mode: 'toBuild',
            title: 'REBUILDING KINGDOM...',
            subtitle: 'Peace Returns to the Burrow',
            onCovered: () => {
              $('result').classList.add('hidden');
              CrazyAds.lastResult = null;
              CrazyAds.refreshAdUI();
              restoreBase();
              syncVisuals();
              renderer.render(scene, camera);
            },
          });
        } else {
          $('result').classList.add('hidden');
          CrazyAds.lastResult = null;
          CrazyAds.refreshAdUI();
          restoreBase();
        }
      });
    };
    $('confirm-yes').onclick = () => { if (_booting || _launching) return; $('confirm').classList.add('hidden'); const cb = this.confirmCb; this.confirmCb = null; if (cb) cb(); Platform.syncGameplay(); };
    $('confirm-no').onclick = () => { $('confirm').classList.add('hidden'); this.confirmCb = null; Platform.syncGameplay(); };
    // tabs
    $('shop-tabs').innerHTML = SHOP_TABS.map((t) => `<button data-tab="${t.key}">${t.label}</button>`).join('');
    $('shop-tabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { this.shopTab = b.dataset.tab; Audio.sfx('tab'); this.renderShop(); Tutorial.reposition(); }; });
    if (typeof UIShell !== 'undefined' && UIShell.init) UIShell.init();
    CloudSync.hookAuth();
  },
  syncSettings() {
    $('set-music').value = Math.round(Settings.music * 100); $('set-sfx').value = Math.round(Settings.sfx * 100);
    $('set-numbers').checked = !!Settings.numbers; $('set-tips').checked = Settings.tips !== false;
    $('set-quality').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.q === Settings.quality));
  },
  openSettings(from) { this.settingsFrom = from; this.syncSettings(); $('set-mainmenu').classList.toggle('hidden', from === 'menu'); $('settings').classList.remove('hidden'); Platform.syncGameplay(); Audio.sfx('click'); Tutorial.reposition(); },
  openControls(from) { this.settingsFrom = from; $('controls').classList.remove('hidden'); Platform.syncGameplay(); Audio.sfx('click'); Tutorial.reposition(); },
  openPause() {
    if (Game.mode === 'menu' || Platform.adBusy || CrazyAds._pending) return;
    Game.paused = true;
    this.closeShop(); $('pause').classList.remove('hidden');
    Tutorial.reposition();
    Platform.syncGameplay();
  },
  closePause() { $('pause').classList.add('hidden'); $('settings').classList.add('hidden'); $('controls').classList.add('hidden'); Game.paused = Platform.adBusy; Audio.resume(); Tutorial.reposition(); Platform.syncGameplay(); },
  bindScroll(el) {
    if (!el) return () => {};
    let scrT = null;
    const edges = () => {
      const p = el.parentElement;
      if (!p || !p.classList.contains('shop-scroll')) return;
      p.classList.toggle('fade-top', el.scrollTop > 4);
      p.classList.toggle('fade-bot', el.scrollTop + el.clientHeight < el.scrollHeight - 4);
    };
    el.addEventListener('scroll', () => {
      el.classList.add('scrolling');
      clearTimeout(scrT);
      scrT = setTimeout(() => el.classList.remove('scrolling'), 900);
      edges();
    }, { passive: true });
    return edges;
  },
  anyModal() {
    return ['daily', 'shop', 'colony', 'story', 'quests', 'skins', 'pause', 'settings', 'controls', 'result', 'confirm', 'prep-modal', 'menu', 'goodbye', 'notifications', 'battle-modes', 'creatures', 'army-hub', 'pvp-arena', 'pvp-result']
      .some((id) => $(id) && !$(id).classList.contains('hidden'));
  },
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
    if (ready && !$('btn-nest').classList.contains('ready') && Game.mode === 'build' && !Advisor.isTouring() && Advisor.tut >= TOUR_STEPS.length) Advisor.say('nestReady');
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
    const build = Game.mode === 'build', battle = Game.mode === 'battle', pvp = Game.mode === 'pvp';
    this.refreshCoins(false); this.refreshHeart(); this.refreshPower();
    $('btn-quests').classList.toggle('hidden', !build);
    $('btn-story').classList.toggle('hidden', !build);
    $('btn-daily').classList.toggle('hidden', !build);
    if (build) { Daily.refreshBadge(); Quests.refreshBadge(); Story.refreshBadge(); }
    $('wave-num').textContent = Game.battle;
    $('btn-battle').classList.toggle('hidden', !build);
    $('btn-battle').classList.add('ready');
    this.refreshBattleModeSwitch();
    $('btn-pulse').classList.toggle('hidden', !battle || Game.nest.level < SKILL_UNLOCK.pulse);
    $('btn-skill-queen').classList.toggle('hidden', !battle || Game.nest.level < SKILL_UNLOCK.queen);
    $('btn-skill-soldier').classList.toggle('hidden', !battle || (Game.ants.soldier <= 0 && countOf('barracks') <= 0));
    $('btn-skill-leader').classList.toggle('hidden', !battle || Game.ants.leader <= 0);
    $('battle-info').classList.toggle('hidden', !battle);
    if ($('pvp-hud')) $('pvp-hud').classList.toggle('hidden', !pvp);
    if ($('pvp-bar')) $('pvp-bar').classList.toggle('hidden', !pvp);
    if ($('btn-nest')) $('btn-nest').classList.toggle('hidden', pvp);
    const prepActive = build && Game.battle === 1 && Game.firstPrep === 'preparing';
    $('mode-tag').classList.toggle('hidden', !build || !!Game.placing || prepActive);
    document.body.classList.toggle('mode-battle', battle);
    document.body.classList.toggle('mode-pvp', pvp);
    document.body.classList.toggle('mode-place', build && !!Game.placing);
    this.refreshChip();
    this.refreshRaiders();
    this.refreshPrepBar();
    if (typeof UIShell !== 'undefined') {
      UIShell.refreshHUD();
      UIShell.syncRightHud();
    }
    Advisor.syncTutHighlight();
  },
  refreshPower() { Game.power = kingdomPower(); $('power-num').textContent = fmt(Game.power); },
  refreshMenuUser() {
    const u = Leaderboard.user, el = $('menu-user'), btn = $('btn-signin');
    const best = Game.stats.bestPower || (readSave() && readSave().stats && readSave().stats.bestPower) || 0;
    $('menu-power').textContent = best ? `Best Kingdom Power: ${fmt(best)}` : '';
    if (!IS_CRAZY || !Leaderboard.available()) { el.textContent = ''; btn.classList.add('hidden'); return; }
    el.textContent = u ? `Playing as ${u.username}` : 'Sign in to CrazyGames to sync your account';
    btn.classList.toggle('hidden', !!u);
  },
  /* ---------- colony ---------- */
  openColony() {
    if (Game.mode !== 'build') return;
    cancelPlacing(); this.closePanel(); this.closeShop();
    this.renderColony();
    $('colony').classList.remove('hidden');
    Platform.syncGameplay();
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
      const eq = Game.skins && Game.skins.equipped && Game.skins.equipped[k];
      const portrait = k === 'queen' ? queenConceptArt() : (eq && MODELS.SKINS[k] && MODELS.SKINS[k][eq] && MODELS.SKINS[k][eq].art) || `assets/${d.img}.webp`;
      return `<div class="ant-card ${locked ? 'locked' : ''}">
        <div class="ant-portrait"><img src="${portrait}" alt=""><span class="ant-lv">${locked ? 'Locked' : lv ? `Lv ${lv}` : 'Not recruited'}</span></div>
        <div class="ant-body"><div class="ant-name">${d.name}</div><div class="ant-desc">${d.desc}</div>
        <div class="ant-stats">${stats[k](Math.max(lv, 0)).map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>${btn}</div>
      </div>`;
    }).join('');
    $('colony-grid').querySelectorAll('[data-ant]').forEach((el) => { el.onclick = () => upgradeAnt(el.dataset.ant); });
    if (this.colonyEdges) requestAnimationFrame(this.colonyEdges);
  },
  refreshRaiders() { $('raiders-left').textContent = Game.enemies.length + Game.spawnQueue.length; },
  refreshChip() {
    const P = Game.placing, chip = $('place-chip');
    const prepActive = Game.mode === 'build' && Game.battle === 1 && Game.firstPrep === 'preparing';
    document.body.classList.toggle('mode-place', Game.mode === 'build' && !!P);
    if (!P) { chip.classList.add('hidden'); $('mode-tag').classList.toggle('hidden', Game.mode !== 'build' || prepActive); this.refreshPrepBar(); Advisor.syncTutHighlight(); return; }
    chip.classList.remove('hidden'); $('mode-tag').classList.add('hidden'); this.refreshPrepBar();
    const type = P.move ? P.move.type : P.type, def = BUILD[type];
    $('chip-img').src = thumbOf(type, P.move ? P.move.level : 1);
    $('chip-name').textContent = P.move ? `Moving ${type === 'wall' ? WALL_TIERS[P.move.level - 1].name : def.name}` : def.name;
    if (P.move) $('chip-sub').textContent = 'Tap a free spot';
    else if (type === 'wall') $('chip-sub').textContent = `Drag to paint · ${countOf('wall')}/${limitOf('wall', Game.nest.level)} · ${fmt(def.cost)} each`;
    else $('chip-sub').textContent = `Tap the ground · ${fmt(def.cost)} coins`;
    $('chip-cancel').textContent = type === 'wall' && !P.move ? 'Done' : 'Cancel';
    Advisor.syncTutHighlight();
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
      const nm = antNestScale();
      rows.push(['Soldiers', def.count + Math.floor((L - 1) / 3), canUp ? def.count + Math.floor((nl - 1) / 3) : null]);
      rows.push(['Bite', fmt(def.soldierDmg * lvMul.dmg(L) * nm), canUp ? fmt(def.soldierDmg * lvMul.dmg(nl) * nm) : null]);
    } else if (def.kind === 'eco') {
      const bo = 1 + AntCfg.prodBonus(Game.ants.worker);
      const em = L >= 10 ? 1.2 : L >= 5 ? 1.1 : 1;
      const em2 = nl >= 10 ? 1.2 : nl >= 5 ? 1.1 : 1;
      rows.push(['Coins / min', fmt(ProdCfg.rate(def, L) * bo * em * 60), canUp ? fmt(ProdCfg.rate(def, nl) * bo * em2 * 60) : null]);
      rows.push(['Storage', fmt(ProdCfg.cap(def, L)), canUp ? fmt(ProdCfg.cap(def, nl)) : null]);
      rows.push(['Stored', fmt(b.stored)]);
    } else if (b.type === 'granary') {
      const gBonus = (lv) => BuffCfg.granary(lv) + (lv >= 5 ? 0.04 : 0) + (lv >= 10 ? 0.06 : 0);
      rows.push(['Battle reward', `+${Math.round(gBonus(L) * 100)}%`, canUp ? `+${Math.round(gBonus(nl) * 100)}%` : null]);
    } else if (b.type === 'dew') {
      const dHeal = (lv) => BuffCfg.dew(lv) * (lv >= 10 ? 1.25 : 1);
      rows.push(['Healing / s', fmt(dHeal(L)), canUp ? fmt(dHeal(nl)) : null]);
    } else if (b.type === 'brood') {
      const bPow = (lv) => BuffCfg.brood(lv) + (lv >= 5 ? 0.04 : 0) + (lv >= 10 ? 0.06 : 0);
      rows.push(['Soldier power', `+${Math.round(bPow(L) * 100)}%`, canUp ? `+${Math.round(bPow(nl) * 100)}%` : null]);
      rows.push(['Swarm recharge', `-${Math.round(12 * L)}%`, canUp ? `-${Math.round(12 * nl)}%` : null]);
    } else if (b.type === 'jelly') {
      const jPow = (lv) => BuffCfg.jelly(lv) + (lv >= 5 ? 0.03 : 0) + (lv >= 10 ? 0.05 : 0);
      rows.push(['Damage and coins', `+${Math.round(jPow(L) * 100)}%`, canUp ? `+${Math.round(jPow(nl) * 100)}%` : null]);
    } else if (b.type === 'lighttower') {
      const ltBonus = (lv) => Math.round((def.aura + 0.02 * (lv - 1) + (lv >= 10 ? 0.06 : 0)) * 100);
      const ltRad = (lv) => Math.round(def.radius + (lv - 1) * 14 + (lv >= 5 ? 25 : 0));
      rows.push(['Light radius', ltRad(L), canUp ? ltRad(nl) : null]);
      rows.push(['Night aura dmg', `+${ltBonus(L)}%`, canUp ? `+${ltBonus(nl)}%` : null]);
      rows.push(['Lantern state', typeof Weather !== 'undefined' && Weather.isNightFX() ? 'Lit · Empowering' : 'Auto-lights at Night']);
    } else if (b.type === 'spore') {
      rows.push(['Cloud damage / s', fmt(def.dps * lvMul.dmg(L)), canUp ? fmt(def.dps * lvMul.dmg(nl)) : null]); rows.push(['Lasts', `${(def.duration * (1 + 0.12 * (L - 1))).toFixed(1)}s`]);
    } else if (['snap', 'ember', 'web', 'rockfall', 'amberspike'].includes(b.type)) {
      rows.push([b.type === 'snap' ? 'Bite damage' : 'Damage', fmt(def.dmg * lvMul.dmg(L)), canUp ? fmt(def.dmg * lvMul.dmg(nl)) : null]);
      if (b.type === 'ember') rows.push(['Burn / s', fmt(def.burn * lvMul.dmg(L))]);
      if (b.type === 'web') rows.push(['Holds flyers', `${(def.stun * (1 + 0.1 * (L - 1))).toFixed(1)}s`]);
      if (b.type === 'amberspike') {
        const sc = (lv) => def.charges + (lv >= 5 ? 1 : 0) + (lv >= 10 ? 1 : 0);
        rows.push(['Strikes', sc(L), canUp && sc(nl) > sc(L) ? sc(nl) : null]);
      }
      rows.push(['Targets', def.air ? 'Flyers only' : 'Ground only']);
    } else if (b.type === 'thorn') {
      rows.push(['Burst damage', fmt(def.dmg * lvMul.dmg(L)), canUp ? fmt(def.dmg * lvMul.dmg(nl)) : null]);
    } else if (b.type === 'sap') {
      rows.push(['Slow', `${Math.round((1 - def.slow) * 100)}%`]); rows.push(['Lasts', `${Math.round(def.duration + (L - 1) * 1.5)}s`, canUp ? `${Math.round(def.duration + L * 1.5)}s` : null]);
    }
    $('p-stats').innerHTML = this.statRows(rows);
    const perkTick = '<svg viewBox="0 0 12 12"><path d="M2 6.5l2.5 2.5L10 3.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    const perks = wall ? [[3, 'Stone Plinths & Corner Piers'], [5, 'Battlement Parapet Caps'], [6, 'Heavy Fortified Buttress'], [8, 'Parapet Spikes & Crests']] : (BLD_PERKS[b.type] || []);
    $('p-unlocks').innerHTML = perks.length
      ? `<div class="ul-head">Upgrade Milestones</div><ul>${perks.map(([lv, desc]) => {
        const active = L >= lv;
        return `<li class="${active ? 'new' : 'next-perk'}">${active ? perkTick : ''}<span class="perk-tag">${wall ? `T${lv}` : `Lv ${lv}`}</span>${desc}</li>`;
      }).join('')}</ul>`
      : '';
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
    this.refreshPrepBar();
    Tutorial.reposition();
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
      if (l === SKILL_UNLOCK.pulse) items.push([l, 'Swarm Burst battle power (Q)']);
      if (l === SKILL_UNLOCK.queen) items.push([l, "Queen's Decree battle power (3)"]);
      if (NestCfg.wallMaxTier(l) > NestCfg.wallMaxTier(l - 1)) items.push([l, WALL_TIERS[NestCfg.wallMaxTier(l) - 1].name]);
      if (NestCfg.tier(l) > NestCfg.tier(l - 1)) items.push([l, 'New nest look']);
      if (NestCfg.buildHalf(l) > NestCfg.buildHalf(l - 1)) items.push([l, 'More land']);
      for (const k in ANTS) if (ANTS[k].unlock === l && k !== 'worker') items.push([l, ANTS[k].name]);
    }
    const tick = '<svg viewBox="0 0 12 12"><path d="M2 6.5l2.5 2.5L10 3.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    $('p-unlocks').innerHTML = items.length ? `<div class="ul-head">Coming up</div><ul>${items.slice(0, 5).map(([l, t]) => `<li class="${l === nl ? 'new' : ''}">${tick}Lv ${l} · ${t}</li>`).join('')}</ul>` : '';
    if (max) $('p-unlocks').innerHTML = `<div class="ul-head">Royal Ranks</div><ul><li class="new">${tick}Each rank: +${Math.round(RoyalCfg.hp * 100)}% nest health, +${Math.round(RoyalCfg.guard * 100)}% guard, +${(RoyalCfg.dmg * 100).toFixed(1)}% all damage</li><li>${tick}Raises Kingdom Power and fortifies the colony</li></ul>`;
    const c = nestUpCost();
    $('p-actions').innerHTML = `<button class="btn-primary" data-a="nestup" ${Game.mode !== 'build' ? 'disabled' : ''}>${max ? `Royal Rank ${Game.royal + 1}` : `Upgrade to Lv ${nl}`} <span class="pc">${coinSpan}<span class="${Game.coins < c ? 'cost-x' : ''}">${fmt(c)}</span></span></button>`;
    $('p-actions').querySelectorAll('button').forEach((el) => { el.onclick = () => panelAction(el.dataset.a); });
    $('panel').classList.remove('hidden');
    this.refreshPrepBar();
    Tutorial.reposition();
  },
  closePanel() { $('panel').classList.add('hidden'); this.panelFor = null; Game.selected = null; this.refreshPrepBar(); Tutorial.reposition(); },
  /* ---------- first battle preparation ---------- */
  openFirstBattlePrep() {
    if (Game.mode !== 'build' || Game.firstPrep !== 'pending' || Game.battle !== 1 || (Game.stats && Game.stats.wins > 0)) return;
    Game.firstPrep = 'preparing';
    saveGame();
    cancelPlacing();
    this.closePanel();
    this.closeShop();
    if ($('prep-modal')) $('prep-modal').classList.remove('hidden');
    this.refreshPrepBar();
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    Platform.syncGameplay();
    Tutorial.reposition();
  },
  closeFirstBattlePrep(openShopAfter = false) {
    if ($('prep-modal')) $('prep-modal').classList.add('hidden');
    if (openShopAfter && Game.mode === 'build') {
      this.shopTab = 'defense';
      this.openShop();
      return;
    }
    this.refreshPrepBar();
    if (typeof UIShell !== 'undefined' && UIShell.syncRightHud) UIShell.syncRightHud();
    Platform.syncGameplay();
    Tutorial.reposition();
    if (Game.mode === 'build' && Game.firstPrep === 'preparing') {
      UI.toast('Visit Shop to build Defenses & Walls, then press Start Battle');
    }
  },
  refreshPrepBar() {
    const bar = $('prep-bar');
    if (!bar) return;
    const prepActive = Game.mode === 'build' && Game.battle === 1 && Game.firstPrep === 'preparing';
    const hasDef = Game.buildings.some((b) => BUILD[b.type] && BUILD[b.type].cat === 'defense');
    const hasWall = Game.buildings.some((b) => b.type === 'wall');
    const defEl = $('prep-chip-def'), wallEl = $('prep-chip-wall'), goEl = $('prep-go-battle');
    if (defEl) {
      defEl.classList.toggle('done', hasDef);
      const chk = defEl.querySelector('.prep-check');
      if (chk) chk.textContent = hasDef ? '✓' : '○';
    }
    if (wallEl) {
      wallEl.classList.toggle('done', hasWall);
      const chk = wallEl.querySelector('.prep-check');
      if (chk) chk.textContent = hasWall ? '✓' : '○';
    }
    if (goEl) goEl.classList.toggle('hidden', !prepActive || (!hasDef && !hasWall));
    if ($('btn-battle')) $('btn-battle').classList.toggle('prep-ready', prepActive && hasDef && hasWall);
    const blockingUi = !!(
      Game.placing
      || ($('shop') && !$('shop').classList.contains('hidden'))
      || ($('panel') && !$('panel').classList.contains('hidden'))
      || ($('prep-modal') && !$('prep-modal').classList.contains('hidden'))
    );
    bar.classList.toggle('hidden', !prepActive || blockingUi);
    if ($('mode-tag') && prepActive) $('mode-tag').classList.add('hidden');
    if (prepActive && hasDef && hasWall && !Game._prepReadyHinted) {
      Game._prepReadyHinted = true;
      this.toast('Defenses & Walls ready! Press Start Battle when you are set.');
    }
  },
  /* ---------- shop ---------- */
  openShop() {
    if (Game.mode !== 'build') return;
    cancelPlacing(); this.closePanel();
    $('shop-coins').textContent = fmt(Game.coins);
    this.renderShop();
    $('shop').classList.remove('hidden');
    this.refreshPrepBar();
    Advisor.syncTutHighlight();
    setTimeout(() => Tutorial.reposition(), 240);
    CrazyAds.refreshAdUI();
    Platform.syncGameplay();
  },
  closeShop() { $('shop').classList.add('hidden'); this.refreshPrepBar(); Advisor.syncTutHighlight(); CrazyAds.refreshAdUI(); Platform.syncGameplay(); },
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
    Tutorial.reposition();
  },
  showResult(won, d) {
    CrazyAds.resRewardClaimed = false;
    CrazyAds.lastResult = { won: !!won, ...d };
    $('res-kicker').textContent = won ? `Battle ${d.w} won` : `Battle ${d.w} lost`;
    $('res-title').textContent = won ? (d.intact > 0.95 ? 'Flawless Defense' : 'Victory') : 'The Nest Fell';
    $('res-text').textContent = won ? `Your kingdom held. Spend your coins in the shop or grow the nest, then start Battle ${Game.battle}.` : `Raiders broke the nest. Your base is rebuilt for free. Strengthen it and try again. The raiders will be ${Math.round(Math.min(0.5, 0.08 * (Game.retry || 0)) * 100)}% weaker next time.`;
    $('res-stats').innerHTML = `<div><b>+${fmt(d.reward + d.battleCoins)}</b><span>Coins</span></div><div><b>${d.kills}</b><span>Raiders beaten</span></div><div><b>${Math.round(d.intact * 100)}%</b><span>Base intact</span></div>`;
    $('btn-continue-build').textContent = won ? 'Back to Base' : 'Rebuild and Retry';
    $('result').classList.remove('hidden');
    CrazyAds.refreshAdUI();
    Platform.syncGameplay();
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
  Quality.level = q === 'low' ? 0 : (q === 'high' ? 2 : ((IS_IOS && IS_CRAZY) ? 0 : (IS_MOBILE ? 1 : 2))); Quality.slow = 0;
  sun.castShadow = !isMobile && Quality.level > 0;
  renderer.shadowMap.enabled = !isMobile && Quality.level > 0;
  PART.mesh.castShadow = !isMobile && Quality.level === 2;
  const ms = IS_MOBILE ? (Quality.level === 2 ? 768 : 512) : (Quality.level === 2 ? 2048 : 1024);
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (typeof Weather !== 'undefined') Weather.syncDensity();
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
  const rw = Math.max(1, r.width), rh = Math.max(1, r.height);
  _ndc.set(((ev.clientX - r.left) / rw) * 2 - 1, -((ev.clientY - r.top) / rh) * 2 + 1);
  raycaster.setFromCamera(_ndc, camera);
  raycaster.ray.intersectPlane(groundPlane, _hit);
  return { x: _hit.x + W / 2, y: _hit.z + H / 2, sx: (ev.clientX - r.left) / rw * VIEW_W, sy: (ev.clientY - r.top) / rh * VIEW_H };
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
function pickAt(p, touch = false) {
  // first: exact cell on the ground
  const c = cellOf(p.x, p.y);
  let hit = inGrid(c.gx, c.gy) ? slot[idx(c.gx, c.gy)] : null;
  if (hit) return hit;
  // then: screen-space near tall models
  const rExtra = touch ? 12 : 0;
  let best = Infinity;
  for (const b of Game.buildings) {
    if (b.type === 'wall' || BUILD[b.type].kind === 'trap') continue;
    const s1 = toScreen(b.x, b.y, 40);
    const d = Math.hypot(p.sx - s1.sx, p.sy - s1.sy);
    if (d < (34 + rExtra) / Cam.zoom && d < best) { best = d; hit = b; }
  }
  if (hit) return hit;
  const sN = toScreen(NEST.x, NEST.y, MODELS.NEST_HT[nestTier - 1] * 0.5);
  if (Math.hypot(p.sx - sN.sx, p.sy - sN.sy) < (90 + rExtra) / Cam.zoom) return Game.nest;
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
const Ptr = { down: false, id: null, sx: 0, sy: 0, moved: false, panX: 0, panZ: 0, painting: false, lastCell: null, pts: new Map(), pinch: 0, pinchUser: 1, suppressTap: false };
function resetPointerState() {
  Ptr.down = false; Ptr.id = null; Ptr.painting = false; Ptr.moved = false; Ptr.pinch = 0; Ptr.suppressTap = false; Ptr.lastCell = null;
  Ptr.pts.clear();
  document.body.classList.remove('grabbing');
  if (typeof Game !== 'undefined' && Game.ghost && !Game.placing) Game.ghost.visible = false;
}
function onDown(ev) {
  if (Game.mode === 'menu' || UI.anyModal()) return;
  Audio.markActivated(); Audio.init();
  if (!Ptr.pts.has(ev.pointerId) && Ptr.pts.size >= 2) return;
  Ptr.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (Ptr.pts.size === 2) {
    const [a, b] = [...Ptr.pts.values()];
    Ptr.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    Ptr.pinchUser = Cam.user;
    Ptr.painting = false; Ptr.moved = true; Ptr.suppressTap = true;
    document.body.classList.remove('grabbing');
    return;
  }
  if (ev.button === 2) { if (Game.placing) cancelPlacing(); else UI.closePanel(); return; }
  Ptr.down = true; Ptr.id = ev.pointerId; Ptr.sx = ev.clientX; Ptr.sy = ev.clientY; Ptr.moved = false; Ptr.suppressTap = false;
  Ptr.panX = Cam.tx; Ptr.panZ = Cam.tz;
  try { canvas3d.setPointerCapture && canvas3d.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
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
  if (Ptr.pts.size === 2 && Ptr.pinch) {
    const [a, b] = [...Ptr.pts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    Cam.user = clamp(Ptr.pinchUser * Ptr.pinch / Math.max(20, d), 0.45, 1.6);
    return;
  }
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
  const slop = ev.pointerType === 'mouse' ? 6 : 10;
  if (!Ptr.moved && Math.hypot(dx, dy) > slop) Ptr.moved = true;
  if (Ptr.moved) {
    if (Game.placing && ev.pointerType !== 'mouse') return;   // on touch, dragging moves the ghost
    document.body.classList.add('grabbing');
    const k = Cam.zoom / SCALE;
    Cam.tx = Ptr.panX - dx * k; Cam.tz = Ptr.panZ - dy * k / Math.sin(PITCH);
    clampPan();
  }
}
function onUp(ev) {
  const cancelled = ev.type === 'pointercancel';
  document.body.classList.remove('grabbing');
  Ptr.pts.delete(ev.pointerId);
  const wasPinch = Ptr.pinch > 0;
  if (Ptr.pts.size < 2) Ptr.pinch = 0;
  // Seamless 2-finger pinch -> 1-finger pan handoff without camera jump or accidental tap/place
  if (wasPinch && Ptr.pts.size === 1) {
    const [remId, remPt] = [...Ptr.pts.entries()][0];
    Ptr.id = remId; Ptr.sx = remPt.x; Ptr.sy = remPt.y;
    Ptr.panX = Cam.tx; Ptr.panZ = Cam.tz;
    Ptr.moved = true; Ptr.suppressTap = true;
    Ptr.painting = false;
    Ptr.down = !Game.placing || Game.placing.type !== 'wall';
    return;
  }
  if (!Ptr.down || ev.pointerId !== Ptr.id) return;
  Ptr.down = false;
  const wasPaint = Ptr.painting; Ptr.painting = false;
  const suppressTap = Ptr.suppressTap; Ptr.suppressTap = false;
  if (wasPaint) { queueSave(); UI.refreshAll(); return; }
  if (cancelled || suppressTap) return;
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
  const hit = pickAt(p, ev.pointerType !== 'mouse');
  if (!hit) { UI.closePanel(); return; }
  if (hit === Game.nest) { selectNest(); return; }
  if (isEco(hit) && Game.mode === 'build' && hit.state === 'ready' && hit.stored >= 1) { collectFarm(hit); UI.openPanel(hit); return; }
  selectStructure(hit);
}
canvas3d.addEventListener('pointerdown', onDown);
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
canvas3d.addEventListener('lostpointercapture', onUp);
window.addEventListener('blur', resetPointerState);
window.addEventListener('pagehide', () => { resetPointerState(); Audio.suspend(); });
canvas3d.addEventListener('contextmenu', (e) => e.preventDefault());
canvas3d.addEventListener('pointerleave', () => { if (!Ptr.down) Game.ghost.visible = false; });
canvas3d.addEventListener('wheel', (ev) => { ev.preventDefault(); if (Game.mode === 'menu') return; Cam.user = clamp(Cam.user * (ev.deltaY > 0 ? 1.1 : 1 / 1.1), 0.45, 1.6); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
window.addEventListener('keydown', (ev) => {
  if (ev.repeat || Platform.adBusy || CrazyAds._pending || (typeof LeafTransitionController !== 'undefined' && LeafTransitionController.isBusy())) return;
  if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
  const code = ev.code || '';
  const k = (ev.key || '').toLowerCase();
  if (code === 'Escape' || k === 'escape') {
    if (!$('confirm').classList.contains('hidden')) { $('confirm-no').click(); return; }
    if (!$('daily').classList.contains('hidden')) { Daily.close(); return; }
    if ($('notifications') && !$('notifications').classList.contains('hidden')) { UI.closeAllOverlays(); return; }
    if ($('battle-modes') && !$('battle-modes').classList.contains('hidden')) { UI.closeAllOverlays(); return; }
    if ($('creatures') && !$('creatures').classList.contains('hidden')) { UI.closeAllOverlays(); return; }
    if ($('army-hub') && !$('army-hub').classList.contains('hidden')) { UI.closeAllOverlays(); Advisor.syncTutHighlight(); return; }
    if ($('pvp-arena') && !$('pvp-arena').classList.contains('hidden')) { UI.closeAllOverlays(); return; }
    if (!$('story').classList.contains('hidden')) { $('story').classList.add('hidden'); Platform.syncGameplay(); return; }
    if (!$('quests').classList.contains('hidden')) { $('quests').classList.add('hidden'); Platform.syncGameplay(); return; }
    if (!$('skins').classList.contains('hidden')) { SkinsUI.close(); return; }
    if (!$('shop').classList.contains('hidden')) { UI.closeShop(); return; }
    if ($('prep-modal') && !$('prep-modal').classList.contains('hidden')) { UI.closeFirstBattlePrep(false); return; }
    if (!$('colony').classList.contains('hidden')) { $('colony').classList.add('hidden'); if (typeof UIShell !== 'undefined') UIShell.syncRightHud(); Platform.syncGameplay(); return; }
    if (!$('settings').classList.contains('hidden')) { $('set-done').click(); return; }
    if (!$('controls').classList.contains('hidden')) { $('controls-done').click(); return; }
    if (!$('pause').classList.contains('hidden')) { UI.closePause(); return; }
    if (Game.placing) { cancelPlacing(); return; }
    if (Game.selected) { UI.closePanel(); return; }
    if (!UI.anyModal() && Game.mode !== 'menu') { UI.openPause(); return; }
    return;
  }
  if (code === 'KeyP' || k === 'p') {
    if (!$('pause').classList.contains('hidden')) { UI.closePause(); return; }
    if (!UI.anyModal() && Game.mode !== 'menu') { UI.openPause(); return; }
  }
  if (Game.mode === 'menu' || UI.anyModal()) {
    if ((code === 'KeyB' || k === 'b') && !$('shop').classList.contains('hidden')) UI.closeShop();
    if ((code === 'KeyC' || k === 'c') && !$('colony').classList.contains('hidden')) { $('colony').classList.add('hidden'); if (typeof UIShell !== 'undefined') UIShell.syncRightHud(); Platform.syncGameplay(); }
    if ((code === 'KeyK' || k === 'k') && !$('skins').classList.contains('hidden')) SkinsUI.close();
    if ((code === 'KeyJ' || k === 'j') && !$('quests').classList.contains('hidden')) { $('quests').classList.add('hidden'); Platform.syncGameplay(); }
    if ((code === 'KeyL' || k === 'l') && !$('story').classList.contains('hidden')) { $('story').classList.add('hidden'); Platform.syncGameplay(); }
    return;
  }
  if (code === 'Backspace' && Game.placing) { cancelPlacing(); return; }
  if (code === 'KeyB' || k === 'b') UI.openShop();
  else if (code === 'KeyC' || k === 'c') UI.openColony();
  else if (code === 'KeyK' || k === 'k') SkinsUI.open();
  else if (code === 'KeyJ' || k === 'j') Quests.open();
  else if (code === 'KeyL' || k === 'l') Story.open();
  else if (code === 'KeyN' || k === 'n') selectNest();
  else if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter' || k === ' ') {
    if (!(ev.target && ev.target.tagName === 'BUTTON')) {
      ev.preventDefault();
      if (Game.mode === 'build' && Advisor.isTouring()) Advisor.nextTutorial();
      else if (Game.mode === 'build') UI.launchSelectedBattle();
    }
  }
  else if (code === 'ArrowRight' && Game.mode === 'build' && Advisor.isTouring()) { ev.preventDefault(); Advisor.nextTutorial(); }
  else if (code === 'Digit1' || code === 'Numpad1' || k === '1') { if (Game.mode === 'pvp') PvPArena.triggerRally(); else triggerHeroSkill('soldier'); }
  else if (code === 'Digit2' || code === 'Numpad2' || k === '2') { if (Game.mode === 'pvp') PvPArena.triggerVolley(); else triggerHeroSkill('leader'); }
  else if (code === 'Digit3' || code === 'Numpad3' || k === '3') triggerHeroSkill('queen');
  else if (code === 'KeyQ' || k === 'q') triggerPulse();
  else if (code === 'KeyT' || k === 't') toggleSpeed();
  else if (code === 'KeyU' || k === 'u') { if (Game.selected === Game.nest) upgradeNest(); else if (Game.selected) upgradeBuilding(Game.selected); }
  else if (code === 'KeyM' || k === 'm') { if (Game.selected && Game.selected !== Game.nest) startMove(Game.selected); }
  else if (code === 'KeyX' || k === 'x' || code === 'Delete') { if (Game.selected && Game.selected !== Game.nest) panelAction('sell'); }
  else if (code === 'Equal' || code === 'NumpadAdd' || k === '=' || k === '+') Cam.user = clamp(Cam.user / 1.15, 0.45, 1.6);
  else if (code === 'Minus' || code === 'NumpadSubtract' || k === '-') Cam.user = clamp(Cam.user * 1.15, 0.45, 1.6);
});

/* ------------------------------------------------------------------ */
/* 17. Game flow                                                        */
/* ------------------------------------------------------------------ */
function clearWorld() {
  for (const b of Game.buildings) { BuildFX.clear(b); if (b.obj) disposeObj(b.obj); if (b.rubble) scene.remove(b.rubble); for (const s of b.soldiers) scene.remove(s.obj); }
  for (const d of (Game.destroying || [])) if (d.obj) disposeObj(d.obj);
  for (const e of Game.enemies) disposeObj(e.obj);
  for (const s of Game.shots) scene.remove(s.obj);
  for (const w of Game.workers) scene.remove(w.obj);
  for (const c of Game.corpses) disposeObj(c.obj);
  if (Game.nest) for (const s of Game.nest.soldiers) scene.remove(s.obj);
  for (const u of [Game.hero, Game.queen]) if (u) scene.remove(u.obj);
  Game.hero = null; Game.queen = null;
  Object.assign(Game, { buildings: [], destroying: [], enemies: [], shots: [], floaters: [], workers: [], jobs: [], corpses: [], spawnQueue: [], battleStats: null, placing: null, selected: null, pulseCd: 0, skills: { soldier: 0, leader: 0, queen: 0 }, buffTimers: { soldierRally: 0 }, shake: 0, speed: 1, _prepReadyHinted: false });
  $('btn-speed').textContent = '1×';
  clearGhost();
}
async function loadWorld(d) {
  await ensureWorldInit();
  clearWorld();
  if (IS_MOBILE && typeof LeafTransitionController !== 'undefined') {
    setTimeout(() => LeafTransitionController.warmUp(), 3500);
  }
  const safeObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const safeNum = (v, fb, min = -Infinity, max = Infinity) => {
    const n = Number(v);
    return Number.isFinite(n) ? clamp(n, min, max) : fb;
  };
  const nestLv = d ? Math.floor(safeNum(d.nest, 1, 1, MAX_NEST)) : 1;
  Game.coins = d ? Math.max(0, Math.floor(safeNum(d.coins, START_COINS, 0))) : START_COINS;
  Game.battle = d ? Math.max(1, Math.floor(safeNum(d.battle, 1, 1))) : 1;
  Game.retry = d ? Math.max(0, Math.floor(safeNum(d.retry, 0, 0))) : 0;
  Game.stats = Object.assign({ kills: 0, wins: 0, losses: 0, best: 0, bestPower: 0, seen: {}, trapsPlaced: 0, wallsBuilt: 0, wallsUpgraded: 0, buildingsBuilt: 0, bossKills: 0, lv25BossKilled: 0, skillsUsed: 0, stormsWon: 0, nightsWon: 0, flawlessWins: 0, maxCombo: 0, seasonsWon: {} }, d ? safeObj(d.stats) : {});
  if (!Game.stats.seen || typeof Game.stats.seen !== 'object') Game.stats.seen = {};
  if (!Game.stats.seasonsWon || typeof Game.stats.seasonsWon !== 'object') Game.stats.seasonsWon = {};
  Game.ants = Object.assign({ worker: 1, soldier: 0, leader: 0, queen: 0 }, d ? safeObj(d.ants) : {});
  for (const ak of ['worker', 'soldier', 'leader', 'queen']) Game.ants[ak] = Math.max(ak === 'worker' ? 1 : 0, Math.floor(safeNum(Game.ants[ak], ak === 'worker' ? 1 : 0, 0)));
  Game.royal = d ? Math.max(0, Math.floor(safeNum(d.royal, 0, 0))) : 0;
  const dSkins = d ? safeObj(d.skins) : {};
  const dUnl = safeObj(dSkins.unlocked);
  const dEq = safeObj(dSkins.equipped);
  Game.skins = {
    unlocked: {
      nest: Array.isArray(dUnl.nest) && dUnl.nest.length ? dUnl.nest : ['default'],
      queen: Array.isArray(dUnl.queen) && dUnl.queen.length ? dUnl.queen : ['default'],
      leader: Array.isArray(dUnl.leader) && dUnl.leader.length ? dUnl.leader : ['default'],
      soldier: Array.isArray(dUnl.soldier) && dUnl.soldier.length ? dUnl.soldier : ['default'],
    },
    equipped: Object.assign({ nest: 'default', queen: 'default', leader: 'default', soldier: 'default' }, dEq),
  };
  Game.questsClaimed = Object.assign({}, d ? safeObj(d.questsClaimed) : {});
  Game.achClaimed = Object.assign({}, d ? safeObj(d.achClaimed) : {});
  Game.storyClaimed = Object.assign({}, d ? safeObj(d.storyClaimed) : {});
  Game.storySeen = Object.assign({}, d ? safeObj(d.storySeen) : {});
  Game.weekly = d && d.weekly && typeof d.weekly === 'object' ? Object.assign({ week: Leaderboard.getWeekKey(), bestPower: 0, wins: 0, bosses: 0 }, d.weekly) : { week: Leaderboard.getWeekKey(), bestPower: 0, wins: 0, bosses: 0 };
  Game.daily = d && d.daily && typeof d.daily === 'object' ? Object.assign({}, d.daily) : null;
  Game.profile = d && d.profile && typeof d.profile === 'object' ? Object.assign({ level: 1, xp: 0, name: 'Sovereign' }, d.profile) : { level: Math.max(1, 1 + Math.floor((nestLv - 1) / 3)), xp: 0, name: 'Sovereign' };
  Game.army = d && d.army && typeof d.army === 'object' ? Object.assign({ pvpTroops: {}, unitLevels: {}, formation: 'wedge' }, d.army) : { pvpTroops: {}, unitLevels: {}, formation: 'wedge' };
  Game.pvp = d && d.pvp && typeof d.pvp === 'object' ? Object.assign({ rating: 1000, wins: 0, losses: 0, lastRivalIdx: -1, rivals: [] }, d.pvp, { rivals: [] }) : { rating: 1000, wins: 0, losses: 0, lastRivalIdx: -1, rivals: [] };
  Game.selectedBattleMode = d && d.selectedBattleMode === 'war' ? 'war' : 'colony';
  UI.selectedBattleMode = Game.selectedBattleMode;
  DualArmy.ensureState(Game);
  PvPArena.ensureState(Game);
  Advisor.seen = d && d.tips && typeof d.tips === 'object' ? d.tips : {}; Advisor.tut = d ? (d.tut ?? 99) : -1; Advisor.queue = [];
  if (!d) {
    Game.firstPrep = 'pending';
  } else if (d.firstPrep === 'pending' || d.firstPrep === 'preparing' || d.firstPrep === 'done') {
    Game.firstPrep = (Game.battle > 1 || (Game.stats && Game.stats.wins > 0)) ? 'done' : d.firstPrep;
  } else {
    Game.firstPrep = (Advisor.tut >= 99 || Game.battle > 1 || (Array.isArray(d.b) && d.b.length > 0)) ? 'done' : 'pending';
  }
  Game.nest = makeNest(nestLv);
  applyNestStats();
  rebuildNest(true); refreshBuildArea(); Jungle.finishClear(true); Jungle.setHalf(NestCfg.buildHalf(Game.nest.level), false);
  rebuildOcc();
  if (d && Array.isArray(d.b)) {
    let spawned = 0;
    for (const row of d.b) {
      if (!Array.isArray(row)) continue;
      const [type, gx, gy, level, stored] = row;
      if (!BUILD[type]) continue;
      const nx = Number(gx), ny = Number(gy);
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) continue;
      const b = placeBuilding(type, Math.floor(nx), Math.floor(ny), { free: true, silent: true });
      if (!b) continue;
      b.level = clamp(Math.floor(Number(level) || 1), 1, type === 'wall' ? 12 : 10); b.stored = Math.max(0, Number(stored) || 0);
      b.hp = 0; b.maxHp = 1; applyLevelStats(b); b.hp = b.maxHp;
      if (type !== 'wall') setBuildingModel(b);
      if (++spawned % 8 === 0) await _yieldStartup();
    }
  }
  Game.wallsDirty = true;
  syncWorkers(); setupMoundAnts(); syncHeroes(); syncQueenPortrait(); computeBuffs();
  Cam.tx = 0; Cam.tz = 40; Cam.user = 1;
  Game.mode = 'build'; Game.paused = false;
  resize();
  Weather.load(d);
  $('menu').classList.add('hidden');
  ['hud', 'bottombar'].forEach((id) => $(id).classList.remove('hidden'));
  UI.closePanel(); UI.refreshAll();
  if (IS_MOBILE && _lvThumbRig) { clearTimeout(_lvThumbTimer); disposeRig(_lvThumbRig); _lvThumbRig = null; }
  Platform.syncGameplay();
  Audio.init();
  afterPowerChange();
  syncVisuals(); if (!webglLost) renderer.render(scene, camera);
  CloudSync.queuePublish(1500);
  setTimeout(() => Advisor.tick(), 2600);
  Daily.maybeAuto();
}
async function newGame() {
  Store.del(SAVE_KEY);
  await loadWorld(null);
  saveGame();
  setTimeout(() => UI.banner('Build Mode', 'Open the Shop, place defenses, then press Start Battle'), 1050);
  Advisor.tut = -1;
}
async function continueGame() {
  const d = readSave(); if (!d) { await newGame(); return; }
  await loadWorld(d);
  UI.banner(`Nest Level ${Game.nest.level}`, `Next up: Battle ${Game.battle}`);
}
function showMenu() {
  Game.mode = 'menu'; Game.paused = false;
  document.body.classList.remove('mode-battle', 'mode-pvp', 'mode-place', 'grabbing');
  ['hud', 'bottombar', 'panel', 'mode-tag', 'prep-bar', 'hub-wrap', 'battle-mode-switch', 'pvp-hud', 'pvp-bar'].forEach((id) => $(id) && $(id).classList.add('hidden'));
  ['daily', 'shop', 'colony', 'story', 'quests', 'skins', 'pause', 'settings', 'controls', 'result', 'confirm', 'prep-modal', 'notifications', 'battle-modes', 'creatures', 'army-hub', 'pvp-arena', 'pvp-result'].forEach((id) => $(id) && $(id).classList.add('hidden'));
  Advisor.clear();
  const d = readSave();
  $('btn-continue').classList.toggle('hidden', !d);
  $('btn-new').textContent = d ? 'New Game' : 'Start';
  $('menu-save').textContent = d ? `Saved kingdom: Nest Lv ${d.nest || 1}${d.royal ? ` · Royal Rank ${d.royal}` : ''} · Battle ${d.battle || 1}` : '';
  $('menu').classList.remove('hidden');
  Home.show();
  UI.refreshMenuUser();
  Leaderboard.refreshUser().then(() => UI.refreshMenuUser());
  if (IS_MOBILE || isMobile) resize();
  Platform.gameplayStop();
}
function toMainMenu() {
  CrazyAds.lastResult = null;
  CrazyAds.resRewardClaimed = false;
  CrazyAds.refreshAdUI();
  Advisor.syncTutHighlight();
  if (Game.mode === 'pvp') {
    PvPArena._cleanupMatchMeshes();
    PvPArena.match = null;
    PvPArena._restoreBaseBackup();
  } else if (Game.mode === 'battle' || Game.mode === 'result') {
    restoreBase();
  }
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
  if (webglLost || _booting || !_worldInited) return;
  if (Game.mode === 'menu') return;
  if ($('rotate') && !$('rotate').classList.contains('hidden')) return;
  if (IS_MOBILE && typeof SkinPreview !== 'undefined' && SkinPreview.active) return;
  if (typeof LeafTransitionController !== 'undefined' && LeafTransitionController.isCovered()) return;
  syncVisuals(); renderer.render(scene, camera); drawOverlay();
  if (Game.mode === 'build' && Advisor.isTouring()) Tutorial.reposition();
}
let last = performance.now(), acc = 0, hudT = 0, fpsFrames = 0, fpsT = 0, _mobRenderAt = 0, _mobWasDim = false;
function shouldRenderFrame(now) {
  if (document.hidden) return false;
  if (!IS_MOBILE) return true;
  const dim = !!(Game.paused || (typeof UI !== 'undefined' && UI.anyModal()));
  if (_mobWasDim && !dim) _mobRenderAt = 0;
  _mobWasDim = dim;
  const panning = !!(Game.placing || Math.abs(Cam.tx - Cam.x) > 0.8 || Math.abs(Cam.tz - Cam.z) > 0.8 || Math.abs(Cam.fit * Cam.user - Cam.zoom) > 0.005);
  const minMs = dim ? 480 : (Game.mode === 'battle' || Game.mode === 'pvp' || panning ? 26 : 40);
  if ((now - _mobRenderAt) < minMs) return false;
  _mobRenderAt = now;
  return true;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!Platform.adBusy) {
    acc += dt * FX.step(dt);
    let steps = 0;
    while (acc >= STEP && steps < 12) {
      const n = Game.paused ? 1 : (Game.mode === 'battle' || Game.mode === 'pvp') ? Game.speed : 1;
      for (let i = 0; i < n; i++) update(STEP);
      acc -= STEP; steps++;
    }
    if (steps >= 12) acc = 0;
    if (shouldRenderFrame(now)) render();
    if (typeof WeatherAudio !== 'undefined') WeatherAudio.update(dt);
    hudT += dt;
    if (hudT > 0.12) { hudT = 0; tickHud(); Platform.syncGameplay(); }
    fpsFrames++; fpsT += dt;
    if (fpsT >= 0.5) { adaptQuality(fpsFrames / fpsT); $('debug').textContent = `FPS ${Math.round(fpsFrames / fpsT)} · raiders ${Game.enemies.length} · calls ${renderer.info.render.calls}`; fpsFrames = 0; fpsT = 0; }
  }
  requestAnimationFrame(frame);
}
function adaptQuality(fps) {
  if (Settings.quality !== 'auto' || Game.paused || document.hidden || Game.mode === 'menu') return;
  Quality.slow = fps < 38 ? Quality.slow + 1 : Math.max(0, Quality.slow - 1);
  if (Quality.slow >= 6 && Quality.level > 0) {
    Quality.slow = 0; Quality.level--;
    if (Quality.level === 1 && !isMobile) { const ms1 = IS_MOBILE ? 512 : 1024; sun.shadow.mapSize.set(ms1, ms1); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (Quality.level === 0 || isMobile) { sun.castShadow = false; renderer.shadowMap.enabled = false; PART.mesh.castShadow = false; }
    if (typeof Weather !== 'undefined') Weather.syncDensity();
    resize();
  }
}
let lastHud = '', advT = 0;
function tickHud() {
  if (Game.mode === 'menu') return;
  UI.refreshHeart();
  advT += 0.12; if (advT > 1.5) { advT = 0; Advisor.tick(); }
  if (Game.mode === 'build' && Advisor.isTouring()) Advisor.syncTutHighlight();
  if (Game.mode === 'pvp' && typeof UIShell !== 'undefined' && UIShell.refreshPvPHud) UIShell.refreshPvPHud();
  if (Game.mode === 'battle') {
    UI.refreshRaiders();
    const pct = Game.pulseCd > 0 ? (1 - Game.pulseCd / Math.max(15, PULSE_CD * (1 - 0.12 * (Game.buffs.pulse || 0)))) * 100 : 100;
    const pSol = Game.skills.soldier > 0 ? (1 - Game.skills.soldier / 18) * 100 : 100;
    const pLdr = Game.skills.leader > 0 ? (1 - Game.skills.leader / 22) * 100 : 100;
    const pQun = Game.skills.queen > 0 ? (1 - Game.skills.queen / 26) * 100 : 100;
    const st = `${Math.round(pct)}|${Math.round(pSol)}|${Math.round(pLdr)}|${Math.round(pQun)}`;
    if (st !== lastHud) {
      lastHud = st;
      $('pulse-ring').style.setProperty('--p', `${pct}%`); $('btn-pulse').disabled = Game.pulseCd > 0;
      $('ring-skill-soldier').style.setProperty('--p', `${pSol}%`); $('btn-skill-soldier').disabled = Game.skills.soldier > 0;
      $('ring-skill-leader').style.setProperty('--p', `${pLdr}%`); $('btn-skill-leader').disabled = Game.skills.leader > 0;
      $('ring-skill-queen').style.setProperty('--p', `${pQun}%`); $('btn-skill-queen').disabled = Game.skills.queen > 0;
    }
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
  ants: Game.ants, army: Game.army, power: kingdomPower(), hero: Game.hero ? { hp: Math.ceil(Game.hero.hp), dead: Game.hero.dead } : null, queen: !!Game.queen,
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
window.__roothold = { Game, BUILD, NestCfg, BattleCfg, ENEMY, WALL_TIERS, WallCfg, placeBuilding, startBattle, upgradeNest, upgradeBuilding, upgradeAllWalls, collectFarm, triggerPulse, triggerHeroSkill, restoreBase, endBattle, validatePlacement, canBuildType, limitOf, toScreen, newGame, continueGame, finishAllJobs, selectBuildType, UI, Cam, countOf, upgradeCost, maxLevelOf, upgradeAnt, kingdomPower, Advisor, Jungle, ANTS, DualArmy, DualArmyCfg, TroopCapCfg, CreatureUnlockCfg, PvPArena, CloudSync, makeBattle, Weather, SkinsUI, SkinPreview, Quests, Story, Leaderboard, Platform, CrazyAds, LeafTransitionController: typeof LeafTransitionController !== 'undefined' ? LeafTransitionController : null };

/* ------------------------------------------------------------------ */
/* 20. Boot                                                             */
/* ------------------------------------------------------------------ */
function loadImage(src, timeoutMs = 6000) {
  return new Promise((res) => {
    let settled = false;
    const im = new Image();
    const finish = (v) => { if (settled) return; settled = true; clearTimeout(tm); res(v); };
    const tm = timeoutMs > 0 ? setTimeout(() => finish(null), timeoutMs) : 0;
    im.onload = () => finish(im);
    im.onerror = () => finish(null);
    im.src = src;
  });
}
function tryLockLandscape() {
  if (!IS_MOBILE || Platform.environment === 'crazygames') return;
  try {
    const docEl = document.documentElement;
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    const lock = () => {
      try {
        if (screen.orientation && typeof screen.orientation.lock === 'function') {
          const p = screen.orientation.lock('landscape');
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      } catch (e) { /* ignore */ }
    };
    if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
      let res;
      try { res = req.call(docEl, { navigationUI: 'hide' }); } catch (_) { res = req.call(docEl); }
      if (res && typeof res.then === 'function') res.then(lock, lock);
      else lock();
    } else {
      lock();
    }
  } catch (e) { /* ignore */ }
}
function checkRotate() {
  const { vw, vh } = getViewportSize();
  const isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const portrait = vh > vw * 1.02 && (IS_MOBILE || isCoarse || vw < 768);
  $('rotate').classList.toggle('hidden', !portrait);
  if (portrait) {
    resetPointerState();
    if (typeof Game !== 'undefined' && (Game.mode === 'battle' || Game.mode === 'pvp') && !Game.paused && !Platform.adBusy) {
      Game._rotatePaused = true;
      Game.paused = true;
      Platform.syncGameplay();
    }
  } else {
    if (typeof Home !== 'undefined' && Home._deferredPortrait && typeof Game !== 'undefined' && Game.mode === 'menu' && $('menu') && !$('menu').classList.contains('hidden')) {
      Home.show();
    }
    if (typeof Game !== 'undefined' && Game._rotatePaused) {
      Game._rotatePaused = false;
      const pauseOpen = $('pause') && !$('pause').classList.contains('hidden');
      Game.paused = Platform.adBusy || !!pauseOpen;
      Platform.syncGameplay();
    }
  }
}
function handleViewportChange() {
  resize();
  checkRotate();
  if (typeof Tutorial !== 'undefined') Tutorial.reposition();
}
let _worldInited = false, _worldInitPromise = null, _groundImg = null, _groundPromise = null, _decorInited = false;
function loadGroundTexOnce() {
  if (_groundImg) return Promise.resolve(_groundImg);
  if (!_groundPromise) {
    _groundPromise = loadImage('assets/ground.webp', 6000).then((img) => {
      if (img) _groundImg = img;
      return img;
    });
  }
  return _groundPromise;
}
async function ensureWorldInit() {
  if (_worldInited) return;
  if (_worldInitPromise) return _worldInitPromise;
  _worldInitPromise = (async () => {
    try {
      const groundImg = await loadGroundTexOnce();
      buildGround(groundImg || null);
      if (IS_MOBILE || isMobile) _groundImg = null;
      await _yieldStartup();
      if (!_decorInited) {
        buildDecor();
        _decorInited = true;
      }
      await _yieldStartup();
      WallRender.init();
      applyQualitySetting();
      _worldInited = true;
    } finally {
      _worldInitPromise = null;
    }
  })();
  return _worldInitPromise;
}
(async function boot() {
  const mobile = IS_MOBILE || isMobile;
  try {
    loadSettings();
    if (Settings.quality === 'low') Quality.level = 0;
    handleViewportChange();
    window.addEventListener('resize', handleViewportChange, { passive: true });
    window.addEventListener('orientationchange', () => {
      resetPointerState();
      handleViewportChange();
      setTimeout(handleViewportChange, 120);
      setTimeout(handleViewportChange, 360);
    }, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', handleViewportChange, { passive: true });
    UI.init();
    if (location.search.includes('debug')) $('debug').classList.remove('hidden');
    _booting = false;
    showMenu();
    last = performance.now();
    requestAnimationFrame(frame);

    const sdkReady = Platform.init().then(() => {
      Platform.loadingStart();
      checkRotate();
      if (Platform.sdk) {
        loadSettings();
        Audio.applyMute();
        if (Game.mode === 'menu') {
          const d = readSave();
          $('btn-continue').classList.toggle('hidden', !d);
          $('btn-new').textContent = d ? 'New Game' : 'Start';
          $('menu-save').textContent = d ? `Saved kingdom: Nest Lv ${d.nest || 1}${d.royal ? ` · Royal Rank ${d.royal}` : ''} · Battle ${d.battle || 1}` : '';
          UI.refreshMenuUser();
          Leaderboard.refreshUser().then(() => UI.refreshMenuUser());
        }
      }
    }).catch((e) => console.warn('platform', e));
    if (mobile) {
      const hsp = $('home-sparks');
      if (hsp) { hsp.width = 1; hsp.height = 1; }
    } else {
      try {
        await ensureWorldInit();
        if (Game.mode === 'menu') {
          rebuildNest(true); refreshBuildArea(); setupMoundAnts();
        }
      } catch (e) { console.warn('world boot', e); }
      try { await renderThumbnails(); } catch (e) { console.warn('thumbs', e); }
      try { Audio.init(); } catch (e) { console.warn('audio', e); }
    }
    await withTimeout(sdkReady, mobile ? 2000 : 3000);
    Platform.loadingStop();
  } catch (e) {
    _booting = false;
    console.error('Boot failure:', e);
    if ($('menu') && $('menu').classList.contains('hidden')) showMenu();
    Platform.loadingStop();
  }
})();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resetPointerState();
    Audio.suspend();
    if (Game.mode !== 'menu') { saveGame(); if ((Game.mode === 'battle' || Game.mode === 'pvp') && !Game.paused) UI.openPause(); }
  } else if (!Platform.adBusy) {
    Audio.resume();
  }
});
window.addEventListener('beforeunload', () => { if (Game.mode !== 'menu') saveGame(); });
setInterval(() => { if (Game.mode === 'build') saveGame(); }, 15000);

import type {
  BiomeId,
  LevelDef,
  QuestDef,
  SkinDef,
  SledDef,
  UpgradeKey,
  WeatherId,
} from '../types/game';

export const TRACK_HALF_WIDTH = 7.4;

export const UPGRADE_META: Record<
  UpgradeKey,
  {
    label: string;
    description: string;
    maxLevel: number;
    baseCost: number;
    costMultiplier: number;
  }
> = {
  slingshot: {
    label: 'Slingshot',
    description: 'Stronger elastic launch speed & bigger sweet-spot',
    maxLevel: 10,
    baseCost: 75,
    costMultiplier: 1.42,
  },
  speed: {
    label: 'Wax & Runners',
    description: 'Higher top cruise speed & sharper carving turn control',
    maxLevel: 10,
    baseCost: 90,
    costMultiplier: 1.45,
  },
  boost: {
    label: 'Rocket Fuel',
    description: 'Longer & faster rocket boost + quicker flip charge',
    maxLevel: 10,
    baseCost: 100,
    costMultiplier: 1.48,
  },
  magnet: {
    label: 'Coin Magnet',
    description: 'Wider coin pickup radius & bonus coin value',
    maxLevel: 10,
    baseCost: 85,
    costMultiplier: 1.42,
  },
};

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const meta = UPGRADE_META[key];
  return Math.round(meta.baseCost * Math.pow(meta.costMultiplier, currentLevel - 1));
}

export const SLEDS: SledDef[] = [
  {
    id: 'saucer',
    name: 'Frost Saucer',
    tagline: 'Nimble classic snow disc for tight turns',
    costCoins: 0,
    speedBonus: 0,
    steerBonus: 0,
    boostBonus: 0,
    primaryColor: 0x3b82f6,
    accentColor: 0xfacc15,
    hasWings: false,
    hasRockets: false,
    hasPropeller: false,
  },
  {
    id: 'wing_rocket',
    name: 'Twin-Rocket Wing',
    tagline: 'Side thrusters + wide wings for huge airtime',
    costCoins: 450,
    speedBonus: 4.5,
    steerBonus: 1.4,
    boostBonus: 0.25,
    primaryColor: 0x06b6d4,
    accentColor: 0xef4444,
    hasWings: true,
    hasRockets: true,
    hasPropeller: false,
  },
  {
    id: 'prop_jet',
    name: 'Golden Prop-Jet',
    tagline: 'Rear turbine propeller + twin rockets for top speed',
    costCoins: 1100,
    speedBonus: 8.5,
    steerBonus: 2.2,
    boostBonus: 0.45,
    primaryColor: 0xf59e0b,
    accentColor: 0x1e293b,
    hasWings: true,
    hasRockets: true,
    hasPropeller: true,
  },
  {
    id: 'cyber_hover',
    name: 'Apex Aurora',
    tagline: 'Neon plasma sled with maximum boost & carving grip',
    costCoins: 2400,
    speedBonus: 12.5,
    steerBonus: 3.2,
    boostBonus: 0.65,
    primaryColor: 0x8b5cf6,
    accentColor: 0x22d3ee,
    hasWings: true,
    hasRockets: true,
    hasPropeller: true,
  },
];

export const SKINS: SkinDef[] = [
  {
    id: 'tux',
    name: 'Pip the Penguin',
    species: 'penguin',
    tagline: 'Starter snow-surfing hero',
    costCoins: 0,
    bodyColor: 0x1e293b,
    hatColor: 0x38bdf8,
  },
  {
    id: 'fox',
    name: 'Kitsune Frost Fox',
    species: 'fox',
    tagline: 'Pointy-eared arctic sprinter with bushy tail',
    unlockStage: 2,
    costCoins: 400,
    bodyColor: 0xf97316,
    hatColor: 0xfef08a,
  },
  {
    id: 'polar',
    name: 'Yeti Snow Bear',
    species: 'bear',
    tagline: 'Fluffy glacier bear with cozy scarf',
    unlockStage: 4,
    costCoins: 850,
    bodyColor: 0xf1f5f9,
    hatColor: 0x06b6d4,
  },
  {
    id: 'dragon',
    name: 'Ignis Frost Dragon',
    species: 'dragon',
    tagline: 'Horned glacier drake with dorsal spines & tail',
    unlockStage: 5,
    costCoins: 1100,
    bodyColor: 0x0284c7,
    hatColor: 0xfacc15,
  },
  {
    id: 'bot',
    name: 'Spark Cyber-Bot',
    species: 'bot',
    tagline: 'Neon-visor frost droid with antenna',
    unlockStage: 6,
    costCoins: 1400,
    bodyColor: 0x334155,
    hatColor: 0x22d3ee,
  },
  {
    id: 'ninja',
    name: 'Frost Ninja',
    species: 'penguin',
    tagline: 'Stealth penguin for razor-sharp near misses',
    costCoins: 350,
    bodyColor: 0x0f172a,
    hatColor: 0xef4444,
  },
  {
    id: 'crown',
    name: 'Emperor Crown',
    species: 'penguin',
    tagline: 'Royal gold crest for summit champions',
    unlockStage: 8,
    costCoins: 1800,
    bodyColor: 0x312e81,
    hatColor: 0xfbbf24,
  },
];

export const WEATHER_PROFILES: Record<
  WeatherId,
  {
    label: string;
    skyTop: string;
    skyBottom: string;
    fogColor: number;
    fogNear: number;
    fogFar: number;
    particleColor: number;
    particleSize: number;
    fallSpeed: number;
    windX: number;
    hasLightning: boolean;
    crosswindStrength: number;
  }
> = {
  crisp_snow: {
    label: 'Crisp Snowfall',
    skyTop: '#38bdf8',
    skyBottom: '#e0f2fe',
    fogColor: 0xcbeafe,
    fogNear: 50,
    fogFar: 155,
    particleColor: 0xffffff,
    particleSize: 0.22,
    fallSpeed: 3.6,
    windX: 0.8,
    hasLightning: false,
    crosswindStrength: 0,
  },
  gusty_blizzard: {
    label: 'Gusty Blizzard',
    skyTop: '#64748b',
    skyBottom: '#cbd5e1',
    fogColor: 0xcbd5e1,
    fogNear: 34,
    fogFar: 118,
    particleColor: 0xf8fafc,
    particleSize: 0.28,
    fallSpeed: 6.5,
    windX: 9.5,
    hasLightning: false,
    crosswindStrength: 1.6,
  },
  thunderstorm: {
    label: 'Thunderstorm',
    skyTop: '#1e293b',
    skyBottom: '#475569',
    fogColor: 0x334155,
    fogNear: 30,
    fogFar: 112,
    particleColor: 0x93c5fd,
    particleSize: 0.26,
    fallSpeed: 16.0,
    windX: -5.5,
    hasLightning: true,
    crosswindStrength: 1.2,
  },
  aurora_night: {
    label: 'Aurora Twilight',
    skyTop: '#0f172a',
    skyBottom: '#134e4a',
    fogColor: 0x164e63,
    fogNear: 40,
    fogFar: 135,
    particleColor: 0x5eead4,
    particleSize: 0.24,
    fallSpeed: 2.8,
    windX: 1.4,
    hasLightning: false,
    crosswindStrength: 0,
  },
  dust_squall: {
    label: 'Bushy Dust Squall',
    skyTop: '#c2410c',
    skyBottom: '#fde68a',
    fogColor: 0xfcd34d,
    fogNear: 32,
    fogFar: 116,
    particleColor: 0xfef08a,
    particleSize: 0.3,
    fallSpeed: 5.2,
    windX: 11.0,
    hasLightning: false,
    crosswindStrength: 1.9,
  },
  neon_storm: {
    label: 'Electric Storm',
    skyTop: '#1e1b4b',
    skyBottom: '#312e81',
    fogColor: 0x1e1b4b,
    fogNear: 30,
    fogFar: 115,
    particleColor: 0x38bdf8,
    particleSize: 0.27,
    fallSpeed: 17.5,
    windX: 6.8,
    hasLightning: true,
    crosswindStrength: 1.5,
  },
  blizzard_whiteout: {
    label: 'Gale Whiteout',
    skyTop: '#94a3b8',
    skyBottom: '#f1f5f9',
    fogColor: 0xe2e8f0,
    fogNear: 24,
    fogFar: 98,
    particleColor: 0xffffff,
    particleSize: 0.34,
    fallSpeed: 8.2,
    windX: -12.5,
    hasLightning: false,
    crosswindStrength: 2.3,
  },
  supercell: {
    label: 'Supercell Shockstorm',
    skyTop: '#090d16',
    skyBottom: '#7c2d12',
    fogColor: 0x271729,
    fogNear: 26,
    fogFar: 108,
    particleColor: 0xfb923c,
    particleSize: 0.31,
    fallSpeed: 18.5,
    windX: 10.5,
    hasLightning: true,
    crosswindStrength: 2.1,
  },
};

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: 'Alpine Warmup',
    biome: 'alpine',
    weather: 'crisp_snow',
    lengthMeters: 650,
    baseSpeed: 28,
    maxSpeed: 44,
    hazardDensity: 0.65,
    starThresholds: [400, 900, 1500],
    rewardCoins: 120,
    description: 'Carve snowy pines, smash snowmen, and hit your first flips!',
  },
  {
    id: 2,
    name: 'Frosty Ridge',
    biome: 'alpine',
    weather: 'gusty_blizzard',
    lengthMeters: 850,
    baseSpeed: 31,
    maxSpeed: 48,
    hazardDensity: 0.88,
    starThresholds: [700, 1400, 2200],
    rewardCoins: 180,
    description: 'Gusty blizzard crosswinds with steeper pine drops & combo ramps.',
  },
  {
    id: 3,
    name: 'Icy City Rush',
    biome: 'city',
    weather: 'thunderstorm',
    lengthMeters: 1000,
    baseSpeed: 33,
    maxSpeed: 52,
    hazardDensity: 0.95,
    starThresholds: [900, 1800, 2800],
    rewardCoins: 240,
    description: 'Thunderstorm lightning flashes over city traffic & express trains!',
  },
  {
    id: 4,
    name: 'Crystal Half-Pipe',
    biome: 'halfpipe',
    weather: 'aurora_night',
    lengthMeters: 1150,
    baseSpeed: 36,
    maxSpeed: 56,
    hazardDensity: 1.0,
    starThresholds: [1100, 2200, 3400],
    rewardCoins: 310,
    description: 'Aurora twilight glow along curved blue-ice walls at high speed.',
  },
  {
    id: 5,
    name: 'Snowy Canyon',
    biome: 'canyon',
    weather: 'dust_squall',
    lengthMeters: 1300,
    baseSpeed: 38,
    maxSpeed: 60,
    hazardDensity: 1.12,
    starThresholds: [1400, 2700, 4100],
    rewardCoins: 390,
    description: 'Dense bushy wind gusts, cacti, windmills, teepees & mega jumps.',
  },
  {
    id: 6,
    name: 'Metro Summit',
    biome: 'city',
    weather: 'neon_storm',
    lengthMeters: 1550,
    baseSpeed: 40,
    maxSpeed: 64,
    hazardDensity: 1.25,
    starThresholds: [1800, 3400, 5200],
    rewardCoins: 520,
    description: 'Electric storm shockwaves with double train crossings & turbo pads.',
  },
  {
    id: 7,
    name: 'Glacier Grind',
    biome: 'halfpipe',
    weather: 'blizzard_whiteout',
    lengthMeters: 1750,
    baseSpeed: 42,
    maxSpeed: 68,
    hazardDensity: 1.3,
    starThresholds: [2200, 4100, 6200],
    rewardCoins: 650,
    description: 'Heavy gale whiteout across ice rails, speed rings & banked turns.',
  },
  {
    id: 8,
    name: 'Canyon Apex',
    biome: 'canyon',
    weather: 'supercell',
    lengthMeters: 2000,
    baseSpeed: 44,
    maxSpeed: 72,
    hazardDensity: 1.38,
    starThresholds: [2600, 4800, 7400],
    rewardCoins: 850,
    description: 'Supercell thunderstorm shockwaves & roaring winds to the summit!',
  },
];

export const BIOME_VISUALS: Record<
  BiomeId,
  {
    label: string;
    skyTop: string;
    skyBottom: string;
    fogColor: number;
    snowColor: number;
    sideColor: number;
    accentColor: number;
  }
> = {
  alpine: {
    label: 'Alpine Forest',
    skyTop: '#38bdf8',
    skyBottom: '#e0f2fe',
    fogColor: 0xcbeafe,
    snowColor: 0xf8fafc,
    sideColor: 0xbae6fd,
    accentColor: 0x16a34a,
  },
  city: {
    label: 'Icy City',
    skyTop: '#2563eb',
    skyBottom: '#dbeafe',
    fogColor: 0xdbeafe,
    snowColor: 0xe2e8f0,
    sideColor: 0x94a3b8,
    accentColor: 0xf43f5e,
  },
  halfpipe: {
    label: 'Ice Half-Pipe',
    skyTop: '#0284c7',
    skyBottom: '#cffafe',
    fogColor: 0xcffafe,
    snowColor: 0xecfeff,
    sideColor: 0x38bdf8,
    accentColor: 0x06b6d4,
  },
  canyon: {
    label: 'Snowy Canyon',
    skyTop: '#f97316',
    skyBottom: '#fef3c7',
    fogColor: 0xfde68a,
    snowColor: 0xfefce8,
    sideColor: 0xd97706,
    accentColor: 0x65a30d,
  },
};

export const DAILY_QUEST_POOL: QuestDef[] = [
  {
    id: 'q_flips',
    title: 'Land 4 Air Flips',
    metric: 'flips',
    target: 4,
    rewardCoins: 140,
    rewardGems: 2,
  },
  {
    id: 'q_nearmiss',
    title: 'Score 5 Near Misses',
    metric: 'nearMisses',
    target: 5,
    rewardCoins: 160,
    rewardGems: 2,
  },
  {
    id: 'q_snowmen',
    title: 'Smash 6 Snowmen',
    metric: 'snowmen',
    target: 6,
    rewardCoins: 120,
    rewardGems: 1,
  },
  {
    id: 'q_coins',
    title: 'Collect 80 Coins',
    metric: 'coins',
    target: 80,
    rewardCoins: 180,
    rewardGems: 3,
  },
  {
    id: 'q_distance',
    title: 'Surf 1,800m Total',
    metric: 'distance',
    target: 1800,
    rewardCoins: 200,
    rewardGems: 3,
  },
];

export const DAILY_GIFTS: { day: number; coins: number; gems: number; label: string }[] = [
  { day: 1, coins: 100, gems: 1, label: 'Day 1 Welcome' },
  { day: 2, coins: 150, gems: 2, label: 'Day 2 Wax Boost' },
  { day: 3, coins: 200, gems: 3, label: 'Day 3 Snow Chest' },
  { day: 4, coins: 250, gems: 4, label: 'Day 4 Rocket Stash' },
  { day: 5, coins: 350, gems: 5, label: 'Day 5 Frost Vault' },
  { day: 6, coins: 450, gems: 6, label: 'Day 6 Glacier Crate' },
  { day: 7, coins: 750, gems: 12, label: 'Day 7 Royal Chest' },
];

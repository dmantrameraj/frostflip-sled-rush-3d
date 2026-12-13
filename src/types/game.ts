export type BiomeId = 'alpine' | 'city' | 'halfpipe' | 'canyon';

export type SceneryId = 'forest_animals' | 'riverside_forest' | 'city_skyline' | 'canyon_river';

export type WeatherId =
  | 'crisp_snow'
  | 'gusty_blizzard'
  | 'thunderstorm'
  | 'aurora_night'
  | 'dust_squall'
  | 'neon_storm'
  | 'blizzard_whiteout'
  | 'supercell'
  | 'cryo_gale'
  | 'midnight_blackout'
  | 'polar_vortex'
  | 'magma_eclipse';

export type GameMode = 'level' | 'endless';

export type GamePhase =
  | 'menu'
  | 'slingshot'
  | 'playing'
  | 'paused'
  | 'crashed'
  | 'finished';

export type UpgradeKey = 'slingshot' | 'speed' | 'boost' | 'magnet';

export type SledId = 'saucer' | 'wing_rocket' | 'prop_jet' | 'cyber_hover';

export type SkinId = 'tux' | 'fox' | 'polar' | 'dragon' | 'bot' | 'ninja' | 'crown';

export type CharacterSpecies = 'penguin' | 'fox' | 'bear' | 'dragon' | 'bot';

export interface SledDef {
  id: SledId;
  name: string;
  tagline: string;
  costCoins: number;
  speedBonus: number;
  steerBonus: number;
  boostBonus: number;
  primaryColor: number;
  accentColor: number;
  hasWings: boolean;
  hasRockets: boolean;
  hasPropeller: boolean;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  species: CharacterSpecies;
  tagline: string;
  unlockStage?: number;
  costCoins: number;
  costGems?: number;
  bodyColor: number;
  hatColor: number;
}

export interface LevelDef {
  id: number;
  name: string;
  biome: BiomeId;
  weather: WeatherId;
  scenery?: SceneryId;
  lengthMeters: number;
  baseSpeed: number;
  maxSpeed: number;
  hazardDensity: number;
  starThresholds: [number, number, number]; // score thresholds for 1, 2, 3 stars
  rewardCoins: number;
  description: string;
}

export type ObstacleKind =
  | 'pine'
  | 'rock'
  | 'snowman' // smashable bonus!
  | 'cabin'
  | 'hydrant'
  | 'car'
  | 'train'
  | 'cactus'
  | 'windmill'
  | 'teepee'
  | 'sign_frogs'
  | 'ramp'
  | 'boost_pad'
  | 'ring'
  | 'rail'
  | 'coin';

export interface TrackItem {
  id: number;
  kind: ObstacleKind;
  z: number; // forward distance from 0
  x: number; // lateral position in [-trackHalfWidth, +trackHalfWidth]
  y: number;
  width: number;
  height: number;
  depth: number;
  smashable?: boolean;
  movingSpeedX?: number;
  movingRangeX?: number;
  phaseOffset?: number;
  collected?: boolean;
  smashed?: boolean;
  nearMissed?: boolean;
}

export interface BiomeSegment {
  startZ: number;
  endZ: number;
  biome: BiomeId;
  isHalfPipe: boolean;
}

export interface QuestDef {
  id: string;
  title: string;
  metric: 'flips' | 'nearMisses' | 'coins' | 'distance' | 'snowmen' | 'runs';
  target: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface QuestProgress {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface SaveData {
  version: number;
  coins: number;
  gems: number;
  unlockedLevels: number;
  levelStars: Record<number, number>;
  bestEndlessMeters: number;
  bestEndlessScore: number;
  totalRuns: number;
  upgrades: Record<UpgradeKey, number>;
  ownedSleds: SledId[];
  equippedSled: SledId;
  ownedSkins: SkinId[];
  equippedSkin: SkinId;
  noAds: boolean;
  muted: boolean;
  notificationsEnabled: boolean;
  notificationsPrompted: boolean;
  referralCode: string;
  referredByCode?: string;
  referralCount: number;
  claimedReferralTiers: number[];
  vipJoined?: boolean;
  vipEmail?: string;
  vipPhone?: string;
  vipConsentAt?: string;
  vipPendingSync?: boolean;
  lastGiftDayIndex: number;
  lastGiftClaimDate: string; // YYYY-MM-DD
  questsDate: string;
  quests: QuestProgress[];
}

export interface RunTelemetry {
  mode: GameMode;
  levelId: number;
  biome: BiomeId;
  distanceMeters: number;
  targetMeters: number;
  progressPct: number;
  speedKmh: number;
  rpm: number;
  coinsCollected: number;
  score: number;
  flipsLanded: number;
  airTimeTotal: number;
  currentAirTime: number;
  nearMisses: number;
  snowmenSmashed: number;
  comboMultiplier: number;
  boostCharge: number; // 0..100
  isBoosting: boolean;
  slingshotPower: number; // 0..100
  isSweetSpotLaunch: boolean;
  reviveUsed: boolean;
  avalancheGapMeters: number;
}

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface AnalyticsSummary {
  runsStarted: number;
  runsCompleted: number;
  crashes: number;
  revivesUsed: number;
  rewardedAdsWatched: number;
  upgradesBought: number;
  totalDistanceMeters: number;
  crashReasons: Record<string, number>;
}

export interface CalloutEvent {
  text: string;
  subtext?: string;
  tone: 'gold' | 'cyan' | 'green' | 'danger';
}

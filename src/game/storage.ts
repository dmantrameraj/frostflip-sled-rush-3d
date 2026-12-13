import {
  DAILY_GIFTS,
  DAILY_QUEST_POOL,
  LEVELS,
  SKINS,
  SLEDS,
  UPGRADE_META,
  getUpgradeCost,
} from './config';
import { generateReferralCode } from './referrals';
import type {
  QuestDef,
  RunTelemetry,
  SaveData,
  SkinId,
  SledId,
  UpgradeKey,
} from '../types/game';

const STORAGE_KEY = 'frostflip_sled_rush_v1';

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultSave(dateStr = todayKey()): SaveData {
  return {
    version: 1,
    coins: 150,
    gems: 5,
    unlockedLevels: 1,
    levelStars: {},
    bestEndlessMeters: 0,
    bestEndlessScore: 0,
    totalRuns: 0,
    upgrades: {
      slingshot: 1,
      speed: 1,
      boost: 1,
      magnet: 1,
    },
    ownedSleds: ['saucer'],
    equippedSled: 'saucer',
    ownedSkins: ['tux'],
    equippedSkin: 'tux',
    noAds: false,
    muted: false,
    notificationsEnabled: false,
    notificationsPrompted: false,
    referralCode: generateReferralCode(),
    referredByCode: undefined,
    referralCount: 0,
    claimedReferralTiers: [],
    vipJoined: false,
    vipPendingSync: false,
    lastGiftDayIndex: 0,
    lastGiftClaimDate: '',
    questsDate: dateStr,
    quests: DAILY_QUEST_POOL.slice(0, 3).map((q) => ({
      id: q.id,
      progress: 0,
      claimed: false,
    })),
  };
}

export function normalizeSave(raw: Partial<SaveData> | null | undefined, dateStr = todayKey()): SaveData {
  const base = createDefaultSave(dateStr);
  if (!raw) return base;

  const validSkinIds = new Set<string>(SKINS.map((s) => s.id));
  const filteredSkins = (Array.isArray(raw.ownedSkins) ? raw.ownedSkins : base.ownedSkins).filter((id) =>
    validSkinIds.has(id),
  );
  const safeEquippedSkin = validSkinIds.has(raw.equippedSkin ?? '')
    ? (raw.equippedSkin as SkinId)
    : base.equippedSkin;

  const merged: SaveData = {
    ...base,
    ...raw,
    upgrades: {
      ...base.upgrades,
      ...(raw.upgrades ?? {}),
    },
    levelStars: { ...(raw.levelStars ?? {}) },
    ownedSleds: Array.isArray(raw.ownedSleds) && raw.ownedSleds.length ? raw.ownedSleds : base.ownedSleds,
    ownedSkins: filteredSkins.length ? filteredSkins : base.ownedSkins,
    equippedSkin: safeEquippedSkin,
    referralCode: raw.referralCode || base.referralCode,
    referralCount: typeof raw.referralCount === 'number' ? raw.referralCount : 0,
    claimedReferralTiers: Array.isArray(raw.claimedReferralTiers) ? raw.claimedReferralTiers : [],
    vipJoined: Boolean(raw.vipJoined),
    vipEmail: typeof raw.vipEmail === 'string' ? raw.vipEmail : undefined,
    vipPhone: typeof raw.vipPhone === 'string' ? raw.vipPhone : undefined,
    vipConsentAt: typeof raw.vipConsentAt === 'string' ? raw.vipConsentAt : undefined,
    vipPendingSync: Boolean(raw.vipPendingSync),
    quests: Array.isArray(raw.quests) && raw.quests.length ? raw.quests : base.quests,
  };

  if (merged.questsDate !== dateStr) {
    merged.questsDate = dateStr;
    merged.quests = DAILY_QUEST_POOL.slice(0, 3).map((q) => ({
      id: q.id,
      progress: 0,
      claimed: false,
    }));
  }

  return merged;
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    return normalizeSave(JSON.parse(raw) as Partial<SaveData>);
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

export function purchaseUpgrade(save: SaveData, key: UpgradeKey): boolean {
  const cur = save.upgrades[key];
  if (cur >= UPGRADE_META[key].maxLevel) return false;
  const cost = getUpgradeCost(key, cur);
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.upgrades[key] = cur + 1;
  return true;
}

export function buyOrEquipSled(save: SaveData, sledId: SledId): 'equipped' | 'bought' | 'insufficient' {
  if (save.ownedSleds.includes(sledId)) {
    save.equippedSled = sledId;
    return 'equipped';
  }
  const def = SLEDS.find((s) => s.id === sledId);
  if (!def || save.coins < def.costCoins) return 'insufficient';
  save.coins -= def.costCoins;
  save.ownedSleds.push(sledId);
  save.equippedSled = sledId;
  return 'bought';
}

export function buyOrEquipSkin(save: SaveData, skinId: SkinId): 'equipped' | 'bought' | 'insufficient' {
  if (save.ownedSkins.includes(skinId)) {
    save.equippedSkin = skinId;
    return 'equipped';
  }
  const def = SKINS.find((s) => s.id === skinId);
  if (!def) return 'insufficient';
  if (save.coins < def.costCoins || (def.costGems && save.gems < def.costGems)) {
    return 'insufficient';
  }
  save.coins -= def.costCoins;
  if (def.costGems) save.gems -= def.costGems;
  save.ownedSkins.push(skinId);
  save.equippedSkin = skinId;
  return 'bought';
}

export function canClaimDailyGift(save: SaveData, dateStr = todayKey()): boolean {
  return save.lastGiftClaimDate !== dateStr;
}

export function claimDailyGift(save: SaveData, dateStr = todayKey()): { coins: number; gems: number; day: number } | null {
  if (!canClaimDailyGift(save, dateStr)) return null;
  const nextIndex = save.lastGiftDayIndex % DAILY_GIFTS.length;
  const gift = DAILY_GIFTS[nextIndex];
  save.coins += gift.coins;
  save.gems += gift.gems;
  save.lastGiftDayIndex = (nextIndex + 1) % DAILY_GIFTS.length;
  save.lastGiftClaimDate = dateStr;
  return { coins: gift.coins, gems: gift.gems, day: gift.day };
}

export function applyRunToSave(
  save: SaveData,
  run: RunTelemetry,
  finishedLevel: boolean,
  coinMultiplier = 1,
): {
  earnedCoins: number;
  starsEarned: number;
  newBestEndless: boolean;
  unlockedCharacter: string | null;
} {
  save.totalRuns += 1;
  let starsEarned = 0;
  let bonusCoins = 0;
  let newBestEndless = false;
  let unlockedCharacter: string | null = null;

  if (run.mode === 'level' && finishedLevel) {
    const levelDef = LEVELS.find((l) => l.id === run.levelId);
    if (levelDef) {
      for (const threshold of levelDef.starThresholds) {
        if (run.score >= threshold) starsEarned += 1;
      }
      starsEarned = Math.max(1, starsEarned);
      const prevStars = save.levelStars[run.levelId] ?? 0;
      if (starsEarned > prevStars) {
        save.levelStars[run.levelId] = starsEarned;
      }
      if (prevStars === 0) {
        bonusCoins = levelDef.rewardCoins;
      } else {
        bonusCoins = Math.round(levelDef.rewardCoins * 0.35);
      }
      if (run.levelId >= save.unlockedLevels && run.levelId < LEVELS.length) {
        save.unlockedLevels = run.levelId + 1;
      }
    }

    // Unlock milestone characters automatically as stages are completed!
    for (const sk of SKINS) {
      if (sk.unlockStage && run.levelId >= sk.unlockStage && !save.ownedSkins.includes(sk.id)) {
        save.ownedSkins.push(sk.id);
        unlockedCharacter = sk.name;
      }
    }
  }

  if (run.mode === 'endless') {
    const dist = Math.floor(run.distanceMeters);
    if (dist > save.bestEndlessMeters) {
      save.bestEndlessMeters = dist;
      newBestEndless = true;
    }
    if (run.score > save.bestEndlessScore) {
      save.bestEndlessScore = run.score;
    }
  }

  const earnedCoins = Math.round((run.coinsCollected + bonusCoins) * coinMultiplier);
  save.coins += earnedCoins;

  // Update daily quests
  const questDefs = new Map<string, QuestDef>(DAILY_QUEST_POOL.map((q) => [q.id, q]));
  for (const qp of save.quests) {
    const def = questDefs.get(qp.id);
    if (!def || qp.claimed) continue;
    let delta = 0;
    if (def.metric === 'flips') delta = run.flipsLanded;
    else if (def.metric === 'nearMisses') delta = run.nearMisses;
    else if (def.metric === 'coins') delta = run.coinsCollected;
    else if (def.metric === 'distance') delta = Math.floor(run.distanceMeters);
    else if (def.metric === 'snowmen') delta = run.snowmenSmashed;
    else if (def.metric === 'runs') delta = 1;
    qp.progress = Math.min(def.target, qp.progress + delta);
  }

  return { earnedCoins, starsEarned, newBestEndless, unlockedCharacter };
}

export function claimQuest(save: SaveData, questId: string): { coins: number; gems: number } | null {
  const def = DAILY_QUEST_POOL.find((q) => q.id === questId);
  const qp = save.quests.find((q) => q.id === questId);
  if (!def || !qp || qp.claimed || qp.progress < def.target) return null;
  qp.claimed = true;
  save.coins += def.rewardCoins;
  save.gems += def.rewardGems;
  return { coins: def.rewardCoins, gems: def.rewardGems };
}

import { describe, expect, it } from 'vitest';
import { sound } from './audio';
import { LEVELS, TRACK_HALF_WIDTH, WEATHER_PROFILES, getUpgradeCost } from './config';
import { sampleGhostPosition } from './ghost';
import {
  VIP_REWARD_COINS,
  VIP_REWARD_GEMS,
  submitVipLead,
  validateVipLead,
} from './leads';
import { monetization } from './monetization';
import { buildReminderPayloads } from './notifications';
import {
  claimReferralTier,
  generateReferralCode,
  redeemReferralCode,
} from './referrals';
import {
  applyRunToSave,
  buyOrEquipSled,
  claimDailyGift,
  claimQuest,
  createDefaultSave,
  purchaseUpgrade,
} from './storage';
import { generateTrackChunk, getEndlessBiomeForChunk } from './trackGenerator';
import {
  computePropellerDelta,
  computeTargetRpm,
  getSlingshotArcPoint,
  getSlingshotSweetSpotMin,
  stepWeatherIntensity,
  wrapLocalCoord,
} from './weatherRpm';
import type { GhostSample, RunTelemetry } from '../types/game';

describe('trackGenerator & levels', () => {
  it('places starter coins, ramps, rings, and rails cleanly within track bounds', () => {
    const chunk = generateTrackChunk({
      startZ: 0,
      endZ: 800,
      startId: 1,
      biome: 'alpine',
      density: 0.95,
      seed: 12345,
    });

    expect(chunk.items.length).toBeGreaterThan(40);
    for (const item of chunk.items) {
      expect(item.z).toBeGreaterThanOrEqual(0);
      expect(item.z).toBeLessThanOrEqual(800);
      expect(Math.abs(item.x)).toBeLessThanOrEqual(TRACK_HALF_WIDTH);
    }
    expect(chunk.items.some((i) => i.kind === 'ramp')).toBe(true);
    expect(chunk.items.some((i) => i.kind === 'coin')).toBe(true);
    expect(chunk.items.some((i) => i.kind === 'ring' || i.kind === 'rail')).toBe(true);
  });

  it('has 12 progressively longer stages across biomes with unique weather profiles and hard phases 9-12', () => {
    expect(LEVELS.length).toBe(12);
    const weathers = new Set(LEVELS.map((l) => l.weather));
    expect(weathers.size).toBe(12);
    for (const lvl of LEVELS) {
      expect(WEATHER_PROFILES[lvl.weather]).toBeDefined();
    }
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].lengthMeters).toBeGreaterThan(LEVELS[i - 1].lengthMeters);
      expect(LEVELS[i].hazardDensity).toBeGreaterThan(LEVELS[i - 1].hazardDensity);
      expect(LEVELS[i].maxSpeed).toBeGreaterThan(LEVELS[i - 1].maxSpeed);
    }
    expect(LEVELS[8].hazardDensity).toBeGreaterThanOrEqual(1.45);
  });

  it('rotates biomes in endless mode', () => {
    expect(getEndlessBiomeForChunk(0)).toBe('alpine');
    expect(getEndlessBiomeForChunk(1)).toBe('city');
    expect(getEndlessBiomeForChunk(2)).toBe('halfpipe');
    expect(getEndlessBiomeForChunk(3)).toBe('canyon');
    expect(getEndlessBiomeForChunk(4)).toBe('alpine');
  });
});

describe('ghost interpolation', () => {
  it('interpolates ghost position smoothly between recorded samples', () => {
    const samples: GhostSample[] = [
      { t: 0, x: 0, y: 0, z: 0 },
      { t: 1, x: 2, y: -1, z: 30 },
      { t: 2, x: -2, y: -2, z: 60 },
    ];
    const mid = sampleGhostPosition(samples, 0.5);
    expect(mid).not.toBeNull();
    expect(mid?.x).toBeCloseTo(1, 3);
    expect(mid?.z).toBeCloseTo(15, 3);
    expect(sampleGhostPosition(samples, 2.5)).toBeNull();
  });
});

describe('progression & economy', () => {
  it('upgrades stats and deducts coins properly', () => {
    const save = createDefaultSave('2026-12-07');
    save.coins = 500;
    const cost = getUpgradeCost('slingshot', 1);
    expect(purchaseUpgrade(save, 'slingshot')).toBe(true);
    expect(save.upgrades.slingshot).toBe(2);
    expect(save.coins).toBe(500 - cost);
  });

  it('unlocks next level, awards stars, and updates daily quests on level completion', () => {
    const save = createDefaultSave('2026-12-07');
    const run: RunTelemetry = {
      mode: 'level',
      levelId: 1,
      biome: 'alpine',
      distanceMeters: 650,
      targetMeters: 650,
      progressPct: 100,
      speedKmh: 96,
      rpm: 4800,
      coinsCollected: 45,
      score: 1600,
      flipsLanded: 4,
      airTimeTotal: 5.2,
      currentAirTime: 0,
      nearMisses: 3,
      snowmenSmashed: 2,
      comboMultiplier: 3,
      boostCharge: 80,
      isBoosting: false,
      slingshotPower: 92,
      isSweetSpotLaunch: true,
      reviveUsed: false,
      avalancheGapMeters: 0,
    };

    const res = applyRunToSave(save, run, true);
    expect(res.starsEarned).toBe(3);
    expect(save.unlockedLevels).toBe(2);
    expect(save.levelStars[1]).toBe(3);
    expect(res.unlockedCharacter).toBeNull();

    // Completing Stage 2 automatically unlocks Kitsune Frost Fox
    const resLv2 = applyRunToSave(save, { ...run, levelId: 2, distanceMeters: 850 }, true);
    expect(resLv2.unlockedCharacter).toBe('Kitsune Frost Fox');
    expect(save.ownedSkins).toContain('fox');

    const questReward = claimQuest(save, 'q_flips');
    expect(questReward).not.toBeNull();
  });

  it('allows buying/equipping sleds and claiming daily gift once per day', () => {
    const save = createDefaultSave('2026-12-07');
    save.coins = 600;
    expect(buyOrEquipSled(save, 'wing_rocket')).toBe('bought');
    expect(save.equippedSled).toBe('wing_rocket');

    const gift1 = claimDailyGift(save, '2026-12-07');
    expect(gift1).not.toBeNull();
    const giftRepeat = claimDailyGift(save, '2026-12-07');
    expect(giftRepeat).toBeNull();
  });

  it('respects fair interstitial frequency and permanent Remove Ads', () => {
    const save = createDefaultSave('2026-12-07');
    save.totalRuns = 1;
    expect(monetization.shouldShowInterstitial(save)).toBe(false);
    save.totalRuns = 3;
    expect(monetization.shouldShowInterstitial(save)).toBe(true);

    monetization.grantRemoveAds(save);
    expect(save.noAds).toBe(true);
    expect(monetization.shouldShowInterstitial(save)).toBe(false);
  });

  it('builds 24h and 48h local reminder payloads tailored to sled progress', () => {
    const save = createDefaultSave('2026-12-07');
    const now = 1_700_000_000_000;
    const payloads = buildReminderPayloads(save, now);
    expect(payloads).toHaveLength(2);
    expect(payloads[0].id).toBe(101);
    expect(payloads[0].triggerAt.getTime()).toBe(now + 24 * 60 * 60 * 1000);
    expect(payloads[1].id).toBe(102);
    expect(payloads[1].triggerAt.getTime()).toBe(now + 48 * 60 * 60 * 1000);
    expect(payloads[1].body).toContain('Twin-Rocket Wing');
  });

  it('redeems a friend referral code once and rejects invalid, duplicate, or self codes', () => {
    const save = createDefaultSave('2026-12-08');
    expect(save.referralCode).toMatch(/^FROST-[A-Z0-9]{4}$/);
    expect(generateReferralCode()).toMatch(/^FROST-[A-Z0-9]{4}$/);

    const badFormat = redeemReferralCode(save, 'BAD');
    expect(badFormat.ok).toBe(false);

    const selfCode = redeemReferralCode(save, save.referralCode);
    expect(selfCode.ok).toBe(false);

    const startCoins = save.coins;
    const startGems = save.gems;
    const okRes = redeemReferralCode(save, 'frost-7k2m');
    expect(okRes).toEqual({ ok: true, coins: 250, gems: 5 });
    expect(save.referredByCode).toBe('FROST-7K2M');
    expect(save.coins).toBe(startCoins + 250);
    expect(save.gems).toBe(startGems + 5);

    const dupRes = redeemReferralCode(save, 'FROST-9P4R');
    expect(dupRes.ok).toBe(false);
  });

  it('unlocks Frost Ninja at 3 friends and Twin-Rocket Wing sled at 5 friends', () => {
    const save = createDefaultSave('2026-12-08');
    expect(claimReferralTier(save, 1)).toBeNull();

    save.referralCount = 3;
    const t1 = claimReferralTier(save, 1);
    expect(t1?.rewardCoins).toBe(300);
    expect(claimReferralTier(save, 1)).toBeNull();

    const t3 = claimReferralTier(save, 3);
    expect(t3?.unlockSkinId).toBe('ninja');
    expect(save.ownedSkins).toContain('ninja');
    expect(claimReferralTier(save, 5)).toBeNull();

    save.referralCount = 5;
    const t5 = claimReferralTier(save, 5);
    expect(t5?.unlockSledId).toBe('wing_rocket');
    expect(save.ownedSleds).toContain('wing_rocket');
  });

  it('scales sled RPM dynamically with phase/boost and guards propeller frame step against aliasing', () => {
    const idleRpm = computeTargetRpm('menu', 0, false, 0);
    const pullRpm = computeTargetRpm('slingshot', 0, false, 80);
    const cruiseRpm = computeTargetRpm('playing', 40, false, 0);
    const boostRpm = computeTargetRpm('playing', 40, true, 0);

    expect(pullRpm).toBeGreaterThan(idleRpm);
    expect(cruiseRpm).toBeGreaterThan(pullRpm);
    expect(boostRpm).toBeGreaterThan(cruiseRpm);
    expect(computePropellerDelta(boostRpm, 0.033)).toBeLessThanOrEqual(0.52);
    expect(computePropellerDelta(0, 0.016)).toBe(0);
  });

  it('ramps weather intensity gradually and wraps local precipitation coordinates cleanly', () => {
    let intensity = 0.18;
    for (let s = 0; s < 10; s++) {
      const next = stepWeatherIntensity(intensity, 1.0, 1.0, 0.16);
      expect(next).toBeGreaterThan(intensity);
      expect(next).toBeLessThanOrEqual(1.0);
      intensity = next;
    }
    expect(wrapLocalCoord(-3.5, -3, 15)).toBeCloseTo(14.5);
    expect(wrapLocalCoord(16.2, -3, 15)).toBeCloseTo(-1.8);
  });

  it('aligns slingshot power arc endpoints/knob cleanly and includes forest, riverside & canyon scenery across levels', () => {
    expect(getSlingshotSweetSpotMin(1)).toBeCloseTo(82.9);
    const left = getSlingshotArcPoint(0);
    const peak = getSlingshotArcPoint(50);
    const right = getSlingshotArcPoint(100);
    expect(left.x).toBeCloseTo(15);
    expect(left.y).toBeCloseTo(76);
    expect(peak.x).toBeCloseTo(80);
    expect(peak.y).toBeCloseTo(11);
    expect(right.x).toBeCloseTo(145);
    expect(right.y).toBeCloseTo(76);

    const sceneries = new Set(LEVELS.map((l) => l.scenery));
    expect(sceneries.has('forest_animals')).toBe(true);
    expect(sceneries.has('riverside_forest')).toBe(true);
    expect(sceneries.has('city_skyline')).toBe(true);
    expect(sceneries.has('canyon_river')).toBe(true);
  });

  it('keeps slingshot sweet-spot bounded and handles audio mute/suspend safely without DOM', () => {
    expect(getSlingshotSweetSpotMin(1)).toBeGreaterThanOrEqual(40);
    expect(getSlingshotSweetSpotMin(5)).toBeLessThan(getSlingshotSweetSpotMin(1));
    expect(() => {
      sound.setMuted(true);
      sound.playThunder();
      sound.playWin();
      sound.suspendIfRunning();
      sound.setMuted(false);
    }).not.toThrow();
  });

  it('validates VIP email, WhatsApp phone, consent, and grants VIP reward strictly once', async () => {
    expect(validateVipLead('bad-email', '+919876543210', true).ok).toBe(false);
    expect(validateVipLead('player@example.com', '12345', true).ok).toBe(false);
    expect(validateVipLead('player@example.com', '+91 98765 43210', false).ok).toBe(false);

    const okCheck = validateVipLead('Player@Example.com', '+91 98765-43210', true);
    expect(okCheck).toEqual({
      ok: true,
      email: 'player@example.com',
      phone: '+919876543210',
    });

    const save = createDefaultSave('2026-12-13');
    const startCoins = save.coins;
    const startGems = save.gems;
    const first = await submitVipLead(save, {
      email: 'Player@Example.com',
      phone: '+91 98765 43210',
      consented: true,
      endpointUrl: '',
    });
    expect(first.ok).toBe(true);
    expect(first.coinsAwarded).toBe(VIP_REWARD_COINS);
    expect(first.gemsAwarded).toBe(VIP_REWARD_GEMS);
    expect(save.coins).toBe(startCoins + VIP_REWARD_COINS);
    expect(save.gems).toBe(startGems + VIP_REWARD_GEMS);
    expect(save.vipJoined).toBe(true);
    expect(save.vipPendingSync).toBe(true);

    const repeat = await submitVipLead(save, {
      email: 'player2@example.com',
      phone: '+919876543211',
      consented: true,
      endpointUrl: '',
    });
    expect(repeat.ok).toBe(true);
    expect(repeat.coinsAwarded).toBe(0);
    expect(save.coins).toBe(startCoins + VIP_REWARD_COINS);
  });
});

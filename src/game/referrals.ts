import type { SaveData, SkinId, SledId } from '../types/game';

export interface ReferralTierDef {
  target: number;
  title: string;
  rewardCoins: number;
  rewardGems: number;
  unlockSkinId?: SkinId;
  unlockSledId?: SledId;
  bonusLabel: string;
}

export const REFERRAL_TIERS: ReferralTierDef[] = [
  {
    target: 1,
    title: '1 Friend Joined',
    rewardCoins: 300,
    rewardGems: 5,
    bonusLabel: '+300 Coins & +5 Gems',
  },
  {
    target: 3,
    title: '3 Friends Joined',
    rewardCoins: 600,
    rewardGems: 10,
    unlockSkinId: 'ninja',
    bonusLabel: '+600 Coins, +10 Gems & Frost Ninja Character',
  },
  {
    target: 5,
    title: '5 Friends Joined',
    rewardCoins: 1200,
    rewardGems: 20,
    unlockSledId: 'wing_rocket',
    bonusLabel: '+1,200 Coins, +20 Gems & Twin-Rocket Wing Sled',
  },
];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferralCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `FROST-${code}`;
}

export function buildInviteMessage(referralCode: string): {
  title: string;
  text: string;
  url: string;
} {
  const url = `https://play.google.com/store/apps/details?id=com.frostflip.sledrush&referrer=${encodeURIComponent(referralCode)}`;
  return {
    title: 'FrostFlip: Sled Rush 3D',
    text: `Surf FrostFlip: Sled Rush 3D with me! Enter my invite code ${referralCode} to start with +250 Coins & +5 Gems!`,
    url,
  };
}

export function redeemReferralCode(
  save: SaveData,
  rawCode: string,
): { ok: true; coins: number; gems: number } | { ok: false; reason: string } {
  if (save.referredByCode) {
    return { ok: false, reason: 'Welcome invite code already redeemed.' };
  }
  const code = rawCode.trim().toUpperCase();
  if (!/^FROST-[A-Z0-9]{4,8}$/.test(code)) {
    return { ok: false, reason: 'Enter a valid code like FROST-7K2M.' };
  }
  if (code === save.referralCode) {
    return { ok: false, reason: 'You cannot redeem your own invite code.' };
  }

  save.referredByCode = code;
  save.coins += 250;
  save.gems += 5;
  return { ok: true, coins: 250, gems: 5 };
}

export function claimReferralTier(
  save: SaveData,
  target: number,
): ReferralTierDef | null {
  const tier = REFERRAL_TIERS.find((t) => t.target === target);
  if (!tier) return null;
  if (save.referralCount < tier.target) return null;
  if (save.claimedReferralTiers.includes(tier.target)) return null;

  save.claimedReferralTiers.push(tier.target);
  save.coins += tier.rewardCoins;
  save.gems += tier.rewardGems;
  if (tier.unlockSkinId && !save.ownedSkins.includes(tier.unlockSkinId)) {
    save.ownedSkins.push(tier.unlockSkinId);
  }
  if (tier.unlockSledId && !save.ownedSleds.includes(tier.unlockSledId)) {
    save.ownedSleds.push(tier.unlockSledId);
  }
  return tier;
}

export async function shareInvite(save: SaveData): Promise<'shared' | 'copied' | 'unavailable'> {
  const msg = buildInviteMessage(save.referralCode);
  const fullText = `${msg.text} ${msg.url}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: msg.title,
        text: msg.text,
        url: msg.url,
      });
      return 'shared';
    } catch {
      // Fall through to clipboard if user cancels or share fails.
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fullText);
      return 'copied';
    } catch {
      return 'unavailable';
    }
  }

  return 'unavailable';
}

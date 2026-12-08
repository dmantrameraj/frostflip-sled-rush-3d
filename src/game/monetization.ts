import type { SaveData } from '../types/game';

export type RewardPlacement = 'double_coins' | 'free_revive' | 'daily_bonus';

export interface AdResult {
  completed: boolean;
  placement: RewardPlacement;
}

/**
 * Clean monetization boundary:
 * - In web/dev builds, simulates a short transparent rewarded preview so all
 *   economy flows can be verified end-to-end without fake broken buttons.
 * - In a Capacitor/Android build, swap the implementation inside showRewardedAd
 *   and purchaseRemoveAds with @capacitor-community/admob & Play Billing.
 */
export class MonetizationService {
  public async showRewardedAd(
    placement: RewardPlacement,
    onTick?: (secondsLeft: number) => void,
  ): Promise<AdResult> {
    const durationSec = 2;
    for (let s = durationSec; s >= 1; s--) {
      onTick?.(s);
      await new Promise((r) => setTimeout(r, 750));
    }
    onTick?.(0);
    return { completed: true, placement };
  }

  public shouldShowInterstitial(save: SaveData): boolean {
    if (save.noAds) return false;
    // Never nag on the first 3 runs; at most once every 3 runs after that.
    if (save.totalRuns < 3) return false;
    return save.totalRuns % 3 === 0;
  }

  public grantRemoveAds(save: SaveData): void {
    save.noAds = true;
    save.gems += 20;
    save.coins += 500;
  }
}

export const monetization = new MonetizationService();

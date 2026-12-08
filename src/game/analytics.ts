import type { AnalyticsSummary } from '../types/game';

const ANALYTICS_KEY = 'frostflip_analytics_v1';

function createEmptyAnalytics(): AnalyticsSummary {
  return {
    runsStarted: 0,
    runsCompleted: 0,
    crashes: 0,
    revivesUsed: 0,
    rewardedAdsWatched: 0,
    upgradesBought: 0,
    totalDistanceMeters: 0,
    crashReasons: {},
  };
}

class AnalyticsTracker {
  private data: AnalyticsSummary;

  constructor() {
    this.data = this.load();
  }

  private load(): AnalyticsSummary {
    try {
      const raw = window.localStorage.getItem(ANALYTICS_KEY);
      if (!raw) return createEmptyAnalytics();
      return {
        ...createEmptyAnalytics(),
        ...(JSON.parse(raw) as Partial<AnalyticsSummary>),
      };
    } catch {
      return createEmptyAnalytics();
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(ANALYTICS_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors.
    }
  }

  public trackRunStart(): void {
    this.data.runsStarted += 1;
    this.save();
  }

  public trackRunEnd(distanceMeters: number, completed: boolean, crashReason?: string): void {
    this.data.totalDistanceMeters += Math.max(0, Math.round(distanceMeters));
    if (completed) {
      this.data.runsCompleted += 1;
    } else if (crashReason) {
      this.data.crashes += 1;
      this.data.crashReasons[crashReason] = (this.data.crashReasons[crashReason] ?? 0) + 1;
    }
    this.save();
  }

  public trackRevive(): void {
    this.data.revivesUsed += 1;
    this.save();
  }

  public trackRewardedAd(): void {
    this.data.rewardedAdsWatched += 1;
    this.save();
  }

  public trackUpgrade(): void {
    this.data.upgradesBought += 1;
    this.save();
  }

  public getSummary(): AnalyticsSummary {
    return {
      ...this.data,
      crashReasons: { ...this.data.crashReasons },
    };
  }

  public reset(): void {
    this.data = createEmptyAnalytics();
    this.save();
  }
}

export const analytics = new AnalyticsTracker();

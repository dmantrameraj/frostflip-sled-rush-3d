import {
  BIOME_VISUALS,
  DAILY_GIFTS,
  DAILY_QUEST_POOL,
  LEVELS,
  SKINS,
  SLEDS,
  UPGRADE_META,
  WEATHER_PROFILES,
  getUpgradeCost,
} from '../game/config';
import { analytics } from '../game/analytics';
import { sound } from '../game/audio';
import {
  VIP_REWARD_COINS,
  VIP_REWARD_GEMS,
  getLeadWebhookUrl,
  submitVipLead,
  syncPendingVipLead,
} from '../game/leads';
import { monetization } from '../game/monetization';
import { notifications, type ReminderPayload } from '../game/notifications';
import {
  REFERRAL_TIERS,
  claimReferralTier,
  redeemReferralCode,
  shareInvite,
} from '../game/referrals';
import {
  getSlingshotArcPoint,
  getSlingshotSweetSpotMin,
} from '../game/weatherRpm';
import {
  applyRunToSave,
  buyOrEquipSkin,
  buyOrEquipSled,
  canClaimDailyGift,
  claimDailyGift,
  claimQuest,
  createDefaultSave,
  persistSave,
  purchaseUpgrade,
} from '../game/storage';
import type { SledRushEngine } from '../game/engine';
import type {
  CalloutEvent,
  GameMode,
  GamePhase,
  RunTelemetry,
  SaveData,
  SkinId,
  SledId,
  UpgradeKey,
} from '../types/game';
import { ICONS } from './icons';

type ActiveModal = 'none' | 'garage' | 'quests' | 'shop' | 'refer' | 'vip' | 'stats' | 'ad_preview';

export class AppUI {
  private root: HTMLElement;
  private engine: SledRushEngine;
  private save: SaveData;

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'level';
  private selectedLevel = 1;
  private modal: ActiveModal = 'none';
  private garageTab: 'upgrades' | 'sleds' | 'skins' = 'sleds';
  private previewedSledId: SledId | null = null;
  private previewedSkinId: SkinId | null = null;

  private telemetry: RunTelemetry;
  private callout: CalloutEvent | null = null;
  private calloutTimer: number | null = null;

  private lastRunSummary: {
    finishedLevel: boolean;
    earnedCoins: number;
    starsEarned: number;
    newBestEndless: boolean;
    unlockedCharacter: string | null;
    doubled: boolean;
  } | null = null;

  private adCountdownText = '';
  private intermissionNotice = '';
  private notifPreview: ReminderPayload | null = null;
  private notifPreviewTimer: number | null = null;
  private referralStatusMsg = '';
  private referralStatusOk = true;
  private vipStatusMsg = '';
  private vipStatusOk = true;
  private vipSubmitting = false;
  private vipDraftEmail = '';
  private vipDraftPhone = '';
  private vipDraftConsent = false;

  constructor(root: HTMLElement, engine: SledRushEngine, save: SaveData) {
    this.root = root;
    this.engine = engine;
    this.save = save;
    this.selectedLevel = Math.min(LEVELS.length, save.unlockedLevels);
    this.telemetry = engine.getTelemetry();
    sound.setMuted(save.muted);
    void notifications.syncSchedules(this.save);
    void syncPendingVipLead(this.save).then((synced) => {
      if (synced) persistSave(this.save);
    });
    this.render();
  }

  public onPhaseChange(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'slingshot' || phase === 'playing') {
      this.lastRunSummary = null;
      this.engine.setGarageShowcase(false);
    }
    this.render();
  }

  public onTelemetry(t: RunTelemetry): void {
    this.telemetry = t;
    if (this.phase === 'slingshot' || this.phase === 'playing') {
      this.updateLiveHud();
    }
  }

  public onCallout(c: CalloutEvent): void {
    this.callout = c;
    if (this.calloutTimer) window.clearTimeout(this.calloutTimer);
    this.calloutTimer = window.setTimeout(() => {
      this.callout = null;
      this.renderCallout();
    }, 1300);
    this.renderCallout();
  }

  public onFinishRun(finishedLevel: boolean): void {
    const res = applyRunToSave(this.save, this.telemetry, finishedLevel, 1);
    persistSave(this.save);
    this.lastRunSummary = {
      finishedLevel,
      ...res,
      doubled: false,
    };
    this.intermissionNotice = monetization.shouldShowInterstitial(this.save)
      ? 'Fair Ad Break Slot (Every 3 Runs • Removable)'
      : '';
    void notifications.syncSchedules(this.save);
    this.render();
  }

  private renderCallout(): void {
    const el = this.root.querySelector<HTMLElement>('#callout-slot');
    if (!el) return;
    if (!this.callout) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = `
      <div class="callout-toast">
        <div class="callout-main ${this.callout.tone}">${this.callout.text}</div>
        ${this.callout.subtext ? `<div class="callout-sub">${this.callout.subtext}</div>` : ''}
      </div>
    `;
  }

  private updateLiveHud(): void {
    const distEl = this.root.querySelector<HTMLElement>('#hud-dist');
    const coinsEl = this.root.querySelector<HTMLElement>('#hud-coins');
    const speedEl = this.root.querySelector<HTMLElement>('#hud-speed');
    const rpmEl = this.root.querySelector<HTMLElement>('#hud-rpm');
    const comboEl = this.root.querySelector<HTMLElement>('#hud-combo');
    const avEl = this.root.querySelector<HTMLElement>('#hud-av');
    const fillEl = this.root.querySelector<HTMLElement>('#progress-fill');
    const pctTag = this.root.querySelector<HTMLElement>('#progress-pct');
    const boostBtn = this.root.querySelector<HTMLButtonElement>('#boost-btn');
    const boostRing = this.root.querySelector<SVGCircleElement>('#boost-ring-arc');
    const slingPct = this.root.querySelector<HTMLElement>('#slingshot-pct');
    const slingArc = this.root.querySelector<SVGPathElement>('#slingshot-arc-fg');
    const slingKnob = this.root.querySelector<SVGCircleElement>('#slingshot-knob');

    if (distEl) {
      distEl.textContent = `${this.telemetry.distanceMeters}m`;
    }
    if (coinsEl) {
      coinsEl.textContent = String(this.telemetry.coinsCollected);
    }
    if (speedEl) {
      speedEl.textContent =
        this.telemetry.currentAirTime > 0.1
          ? `AIR ${this.telemetry.currentAirTime.toFixed(1)}s`
          : `${this.telemetry.speedKmh} KM/H`;
    }
    if (rpmEl) {
      rpmEl.textContent = `${this.telemetry.rpm} RPM`;
    }
    if (comboEl) {
      if (this.telemetry.comboMultiplier > 1) {
        comboEl.style.display = 'inline-block';
        comboEl.textContent = `${this.telemetry.comboMultiplier}X`;
      } else {
        comboEl.style.display = 'none';
      }
    }
    if (avEl) {
      if (this.telemetry.mode === 'endless') {
        avEl.style.display = 'inline';
        avEl.textContent = `AV ${this.telemetry.avalancheGapMeters}m`;
      } else {
        avEl.style.display = 'none';
      }
    }
    if (fillEl && pctTag) {
      fillEl.style.height = `${this.telemetry.progressPct}%`;
      pctTag.textContent = `${this.telemetry.progressPct}%`;
    }
    if (boostBtn && boostRing) {
      const pct = Math.min(100, Math.max(0, this.telemetry.boostCharge));
      const circum = 175.9;
      boostRing.style.strokeDashoffset = `${circum - (circum * pct) / 100}`;
      boostBtn.classList.toggle('ready', pct >= 35 || this.telemetry.isBoosting);
    }
    if (slingPct) {
      slingPct.textContent = `${Math.round(this.telemetry.slingshotPower)}%`;
    }
    if (slingArc) {
      const p = Math.min(100, Math.max(0, this.telemetry.slingshotPower));
      const sweetMin = getSlingshotSweetSpotMin(this.save.upgrades.slingshot);
      slingArc.style.strokeDashoffset = `${100 - p}`;
      slingArc.style.opacity = p < 0.5 ? '0' : '1';
      slingArc.style.stroke = p >= sweetMin ? '#facc15' : '#22d3ee';
      if (slingKnob) {
        const pt = getSlingshotArcPoint(p);
        slingKnob.setAttribute('cx', pt.x.toFixed(1));
        slingKnob.setAttribute('cy', pt.y.toFixed(1));
        slingKnob.style.fill = p >= sweetMin ? '#facc15' : '#22d3ee';
      }
    }
  }

  private renderTopBar(): string {
    return `
      <div class="top-bar interactive">
        <div class="pill-group">
          <div class="nb-pill">${ICONS.coin} ${this.save.coins}</div>
          <div class="nb-pill">${ICONS.gem} ${this.save.gems}</div>
        </div>
        <div class="pill-group">
          ${
            this.phase === 'menu'
              ? `<button class="nb-icon-btn" id="btn-notif" title="Local Reminders">${this.save.notificationsEnabled ? ICONS.bellOn : ICONS.bellOff}</button>
                 <button class="nb-icon-btn" id="btn-stats" title="QA &amp; Funnel Stats">${ICONS.sliders}</button>`
              : ''
          }
          <button class="nb-icon-btn" id="btn-mute" title="Toggle Sound">${this.save.muted ? ICONS.soundOff : ICONS.soundOn}</button>
          ${
            this.phase === 'playing' || this.phase === 'paused'
              ? `<button class="nb-icon-btn" id="btn-pause" title="Pause">${this.phase === 'paused' ? ICONS.play : ICONS.pause}</button>`
              : ''
          }
          ${
            this.phase === 'playing' || this.phase === 'slingshot' || this.phase === 'paused'
              ? `<button class="nb-icon-btn" id="btn-restart" title="Restart">${ICONS.restart}</button>
                 <button class="nb-icon-btn" id="btn-home" title="Menu">${ICONS.home}</button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  private renderMenu(): string {
    const levelDef = LEVELS.find((l) => l.id === this.selectedLevel) ?? LEVELS[0];
    const hasGift = canClaimDailyGift(this.save);
    const hasClaimableQuest = this.save.quests.some((q) => {
      const def = DAILY_QUEST_POOL.find((d) => d.id === q.id);
      return def && !q.claimed && q.progress >= def.target;
    });
    const hasClaimableReferral = REFERRAL_TIERS.some(
      (t) =>
        this.save.referralCount >= t.target &&
        !this.save.claimedReferralTiers.includes(t.target),
    );

    const nextLockedSled = SLEDS.find((s) => !this.save.ownedSleds.includes(s.id));
    const sledUnlockReady = nextLockedSled ? this.save.coins >= nextLockedSled.costCoins : false;
    const sledPct = nextLockedSled
      ? Math.min(100, Math.round((this.save.coins / nextLockedSled.costCoins) * 100))
      : 100;

    return `
      <div class="menu-overlay">
        ${this.renderTopBar()}

        ${
          this.modal === 'none'
            ? `
            <div class="brand-hero">
              <span class="brand-badge">${ICONS.bolt} ZERO ENERGY LIMITS</span>
              <h1 class="brand-title">FROSTFLIP<br/>SLED RUSH</h1>
              <p class="brand-sub">Slingshot • Flip Combos • Ghost Races</p>
            </div>

            <div class="panel-card">
              <div class="mode-tabs">
                <button class="tab-btn ${this.mode === 'level' ? 'active' : ''}" id="mode-level">Stages (1–${LEVELS.length})</button>
                <button class="tab-btn ${this.mode === 'endless' ? 'active' : ''}" id="mode-endless">Avalanche Endless</button>
              </div>

              ${
                this.mode === 'level'
                  ? `
                  <div class="level-strip">
                    ${LEVELS.map((lvl) => {
                      const unlocked = lvl.id <= this.save.unlockedLevels;
                      const stars = this.save.levelStars[lvl.id] ?? 0;
                      const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
                      const isHard = lvl.id > 8;
                      return `
                        <button
                          class="level-chip ${this.selectedLevel === lvl.id ? 'selected' : ''} ${unlocked ? '' : 'locked'} ${isHard ? 'hard-phase' : ''}"
                          data-level="${lvl.id}"
                          ${unlocked ? '' : 'disabled'}
                        >
                          <div>Lv ${lvl.id}${isHard ? ' <span class="hard-tag">HARD</span>' : ''}</div>
                          <div style="font-size:10px;color:#0284c7">${BIOME_VISUALS[lvl.biome].label.split(' ')[0]}</div>
                          <div style="color:#b45309;font-size:11px;display:flex;justify-content:center;align-items:center;gap:2px">${unlocked ? starStr : ICONS.lock}</div>
                        </button>
                      `;
                    }).join('')}
                  </div>
                  <div style="font-size:12px;color:#334155;margin-top:6px;font-weight:600">
                    <strong style="color:#0f172a">${levelDef.name}</strong> (${levelDef.lengthMeters}m • <span style="color:#0284c7;font-weight:800">${WEATHER_PROFILES[levelDef.weather].label}</span>) — ${levelDef.description}
                  </div>
                  `
                  : `
                  <div style="padding:10px;background:#f8fafc;border:2px solid #0f172a;border-radius:12px;font-size:12px;color:#0f172a;">
                    <strong>Avalanche Endless Mode</strong><br/>
                    Outrun the roaring avalanche across rotating biomes. Best: <b>${this.save.bestEndlessMeters}m</b> (Score ${this.save.bestEndlessScore})
                  </div>
                  `
              }

              <div class="sled-quick-bar">
                <div style="flex:1;min-width:0">
                  <div class="sled-quick-label">
                    ${ICONS.garage}
                    <span>${(SLEDS.find((s) => s.id === this.save.equippedSled) ?? SLEDS[0]).name}</span>
                  </div>
                  ${
                    nextLockedSled
                      ? `
                      <div style="font-size:10px;color:#475569;font-weight:800;margin-top:2px">
                        ${
                          sledUnlockReady
                            ? `<span style="color:#15803d">Next: ${nextLockedSled.name} READY TO UNLOCK!</span>`
                            : `Next: ${nextLockedSled.name} (${Math.max(0, nextLockedSled.costCoins - this.save.coins)} coins left)`
                        }
                      </div>
                      <div class="coin-progress-track"><div class="coin-progress-fill" style="width:${sledPct}%"></div></div>
                      `
                      : `<div style="font-size:10px;color:#0284c7;font-weight:800;margin-top:2px">All Sleds Unlocked!</div>`
                  }
                </div>
                <div class="sled-quick-actions">
                  ${
                    this.save.ownedSleds.length > 1
                      ? `<button class="mini-pill-btn" id="btn-cycle-sled">Switch</button>`
                      : ''
                  }
                  <button class="mini-pill-btn ${sledUnlockReady ? 'ready' : 'accent'}" id="btn-choose-sled">
                    ${sledUnlockReady ? 'Unlock Sled!' : 'Change Sled'}
                  </button>
                </div>
              </div>

              <button class="primary-cta" id="btn-play">
                ${ICONS.play}
                <span>${this.mode === 'level' ? `SLIDE STAGE ${this.selectedLevel}` : 'RUN ENDLESS AVALANCHE'}</span>
              </button>

              <div class="action-dock">
                <button class="dock-btn" id="open-garage">${ICONS.garage} Garage</button>
                <button class="dock-btn" id="open-quests">
                  ${ICONS.gift} Quests
                  ${hasGift || hasClaimableQuest ? '<span class="dock-dot"></span>' : ''}
                </button>
                <button class="dock-btn" id="open-refer">
                  ${ICONS.share} Refer
                  ${hasClaimableReferral ? '<span class="dock-dot"></span>' : ''}
                </button>
                <button class="dock-btn" id="open-shop">${ICONS.store} Store</button>
              </div>
              <div class="brand-footer">FrostFlip by MTS • by Meraj Tech Service</div>
            </div>
            `
            : '<div></div>'
        }
      </div>
    `;
  }

  private renderGameplayHud(): string {
    const circum = 175.9;
    const pct = Math.min(100, Math.max(0, this.telemetry.boostCharge));
    const dashOffset = circum - (circum * pct) / 100;

    return `
      ${this.renderTopBar()}
      <div class="hud-center">
        <div class="hud-side-telemetry">
          <div class="dist-readout" id="hud-dist">${this.telemetry.distanceMeters}m</div>
          <div class="hud-meta-strip" id="hud-sub">
            ${ICONS.coin}<span id="hud-coins">${this.telemetry.coinsCollected}</span><span>•</span><span id="hud-speed">${this.telemetry.speedKmh} KM/H</span><span>•</span><span id="hud-rpm">${this.telemetry.rpm} RPM</span><span class="combo-chip" id="hud-combo" style="display:${this.telemetry.comboMultiplier > 1 ? 'inline-block' : 'none'}">${this.telemetry.comboMultiplier}X</span><span id="hud-av" style="display:${this.telemetry.mode === 'endless' ? 'inline' : 'none'}">AV ${this.telemetry.avalancheGapMeters}m</span>
          </div>
        </div>

        ${
          this.telemetry.mode === 'level'
            ? `
            <div class="progress-side-wrap">
              <div class="progress-hairline">
                <div class="progress-hairline-fill" id="progress-fill" style="height:${this.telemetry.progressPct}%"></div>
              </div>
              <span class="progress-pct-tag" id="progress-pct">${this.telemetry.progressPct}%</span>
            </div>
            `
            : ''
        }

        <div id="callout-slot"></div>

        ${
          this.phase === 'slingshot'
            ? (() => {
                const power = Math.min(100, Math.max(0, this.telemetry.slingshotPower));
                const sweetMin = getSlingshotSweetSpotMin(this.save.upgrades.slingshot);
                const greenStart = getSlingshotArcPoint(sweetMin);
                const knob = getSlingshotArcPoint(power);
                const activeColor = power >= sweetMin ? '#facc15' : '#22d3ee';
                return `
            <div class="slingshot-arc-wrap">
              <svg width="160" height="90" viewBox="0 0 160 90">
                <path d="M 15 76 A 65 65 0 0 1 145 76" pathLength="100" fill="none" stroke="rgba(15,23,42,0.45)" stroke-width="12" stroke-linecap="round"/>
                <path d="M ${greenStart.x.toFixed(1)} ${greenStart.y.toFixed(1)} A 65 65 0 0 1 145 76" fill="none" stroke="#4ade80" stroke-width="12" stroke-linecap="round"/>
                <path id="slingshot-arc-fg" d="M 15 76 A 65 65 0 0 1 145 76" pathLength="100" fill="none" stroke="${activeColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="${100 - power}" style="opacity:${power < 0.5 ? 0 : 1}"/>
                <circle id="slingshot-knob" cx="${knob.x.toFixed(1)}" cy="${knob.y.toFixed(1)}" r="7" fill="${activeColor}" stroke="#0f172a" stroke-width="2.5"/>
              </svg>
              <div class="slingshot-pct" id="slingshot-pct">${Math.round(power)}%</div>
              <div class="slingshot-hint">DRAG / HOLD &amp; RELEASE IN GREEN</div>
            </div>
            `;
              })()
            : ''
        }
      </div>

      <div class="bottom-hud interactive">
        ${
          this.phase === 'playing'
            ? `
            <button class="jump-ring-btn" id="jump-btn" title="Jump (Tap / Space)">
              ${ICONS.jump}
              <span>JUMP</span>
            </button>
            <div class="control-hint-pill">Drag • Tap Jump</div>
            <button class="boost-ring-btn ${pct >= 35 ? 'ready' : ''}" id="boost-btn" title="Rocket Boost (Shift)">
              <svg class="boost-ring-svg" viewBox="0 0 66 66">
                <circle cx="33" cy="33" r="28" fill="none" stroke="rgba(15,23,42,0.18)" stroke-width="4.5"/>
                <circle id="boost-ring-arc" cx="33" cy="33" r="28" fill="none" stroke="#0284c7" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circum}" stroke-dashoffset="${dashOffset}"/>
              </svg>
              ${ICONS.rocket}
            </button>
            `
            : `<div class="control-hint-pill">Pull Down Smoothly &amp; Release</div>`
        }
      </div>
    `;
  }

  private renderCrashOrFinishModal(): string {
    if (this.phase === 'crashed' && !this.lastRunSummary) {
      return `
        <div class="modal-backdrop">
          <div class="modal-card" style="text-align:center">
            <h2 class="modal-title" style="justify-content:center;color:#e11d48">WIPEOUT AT ${this.telemetry.distanceMeters}m</h2>
            <p style="font-size:12px;color:#475569;margin:6px 0 12px;font-weight:600">
              Keep your ${this.telemetry.score} score and ${this.telemetry.coinsCollected} coins going.
            </p>
            <button class="primary-cta" id="btn-revive-ad">${ICONS.bolt} Free Revive (Ad Preview)</button>
            <button class="secondary-cta" id="btn-end-run">End Run &amp; Collect</button>
          </div>
        </div>
      `;
    }

    if (!this.lastRunSummary) return '';
    const sum = this.lastRunSummary;
    const stars = '★'.repeat(sum.starsEarned) + '☆'.repeat(3 - sum.starsEarned);

    return `
      <div class="modal-backdrop">
        <div class="modal-card" style="text-align:center">
          <h2 class="modal-title" style="justify-content:center;color:${sum.finishedLevel ? '#15803d' : '#0f172a'}">
            ${sum.finishedLevel ? 'STAGE COMPLETE' : this.telemetry.mode === 'endless' ? 'AVALANCHE RUN OVER' : 'RUN COMPLETE'}
          </h2>
          ${
            sum.finishedLevel
              ? `<div class="stars-row" style="color:#f59e0b">${stars}</div>`
              : sum.newBestEndless
                ? `<div style="font-size:12px;font-weight:900;color:#0284c7">NEW ENDLESS RECORD: ${this.telemetry.distanceMeters}m</div>`
                : ''
          }
          ${
            sum.unlockedCharacter
              ? `<div style="margin:6px 0;padding:6px 10px;border-radius:10px;background:#fef08a;border:2px solid #0f172a;font-size:12px;font-weight:950;color:#0f172a">NEW CHARACTER UNLOCKED: ${sum.unlockedCharacter.toUpperCase()}!</div>`
              : ''
          }
          <div class="summary-grid">
            <div class="summary-stat"><b>${this.telemetry.distanceMeters}m</b><small>Distance</small></div>
            <div class="summary-stat"><b>${this.telemetry.score}</b><small>Score</small></div>
            <div class="summary-stat"><b>${this.telemetry.flipsLanded} / ${this.telemetry.nearMisses}</b><small>Flips / Near Miss</small></div>
            <div class="summary-stat"><b>+${sum.earnedCoins} ${ICONS.coin}</b><small>Earned</small></div>
          </div>

          ${
            !sum.doubled && sum.earnedCoins > 0
              ? `<button class="primary-cta" style="background:#facc15" id="btn-double-coins">${ICONS.bolt} 2x Coins (+${sum.earnedCoins})</button>`
              : ''
          }

          ${
            sum.finishedLevel && this.telemetry.levelId < LEVELS.length
              ? `<button class="primary-cta" id="btn-next-level">NEXT STAGE (LV ${this.telemetry.levelId + 1})</button>`
              : `<button class="primary-cta" id="btn-play-again">INSTANT REPLAY</button>`
          }
          <button class="secondary-cta" id="btn-back-menu">Back to Menu</button>

          ${
            !this.save.notificationsPrompted
              ? `
              <div class="row-item" style="margin-top:8px;margin-bottom:0;background:#ecfeff;text-align:left">
                <div class="row-info" style="flex:1">
                  <strong>Daily Gift &amp; Sled Reminders?</strong>
                  <span>Optional 1-per-day offline reminder when gifts are ready</span>
                </div>
                <div style="display:flex;gap:5px">
                  <button class="small-btn gold" id="btn-notif-allow">Enable</button>
                  <button class="small-btn" style="background:#e2e8f0" id="btn-notif-later">Later</button>
                </div>
              </div>
              `
              : ''
          }

          ${
            this.intermissionNotice
              ? `<div style="margin-top:8px;font-size:11px;color:#64748b;font-weight:600">${this.intermissionNotice}</div>`
              : ''
          }
        </div>
      </div>
    `;
  }

  private renderSecondaryModal(): string {
    if (this.modal === 'ad_preview') {
      return `
        <div class="modal-backdrop">
          <div class="modal-card" style="text-align:center">
            <h2 class="modal-title" style="justify-content:center">Rewarded Ad Preview</h2>
            <p style="font-size:12px;color:#475569;font-weight:600">AdMob / AppLovin MAX verified reward callback slot.</p>
            <div id="ad-countdown-val" style="font-size:28px;font-weight:950;color:#0284c7;margin:10px 0">${this.adCountdownText}</div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'garage') {
      return `
        <div class="modal-backdrop garage-sheet">
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="modal-title">${ICONS.garage} Sled Garage</h2>
              <button class="small-btn" id="close-modal">Done</button>
            </div>
            <div class="mode-tabs" style="grid-template-columns:repeat(3,1fr)">
              <button class="tab-btn ${this.garageTab === 'sleds' ? 'active' : ''}" data-gtab="sleds">Sleds</button>
              <button class="tab-btn ${this.garageTab === 'skins' ? 'active' : ''}" data-gtab="skins">Characters</button>
              <button class="tab-btn ${this.garageTab === 'upgrades' ? 'active' : ''}" data-gtab="upgrades">Upgrades</button>
            </div>
            ${
              this.garageTab === 'upgrades'
                ? (Object.keys(UPGRADE_META) as UpgradeKey[])
                    .map((key) => {
                      const meta = UPGRADE_META[key];
                      const lvl = this.save.upgrades[key];
                      const maxed = lvl >= meta.maxLevel;
                      const cost = getUpgradeCost(key, lvl);
                      return `
                        <div class="row-item">
                          <div class="row-info">
                            <strong>${meta.label} (Lv ${lvl}/${meta.maxLevel})</strong>
                            <span>${meta.description}</span>
                          </div>
                          <button class="small-btn gold" data-upgrade="${key}" ${maxed || this.save.coins < cost ? 'disabled' : ''}>
                            ${maxed ? 'MAX' : `${cost} ${ICONS.coin}`}
                          </button>
                        </div>
                      `;
                    })
                    .join('')
                : this.garageTab === 'sleds'
                  ? SLEDS.map((s) => {
                      const owned = this.save.ownedSleds.includes(s.id);
                      const equipped = this.save.equippedSled === s.id;
                      const isPreview = (this.previewedSledId ?? this.save.equippedSled) === s.id;
                      const statLine = `SPD +${Math.round(s.speedBonus)} • TURN +${s.steerBonus.toFixed(1)} • BST +${Math.round(s.boostBonus * 100)}%`;
                      const pct = s.costCoins > 0 ? Math.min(100, Math.round((this.save.coins / s.costCoins) * 100)) : 100;
                      const coinsNeeded = Math.max(0, s.costCoins - this.save.coins);
                      return `
                        <div class="row-item ${isPreview ? 'previewing' : ''}" data-preview-sled="${s.id}" style="cursor:pointer">
                          <div class="row-info" style="flex:1">
                            <strong>${s.name} ${!owned ? ICONS.lock : ''}</strong>
                            <span>${s.tagline}</span>
                            <span style="color:#0284c7;font-weight:800;margin-top:2px">${statLine}</span>
                            ${
                              !owned
                                ? `
                                <span style="color:${coinsNeeded === 0 ? '#15803d' : '#b45309'};font-weight:800;margin-top:3px">
                                  ${coinsNeeded === 0 ? 'Enough coins! Ready to unlock' : `Earn ${coinsNeeded} more coins (${this.save.coins}/${s.costCoins}) • Tap to preview 3D`}
                                </span>
                                <div class="coin-progress-track"><div class="coin-progress-fill" style="width:${pct}%"></div></div>
                                `
                                : ''
                            }
                          </div>
                          <button class="small-btn ${owned ? '' : 'gold'}" data-sled="${s.id}" ${!owned && coinsNeeded > 0 ? 'disabled' : ''}>
                            ${equipped ? 'Equipped' : owned ? 'Equip' : `Unlock ${s.costCoins} ${ICONS.coin}`}
                          </button>
                        </div>
                      `;
                    }).join('')
                  : SKINS.map((sk) => {
                      const owned = this.save.ownedSkins.includes(sk.id);
                      const equipped = this.save.equippedSkin === sk.id;
                      const isPreview = (this.previewedSkinId ?? this.save.equippedSkin) === sk.id;
                      const canAfford =
                        this.save.coins >= sk.costCoins &&
                        (!sk.costGems || this.save.gems >= sk.costGems);
                      const priceLabel = sk.costGems
                        ? `${sk.costCoins} ${ICONS.coin} + ${sk.costGems} ${ICONS.gem}`
                        : `${sk.costCoins} ${ICONS.coin}`;
                      const unlockHint = sk.unlockStage
                        ? `Clear Stage ${sk.unlockStage} FREE or unlock early`
                        : `Earn ${Math.max(0, sk.costCoins - this.save.coins)} more coins`;

                      return `
                        <div class="row-item ${isPreview ? 'previewing' : ''}" data-preview-skin="${sk.id}" style="cursor:pointer">
                          <div class="row-info" style="flex:1">
                            <strong>${sk.name} ${!owned ? ICONS.lock : ''}</strong>
                            <span>${sk.tagline}</span>
                            ${
                              !owned
                                ? `<span style="color:#0284c7;font-weight:800;margin-top:2px">${unlockHint} • Tap to preview 3D</span>`
                                : ''
                            }
                          </div>
                          <button class="small-btn ${owned ? '' : 'gold'}" data-skin="${sk.id}" ${!owned && !canAfford ? 'disabled' : ''}>
                            ${equipped ? 'Equipped' : owned ? 'Equip' : priceLabel}
                          </button>
                        </div>
                      `;
                    }).join('')
            }
          </div>
        </div>
      `;
    }

    if (this.modal === 'quests') {
      const canGift = canClaimDailyGift(this.save);
      const nextGift = DAILY_GIFTS[this.save.lastGiftDayIndex % DAILY_GIFTS.length];
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="modal-title">${ICONS.gift} Daily Gifts &amp; Quests</h2>
              <button class="small-btn" id="close-modal">Done</button>
            </div>
            <div class="row-item" style="background:#ecfeff">
              <div class="row-info">
                <strong>${nextGift.label} (7-Day Streak)</strong>
                <span>+${nextGift.coins} ${ICONS.coin} &amp; +${nextGift.gems} ${ICONS.gem}</span>
              </div>
              <button class="small-btn gold" id="btn-claim-gift" ${canGift ? '' : 'disabled'}>
                ${canGift ? 'Claim' : 'Claimed'}
              </button>
            </div>

            ${this.save.quests
              .map((qp) => {
                const def = DAILY_QUEST_POOL.find((d) => d.id === qp.id);
                if (!def) return '';
                const ready = !qp.claimed && qp.progress >= def.target;
                return `
                  <div class="row-item">
                    <div class="row-info">
                      <strong>${def.title} (${qp.progress}/${def.target})</strong>
                      <span>+${def.rewardCoins} ${ICONS.coin} &amp; +${def.rewardGems} ${ICONS.gem}</span>
                    </div>
                    <button class="small-btn ${ready ? 'gold' : ''}" data-quest="${def.id}" ${ready ? '' : 'disabled'}>
                      ${qp.claimed ? 'Done' : ready ? 'Claim' : `${Math.round((qp.progress / def.target) * 100)}%`}
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    if (this.modal === 'shop') {
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="modal-title">${ICONS.store} Fair Store</h2>
              <button class="small-btn" id="close-modal">Done</button>
            </div>
            <div class="row-item">
              <div class="row-info">
                <strong>Remove Ads + Starter Pack</strong>
                <span>Permanent ad removal + 500 ${ICONS.coin} + 20 ${ICONS.gem}</span>
              </div>
              <button class="small-btn gold" id="btn-buy-noads" ${this.save.noAds ? 'disabled' : ''}>
                ${this.save.noAds ? 'Owned' : '$2.99 (Demo)'}
              </button>
            </div>
            <div class="row-item">
              <div class="row-info">
                <strong>Free Coin Drop (Rewarded Ad)</strong>
                <span>Watch optional short ad for +150 ${ICONS.coin}</span>
              </div>
              <button class="small-btn" id="btn-free-coins">Watch +150</button>
            </div>
            <div class="row-item">
              <div class="row-info">
                <strong>Exchange 5 ${ICONS.gem} → 250 ${ICONS.coin}</strong>
                <span>Convert earned gems into upgrade coins</span>
              </div>
              <button class="small-btn" id="btn-gem-swap" ${this.save.gems < 5 ? 'disabled' : ''}>Swap</button>
            </div>
            <div class="row-item" style="background:#ecfeff">
              <div class="row-info">
                <strong>VIP WhatsApp &amp; Email Club</strong>
                <span>${this.save.vipJoined ? 'Joined • Update contact or view status' : `Optional updates &amp; promo codes (+${VIP_REWARD_COINS} ${ICONS.coin} &amp; +${VIP_REWARD_GEMS} ${ICONS.gem})`}</span>
              </div>
              <button class="small-btn gold" id="btn-open-vip">${this.save.vipJoined ? 'Joined ✓' : 'Join'}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'vip') {
      const joined = Boolean(this.save.vipJoined);
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="modal-title">${ICONS.bellOn} VIP Frost Club</h2>
              <button class="small-btn" id="close-modal">No Thanks</button>
            </div>
            <div class="row-item" style="background:#ecfeff;flex-direction:column;align-items:stretch">
              <div class="row-info">
                <strong>${joined ? 'You are in the VIP Club!' : `Optional WhatsApp &amp; Email Updates (+${VIP_REWARD_COINS} ${ICONS.coin} &amp; +${VIP_REWARD_GEMS} ${ICONS.gem})`}</strong>
                <span>Get new level alerts, seasonal events &amp; special offers from Meraj Tech Service directly on WhatsApp and Email.</span>
              </div>
              <div class="vip-form-stack">
                <label class="vip-label" for="input-vip-email">Email Address</label>
                <input class="refer-input" id="input-vip-email" type="email" placeholder="you@example.com" value="${this.vipDraftEmail}" maxlength="120" autocomplete="email" />
                <label class="vip-label" for="input-vip-phone">WhatsApp / Mobile Number</label>
                <input class="refer-input" id="input-vip-phone" type="tel" placeholder="+91 98765 43210" value="${this.vipDraftPhone}" maxlength="24" autocomplete="tel" />
                <label class="vip-consent-row">
                  <input type="checkbox" id="input-vip-consent" ${this.vipDraftConsent ? 'checked' : ''} />
                  <span>I optionally agree to receive game updates &amp; marketing messages on WhatsApp and Email from Meraj Tech Service.</span>
                </label>
                <button class="small-btn gold" id="btn-submit-vip" style="justify-content:center;padding:10px 14px" ${this.vipSubmitting ? 'disabled' : ''}>
                  ${this.vipSubmitting ? 'Saving...' : joined ? 'Update VIP Contact' : `Join &amp; Claim +${VIP_REWARD_COINS} Coins`}
                </button>
              </div>
              ${
                this.vipStatusMsg
                  ? `<div style="font-size:11px;font-weight:800;margin-top:6px;color:${this.vipStatusOk ? '#15803d' : '#dc2626'}">${this.vipStatusMsg}</div>`
                  : ''
              }
            </div>
            <div class="brand-footer" style="margin-top:6px">
              Optional — never required to play. Never sold to third parties.<br/>
              <span style="font-weight:600;color:#64748b">Opt out or request deletion anytime: merajalaminfoseek@gmail.com</span>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'refer') {
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="modal-title">${ICONS.share} Refer &amp; Earn</h2>
              <button class="small-btn" id="close-modal">Done</button>
            </div>
            <div class="row-item" style="background:#ecfeff">
              <div class="row-info" style="flex:1">
                <strong>Your Invite Code (${this.save.referralCount} Friends Joined)</strong>
                <span>Friends get +250 Coins &amp; +5 Gems on signup; you unlock coins, Frost Ninja &amp; Twin-Rocket Wing!</span>
                <div class="refer-code-pill">${this.save.referralCode}</div>
              </div>
              <button class="small-btn gold" id="btn-share-invite">${ICONS.share} Share</button>
            </div>
            <div class="row-item" style="flex-direction:column;align-items:stretch">
              <div class="row-info">
                <strong>Redeem Friend&apos;s Invite Code</strong>
                ${
                  this.save.referredByCode
                    ? `<span style="color:#15803d;font-weight:800">Redeemed ${this.save.referredByCode} (+250 Coins &amp; +5 Gems)</span>`
                    : `<span>Have a friend&apos;s FROST code? Enter it once for +250 ${ICONS.coin} &amp; +5 ${ICONS.gem}</span>`
                }
              </div>
              ${
                !this.save.referredByCode
                  ? `
                  <div class="refer-input-row">
                    <input class="refer-input" id="input-referral-code" type="text" placeholder="FROST-XXXX" maxlength="14" autocomplete="off" />
                    <button class="small-btn gold" id="btn-redeem-code">Redeem</button>
                  </div>
                  `
                  : ''
              }
              ${
                this.referralStatusMsg
                  ? `<div style="font-size:11px;font-weight:800;margin-top:4px;color:${this.referralStatusOk ? '#15803d' : '#dc2626'}">${this.referralStatusMsg}</div>`
                  : ''
              }
            </div>
            ${REFERRAL_TIERS.map((tier) => {
              const claimed = this.save.claimedReferralTiers.includes(tier.target);
              const ready = !claimed && this.save.referralCount >= tier.target;
              const progress = Math.min(this.save.referralCount, tier.target);
              return `
                <div class="row-item">
                  <div class="row-info" style="flex:1">
                    <strong>${tier.title} (${progress}/${tier.target})</strong>
                    <span>${tier.bonusLabel}</span>
                  </div>
                  <button class="small-btn ${ready ? 'gold' : ''}" data-refer-tier="${tier.target}" ${ready ? '' : 'disabled'}>
                    ${claimed ? 'Claimed' : ready ? 'Claim' : 'Locked'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    if (this.modal === 'stats') {
      const stats = analytics.getSummary();
      const winPct =
        stats.runsStarted > 0
          ? Math.round((stats.runsCompleted / stats.runsStarted) * 100)
          : 0;
      const avgDist =
        stats.runsStarted > 0
          ? Math.round(stats.totalDistanceMeters / stats.runsStarted)
          : 0;
      const crashEntries = Object.entries(stats.crashReasons);
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="modal-title">${ICONS.sliders} QA &amp; Funnel Stats</h2>
              <button class="small-btn" id="close-modal">Done</button>
            </div>
            <div class="summary-grid">
              <div class="summary-stat"><b>${stats.runsStarted}</b><small>Runs Started</small></div>
              <div class="summary-stat"><b>${winPct}%</b><small>Clear Rate</small></div>
              <div class="summary-stat"><b>${avgDist}m</b><small>Avg Distance</small></div>
              <div class="summary-stat"><b>${stats.rewardedAdsWatched} / ${stats.revivesUsed}</b><small>Ads / Revives</small></div>
            </div>
            <div class="row-item" style="background:#fefce8">
              <div class="row-info">
                <strong>Playtest Sandbox</strong>
                <span>Grant coins, test +1 referral join (Friends: ${this.save.referralCount}), or unlock all goodies</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                <button class="small-btn gold" id="btn-qa-coins">+1000 ${ICONS.coin}</button>
                <button class="small-btn" id="btn-qa-referral">+1 Friend (QA)</button>
                <button class="small-btn" id="btn-qa-unlock">Unlock All</button>
              </div>
            </div>
            <div class="row-item">
              <div class="row-info">
                <strong>Local Reminders (@capacitor/local-notifications)</strong>
                <span>Status: ${this.save.notificationsEnabled ? 'Active (24h Gift & 48h Comeback)' : 'Off (Opt-in only)'}</span>
              </div>
              <div style="display:flex;gap:5px">
                <button class="small-btn gold" id="btn-toggle-notif-qa">${this.save.notificationsEnabled ? 'Disable' : 'Enable'}</button>
                <button class="small-btn" id="btn-test-notif">Preview</button>
              </div>
            </div>
            <div class="row-item">
              <div class="row-info">
                <strong>VIP WhatsApp &amp; Email Club</strong>
                <span>${this.save.vipJoined ? `Joined (${this.save.vipPendingSync ? 'Pending Webhook Sync' : 'Synced'})` : 'Not joined (Optional opt-in)'} • Webhook: ${getLeadWebhookUrl() ? 'Configured' : 'Not set yet'}</span>
              </div>
              <button class="small-btn" id="btn-open-vip-qa">Open Form</button>
            </div>
            <div class="row-item">
              <div class="row-info">
                <strong>Upgrades: ${stats.upgradesBought} • Endless Best: ${this.save.bestEndlessMeters}m</strong>
                <span>${crashEntries.length > 0 ? crashEntries.map(([r, c]) => `${r}: ${c}`).join(' • ') : 'No crashes logged yet'}</span>
              </div>
              <button class="small-btn" id="btn-reset-stats">Reset All</button>
            </div>
            <div class="brand-footer" style="margin-top:8px">
              <strong>FrostFlip by MTS</strong> • by Meraj Tech Service<br/>
              <span style="font-weight:600;color:#64748b">Privacy: Game saves stay on device; VIP WhatsApp/Email contact is strictly optional opt-in.</span>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  private renderPauseModal(): string {
    return `
      <div class="modal-backdrop">
        <div class="modal-card" style="text-align:center">
          <h2 class="modal-title" style="justify-content:center">${ICONS.pause} PAUSED</h2>
          <p style="font-size:12px;color:#475569;margin:6px 0 12px;font-weight:700">
            ${this.telemetry.distanceMeters}m • Score ${this.telemetry.score}
          </p>
          <button class="primary-cta" id="btn-resume">${ICONS.play} RESUME</button>
          <button class="secondary-cta" id="btn-restart-paused">Restart Run</button>
          <button class="secondary-cta" id="btn-home-paused">Back to Menu</button>
          <div class="brand-footer" style="margin-top:10px">FrostFlip by MTS • by Meraj Tech Service</div>
        </div>
      </div>
    `;
  }

  private render(): void {
    let html = '';
    if (this.phase === 'menu') {
      html = this.renderMenu();
    } else {
      html = this.renderGameplayHud();
      if (this.phase === 'paused') {
        html += this.renderPauseModal();
      } else if (this.phase === 'crashed' || this.phase === 'finished') {
        html += this.renderCrashOrFinishModal();
      }
    }
    html += this.renderSecondaryModal();
    if (this.notifPreview) {
      html += `
        <div class="notif-banner" id="notif-preview-banner">
          <div style="margin-top:2px;color:#22d3ee">${ICONS.bellOn}</div>
          <div style="flex:1">
            <strong>${this.notifPreview.title}</strong>
            <span>${this.notifPreview.body}</span>
          </div>
        </div>
      `;
    }
    this.root.innerHTML = html;
    this.bindEvents();
    this.renderCallout();
  }

  private bindEvents(): void {
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => {
      this.save.muted = !this.save.muted;
      sound.setMuted(this.save.muted);
      persistSave(this.save);
      this.render();
    });

    const handleToggleNotifications = async (): Promise<void> => {
      if (this.save.notificationsEnabled) {
        await notifications.disable(this.save);
      } else {
        await notifications.requestPermissionAndEnable(this.save);
      }
      persistSave(this.save);
      this.render();
    };

    this.root.querySelector('#btn-notif')?.addEventListener('click', () => {
      void handleToggleNotifications();
    });

    this.root.querySelector('#btn-toggle-notif-qa')?.addEventListener('click', () => {
      void handleToggleNotifications();
    });

    this.root.querySelector('#btn-test-notif')?.addEventListener('click', async () => {
      const preview = await notifications.triggerTestPreview(this.save);
      this.notifPreview = preview;
      if (this.notifPreviewTimer) window.clearTimeout(this.notifPreviewTimer);
      this.notifPreviewTimer = window.setTimeout(() => {
        this.notifPreview = null;
        this.render();
      }, 3200);
      this.render();
    });

    this.root.querySelector('#btn-notif-allow')?.addEventListener('click', async () => {
      await notifications.requestPermissionAndEnable(this.save);
      persistSave(this.save);
      const preview = await notifications.triggerTestPreview(this.save);
      this.notifPreview = preview;
      if (this.notifPreviewTimer) window.clearTimeout(this.notifPreviewTimer);
      this.notifPreviewTimer = window.setTimeout(() => {
        this.notifPreview = null;
        this.render();
      }, 3200);
      this.render();
    });

    this.root.querySelector('#btn-notif-later')?.addEventListener('click', () => {
      this.save.notificationsPrompted = true;
      persistSave(this.save);
      this.render();
    });

    this.root.querySelector('#btn-stats')?.addEventListener('click', () => {
      this.modal = 'stats';
      this.render();
    });

    this.root.querySelector('#btn-pause')?.addEventListener('click', () => {
      if (this.phase === 'playing') this.engine.pauseRun();
      else if (this.phase === 'paused') this.engine.resumeRun();
    });

    this.root.querySelector('#btn-resume')?.addEventListener('click', () => {
      this.engine.resumeRun();
    });

    this.root.querySelector('#btn-restart-paused')?.addEventListener('click', () => {
      this.engine.startRun(this.telemetry.mode, this.telemetry.levelId);
    });

    this.root.querySelector('#btn-home-paused')?.addEventListener('click', () => {
      this.engine.showMenuPreview(this.selectedLevel);
    });

    this.root.querySelector('#btn-qa-coins')?.addEventListener('click', () => {
      this.save.coins += 1000;
      this.save.gems += 20;
      persistSave(this.save);
      sound.playCoin(4);
      this.render();
    });

    this.root.querySelector('#btn-qa-referral')?.addEventListener('click', () => {
      this.save.referralCount += 1;
      persistSave(this.save);
      sound.playCoin(3);
      this.render();
    });

    this.root.querySelector('#btn-qa-unlock')?.addEventListener('click', () => {
      this.save.unlockedLevels = LEVELS.length;
      this.save.ownedSleds = SLEDS.map((s) => s.id);
      this.save.ownedSkins = SKINS.map((sk) => sk.id);
      persistSave(this.save);
      this.engine.updateSave(this.save);
      sound.playWin();
      this.render();
    });

    this.root.querySelector('#btn-reset-stats')?.addEventListener('click', () => {
      analytics.reset();
      const fresh = createDefaultSave();
      Object.assign(this.save, fresh);
      this.selectedLevel = 1;
      persistSave(this.save);
      this.engine.updateSave(this.save);
      this.render();
    });

    this.root.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.engine.startRun(this.telemetry.mode, this.telemetry.levelId);
    });

    this.root.querySelector('#btn-home')?.addEventListener('click', () => {
      this.engine.showMenuPreview(this.selectedLevel);
    });

    this.root.querySelector('#boost-btn')?.addEventListener('click', () => {
      this.engine.triggerBoost();
    });

    const jumpBtn = this.root.querySelector('#jump-btn');
    jumpBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.engine.triggerJump(true);
    });
    jumpBtn?.addEventListener('pointerup', () => {
      this.engine.releaseJumpHold();
    });
    jumpBtn?.addEventListener('pointercancel', () => {
      this.engine.releaseJumpHold();
    });

    this.root.querySelector('#mode-level')?.addEventListener('click', () => {
      this.mode = 'level';
      this.render();
    });

    this.root.querySelector('#mode-endless')?.addEventListener('click', () => {
      this.mode = 'endless';
      this.render();
    });

    this.root.querySelectorAll<HTMLElement>('[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.level);
        if (id <= this.save.unlockedLevels) {
          this.selectedLevel = id;
          const lvl = LEVELS.find((l) => l.id === id);
          if (lvl) {
            this.engine.previewStageEnvironment(lvl.biome, lvl.weather, lvl.scenery);
          }
          this.render();
        }
      });
    });

    this.root.querySelector('#btn-play')?.addEventListener('click', () => {
      this.engine.setGarageShowcase(false);
      this.engine.startRun(this.mode, this.selectedLevel);
    });

    this.root.querySelector('#btn-cycle-sled')?.addEventListener('click', () => {
      const owned = this.save.ownedSleds;
      if (owned.length > 1) {
        const idx = owned.indexOf(this.save.equippedSled);
        const nextId = owned[(idx + 1) % owned.length];
        buyOrEquipSled(this.save, nextId);
        sound.playCoin(2);
        persistSave(this.save);
        this.engine.updateSave(this.save);
        this.render();
      }
    });

    this.root.querySelector('#btn-choose-sled')?.addEventListener('click', () => {
      this.garageTab = 'sleds';
      this.modal = 'garage';
      this.engine.setGarageShowcase(true);
      this.render();
    });

    this.root.querySelector('#open-garage')?.addEventListener('click', () => {
      this.modal = 'garage';
      this.engine.setGarageShowcase(true);
      this.render();
    });
    this.root.querySelector('#open-quests')?.addEventListener('click', () => {
      this.modal = 'quests';
      this.render();
    });
    this.root.querySelector('#open-refer')?.addEventListener('click', () => {
      this.modal = 'refer';
      this.referralStatusMsg = '';
      this.render();
    });
    this.root.querySelector('#open-shop')?.addEventListener('click', () => {
      this.modal = 'shop';
      this.render();
    });
    this.root.querySelector('#close-modal')?.addEventListener('click', () => {
      this.modal = 'none';
      this.referralStatusMsg = '';
      this.vipStatusMsg = '';
      this.previewedSledId = null;
      this.previewedSkinId = null;
      this.engine.setGarageShowcase(false);
      this.render();
    });

    const openVip = () => {
      this.modal = 'vip';
      this.vipStatusMsg = '';
      this.vipDraftEmail = this.save.vipEmail ?? '';
      this.vipDraftPhone = this.save.vipPhone ?? '';
      this.vipDraftConsent = Boolean(this.save.vipJoined);
      this.render();
    };
    this.root.querySelector('#btn-open-vip')?.addEventListener('click', openVip);
    this.root.querySelector('#btn-open-vip-qa')?.addEventListener('click', openVip);

    const vipEmailInput = this.root.querySelector<HTMLInputElement>('#input-vip-email');
    const vipPhoneInput = this.root.querySelector<HTMLInputElement>('#input-vip-phone');
    const vipConsentInput = this.root.querySelector<HTMLInputElement>('#input-vip-consent');
    vipEmailInput?.addEventListener('keydown', (e) => e.stopPropagation());
    vipPhoneInput?.addEventListener('keydown', (e) => e.stopPropagation());
    vipEmailInput?.addEventListener('input', () => {
      this.vipDraftEmail = vipEmailInput.value;
    });
    vipPhoneInput?.addEventListener('input', () => {
      this.vipDraftPhone = vipPhoneInput.value;
    });
    vipConsentInput?.addEventListener('change', () => {
      this.vipDraftConsent = vipConsentInput.checked;
    });

    this.root.querySelector('#btn-submit-vip')?.addEventListener('click', async () => {
      if (this.vipSubmitting) return;
      const emailVal = vipEmailInput?.value ?? this.vipDraftEmail;
      const phoneVal = vipPhoneInput?.value ?? this.vipDraftPhone;
      const consentedVal = Boolean(vipConsentInput?.checked);
      this.vipDraftEmail = emailVal;
      this.vipDraftPhone = phoneVal;
      this.vipDraftConsent = consentedVal;
      this.vipSubmitting = true;
      this.vipStatusMsg = '';
      this.render();

      const res = await submitVipLead(this.save, {
        email: emailVal,
        phone: phoneVal,
        consented: consentedVal,
      });

      this.vipSubmitting = false;
      this.vipStatusOk = res.ok;
      this.vipStatusMsg = res.message;
      if (res.ok) {
        this.vipDraftEmail = this.save.vipEmail ?? emailVal;
        this.vipDraftPhone = this.save.vipPhone ?? phoneVal;
        persistSave(this.save);
        this.engine.updateSave(this.save);
        if (res.coinsAwarded > 0) sound.playWin();
        else sound.playCoin(1);
      }
      this.render();
    });

    // Garage actions
    this.root.querySelectorAll<HTMLElement>('[data-gtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garageTab = btn.dataset.gtab as 'upgrades' | 'sleds' | 'skins';
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.upgrade as UpgradeKey;
        if (purchaseUpgrade(this.save, key)) {
          analytics.trackUpgrade();
          sound.playCoin(3);
          persistSave(this.save);
          this.engine.updateSave(this.save);
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-preview-sled]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('button[data-sled]')) return;
        const id = row.dataset.previewSled as SledId;
        if (this.save.ownedSleds.includes(id)) {
          buyOrEquipSled(this.save, id);
          this.previewedSledId = null;
          this.engine.previewSled(null);
          persistSave(this.save);
          this.engine.updateSave(this.save);
          sound.playCoin(2);
        } else {
          this.previewedSledId = id;
          this.engine.previewSled(id);
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-sled]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sled as SledId;
        const res = buyOrEquipSled(this.save, id);
        if (res !== 'insufficient') {
          this.previewedSledId = null;
          this.engine.previewSled(null);
          sound.playCoin(2);
          persistSave(this.save);
          this.engine.updateSave(this.save);
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-preview-skin]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('button[data-skin]')) return;
        const id = row.dataset.previewSkin as SkinId;
        if (this.save.ownedSkins.includes(id)) {
          buyOrEquipSkin(this.save, id);
          this.previewedSkinId = null;
          this.engine.previewSkin(null);
          persistSave(this.save);
          this.engine.updateSave(this.save);
          sound.playCoin(2);
        } else {
          this.previewedSkinId = id;
          this.engine.previewSkin(id);
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skin as SkinId;
        const res = buyOrEquipSkin(this.save, id);
        if (res !== 'insufficient') {
          this.previewedSkinId = null;
          this.engine.previewSkin(null);
          sound.playCoin(2);
          persistSave(this.save);
          this.engine.updateSave(this.save);
          this.render();
        }
      });
    });

    // Quests & Gifts
    this.root.querySelector('#btn-claim-gift')?.addEventListener('click', () => {
      const reward = claimDailyGift(this.save);
      if (reward) {
        sound.playWin();
        persistSave(this.save);
        this.render();
      }
    });

    this.root.querySelectorAll<HTMLElement>('[data-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.quest!;
        if (claimQuest(this.save, id)) {
          sound.playWin();
          persistSave(this.save);
          this.render();
        }
      });
    });

    // Refer & Earn actions
    this.root.querySelector('#btn-share-invite')?.addEventListener('click', async () => {
      const outcome = await shareInvite(this.save);
      sound.playCoin(1);
      this.referralStatusOk = true;
      if (outcome === 'shared') {
        this.referralStatusMsg = 'Invite link shared! Rewards unlock as friends join.';
      } else if (outcome === 'copied') {
        this.referralStatusMsg = 'Invite link & code copied to clipboard!';
      } else {
        this.referralStatusMsg = `Share code ${this.save.referralCode} with friends to earn rewards!`;
      }
      this.render();
    });

    const referInput = this.root.querySelector<HTMLInputElement>('#input-referral-code');
    referInput?.addEventListener('keydown', (e) => {
      e.stopPropagation();
    });

    this.root.querySelector('#btn-redeem-code')?.addEventListener('click', () => {
      const raw = referInput?.value ?? '';
      const res = redeemReferralCode(this.save, raw);
      if (res.ok) {
        sound.playWin();
        persistSave(this.save);
        this.engine.updateSave(this.save);
        this.referralStatusOk = true;
        this.referralStatusMsg = `Welcome bonus! +${res.coins} Coins & +${res.gems} Gems`;
      } else {
        this.referralStatusOk = false;
        this.referralStatusMsg = res.reason;
      }
      this.render();
    });

    this.root.querySelectorAll<HTMLElement>('[data-refer-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.referTier);
        const claimed = claimReferralTier(this.save, target);
        if (claimed) {
          sound.playWin();
          persistSave(this.save);
          this.engine.updateSave(this.save);
          this.referralStatusOk = true;
          this.referralStatusMsg = `Claimed ${claimed.bonusLabel}!`;
          this.render();
        }
      });
    });

    // Shop actions
    this.root.querySelector('#btn-buy-noads')?.addEventListener('click', () => {
      if (this.save.noAds) return;
      monetization.grantRemoveAds(this.save);
      sound.playWin();
      persistSave(this.save);
      this.render();
    });

    this.root.querySelector('#btn-gem-swap')?.addEventListener('click', () => {
      if (this.save.gems >= 5) {
        this.save.gems -= 5;
        this.save.coins += 250;
        sound.playCoin(4);
        persistSave(this.save);
        this.render();
      }
    });

    this.root.querySelector('#btn-free-coins')?.addEventListener('click', async () => {
      if (this.modal === 'ad_preview') return;
      this.modal = 'ad_preview';
      this.adCountdownText = '2s';
      this.render();
      await monetization.showRewardedAd('daily_bonus', (s) => {
        this.adCountdownText = `${s}s`;
        const el = this.root.querySelector('#ad-countdown-val');
        if (el) el.textContent = this.adCountdownText;
      });
      analytics.trackRewardedAd();
      this.save.coins += 150;
      persistSave(this.save);
      sound.playCoin(5);
      this.modal = 'shop';
      this.render();
    });

    // Crash / Post-run actions
    this.root.querySelector('#btn-revive-ad')?.addEventListener('click', async () => {
      if (this.modal === 'ad_preview') return;
      this.modal = 'ad_preview';
      this.adCountdownText = '2s';
      this.render();
      await monetization.showRewardedAd('free_revive', (s) => {
        this.adCountdownText = `${s}s`;
        const el = this.root.querySelector('#ad-countdown-val');
        if (el) el.textContent = this.adCountdownText;
      });
      analytics.trackRewardedAd();
      this.modal = 'none';
      this.engine.reviveFromCrash();
      this.render();
    });

    this.root.querySelector('#btn-end-run')?.addEventListener('click', () => {
      this.onFinishRun(false);
    });

    this.root.querySelector('#btn-double-coins')?.addEventListener('click', async () => {
      if (this.modal === 'ad_preview' || !this.lastRunSummary || this.lastRunSummary.doubled) return;
      const bonus = this.lastRunSummary.earnedCoins;
      this.modal = 'ad_preview';
      this.adCountdownText = '2s';
      this.render();
      await monetization.showRewardedAd('double_coins', (s) => {
        this.adCountdownText = `${s}s`;
        const el = this.root.querySelector('#ad-countdown-val');
        if (el) el.textContent = this.adCountdownText;
      });
      analytics.trackRewardedAd();
      this.save.coins += bonus;
      this.lastRunSummary.earnedCoins *= 2;
      this.lastRunSummary.doubled = true;
      persistSave(this.save);
      sound.playWin();
      this.modal = 'none';
      this.render();
    });

    this.root.querySelector('#btn-next-level')?.addEventListener('click', () => {
      const next = Math.min(LEVELS.length, this.telemetry.levelId + 1);
      this.selectedLevel = next;
      this.engine.startRun('level', next);
    });

    this.root.querySelector('#btn-play-again')?.addEventListener('click', () => {
      this.engine.startRun(this.telemetry.mode, this.telemetry.levelId);
    });

    this.root.querySelector('#btn-back-menu')?.addEventListener('click', () => {
      this.lastRunSummary = null;
      this.engine.showMenuPreview(this.selectedLevel);
    });
  }
}

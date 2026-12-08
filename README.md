# FrostFlip: Sled Rush 3D

A mobile-first 3D downhill sledding arcade game built with **Three.js + TypeScript + Vite**, designed to improve on *Sled Surfers* with zero energy/ticket walls, skill-based flip & near-miss combos, speed rings, ice rail grinds, async Ghost Racers, and fair hybrid monetization.

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## Packaging for Android (Google Play via Capacitor)

1. Build the production web bundle:
   ```bash
   npm run build
   ```
2. Add Capacitor Android tooling when ready to compile an APK/AAB:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
3. Wire native ads & IAP inside `src/game/monetization.ts`:
   - Replace `showRewardedAd` with `@capacitor-community/admob` rewarded video callbacks.
   - Replace `grantRemoveAds` with Google Play Billing (`Remove Ads + Starter Pack` non-consumable SKU).

## Connecting Google Play Billing & Payments Merchant Profile

1. **Create & Link Payments Profile in Google Play Console:**
   - Sign in to **Google Play Console** → **Setup** → **Payments profile**.
   - Click **Create payments profile** (or link an existing Google Payments Center profile) and enter your legal name/business name, street address (not a P.O. box), primary contact, and public business/support info, then submit.
   - *Important:* Once linked to a Play Console account, the payments profile cannot be unlinked or changed, so confirm Individual vs. Organization and country first.
2. **Add Payout Bank Account & Tax Info:**
   - Add a bank account in the same country as your payments profile and complete bank/tax verification inside the Google Payments Center.
3. **Upload Initial Build & Configure Products:**
   - Upload an initial `.aab` to an internal/closed testing track (with Google Play Billing permission/library integrated in Android).
   - Go to **Monetize** → **Products** to create and activate your in-app SKUs (e.g., `remove_ads_starter`).

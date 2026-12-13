# Google Play Console Publishing Kit — FrostFlip by MTS

Complete copy-paste values, store graphics checklist, and compliance answers verified against the `v1.0.7` (`versionCode 8`) release build (`com.frostflip.sledrush`).

---

## 1. Release Binary & Signing Summary

| Field | Value |
| :--- | :--- |
| **Package Name / App ID** | `com.frostflip.sledrush` |
| **App Title** | `FrostFlip by MTS` |
| **Developer Brand** | `Meraj Tech Service` |
| **Version Name / Code** | `1.0.7` (`versionCode 8`) |
| **Min SDK / Target SDK** | Android 8.0 (API 26) / Target SDK 37 |
| **Release AAB File** | `android/app/build/outputs/bundle/release/app-release.aab` |
| **Upload Key SHA-256** | `C2:DA:68:04:33:C3:20:21:E7:1B:0F:7C:9B:3F:91:32:B6:52:34:F0:38:05:C0:62:18:07:7D:43:6B:73:3E:F3` |

---

## 2. Main Store Listing Copy

- **App name (max 30 chars):** `FrostFlip by MTS` *(16 chars)*
- **Short description (max 80 chars):**
  `Pull the slingshot, launch Pip the Penguin, flip combos & race 12 frosty stages!` *(80 chars)*
- **Full description (max 4,000 chars):**

```text
Race down snowy alpine peaks, riverside forests, neon city skylines, and canyon rivers in FrostFlip by MTS!

Pull back the elastic slingshot for a Sweet-Spot launch, tap to jump over obstacles, pull off mid-air front & back flips, smash frosty snowmen, and activate rocket boost as you chase 3-star finishes and beat your fastest Ghost run.

FEATURES
• Slingshot Launch & Responsive Touch Controls — Pull back smoothly, aim for the sweet spot, steer with swipe/drag, and tap to jump cleanly over hazards.
• 12 Handcrafted Stages + Endless Mode — Progress through escalating biomes, weather shifts (clear alpine skies, snow flurries, rainstorms, thunder squalls), wildlife forests, riverside turns, and hard late-game stages (Levels 9–12).
• Unlockable Sleds & 3D Characters — Visit the Garage to unlock high-speed sleds (including Twin-Rocket Wing & Frost Comet) and stylized characters (Pip the Penguin, Kitsune Frost Fox, Frost Ninja, Ignis Frost Dragon).
• Ghost Racing & Combo Multipliers — Race against your personal best ghost trail and chain flips, rings, rails, near-misses, and coin runs.
• Daily Gifts, Quests & Refer-a-Friend — Claim daily rewards, complete missions, and share local referral codes for bonus coins and exclusive unlocks.
• Lightweight & Offline Friendly — Fast 3D action with optional on-device daily reminders and zero account sign-up required.

Developed by Meraj Tech Service.
```

- **App category:** `Game` -> `Arcade` (or `Racing`)
- **Tags (choose up to 5):** `Arcade`, `Racing`, `Snowboarding`, `Offline`, `Single player`
- **Store contact email:** `merajalaminfoseek@gmail.com` *(update if using a dedicated business support email)*

---

## 3. Store Graphics Checklist (`play-store/`)

| Asset | Required Size | File |
| :--- | :--- | :--- |
| **App Icon** | `512 x 512` PNG (32-bit) | `play-store/icon-512x512.png` |
| **Feature Graphic** | `1024 x 500` PNG/JPG | `play-store/feature-graphic-1024x500.png` |
| **Phone Screenshots** | 2–8 PNG/JPG (`9:16` / `1080x1920`) | `play-store/screenshots/01-*.png` ... |

---

## 4. App Content & Policy Declarations (Verified Against Source Code)

1. **Privacy Policy URL (Mandatory):**
   - Host `play-store/privacy-policy.html` on a public HTTPS URL (e.g., GitHub Pages or Vercel) before submitting for review.
2. **App Access:**
   - *"All functionality is available without special access"* (no login wall).
3. **Ads:**
   - *"No, my app does not contain ads"* (current build uses simulated local ad preview hooks in `monetization.ts` with no third-party Ad SDK — if AdMob/Unity Ads is added in a future update, switch this to *Yes* before releasing that update).
4. **Content Rating (IARC):**
   - Category: **Game**
   - Violence / Blood / Sexual Content / Profanity / Gambling / User Interaction / Unrestricted Web Access: **No** -> Expected rating: **Everyone (3+ / PEGI 3)**.
5. **Target Audience:**
   - Recommended: **13–15, 16–17, 18+** (or General Audience — avoids extra *Designed for Families* Teacher Approved / Ad SDK restrictions unless you specifically target Under-13).
6. **Data Safety Form:**
   - **Does your app collect or share any of the required user data types?** -> **No** (verified from `AndroidManifest.xml`, `storage.ts`, `analytics.ts`, `notifications.ts`: all saves, stats, and local notification schedules stay strictly on device).
7. **Government Apps / Financial Features / Health:**
   - **No** for all.

---

## 5. Recommended Play Console Release Notes (`1.0.7` / `8`)

```text
Initial public release of FrostFlip by MTS!
• Slingshot launch mechanics, tap-to-jump, flips, and boost combos
• 12 progressive stages + Endless Mode across 4 snowy biomes
• Garage with unlockable sleds, riders, upgrades & ghost racing
• Offline-first saves & optional local daily reminders
```

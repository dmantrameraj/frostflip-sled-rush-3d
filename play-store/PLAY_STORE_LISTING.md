# Google Play Console Publishing Kit — FrostFlip by MTS

Complete copy-paste values, store graphics checklist, and compliance answers verified against the `v1.0.8` (`versionCode 9`) release build (`com.frostflip.sledrush`).

---

## 1. Release Binary & Signing Summary

| Field | Value |
| :--- | :--- |
| **Package Name / App ID** | `com.frostflip.sledrush` |
| **App Title** | `FrostFlip by MTS` |
| **Developer Brand** | `Meraj Tech Service` |
| **Version Name / Code** | `1.0.8` (`versionCode 9`) |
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
   - Live public URL: `https://dmantrameraj.github.io/frostflip-privacy/`
   - Data Deletion URL (for Data Safety): `https://dmantrameraj.github.io/frostflip-privacy/#data-deletion`
2. **App Access:**
   - *"All functionality is available without special access"* (no login wall).
3. **Ads:**
   - *"No, my app does not contain ads"* (current build uses simulated local ad preview hooks in `monetization.ts` with no third-party Ad SDK — if AdMob/Unity Ads is added in a future update, switch this to *Yes* before releasing that update).
4. **Content Rating (IARC):**
   - Category: **Game**
   - Violence / Blood / Sexual Content / Profanity / Gambling / User Interaction / Unrestricted Web Access: **No** -> Expected rating: **Everyone (3+ / PEGI 3)**.
5. **Target Audience (IMPORTANT — Families Policy):**
   - Select **13–15**, **16–17**, **18+** ONLY.
   - **Do NOT select Under 13** (5 & under, 6–8, 9–12), because Google Play strictly restricts collecting email & WhatsApp/phone numbers for marketing from children under 13.
6. **Data Safety Form:**
   - **Does your app collect or share any of the required user data types?** -> **Yes**
   - **Is all of the user data collected by your app encrypted in transit?** -> **Yes** (HTTPS/TLS)
   - **Do you provide a way for users to request that their data is deleted?** -> **Yes** (link to `privacy-policy.html#data-deletion` + email `merajalaminfoseek@gmail.com`)
   - **Data Types Collected:**
     - **Personal info -> Email address:** Collected (Not shared), **Optional** (users can choose whether this data is collected), Purpose: **Developer communications** & **Advertising or marketing** (plus App functionality for optional VIP reward).
     - **Personal info -> Phone number:** Collected (Not shared), **Optional**, Purpose: **Developer communications** & **Advertising or marketing**.
7. **Government Apps / Financial Features / Health:**
   - **No** for all.

---

## 5. Recommended Play Console Release Notes (`1.0.8` / `9`)

```text
Initial public release of FrostFlip by MTS!
• Slingshot launch mechanics, tap-to-jump, flips, and boost combos
• 12 progressive stages + Endless Mode across 4 snowy biomes
• Garage with unlockable sleds, riders, upgrades & ghost racing
• Optional VIP Frost Club (WhatsApp & Email updates) + offline-first saves
```

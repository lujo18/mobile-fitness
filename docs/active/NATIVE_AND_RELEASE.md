# Native Stretch Tier, Release Readiness & Optional Cloud Sync

> **Status**: DEFERRED — Post-Expo-Go / Dev Client & Store Launch Checklist.
> **Note**: Keep all core workout, tendon, rank, and measurement flows **100% local-first & offline** so Sinew never requires a subscription or backend to log a lift.

---

## 1. Native-Only Stretch Features (Requires Expo Prebuild / Dev Client)

| Feature | Platform API | Value | Trigger / Prerequisite |
| --- | --- | --- | --- |
| **iOS Live Activity / Dynamic Island Rest Timer** | `ActivityKit` + Widget Extension | Live countdown on Lock Screen & Dynamic Island between sets | Switch from Expo Go to EAS Dev Client |
| **Android Ongoing Rest Timer Notification** | Foreground Service / Chronometer | Persistent glanceable countdown without unlocking phone | EAS Dev Client + notification channel config |
| **Home Screen Widgets** | iOS `WidgetKit` / Android `Glance` | Next Workout, Weekly Streak (`2/4`), Fresh Muscle Groups count | Dev Client + shared App Group storage |
| **Apple Health / Android Health Connect** | `HealthKit` / `Health Connect` | Import `Bodyweight` automatically; export finished workouts (duration + estimated active kcal) | Privacy manifest + explicit opt-in toggle in Settings |
| **Apple Watch / Wear OS Companion** | `watchOS` / `Wear OS` | Tap-to-complete sets, adjust weight ±5, haptic rest timer on wrist | After v1.0 mobile store release |

---

## 2. Store Launch & Release Hygiene Checklist

- [ ] **EAS Build Configuration**: Add `eas.json` (`development`, `preview`, `production` profiles) for iOS & Android builds.
- [ ] **App Icons & Splash Screen**: Export final **Citron Cadre** icon (`#0C0C0D` charcoal background, neon citron `#E3FF1F` mark — zero generic Expo icons) + adaptive Android foreground/monochrome icon.
- [ ] **Legal & Medical Safety**:
  - Maintain clear non-diagnostic disclaimer in Onboarding, Settings, and Tendon Detail (*"Training-load guidance, not medical advice"*).
  - Verify **RepDB Free Tier License v1.0** attribution remains visible in Settings, Exercise Library, and Exercise Detail (required for `cdn.jsdelivr.net/gh/RepDB/...`).
  - Verify no proprietary HTML/data scraped from Strength Level — keep parametric curve attribution clean.
- [ ] **Privacy Policy & Data Export**: Highlight 100% local-only storage (zero third-party tracking/ads, progress photos stay strictly on device).
- [ ] **Accessibility Audit**: Run VoiceOver (iOS) & TalkBack (Android) sweep across `active.tsx`, `GymNumericKeypad.tsx`, `BodygraphSVG.tsx`, and `measurements.tsx` (`>= 44pt` hit areas, `accessibilityLabel` on icon buttons).
- [ ] **Performance Benchmark**: Seed a synthetic 3-year dataset (`600` sessions, `12,000` sets) and confirm `< 150ms` tab switch, `< 50ms` set check-off, and smooth chart scrolling on mid-tier Android.

---

## 3. Optional Future Cloud Tier (Strictly Opt-In)

Only add **if** users ask for cross-device sync, public profiles, or friend leaderboards:
- **Auth**: Optional sign-in (Anonymous/Local mode remains permanent default!).
- **Sync Strategy**: Last-write-wins using existing UUID PKs, `updated_at` ISO timestamps, and `deleted_at` tombstones.
- **Public Shares**: Read-only hosted Engine-vs-Chassis & Bodygraph card links (opt-in per card, never auto-published).
- **Web Hosting**: Optional static web deployment (Firebase Hosting / Cloud Run) for sharing interactive previews outside Expo.

# PLAN.md — Sinew: Master Index & Source of Truth

> **Status**: **v3.4 Shipped** (Citron Cadre × Apple Fitness Award aesthetic, `melihcolpan/MuscleMap` RN/SVG parity across 4 anatomical views w/ sub-groups & split L/R highlighting, **SQLite Schema v2** full dirty-digested normalized sync + `muscle_side_cache` / `rank_history` / `body_display_prefs`, **15 sculpted metallic Rank Crest assets**, **Awards Cabinet** (`/tools/awards`), **Rank-Up Celebration Modal**, **Weekly Rings Recap**, **Symmetry & Balance L/R Panel**, **Freshness Timeline Scrubber**, **Vivid (default) ↔ Citron Mono** app-wide toggle, **Share Poster Studio** (`Bodygraph` + `Rank Award` + `Tendon Durability` + Workout Summary mini-MuscleMap w/ native & web PNG export), 860 Exercises w/ RepDB disk-cached animations, 3-Tab Measurements Hub, Tendon Telemetry Charts & 5-Min Armor, Auto-Deload, 10 Progression Engines).
> **App Root**: `/home/antigravity/my-app` · **Design System**: [DESIGN.md](./DESIGN.md) · **Expo Agent Rules**: [AGENTS.md](./AGENTS.md)

---

## Documentation Structure

| Folder | Purpose | Files |
| --- | --- | --- |
| **`docs/active/`** | **Open & next work only** | [NEXT_FEATURES_SPEC.md](./docs/active/NEXT_FEATURES_SPEC.md) · [NATIVE_AND_RELEASE.md](./docs/active/NATIVE_AND_RELEASE.md) |
| **`docs/reference/`** | **Living architecture, data models & research** | [ARCHITECTURE.md](./docs/reference/ARCHITECTURE.md) · [DATABASE_AND_MODELS.md](./docs/reference/DATABASE_AND_MODELS.md) · [CORE_SYSTEMS_RESEARCH.md](./docs/reference/CORE_SYSTEMS_RESEARCH.md) |
| **`docs/archive/`** | **Completed historical plans (read-only record)** | [V3_MVP_PLAN_ARCHIVE.md](./docs/archive/V3_MVP_PLAN_ARCHIVE.md) · [UPGRADE_ROADMAP_DONE.md](./docs/archive/UPGRADE_ROADMAP_DONE.md) · [QOL_AUDIT_DONE.md](./docs/archive/QOL_AUDIT_DONE.md) |

---

## Completed Milestones (Shipped in `src/`)

| Milestone | Key Deliverables | Status |
| --- | --- | --- |
| **Core Foundation & Math (`Phase A–B`)** | SQLite schema + WAL/FK migrations (`src/db/`), platform `sqliteLoader`, TypeScript domain models, 10 pluggable progression engines (`progression.ts`), `calc.ts`, `standards.ts`, `ranking.ts`, `tendon.ts`, `diff.ts`, `schedule.ts`, `recalc.ts` | ✅ Done |
| **Core Screens (`Phase C` + Waves 1–5)** | 5-step Onboarding, Today (`Plan Hero` + `Blank Workout` + `My Routines`), Train (`7` plans, `15` routines, Custom Plan Builder, Routine & 10-engine Rule Editor), Live Logger (`GymNumericKeypad`, `Prev`, `RPE/RIR/Pain`, Circuits w/ auto-scroll, Warm-Up ramp, Plate Calc, `UndoSnackbar`), Batch Review w/ PNG Share, History calendar heatmap & past set editor, Strong/Hevy CSV Importer, Progress Photos, Calculators | ✅ Done |
| **Citron Cadre + Apple Fitness Award Layer** | Centralized tokens (`src/theme/tokens.ts`), pure `#0C0C0D` graphite UI chrome w/ `#E3FF1F` voltage + **Apple Fitness–inspired** metallic gradient badges, `ActivityRingCluster` concentric rings, **`Vivid` (default) ↔ `Citron Mono`** palette toggle, and **15 sculpted metallic crest assets** (`assets/ranks/`, `rankAssets.tsx`) | ✅ Done |
| **860-Exercise Library w/ RepDB Media** | `320` original + `540` unique RepDB moves (`675` animated dual-pose WebP loops, `185` holds), `ExerciseMediaPlayer.tsx` (`expo-image` disk cache), browsable `/tools/exercises`, attribution in Settings/Library/Detail | ✅ Done |
| **Measurements & Weight Tracking Hub** | 3-tab `/tools/measurements` (`Overview` / `Log & Detail` / `Body Areas`), `bodyAnalytics.ts`, `MiniSparkline`, `MetricAreaChart` w/ L/R symmetry overlay, `RelativeSizeAreaChart` (`0%` normalized), 3 icon-badged Body Area modes (`Progression`, `Volume`, `Frequency`), `deleteBodyweight` | ✅ Done |
| **MuscleMap RN Parity (`melihcolpan/MuscleMap`, MIT)** | Full `react-native-svg` parity SDK (`src/components/bodygraph/musclemap/`), all 4 exact anatomical figures (`Male/Female × Front/Back`, 36 slugs + `hair`), `Sub` toggle (`upper/lower-chest`, `rotator-cuff`, `rhomboids`, etc.), L/R tap & highlights, continuous/stepped `HeatmapLegend`, zoom controls, calibrated tendon anchor rings, standalone SVGs in `assets/anatomy/` | ✅ Done |
| **v3.2 Sprints A–D** | `recovery.ts` Freshness Heatmap, 1-Tap 5-Min Tendon Armor recipes, `/tendon/[id]` ACWR/Durability/Pain charts, Auto-Deload Detector, 24h Morning Check deep-link, Live PR Toast + double-pulse haptic, Rest-Timer Sound Presets, Measurement Goal Lines / Edit / Backdate, Exercise `× BW` Ratio & Dual-Lift Compare, `expo-image` disk cache | ✅ Done |
| **v3.3 Full DB v2, Bridge & Share Studio** | `SCHEMA_V2` (`muscle_side_cache`, `rank_history`, `body_display_prefs`, 8 missing `user_profile` cols), zero-`NULL`-FK dirty-digested normalized sync (`repository.ts`), pure `muscleMapBridge.ts` (sub-groups, L/R asymmetry, session heatmaps, promotion diffing), **Share Poster Studio** (`Bodygraph` + `Rank Award` + Workout Review mini-MuscleMap, native & web PNG export via `sharePoster.ts`) | ✅ Done |
| **v3.4 Awards, Rings, Symmetry & Scrubber** | `/tools/awards` Trophy Case (15 crests + 5 streak badges + share modal), `RankUpCelebrationModal` live spring reveal on Workout Review, `WeeklyRingsStrip` (Today + History Weekly Recap), app-wide `rankPaletteMode` (`Vivid`/`Mono`) propagation, Tendon Durability hexagonal Share Card (`/tendon/[id]`), **Symmetry & Balance (28d L/R)** panel + split L/R `MuscleMapView` highlights, **Freshness Timeline Scrubber** (`Now \| +24h \| +48h \| +72h`), extracted store slices (`awardsSlice.ts`, `weeklyStats.ts`) | ✅ Done |
| **Verification** | `npx tsc --noEmit` (exit `0`), `npm run test:engines` (**26/26** passing across **14/14** suites), web export (`dist-preview`, 15 crest assets bundled), mobile browser QA (`390×844`, `0` console errors, `0px` overflow) | ✅ Green |

---

## Locked Product Principles (Summary)
- **Visual System**: Pure **Citron Cadre** chrome + **Apple Fitness–inspired** metallic gradients, 15 sculpted rank emblems, concentric rings, and switchable **`Vivid` (default) ↔ `Citron Mono`** rank palettes (full spec in [DESIGN.md](./DESIGN.md) §8).
- **Tendon Mode**: `ambient` by default (`focused` & `minimal` available in Settings); **soft warning + suggested adaptation** via 3-stage anticipated UX (never hard-block PRs).
- **Strength Scaling**: Offline parametric curves (Age + BW + Sex), **9 Muscle Tiers** (`Wood → Olympian`) + **6 Tendon Material Tiers** (`Cord → Adamant`) with explicit **Confidence Rings** (`Estimated` · `Calibrated` · `Verified` · `Flagged`).
- **Scheduling**: **Rolling Queue** default with optional **Calendar-Bound** pinned weekdays & Missed-Day Policy.
- **Volume Integrity**: `volume_multiplier: 1 | 2` built into the Exercise model (dumbbells default per-hand `2×`; `Split L/R` automatically counts `1×`).
- **Ownership & Attribution**: System catalog (`is_system = 1`, read-only) vs. user CRUD (`is_system = 0`). Completed sessions stay immutable snapshots. Credits: **RepDB** (`repdb.co`) + **MuscleMap** (`© 2026 Melih Colpan`, MIT).

---

## Remaining Optional / Native Stretch Items
1. **Optional JS Refactoring**: Gesture drag-and-drop handles (currently arrow buttons) & further `sinewStore.tsx` slice extraction.
2. **Swap 2 Remaining Image-Gen Crests**: `assets/ranks/tendon/titanium.jpg` & `adamant.jpg` are high-polish metallic SVG-rendered emblems ready to swap with `generate_image` once quota resets (if desired).
3. **Native Dev-Client & Release Checklist**: See [NATIVE_AND_RELEASE.md](./docs/active/NATIVE_AND_RELEASE.md) (`Live Activities`, `Android chronometer`, `Widgets`, `HealthKit / Health Connect`, `Watch`, `eas.json`).


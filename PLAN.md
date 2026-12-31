# PLAN.md — Sinew: Master Index & Source of Truth

> **Status**: **v3.2 Shipped** (Citron Cadre UI, 860 Exercises w/ RepDB disk-cached animations, Sculpted 4-View SVG Bodygraph w/ Freshness Heatmap & 9:16 Share Poster, 3-Tab Measurements & Weight Hub w/ Goal Lines & Backdate/Edit, Tendon Telemetry Charts & 5-Min Armor Launcher, Auto-Deload Detector, Live PR Toast, 10 Progression Engines, Normalized Dirty-Digest SQLite + Web SPA).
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
| **Citron Cadre Redesign** | Centralized tokens (`src/theme/tokens.ts`), `CitronPrimitives.tsx`, `#0C0C0D` canvas + `#1B1B1D` surface + `#E3FF1F` single accent across all screens | ✅ Done |
| **860-Exercise Library w/ RepDB Media** | `320` original + `540` unique RepDB moves (`675` animated dual-pose WebP loops, `185` holds), `ExerciseMediaPlayer.tsx` (`expo-image` disk cache), browsable `/tools/exercises`, attribution in Settings/Library/Detail | ✅ Done |
| **Measurements & Weight Tracking Hub** | 3-tab `/tools/measurements` (`Overview` / `Log & Detail` / `Body Areas`), `bodyAnalytics.ts`, `MiniSparkline`, `MetricAreaChart` w/ L/R symmetry overlay, `RelativeSizeAreaChart` (`0%` normalized), 3 icon-badged Body Area modes (`Progression`, `Volume`, `Frequency`), `deleteBodyweight` | ✅ Done |
| **Sculpted 4-View SVG Bodygraph** | `anatomyPaths.ts` (bilaterally symmetric **Male / Female × Front / Back** sculpted muscle charts, outer glow, hair silhouettes), aligned tendon anchors, raw vector exports in `assets/anatomy/` | ✅ Done |
| **v3.2 Sprints A–D** | `P0` fixes (`860` picker label, `MinimizedWorkoutBar` clearance, time-proportional X-axis), `recovery.ts` **Freshness Heatmap** (`Days Since Workout` & `Fresh Groups`), **9:16 Shareable Bodygraph Poster** (`BodygraphShareModal.tsx`), **1-Tap 5-Min Tendon Armor** recipes, **`/tendon/[id]`** ACWR/Durability/Pain area charts, **Auto-Deload Detector**, **24h Morning Check Notification Deep-Link**, **Live PR Toast + double-pulse haptic**, **Rest-Timer Sound Presets**, **Measurement Goal Lines / Edit / Backdate**, **Exercise `× BW` Ratio & Dual-Lift Compare**, **`expo-image` disk cache**, and **dirty-digest SQLite sync** | ✅ Done |
| **Verification** | `npx tsc --noEmit` (exit `0`), `npm run test:engines` (**22/22** passing across **12/12** suites), single-bundle web preview (`dist-preview`, `asyncRoutes: false`) | ✅ Green |

---

## Locked Product Principles (Summary)
- **Tendon Mode**: `ambient` by default (`focused` & `minimal` available in Settings); **soft warning + suggested adaptation** via 3-stage anticipated UX (never hard-block PRs).
- **Strength Scaling**: Offline parametric curves (Age + BW + Sex), **9 Muscle Tiers** (`Wood → Olympian`) + **6 Tendon Material Tiers** (`Cord → Adamant`) with explicit **Confidence Rings** (`Estimated` · `Calibrated` · `Verified` · `Flagged`).
- **Scheduling**: **Rolling Queue** default with optional **Calendar-Bound** pinned weekdays & Missed-Day Policy.
- **Volume Integrity**: `volume_multiplier: 1 | 2` built into the Exercise model (dumbbells default per-hand `2×`; `Split L/R` automatically counts `1×`).
- **Ownership & Immutability**: System catalog (`is_system = 1`, read-only) vs. user CRUD (`is_system = 0`). Completed sessions stay immutable snapshots.

---

## Remaining Optional / Native Stretch Items
1. **Optional JS Refactoring**: Gesture drag-and-drop handles (currently arrow buttons) & splitting `sinewStore.tsx` into slice hooks.
2. **Native Dev-Client & Release Checklist**: See [NATIVE_AND_RELEASE.md](./docs/active/NATIVE_AND_RELEASE.md) (`Live Activities`, `Android chronometer`, `Widgets`, `HealthKit / Health Connect`, `Watch`, `eas.json`).

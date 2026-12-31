# Sinew

Local-first strength & tendon longevity workout logger built with **Expo SDK 58**, **Expo Router**, **TypeScript**, **HeroUI Native**, **Uniwind / Tailwind CSS 4**, **`expo-sqlite`**, and **`react-native-svg`** — styled strictly in the **Citron Cadre** design system ([DESIGN.md](./DESIGN.md)).

## Key Capabilities
- **3-Way Workout Launch**: Active Plan hero, **Blank Workout** free log, or **15 saved routines** (`7` pre-coded plans + Custom Plan Builder).
- **Full Gym Logger**: Docked `GymNumericKeypad` (steppers, RIR/RPE/Pain chips, Warm-Up ramp, visual Plate Calc), 3-tier notes, multi-exercise circuits w/ auto-scroll, background-safe rest timer, `Split L/R`, double-volume dumbbell math, 5s undo, and post-workout Batch Review + PNG share card.
- **Dual-Layer Bodygraph & Tendon Intelligence**: Sculpted **Male / Female × Front / Back** SVG muscle charts (`assets/anatomy/`), 9 muscle rank tiers (`Wood → Olympian`), 6 tendon material tiers (`Cord → Adamant`), ACWR spikes, and 24h morning stiffness check-ins.
- **Measurements & Weight Tracking Hub**: 3-tab `/tools/measurements` screen (`Overview`, `Log & Detail`, `Body Areas`) with `MiniSparkline`, L/R symmetry overlay, `0%`-normalized **Relative Body Size** area chart, and icon-badged **Weight Progression / Volume Lifted / Frequency Hit** analytics.
- **860-Exercise Library**: Searchable catalog with **675 animated RepDB dual-pose loops** and full custom CRUD/cloning.
- **Local Data Portability**: `expo-sqlite` (native WAL/FK) + `AsyncStorage` (web), JSON backup/restore, CSV export, and Strong/Hevy CSV importer.

## Documentation Map
- **[PLAN.md](./PLAN.md)** — Master index & current status
- **[DESIGN.md](./DESIGN.md)** — Citron Cadre design system tokens & rules
- **`docs/active/`** — Open roadmap ([NEXT_FEATURES_SPEC.md](./docs/active/NEXT_FEATURES_SPEC.md), [NATIVE_AND_RELEASE.md](./docs/active/NATIVE_AND_RELEASE.md))
- **`docs/reference/`** — Architecture, SQLite DDL & domain research
- **`docs/archive/`** — Completed v3.0/v3.1 plans & audits

## Quick Start

```bash
npm install
npx expo start          # Expo Go / Simulator / Dev Client
npx tsc --noEmit        # Strict TypeScript check
npm run test:engines    # Pure engine unit tests (19/19)
```

### Single-Bundle Web Preview Export
```bash
(ulimit -Sn 65536 2>/dev/null || ulimit -Sn $(ulimit -Hn); \
  npx expo export --platform web --output-dir dist-preview --max-workers 1)
```

## Attribution
Exercise data & illustrations by **RepDB** (`repdb.co`). Strength percentile curves use offline parametric scaling (age + bodyweight + sex) anchored to published percentile bands — no backend required.

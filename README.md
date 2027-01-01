# Sinew

Local-first strength & tendon longevity workout logger built with **Expo SDK 58**, **Expo Router**, **TypeScript**, **HeroUI Native**, **Uniwind / Tailwind CSS 4**, **`expo-sqlite`**, and **`react-native-svg`** — styled in **Citron Cadre** chrome paired with an **Apple Fitness–inspired** metallic rank, gradient & activity-ring award layer ([DESIGN.md](./DESIGN.md)).

## Key Capabilities
- **3-Way Workout Launch**: Active Plan hero, **Blank Workout** free log, or **15 saved routines** (`7` pre-coded plans + Custom Plan Builder).
- **Full Gym Logger**: Docked `GymNumericKeypad` (steppers, RIR/RPE/Pain chips, Warm-Up ramp, visual Plate Calc), 3-tier notes, multi-exercise circuits w/ auto-scroll, background-safe rest timer, `Split L/R`, double-volume dumbbell math, 5s undo, live PR toast, and post-workout Batch Review w/ **mini MuscleMap** + PNG share card.
- **MuscleMap RN Parity & Tendon Intelligence**: Full `react-native-svg` parity port of `melihcolpan/MuscleMap` (**Male / Female × Front / Back**, 36 slugs, `Sub` deep regions, L/R tap & asymmetry flags, zoom controls), **concentric Activity Rings** (`Engine / Chassis / Fresh`), **15 sculpted metallic rank crests** (`Wood → Olympian` & `Cord → Adamant`), **`Vivid` (default) ↔ `Citron Mono`** palette toggle, ACWR spikes, and 24h morning stiffness check-ins.
- **Share Poster Studio**: Multi-template PNG export (`Bodygraph` snapshot, `Rank Award` crest card, Workout Summary w/ session-only MuscleMap) using `react-native-view-shot` on native and SVG-to-Canvas PNG download on web.
- **Measurements & Weight Tracking Hub**: 3-tab `/tools/measurements` screen (`Overview`, `Log & Detail`, `Body Areas`) with `MiniSparkline`, L/R symmetry overlay, `0%`-normalized **Relative Body Size** area chart, goal lines, backdate/edit, and icon-badged **Weight Progression / Volume Lifted / Frequency Hit** analytics.
- **860-Exercise Library**: Searchable catalog with **675 animated RepDB dual-pose loops** (`expo-image` disk cache) and full custom CRUD/cloning.
- **Local Data Portability**: `expo-sqlite` Schema v2 (WAL/FK, full dirty-digested normalized sync incl. `muscle_side_cache`, `rank_history`, `body_display_prefs`) + `AsyncStorage` (web), JSON backup/restore, CSV export, and Strong/Hevy CSV importer.

## Documentation Map
- **[PLAN.md](./PLAN.md)** — Master index & current status (`v3.3`)
- **[DESIGN.md](./DESIGN.md)** — Citron Cadre × Apple Fitness Award design tokens, Vivid/Mono palettes & crest rules (§8)
- **`docs/active/`** — Open roadmap ([NEXT_FEATURES_SPEC.md](./docs/active/NEXT_FEATURES_SPEC.md), [NATIVE_AND_RELEASE.md](./docs/active/NATIVE_AND_RELEASE.md))
- **`docs/reference/`** — Architecture, SQLite DDL v2 & domain research
- **`docs/archive/`** — Completed v3.0/v3.1 plans & audits

## Quick Start

```bash
npm install
npx expo start          # Expo Go / Simulator / Dev Client
npx tsc --noEmit        # Strict TypeScript check
npm run test:engines    # Pure engine unit tests (25/25)
```

### Single-Bundle Web Preview Export
```bash
(ulimit -Sn 65536 2>/dev/null || ulimit -Sn $(ulimit -Hn); \
  npx expo export --platform web --output-dir dist-preview --max-workers 1)
```

## Attribution
- Exercise data & illustrations by **RepDB** (`repdb.co`).
- Anatomy SVG map paths ported from **`melihcolpan/MuscleMap`** (`© 2026 Melih Colpan`, MIT License).
- Strength percentile curves use offline parametric scaling (age + bodyweight + sex) anchored to published percentile bands — no backend required.


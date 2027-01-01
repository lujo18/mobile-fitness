# System Architecture & Master Cause-Effect Map (v3.3 Reference)

> **Purpose**: Living engineering blueprint connecting **every shipped feature** (`F1–F8`, `Q1–Q18`, Citron Cadre × Apple Fitness Award layer, 860-move RepDB library, `melihcolpan/MuscleMap` RN parity SDK, `muscleMapBridge.ts`, SQLite Schema v2 full sync, 15 metallic rank crests, Share Poster Studio, 3-Tab Measurements Hub) with exact module boundaries, Expo Router routes, SQLite transactions, and cache invalidation rules.
> **Companions**: [PLAN.md](../../PLAN.md) · [DESIGN.md](../../DESIGN.md) (§8) · [NEXT_FEATURES_SPEC.md](../active/NEXT_FEATURES_SPEC.md) · [DATABASE_AND_MODELS.md](./DATABASE_AND_MODELS.md) · [CORE_SYSTEMS_RESEARCH.md](./CORE_SYSTEMS_RESEARCH.md) · [QOL_AUDIT_DONE.md](../archive/QOL_AUDIT_DONE.md)

---

## 1. Master Correlation Map (QoL Features Overlaid on Pre-Existing `F1–F8` Loop)

This diagram shows **zero orphan features**: every newly added QoL/boilerplate node (`Q1–Q18`) attaches directly to an existing core node (`F1–F8`) with an explicit causal edge.

```mermaid
flowchart TD
    subgraph BOOT["Pre-Existing Foundation (Startup)"]
        SEED["SEED: Catalog v1 (860 exercises w/ RepDB media, 7 plans, 15 routines)"]
        DB[("DB: Local SQLite WAL + FK + user_version")]
        Q1["Q1: Catalog Upsert & Soft-Deprecate Guard (is_system=1)"]
        Q2["Q2: JSON/CSV Backup & Hevy/Strong Importer (is_imported=1)"]
        SEED -->|"versioned upsert"| Q1
        Q1 -->|"preserves user rows & prefs"| DB
        Q2 -->|"imports history (flags imported)"| DB
    end

    subgraph ONB["F1: Onboarding & Profile"]
        F1["F1: Profile Prior & Optional Starter Lifts"]
        Q3["Q3: Unit, Theme (OLED), Timer & Disclaimer Prefs"]
        Q4["Q4: Equipment Profile (Bar Weight, Owned Plates, DB Steps)"]
        Q5["Q5: Bodyweight & Body Measurements Log"]
        F1 -->|"writes defaults"| Q3
        F1 -->|"seeds gym profile"| Q4
        F1 -->|"logs initial BW"| Q5
        Q3 --> DB
        Q4 --> DB
        Q5 --> DB
    end

    subgraph HUB["F2: Today, Bodygraph & Library Hub"]
        F2["F2: Today & Bodygraph (M Wood->Olympian + T Cord->Adamant)"]
        Q6["Q6: Plans & Routines Hub (Folders, Archive, Rolling/Calendar)"]
        Q7["Q7: Exercise Library (Search/Alias, Favorites, Clone System)"]
        Q8["Q8: History Calendar Heatmap & Past Workout Editor"]
        Q9["Q9: Standalone Calculators (1RM % Table & Plate Calc)"]
        DB -->|"O(1) cached ranks + tendon_state"| F2
        DB --> Q6
        DB --> Q7
        DB --> Q8
        Q4 --> Q9
        Q6 -->|"selects next workout"| F2
        Q7 -->|"feeds exercise picker"| Q6
        Q8 -->|"Repeat / Save as Routine"| Q6
    end

    subgraph LIVE["F3: Full Workout Logger (Runtime)"]
        F3["F3: Live Logger (Single/Double Vol, Split L/R, Ambient Tendon Dot)"]
        Q10["Q10: Crash-Proof Draft + Minimized Resume Bar"]
        Q11["Q11: 3-Tier Notes (Pinned Exercise, Routine, Session)"]
        Q12["Q12: Custom Keypad (+/-, RPE/RIR, Warm-Up Gen, Plate Calc)"]
        Q13["Q13: Circuits (3+ Superset Group) & Smart Auto-Scroll"]
        Q14["Q14: Background-Safe Rest Timer (ends_at + Notification)"]
        Q15["Q15: Keep Screen Awake + Swipe-Delete w/ 5s Undo"]
        Q16["Q16: Scoped Swap (Today Only vs Update Routine)"]
        Q17["Q17: Pause Workout & Edit Start/End Time"]

        F2 -->|"Start Planned / Routine / Empty"| F3
        Q10 <-->|"live save every set"| F3
        Q10 -->|"floating bar across tabs"| HUB
        Q11 <-->|"reads/writes exercise_user_prefs"| F3
        Q4 -->|"drives rounding & plates"| Q12
        Q12 -->|"fills sets / warmups"| F3
        Q13 -->|"advances focus on check"| F3
        Q14 <-->|"persists rest_timer_state"| F3
        Q15 -->|"guards sweaty-thumb loss"| F3
        Q16 -->|"scopes mutation"| F3
        Q17 -->|"computes true duration"| F3
    end

    subgraph POST["F4–F8: Aggregation, Progression, Tendon & Payoff"]
        F4["F4: Transaction Aggregator (Vol, e1RM, PRs, Diff, ACWR)"]
        F5["F5: Pluggable Progression Engine (10 Rules + Tendon Gate)"]
        F6["F6: Batch Review Card (PRs, Faint Diff, 2-Option Adapt)"]
        F7["F7: 24h Next-Morning Stiffness Check (0-10 VISA)"]
        F8["F8: Verified Engine vs. Chassis Share Card"]
        Q18["Q18: Exercise Detail Hub (Summary, History, Charts, Tendon Map)"]

        F3 -->|"Finish Session (frozen snapshot)"| F4
        F4 -->|"writes sets + caches"| DB
        F4 -->|"triggers eval"| F5
        F5 -->|"creates PENDING proposals"| F6
        F6 -->|"Accept / Modify / Hold / Override"| DB
        Q16 -->|"if update_routine"| DB
        F4 -->|"schedules ping if heavy/amber/red"| F7
        F7 -->|"Green 0-2 / Amber 3-4 / Red 5+"| DB
        F4 -->|"if PR / Tier Up / Verified"| F8
        DB -->|"updates trends"| Q18
        Q8 -->|"edit/delete triggers recalc"| F4
        Q5 -->|"BW change recalcs M"| F4
        Q18 -->|"updates pinned_note / rest"| Q11
    end
```

---

## 2. Clean Layered Code Architecture (`/home/antigravity/my-app/src/`)

Strict **one-way dependency rule**: UI never runs raw SQL; Engines never touch React, SQLite, or OS APIs (100% deterministic & unit-testable in Node!).

```mermaid
flowchart TB
    L1["Layer 1: Presentation — src/app/ (Routes & Modals) + src/components/"]
    L2["Layer 2: Reactive State — src/hooks/ & src/store/ (UI cache, active timer display, active session bar)"]
    L3["Layer 3: Domain Services — src/services/ (Transactions, OS notifications, KeepAwake, CSV/JSON I/O)"]
    L4["Layer 4: Pure Deterministic Engines — src/engines/ (ZERO I/O, ZERO React, 100% unit-testable)"]
    L5["Layer 5: Data Access — src/db/ (expo-sqlite client, migrations, versioned seeders, typed repositories)"]
    L6["Layer 6: Platform & Storage — SQLite DB, Notifications, Haptics, KeepAwake, FileSystem, Share"]

    L1 --> L2
    L1 --> L3
    L2 --> L3
    L3 --> L4
    L3 --> L5
    L5 --> L6
    L3 --> L6
```

### Target Directory Blueprint

```text
src/
├── app/                          # Expo Router (file-based navigation)
│   ├── _layout.tsx               # Root init: SQLite migrate -> Seed -> Notifications -> ActiveSessionBar
│   ├── onboarding.tsx            # F1 + Q3/Q4/Q5 (Age, Sex, BW, Training Age, Unit, Optional Lifts)
│   ├── (tabs)/
│   │   ├── _layout.tsx           # 4 clean bottom tabs: Today · Train · Body · History
│   │   ├── index.tsx             # F2 Today (Next Plan Slot, Due 24h Check, Ambient Gap Strip, Quick Start)
│   │   ├── train.tsx             # Q6 Plans & Routines Hub (+ Folders, Archive, Empty Workout, Calculators)
│   │   ├── body.tsx              # F2 Bodygraph (11 Muscle Areas + 8 Tendon Anchors + Measurements)
│   │   └── history.tsx           # Q8 Calendar Heatmap + Past Sessions + Repeat/Edit
│   ├── workout/
│   │   ├── active.tsx            # F3 Full-Screen Live Logger (modal-like stack, keeps draft alive)
│   │   └── review/[sessionId].tsx# F6 Post-Workout Batch Review (PRs, Faint Diff, 2-Option Proposals)
│   ├── exercise/
│   │   ├── index.tsx             # Q7 Exercise Library (Search, Aliases, Filters, Create Custom, Clone)
│   │   └── [id].tsx              # Q18 Exercise Detail Hub (Summary, History, Charts, Tendon/Cue Map)
│   ├── routine/[id].tsx          # Routine Editor (sets, tempo, circuits, progression rule binding)
│   ├── plan/[id].tsx             # Plan Detail & Settings (Preview volume/tendon load, Rolling/Calendar)
│   ├── benchmark/[tendonId].tsx  # F3 Field Benchmark Calibration & F8 Progress Card
│   ├── tools/
│   │   ├── calculators.tsx       # Q9 Standalone 1RM % Table & Plate Calculator
│   │   └── measurements.tsx      # Q5 Bodyweight & Body Measurements Trends
│   └── settings.tsx              # Q2/Q3/Q4 (Units, OLED Theme, Equipment, Timer, Tendon Mode, CSV/JSON)
│
├── components/
│   ├── logger/                   # CustomKeypad, SetRow, WarmupGenSheet, PlateCalcModal, RestTimerBar, ScopedSwapModal
│   ├── bodygraph/                # MuscleTendonSVG, ConfidenceRing, MaterialBadge, AcwrDot, GapMeter
│   ├── review/                   # BatchProposalRow, RoutineDiffPill, SafeAdaptToggle, PrBanner
│   ├── charts/                   # SvgLineChart, CalendarHeatmap, VolumeBars (lightweight react-native-svg)
│   └── common/                   # MinimizedWorkoutBar, UndoSnackbar, MorningCheckSheet, ConfirmSheet
│
├── engines/                      # PURE TypeScript — zero imports from React Native or SQLite!
│   ├── calc.ts                   # Double-volume, effective BW load, Epley+RIR e1RM, warm-up ramp, plate math, rounding
│   ├── standards.ts              # Parametric BW/sex curves + McCulloch age coeff -> 1-1000 score & percentile
│   ├── ranking.ts                # 9 Muscle tiers (Wood->Olympian), top-3 area blend, 6 Tendon tiers (Cord->Adamant)
│   ├── tendon.ts                 # Musculotendinous stimulus S (LHBT vs Distal Biceps!), ACWR 7d/28d, slow EMA, 24h gate
│   ├── progression.ts            # All 10 declarative rule engines + Anticipated Amber/Red safe alternatives
│   ├── diff.ts                   # Frozen routine_snapshot_json vs completed Session diff engine
│   └── schedule.ts               # Rolling queue cursor & Calendar-Bound missed-day policies
│
├── services/                     # Orchestrators & OS side-effects (transactions live here!)
│   ├── dbInit.ts                 # Open SQLite, WAL/FK pragmas, run migrations, run versioned catalog seed
│   ├── sessionService.ts         # startSession, logSet (draft save), finishSession (TX), editPastSession (recalc TX)
│   ├── progressionService.ts     # Batch resolve (Accept/Modify/Hold/Override) -> updates routine_exercises TX
│   ├── benchmarkService.ts       # Record tendon test -> recalibrate score & Confidence Ring
│   ├── morningCheckService.ts    # Record 0-10 VISA check -> apply Green/Amber/Red -> update tendon_state TX
│   ├── timerService.ts           # Persist rest_timer_state + schedule/cancel expo-notifications chime
│   ├── importExportService.ts    # Full JSON backup/restore + CSV export + Strong/Hevy CSV parser
│   └── recalcService.ts          # Full deterministic rebuild of rank caches & ACWR after edits/imports/deletes
│
├── db/
│   ├── schema.ts                 # Complete DDL matching DATABASE_AND_MODELS.md
│   ├── migrations.ts             # Ordered user_version migration array (v1 -> v2 -> ...)
│   ├── seeder.ts                 # Idempotent system catalog upsert (is_system=1) + soft-deprecation
│   ├── seeds/                    # exercises_v1.json (~320), standards_v1.json, plans_v1.json (7), routines_v1.json
│   └── repos/                    # Typed SQL queries per aggregate (exerciseRepo, sessionRepo, planRepo, tendonRepo...)
│
├── store/                        # Lightweight React contexts/Zustand for reactive UI state
│   ├── appStore.ts               # Profile, theme, unit, activeSession summary, dueMorningChecks
│   └── timerStore.ts             # Derived countdown tick from rest_timer_state.ends_at
│
└── types/                        # Canonical TS interfaces matching SQLite rows & engine payloads
```

> **Note on `expo-router` v58**: Moving from 2 starter tabs (`index.tsx`, `explore.tsx`) to `src/app/(tabs)/` cleanly separates persistent tab bars from full-screen stack/modal flows (`workout/active`, `workout/review/[sessionId]`, `exercise/[id]`).

---

## 3. Runtime Sequence Diagram (Live Workout → Anticipated Tendon Adapt → 24h Check)

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Live Logger (active.tsx)
    participant SVC as sessionService + timerService
    participant ENG as Pure Engines (calc/tendon/progression)
    participant DB as SQLite (WAL + TX)
    participant OS as Notifications / KeepAwake

    U->>UI: Tap "Start Workout" (Plan or Routine)
    UI->>SVC: startSession(routineId)
    SVC->>DB: Freeze routine_snapshot_json + insert session (in_progress)
    SVC->>OS: activateKeepAwake()
    DB-->>UI: Render exercises + Pinned Notes + Previous Ghost Sets + Ambient Tendon Dots

    U->>UI: Tap weight/reps via Custom Keypad (or Warm-Up Gen)
    alt Tendon is Amber/Red & load jumps rapidly
        UI-->>U: Stage 2 Inline Whisper (no modal!)
    end
    U->>UI: Check Set Complete
    UI->>SVC: saveSetDraft(set)
    SVC->>ENG: computeSetVolumeGrams() + computeE1rmGrams()
    SVC->>DB: Persist logged_set (crash-proof!)
    SVC->>DB: Save rest_timer_state (ends_at = now + restSec)
    SVC->>OS: Schedule local notification for ends_at
    Note over UI: If Circuit (groupId), smart-scroll to next exercise before starting rest

    U->>UI: Tap "Finish Workout"
    UI->>SVC: finishSession(sessionId)
    SVC->>DB: BEGIN TRANSACTION
    SVC->>ENG: computeSessionRollups() + diffSessionVsSnapshot() + detectPRs()
    SVC->>ENG: updateTendonStimulusAndACWR() + evalProgressionRules()
    SVC->>DB: Write completed session, rank caches, tendon_state, PENDING proposals
    SVC->>DB: Schedule pending_check_due_at (if heavy/amber/red)
    SVC->>DB: COMMIT
    SVC->>OS: Clear rest notification + deactivateKeepAwake() + schedule next-morning check
    SVC-->>UI: Navigate to /workout/review/[sessionId]

    U->>UI: Review PRs, Faint Diff, and Accept/Modify/Safe-Adapt Proposals
    UI->>SVC: resolveProposalBatch(decisions)
    SVC->>DB: Update routine_exercises targets + proposal statuses (never silent!)
```

---

## 4. Complete Feature-to-App-Map Correlation Matrix

| ID | Feature | Anchored Parent Node | Upstream Trigger | SQLite Tables Touched | Pure Engine(s) | Downstream Effect | Key Edge-Case Guard |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Q1** | Catalog Upsert & Soft-Deprecate | `SEED → DB` | App startup (`bundled > installed`) | `app_meta`, `exercises`, `exercise_muscle_weights`, `exercise_tendon_weights` | — | Refreshes system exercises safely | Never touches `is_system=0` or `exercise_user_prefs`; sets `deprecated_at` instead of `DELETE`. |
| **Q2** | JSON/CSV Backup & Hevy/Strong Import | `SEED → DB` | Settings tap | All user tables, `sessions (is_imported=1)` | `recalcService` | Restores history or imports competitor CSV | Imported workouts can be excluded from competitive rank percentiles if desired. |
| **Q3** | Unit, Theme (OLED), Timer & Disclaimer | `F1` | Onboarding / Settings | `user_profile` | `calc` (display format only) | Instant theme/unit conversion | Canonical grams in DB prevent `lb↔kg` drift! |
| **Q4** | Equipment Profile (Bar & Plates) | `F1` | Onboarding / Settings | `equipment_profiles` | `calc.plateMath`, `calc.roundToLoadable` | Drives keypad steps, warm-ups & progression rounding | Never prescribes un-loadable weights (e.g., `162.5 lb` with 5 lb plates). |
| **Q5** | Bodyweight & Body Measurements | `F1` | Onboarding / Body tab | `bodyweight_logs`, `body_measurements` | `standards`, `calc` | Updates BW-relative ranks & effective BW load | Sessions freeze `bodyweight_at_session_g` so old PRs don't shift unfairly. |
| **Q6** | Plans & Routines Hub (Folders/Archive) | `F2` | `Train` tab | `plans`, `plan_weeks`, `plan_day_slots`, `routines`, `active_plan_state` | `schedule` | Computes next workout (Rolling or Calendar) | Preview shows weekly sets/muscle & tendon overlap before activating! |
| **Q7** | Exercise Library (Favorites/Aliases/Clone) | `F2` | `Train` / Picker | `exercises`, `exercise_user_prefs` | — | Multi-select add to routine/session; clone system lifts | Cloned lift copies tendon weights into `is_system=0` user record. |
| **Q8** | History Calendar Heatmap & Past Editor | `F2 → F4` | `History` tab | `sessions`, `session_exercises`, `logged_sets` | `recalcService` | Edit/delete past workouts, Repeat, Save as Routine | Any past edit/delete triggers transactional recalc of PRs, ranks & ACWR. |
| **Q9** | Standalone 1RM & Plate Calculators | `F2` | `Train` / Tools | Reads `equipment_profiles` | `calc` | Quick utility without starting a workout | Zero state mutation. |
| **Q10** | Crash-Proof Draft + Minimized Bar | `F3` | Set edit / navigation | `sessions (in_progress)`, `logged_sets` | — | Floating resume bar across all tabs | Survives force-quit, OS kill, or dead battery. |
| **Q11** | 3-Tier Notes (`Pinned`/`Routine`/`Session`) | `F3` | Exercise header / Detail | `exercise_user_prefs`, `routine_exercises`, `session_exercises` | — | Machine seat/pin cues persist everywhere | Pinned notes never wiped by catalog updates. |
| **Q12** | Custom Keypad + Warm-Up Generator | `F3` | Tap weight/reps cell | `logged_sets`, reads `equipment_profiles` | `calc.generateWarmups` | Fast one-handed logging + warmup ramp sets | Warmups tagged `set_type='warmup'` → excluded from PRs & `M` rank. |
| **Q13** | Multi-Exercise Circuits + Auto-Scroll | `F3` | Shared `superset_group_id` | `session_exercises`, `routine_exercises` | — | Cycles `A1→A2→A3→Rest` smoothly | Supports `3+` exercises (fixes Hevy's 2-exercise limit!). |
| **Q14** | Background-Safe Rest Timer | `F3` | Set completed | `rest_timer_state` | — | Exact countdown + OS notification + audio duck | Stores `ends_at` UTC — never drifts when JS suspends. |
| **Q15** | Keep Awake + Swipe-Delete Undo | `F3` | Active screen mount / swipe | `logged_sets` (soft buffer 5s) | — | Prevents lockouts & accidental deletions | 5-second undo window before deleting row. |
| **Q16** | Scoped Swap (`Today Only` vs `Routine`) | `F3 → F6` | Replace exercise action | `session_exercises`, optionally `routine_exercises` | `diff` | Keeps template clean or updates going forward | Asks whether to migrate progression state or start fresh. |
| **Q17** | Pause Workout & Edit Start/End Time | `F3` | Timer menu | `sessions` (`paused_duration_sec`) | — | Accurate workout duration logging | Handles forgetting to hit Finish. |
| **Q18** | Exercise Detail Hub (4 Tabs) | `F4 → F2` | Tap any exercise name | Reads `logged_sets`, `exercise_rank_cache`, `exercise_user_prefs` | `standards`, `tendon` | `e1RM`/Volume charts, records, tendon breakdown | Shows `curated` vs `mapped/generic` mapping precision transparently. |

---

## 5. Mutation Propagation & Cache Invalidation Rules

To guarantee the app **never** shows stale ranks, phantom PRs, or wrong tendon warnings:

| Mutation Event | Transaction Scope (`withTransactionAsync`) | Recomputed Synchronously | Recomputed Lazily / Scheduled |
| --- | --- | --- | --- |
| **Log single set (in progress)** | Write `logged_set` + update `rest_timer_state` | Row volume, row e1RM (live preview), `sessions` totals | `exercise_rank_cache` waits for Finish! |
| **Finish session (`F4`)** | Freeze completion + update `exercise_user_prefs.last_performed_at` + PR flags + `exercise_rank_cache` + `area_rank_cache` + `tendon_state` + `progression_proposals` + `active_plan_state` cursor | Everything for touched exercises/areas/tendons | Next-morning OS notification (`24h` check) |
| **Edit or Delete past session (`Q8`)** | Update/delete rows + invoke `recalcService` for touched `exercise_ids` & `tendon_ids` | Re-evaluate PR flags chronologically, 90d e1RM cache, area rank blend, 28d ACWR window | Clean up orphaned `pending` proposals |
| **Log Bodyweight (`Q5`)** | Insert `bodyweight_logs` | Current BW-scaled percentiles for active lifts & `BW+` / `BW-assisted` projections | Historical sessions keep frozen `bodyweight_at_session_g` |
| **Resolve Progression Batch (`F6`)** | Update `progression_proposals.status` + apply approved payloads to `routine_exercises` | Next-session targets shown immediately on `Today` / `Train` | — |
| **Log 24h Morning Check (`F7`)** | Insert `morning_checks` + update `tendon_state` (`score`, `confidence`, `clean_weeks_streak`) | Green/Amber/Red badge + any newly triggered `flagged` warning | Re-evaluates affected `pending` proposals |
| **System Catalog Update (`Q1`)** | Upsert `is_system=1` rows + mark removed as `deprecated_at` + bump `app_meta.catalog_version` | Exercise picker list | User customs & `exercise_user_prefs` untouched! |

---

## 6. Transaction & Concurrency Guardrails

1. **Single-Writer SQLite Queue**: Wrap multi-table mutations (`finishSession`, `resolveProposalBatch`, `editPastSession`, `importCsv`) in `db.withTransactionAsync()` so a crash mid-write never leaves orphan sets or corrupted caches.
2. **Idempotent `finishSession`**: Guard with `UPDATE sessions SET status='completed' WHERE id=? AND status='in_progress'` and abort if `changes === 0` (prevents double-tap creating duplicate proposals or double tendon load!).
3. **Timer Notification Reconciliation**: On app foreground (`AppState === 'active'`), read `rest_timer_state`; if `ends_at <= now`, clear the stale timer row immediately and cancel any leftover notification.
4. **Deterministic Pure Engines**: Every file in `src/engines/` takes plain JSON objects + explicit `nowMs` (no `Date.now()` hidden inside math!), making every edge case testable with fast Node unit tests.

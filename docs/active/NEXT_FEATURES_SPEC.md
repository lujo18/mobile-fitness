# Next Features Specification (`v3.2` Roadmap — Shipped; See `PLAN.md` for `v3.4` Brainstorm)

> **Status**: **Shipped through `v3.3` in `src/`** — All `v3.2` sprints plus **`melihcolpan/MuscleMap` RN parity**, **SQLite Schema v2 full sync**, **Apple-Fitness metallic rank crests (`15` assets)**, **`ActivityRingCluster`**, **`Vivid ↔ Citron Mono` toggle**, and **Share Poster Studio** are implemented and unit-tested (`25/25`). See [PLAN.md](../../PLAN.md) and [NATIVE_AND_RELEASE.md](./NATIVE_AND_RELEASE.md).
> **Design System**: Strictly follow [DESIGN.md](../../DESIGN.md) (**Citron Cadre** chrome + §8 **Apple Fitness–inspired** metallic rank/ring/award layer).
> **Engineering Rules**: Keep `src/engines/*` pure TypeScript (zero React/SQLite/implicit `Date.now()`). Preserve backward compatibility for stored JSON backups and normalized SQLite v2 tables.

---

## 1. Cause-Effect Correlation Map (How Next Features Attach to Existing `F1–F8` Loop)

Zero orphan features — every proposed item extends an existing core node:

```mermaid
flowchart TD
    subgraph EXISTING["Shipped Core (v3.1)"]
        F1["F1: Onboarding & Profile"]
        F2["F2: Today & Bodygraph (4-view SVG)"]
        F3["F3: Live Logger (Blank/Routine/Plan)"]
        F4["F4: Recalc & Normalized SQLite"]
        F5["F5: 10 Progression Engines + Tendon Gate"]
        F6["F6: Batch Review & PNG Share"]
        F7["F7: 24h Morning Check"]
        F8["F8: Measurements & Body Areas Hub"]
    end

    N1["P0: Polish Fixes (860 picker label, MinimizedBar clearance, Bodygraph tap readout)"] --> F2
    N1 --> F3
    N2["P1-A: Recovery / Freshness Heatmap Mode (Days Since Hit on 4-view SVG)"] --> F2
    N3["P1-B: 1-Tap Tendon Armor Micro-Routine Launch (from Amber/Red nodes)"] --> F3
    N4["P1-C: Tendon ACWR & Score Trend Area Charts (History per anchor)"] --> F8
    N5["P1-D: Auto-Deload Week Detector (6-8 wk fatigue or 2+ Amber/Red anchors)"] --> F5
    N6["P2-A: Interactive 24h Morning Check Notification Deep-Link"] --> F7
    N7["P2-B: Gesture Drag-and-Drop Reorder + Real-Time PR Toast"] --> F3
    N8["P2-C: Rest-Timer Audio Ducking & Custom Chimes"] --> F3
    N9["P3-A: Measurement Goal Lines, Edit & Backdate Entries"] --> F8
    N10["P3-B: Exercise vs. Bodyweight Ratio & Dual-Lift Overlay Charts"] --> F8
    N11["P3-C: Full-Screen Shareable Bodygraph Poster (M/F, Freshness, Gap)"] --> F6
    N12["P4-A: Offline Exercise Media Cache / Bundled Fallback"] --> F3
    N13["P4-B: Store Decomposition & Incremental SQLite Upserts"] --> F4

    F4 -->|"last hit timestamps"| N2
    F7 -->|"pain check series"| N4
    N4 -->|"rolling spike"| N5
    N2 -->|"visual highlight"| N11
```

---

## 2. Priority Order & Exact Feature Specs

### P0 — Fast Bugfixes & Polish (`< 1 hour`, High Impact)

| ID | Issue Verified in Code / QA | Exact Fix | Target File(s) |
| --- | --- | --- | --- |
| **P0-1** | Stale search placeholder reads `"Search 320+ exercises..."` | Update dynamically to `` `Search ${allExercises.length} exercises (e.g. RDL, Bench, Curl)...` `` | [ExercisePickerModal.tsx](../../src/components/logger/ExercisePickerModal.tsx) (`L225`) |
| **P0-2** | Floating `MinimizedWorkoutBar` overlaps the muscle readout card beneath `BodygraphSVG` on `/body` at `y=0` | Add dynamic bottom padding when `data.activeSession` exists and/or move the compact selected-muscle readout pill **above** the figure fold | [body.tsx](../../src/app/%28tabs%29/body.tsx), [BodygraphSVG.tsx](../../src/components/bodygraph/BodygraphSVG.tsx) |
| **P0-3** | `Body Areas` & `Measurements` `Log & Detail` charts lack visual goal/date context on multi-month spans | Plot X-axis proportionally by timestamp when date intervals are uneven (instead of equal index spacing) | [BodyMetricCharts.tsx](../../src/components/charts/BodyMetricCharts.tsx) |
| **P0-4** | `README.md` is still raw `create-expo-app` boilerplate | *(Completed in this reorganization)* | [README.md](../../README.md) |

---

### P1 — Recovery & Tendon Intelligence Loop (Sinew's Core Moat)

#### P1-A: **Recovery / Freshness Heatmap Mode on 4-View SVG Bodygraph**
- **Why**: Directly matches the iconic viral muscle recovery visual (*"2 days since last workout · 6 fresh muscle groups"*). Gives users immediate **Day-1 to Day-7** value on `/body` even *before* they have enough lifts for Olympian/Wood rankings!
- **Pure Engine (`src/engines/recovery.ts`)**:
  - Input: `sessions`, `exerciseMap`, `areaIds`, `nowMs` (no implicit `Date.now()`).
  - Output per `BodyAreaId`:
    - `hoursSinceLastHit: number | null`
    - `daysSinceLastHit: number | null`
    - `recentEffectiveSets7d: number`
    - `status: 'fresh' | 'recovering' | 'fatigued' | 'untrained'`
  - Recovery formula (tunable, transparent):
    - Baseline window: `48h` small muscles (`biceps`, `triceps`, `forearms`, `calves`, `core`, `shoulders`), `72h` large muscles (`chest`, `back`, `quads`, `hamstrings`, `glutes`).
    - Scale recovery requirement up to `+24h` if session weighted volume was high (`>= 6` effective working sets).
    - `status`: `< 35%` elapsed → `fatigued` (bright citron `#E3FF1F`), `35–99%` → `recovering` (dim citron `#96AB24`), `>= 100%` or `null` → `fresh` (cool pearl/bone `#D8D6D8` or `#585863`).
- **UI (`BodygraphSVG.tsx`)**:
  - Add **`Freshness`** as a 3rd layer option: `Muscles | Freshness | Tendons`.
  - Add top-corner counters matching the iconic layout: **`{daysSinceLastWorkout}` DAYS SINCE LAST WORKOUT** and **`{freshCount}` FRESH MUSCLE GROUPS**.
  - Tapping a fatigued/recovering muscle shows `"Last hit Tue (2d ago) · 6 effective sets · Ready Thu"`.
- **Edge Cases**:
  - Imported CSV workouts count toward freshness history cleanly.
  - Warmup sets (`setType === 'warmup'`) MUST be excluded.
  - Unilateral `Split L/R` sets count once per completed set without double-counting fatigue.
- **Done When**: Unit tests in `tests/engines.test.ts` cover small vs large recovery windows + volume scaling + warmup exclusion; `/body` renders all 4 SVG views (`Male/Female × Front/Back`) in `Freshness` mode cleanly.

#### P1-B: **1-Tap Tendon Armor Micro-Routine Launch**
- **Why**: Turning warnings (*"Elbow ACWR 1.52×"*) into **instant 2-tap action** (*"Run 5-Min Elbow Armor"*) closes the loop between detection and adaptation.
- **Design**:
  - Map each of the 8 `TendonId` anchors to a curated 2–3 move isometric/eccentric micro-routine ID (reusing existing `sys_*` exercises in `routines_v1.json` or flagged `folder = 'Tendon Armor'`).
  - Surface a compact **`Run 5-min Armor →`** button inside:
    - `BodygraphSVG` selected tendon card (when `ACWR >= 1.25` or `confidence === 'flagged'`).
    - `Today` ambient Tendon Readiness rows (`Amber` / `Red` anchors).
  - If an active workout is already running, prompt *"Add to current workout"* vs *"Switch"*.
- **Edge Cases**: Respects `tendonMode === 'minimal'` (hidden unless `pain >= 3` or `ACWR >= 1.5`).

#### P1-C: **Tendon ACWR & Durability Score Trend Charts**
- **Why**: Currently `Body` shows only *today's* tendon score (`480/1000`) and `ACWR` (`0.65×`) plus morning pain bars. Users need to **see their tendon armor growing over months** (`Cord → Cable → Kevlar → Carbon`) and see `ACWR` spikes line up with pain checks!
- **Design**:
  - Add pure helper `computeTendonHistorySeries(sessions, morningChecks, exerciseMap, tendonId, cutoffMs)` in `src/engines/tendon.ts` (replaying chronological weekly snapshots without mutating live state).
  - Add a **Tendon Detail Modal / Sheet** (or sub-route `src/app/tendon/[id].tsx`) reusing **`MetricAreaChart`** from `BodyMetricCharts.tsx` with 3 toggles: **`Durability Score`**, **`ACWR (dashed 1.3× / 1.5× safety rails)`**, and **`24h Pain Checks`**.
  - Accessible by tapping any tendon anchor row on `/body` or `/tools/measurements`.

#### P1-D: **Smart Auto-Deload Week Detector**
- **Why**: Lifters rarely take deloads until something hurts. Sinew already tracks consecutive weeks, `ACWR`, and morning stiffness!
- **Rule (Transparent, Never Forced)**:
  - Trigger a soft `Deload Recommended` banner on `Today` + `Train` when **either**:
    1. User has logged `>= 6` consecutive training weeks without a deload (and active plan doesn't already schedule one this week), **OR**
    2. `>= 2` tendon anchors sit in `Amber` (`ACWR >= 1.3` or `pain 3–4`) for 2 consecutive sessions, **OR**
    3. Any anchor hits `Red` (`pain >= 5`).
  - Actions: **`Enable 1-Week Deload (-30% Vol / -10% Load)`** | **`Remind Next Week`** | **`Dismiss`**.
  - Sets `activePlan.manualDeloadWeekUntil` so `progression.ts` cleanly freezes weight bumps during the deload week.

---

### P2 — Live Gym Ergonomics & Feedback Loop

#### P2-A: **Interactive 24h Morning Check Notification Deep-Link**
- **Gap**: `scheduleMorningCheckNotification()` already exists in [timerService.ts](../../src/services/timerService.ts), but tapping the OS notification does not route directly to a focused check-in sheet.
- **Spec**:
  - Add notification payload `{ route: '/(tabs)', openCheckTendonIds: [...] }` and listener in `src/app/_layout.tsx` (`Notifications.addNotificationResponseReceivedListener`).
  - Opening from notification immediately opens the compact **3-second 0–10 pain slider + L/R/Both chip modal** right over `Today` with zero hunting.

#### P2-B: **Gesture Drag-and-Drop Reorder + Real-Time PR Celebration**
- **Already Installed**: `react-native-reanimated` (`4.7.1`) and `react-native-gesture-handler` are in `package.json`.
- **Spec**:
  - Replace/augment up/down arrows in `workout/active.tsx` and `routine/[id].tsx` with long-press drag handles (`44pt` hit zone) that snap with light haptic tick (`triggerCueHaptic('tap')`).
  - On checking off a set that breaks live `e1RM` or `Set Volume` PR (excluding warmup & first-ever set of an exercise), trigger:
    - Brief inline citron PR flash chip on the set row (`NEW e1RM PR · +5 lb`)
    - `Success` haptic feedback
    - Optional compact top toast (no blocking modal!).

#### P2-C: **Rest-Timer Audio Ducking & Custom Chimes**
- **Spec**: Add preset sound selector (`Classic Ding`, `Low Pulse`, `Vibrate Only`, `Silent`) inside Settings → Timer & Feedback, respecting gym music playback (never hijack background Spotify/Apple Music audio focus on iOS/Android).

---

### P3 — Analytics, Goal Lines & Social Sharing Depth

#### P3-A: **Measurement Goal Lines, Entry Editing & Backdating**
- **Spec** (extends `/tools/measurements` + `sinewStore.tsx`):
  - Allow setting an optional **target goal value** per metric (e.g., `Bodyweight: 170 lb`, `Waist: 80 cm`), persisted in `profile.metricGoals: Record<string, number>`.
  - Render horizontal dashed target rail on `MetricAreaChart` + `"{X} {unit} to goal"` readout.
  - Allow **backdating** (`YYYY-MM-DD` date picker on log form) and **editing** an existing measurement or bodyweight row (not just log/delete).

#### P3-B: **Exercise Relative Ratio & Dual-Lift Comparison Charts**
- **Spec** (extends `src/app/exercise/[id].tsx` + `src/engines/bodyAnalytics.ts`):
  - Add **`BW Ratio (× BW)`** chart toggle alongside `e1RM`, `Max Weight`, `Best Set Vol`, and `Total Vol` using `findNearestBodyweightG()` so cutting/bulking strength trends stay honest.
  - Add optional **"Compare With"** selector overlaying a 2nd exercise normalized to `% change from start` (e.g., *Incline Bench vs. Flat Bench* or *Front Squat vs. Back Squat*).

#### P3-C: **Full-Screen Shareable Bodygraph Poster (`F8` Upgrade)**
- **Spec** (reuses `react-native-view-shot` already wired in `review/[sessionId].tsx`):
  - Add a **Share Poster** button on `/body` and post-workout `review/[sessionId].tsx` that renders a crisp **9:16 Citron Cadre poster** combining:
    - Sculpted `Male/Female` **Front + Back** side-by-side SVG silhouettes (`Rank` or `Freshness` highlight)
    - **`DAYS SINCE LAST WORKOUT` / `FRESH GROUPS` / `ENGINE VS. CHASSIS GAP`** callouts
    - Top PR or newly verified tendon material badge (`Kevlar → Carbon`)
    - Subtle `SINEW` wordmark (zero watermarks blocking the graphic).
  - Exports PNG via `captureRef` + `expo-sharing` (with text fallback on web).

---

### P4 — Architecture & Offline Resilience (Production Scaling)

#### P4-A: **Offline Exercise Media Cache & Graceful Fallback**
- **Risk**: All 860 exercise images/loops currently load from `cdn.jsdelivr.net/gh/RepDB/exercise-dataset@main/...`. In a basement gym with zero cell signal, uncached thumbnails show blank boxes.
- **Spec**:
  - Cache viewed frames locally on native (`expo-image` disk cache policy `'disk'` + prefetch current routine's exercise frames when opening a routine or starting a workout).
  - Add a crisp Citron Cadre SVG silhouette/equipment fallback icon inside `ExerciseMediaPlayer.tsx` whenever offline or load fails (never leave an empty light-blue box!).
  - Keep visible `RepDB (repdb.co)` attribution in Settings, Exercise Library, and Exercise Detail.

#### P4-B: **Store Decomposition & Incremental SQLite Sync**
- **Current Debt**: `src/store/sinewStore.tsx` is **`2,607` lines**, and `syncNormalizedState()` currently executes `DELETE` + bulk `INSERT` on normalized tables (`bodyweight_logs`, `body_measurements`, `sessions`, `logged_sets`) on sync.
- **Spec**:
  - Split `sinewStore.tsx` into focused internal hooks/modules (`useMetricsSlice`, `useRoutineSlice`, `useWorkoutSlice`, `useTendonSlice`) while preserving the exact public `useSinew()` API so zero screens break.
  - Upgrade `repository.ts` to dirty-table / row-level upserts with `deleted_at` tombstones (prepares cleanly for future cloud sync and keeps 3+ years of history instant).
  - Add unit tests for `standards.ts` edge bounds, `anatomyPaths.ts` mirror symmetry & valid closed paths, and `repository.ts` backup/restore round-trip integrity.

---

## 3. Recommended Sprint Order

1. **Sprint A (Quick Wins & Signature Visual)**: `P0-1`, `P0-2`, `P0-3` + **`P1-A` (Freshness Heatmap Mode on 4-View SVG)** + **`P3-C` (Shareable Bodygraph Poster)**.
2. **Sprint B (Tendon Coaching Loop)**: **`P1-B` (1-Tap Armor Micro-Routine)** + **`P1-C` (Tendon Trend & ACWR Charts)** + **`P1-D` (Auto-Deload Detector)** + **`P2-A` (Morning Check Deep-Link)**.
3. **Sprint C (Gym Feel & Depth)**: **`P2-B` (Drag Reorder + Live PR Flash)** + **`P2-C` (Timer Audio Ducking)** + **`P3-A` (Measurement Goals/Backdate)** + **`P3-B` (BW Ratio & Compare)**.
4. **Sprint D (Scale & Hardening)**: **`P4-A` (Offline Media Cache)** + **`P4-B` (Store Split + Incremental SQLite Sync)**.

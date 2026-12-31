# [ARCHIVED · COMPLETED] Upgrade Blueprint — Waves 1–5 & Sprint 2 (v3.1)

> **Archive Status**: ✅ **COMPLETED** — All Waves 1–5 + Sprint 2 Steel-Man items implemented in `src/` (`useSyncUniwindTheme`, `UndoSnackbar`, Onboarding w/ disclaimer & Pull-Up, Routine & full 10-engine Rule Editor, Custom Plan Builder & Weekly Volume Preview, Sculpted 4-View `BodygraphSVG` + `ChassisGapChart`, Active Logger w/ reorder/auto-scroll/discard guard/hold timer/dynamic +10% whisper/multi-select picker, `recalc.ts` + normalized SQLite sync, CSV Importer w/ DB toggle & nearest BW, Monthly Calendar Heatmap + Past Set Editor, 3-Tab Measurements & Weight Hub, Calculators, Equipment Plate Editor, and stylized Engine-vs-Chassis Share Card).
> **See Next Work**: [NEXT_FEATURES_SPEC.md](../active/NEXT_FEATURES_SPEC.md) · **Master Index**: [PLAN.md](../../PLAN.md) · **Architecture**: [ARCHITECTURE.md](../reference/ARCHITECTURE.md)

---

## 0. Historical Codebase Gaps (Resolved in Waves 1–5)

These 4 original v3.0 audit gaps have now been resolved in `src/`:

1. **Monolithic Persistence Gap** *(Resolved)*: `src/db/repository.ts` now runs one-time `AsyncStorage → SQLite` migration on native and transactionally syncs normalized tables (`user_profile`, `bodyweight_logs`, `body_measurements`, `sessions`, `session_exercises`, `logged_sets`, `morning_checks`, `tendon_state`) alongside the fast `app_meta` snapshot; `src/engines/recalc.ts` recomputes PRs, rollups, and tendon ACWR chronologically on edits/deletes.
2. **Hardcoded Theme Gap** *(Resolved)*: `useSyncUniwindTheme` drives `System / Light / Dark / OLED` dynamically across tabs, charts, SVG, modals, and screens.
3. **Destructive Tap Hazard** *(Resolved)*: Set deletion uses explicit Trash icon inside the expanded row + 5s `UndoSnackbar`, and Discard Workout requires a confirmation modal.
4. **Dead v1.0 & Starter Files** *(Resolved)*: Legacy prototype files were removed.

---

## 1. Upgrade-by-Upgrade Steelman, Edge Cases & UX Mapping

### U1 — Live Visual QA & Theme/Layout Hardening
- **Parent Map Node**: Cross-cutting (`F2 · F3 · F6 · Q3`)
- **Steelman (Why do this FIRST)**:
  - Compiling with zero TypeScript errors and passing `expo export` does **not** prove the app looks good or is usable with one thumb in a gym.
  - HeroUI Native `1.1.2` + Uniwind CSS tokens + `react-native-gifted-charts` (`adjustToWidth`) + `MinimizedWorkoutBar` overlay frequently produce real layout bugs: clipped chart axis labels, low-contrast inputs inside `Card`, dark-on-dark icons, tab bar height clipping, and broken web/light-mode mismatches.
  - Fixing visual defects *before* piling on 4 new screens avoids multiplying layout debt.
- **Concrete Edge Cases to Inspect & Fix**:
  1. **Light vs. Dark vs. OLED True-Black**: Wire `profile.themeMode` directly to Uniwind / `HeroUINativeProvider` and remove hardcoded `#0F1412` from `(tabs)/_layout.tsx` and inline icon hexes (`#94A3B8`, `#E2E8F0`).
  2. **Chart Empty & Single-Point States**: `E1rmTrendChart` with **1 data point** (first workout!) vs **2 points** vs **30 points** — ensure Y-axis offset never collapses to zero height or clips the tooltip outside the card.
  3. **Keyboard Avoidance & Small Screens**: On 375pt iPhone SE viewports, `workout/active.tsx` rows (`Set | Weight | Reps | Side | Done`) + keyboard must stay reachable without crushing inputs.
  4. **MinimizedWorkoutBar Spacing**: Ensure `paddingBottom` on all 4 tabs clears both the tab bar AND the floating resume bar when active.
  5. **Web Preview Parity**: Confirm `SafeAreaView`, `Modal`, and `react-native-svg` render cleanly across mobile portrait (`390×844`) and desktop browser width (constrained centered container `max-w-xl`).
- **UX Map Effect**: Raises daily usability across `Today`, `Train`, `Body`, `History`, `Active Logger`, `Review`, and `Exercise Detail` with zero extra cognitive load.

---

### U2 — True `expo-sqlite` Native Repository Layer (Behind Unified Adapter)
- **Parent Map Node**: `DB` foundation (`Q1 · Q2 · Q8 · Q10 · F4`)
- **Steelman (Why AsyncStorage JSON breaks at scale)**:
  - **1–3 years of lifting** = ~300–900 sessions, ~6,000–25,000 `logged_sets`. Serializing and `JSON.stringify`-ing the entire state into `AsyncStorage` on *every single keystroke* (`updateActiveSet`) will visibly stutter the live logger and risks **total corruption** if the OS kills the app mid-write.
  - Real `expo-sqlite` (WAL + foreign keys + `withTransactionAsync`) gives: **O(1) single-row draft saves**, **atomic idempotent `finishSession`**, **indexed `O(log N)` chart & history queries**, **safe versioned `is_system=1` catalog upgrades**, and **cloud-sync readiness** (`uuid`, `updated_at`, `deleted_at`).
- **Architecture Pattern**:
  - Define a typed `SinewRepository` interface in `src/db/repository.ts`:
    - **Native (`iOS` / `Android`)**: `sqliteRepository.ts` (real queries against `src/db/schema.ts` + materialized `exercise_rank_cache` & `area_rank_cache`).
    - **Web (`Platform.OS === 'web'`)**: `webStorageRepository.ts` (keeps instant browser previews working without COOP/COEP `SharedArrayBuffer` errors!).
- **Critical Edge Cases**:
  1. **Existing User Migration (Zero Data Loss)**: On first native launch after upgrade, detect legacy `AsyncStorage` key `sinew_v3_persisted_state_v1`, import inside **one SQLite transaction**, verify row counts, then mark `migrated_from_async = 1`.
  2. **Keystroke Debouncing vs. Crash-Proof Save**: Write live `logged_sets` immediately on **check-off**, **blur**, or **300ms debounce** — never block typing on UI thread.
  3. **Past Workout Edit / Delete Recalc**: Deleting or editing an old session runs `recalcService` inside `withTransactionAsync` to recompute: PR flags chronologically, `exercise_rank_cache`, `area_rank_cache`, `tendon_state` 28d ACWR, and clears orphaned `pending` proposals.
  4. **Double-Tap Finish Guard**: `UPDATE sessions SET status='completed' WHERE id=? AND status='in_progress'` — abort if `changes === 0`.
  5. **Catalog v1 → v2 Upgrade Safety**: Only `UPDATE ... WHERE is_system = 1`; never overwrite `is_system = 0` or `exercise_user_prefs`. Deprecated system IDs keep resolving inside old `logged_sets`.
- **UX Map Effect**: Invisible when working properly — shows up as **zero lag**, **zero lost workouts**, and **instant Bodygraph & Chart loading** even with 5 years of history.

---

### U3 — 3-Screen Guided Onboarding (`/onboarding`, `F1`)
- **Parent Map Node**: `F1` (`→ Q3 · Q4 · Q5 · F2`)
- **Steelman (Why Day 1 currently fails)**:
  - Right now a brand-new user drops straight onto `Today` with fake hardcoded defaults (`30 yr`, `male`, `175 lb`, `consistent`). Every strength percentile and starter tendon prior is **wrong on arrival** — which destroys the entire *"no fake numbers"* credibility promise!
  - A crisp **<45-second, 3-step onboarding** gives instant personalization, sets honest **`Estimated`** priors, captures medical disclaimer consent cleanly, and delivers an immediate `"Whoa, cool"` Bodygraph reveal.
- **Exact UX Flow (Max 3 Screens + Skip)**:
  1. **Step 1 — You & Units**: `Unit (lb/kg)`, `Age`, `Bodyweight`, `Sex` (`Male / Female / Other` → shows `rankCurveSex` picker only if `Other`).
  2. **Step 2 — Durability Baseline**: `Training Age` (`Sedentary / Casual / Consistent / Veteran`), optional `Cranky Joints` chips (multi-select from 8 tendon anchors → caps starter prior & marks flagged), `Tendon Mode` (`Ambient` pre-selected with 1-line explanation).
  3. **Step 3 — Fast-Track Your Rank *(Optional)***: Enter 1–3 known lifts (`Bench`, `Squat`, `Deadlift`, `Pull-Up`) with a prominent **`Skip — start fresh`** button + compact non-diagnostic disclaimer checkbox (`"Training-load guidance, not medical advice"`).
  - **Exit**: Lands on **Body** or **Today** showing your freshly computed `Wood → Olympian` starter ranks + `Estimated` dashed tendon rings!
- **Edge Cases**:
  - **Force-quit mid-onboarding**: Only set `onboarding_completed_at` on Step 3 completion/skip.
  - **Re-entry / Reset**: Settings → *"Reset All Local Data"* routes straight back to `/onboarding`.
  - **Unrealistic input guard**: Clamp age `13–110`, BW `30–300 kg`, starter lifts validated against positive numbers.
  - **Starter lifts must NOT create fake history sessions**: Store initial lifts cleanly as `is_baseline_seed = 1` (or allow editing/removing) so they don't pollute calendar heatmap dots or weekly tonnage!
- **UX Map Effect**: Connects `Cold Install → F1 → Honest Personalized F2 Bodygraph` with zero fake defaults and zero pull-up bar friction.

---

### U4 — Full Routine & Progression Rule Editor (`/routine/[id]`, `Q6` + `F5`)
- **Parent Map Node**: `Q6 → F3 → F5 → F6`
- **Steelman (Why this unlocks the core product promise)**:
  - Right now users can *run*, *duplicate*, and *archive* the 15 pre-coded routines — **they cannot build or edit a routine, configure circuits, or tweak progression rule parameters!**
  - Without `/routine/[id]`, our flagship promise (*"nothing hardcoded or black-boxed — fluid progression rules with sensible defaults"*) isn't actually accessible in the UI.
- **Exact UX Capabilities**:
  - **Header**: Editable `Name`, `Folder` (`Core Splits / Tendon Armor / Custom`), `Goal Tag`, `Archive` / `Duplicate` / `Start Now`.
  - **Exercise List (Reorderable)**: Up/down (or drag) reorder, **Add Multiple Exercises**, **Remove**, **Routine Note** (Tier 2 cue).
  - **Circuit / Superset Grouping**: Tap *"Link with next"* to assign shared `superset_group_id` (`A1 · A2 · A3` color bar — supports **3+ exercises**!).
  - **Per-Exercise Target Slot**: `Sets`, `Rep Min–Max` (or `Duration Sec` for timed/isometric), `Target Weight`, `Tempo` (`3-1-1-0` presets), `Rest Sec`.
  - **Transparent Progression Rule Drawer**: Pick any of the **10 engines** (`Standard` preset pre-filled) and expand **Parameters** to edit `increment`, `failThreshold`, `deloadPct`, `setsMin/Max`, `trainingMax`, `targetRpe`, or `painGreenMax/RedMin` — with a **1-line plain-English preview** (*"When all 3 sets hit 12 reps → propose +5 lb and reset to 8 reps"*).
  - **Live Plan Volume & Tendon Preview**: Mini pill summary at top (`Total Sets · Est. Time · Primary Tendon Anchors loaded`).
- **Edge Cases**:
  1. **System Routine Edit Guard**: System routines (`isSystem = true`) show *"Edit creates a custom copy"* (or keep read-only with 1-tap `Customize Copy`), preserving clean catalog updates!
  2. **Mid-Plan Reference**: If a routine is part of an `activePlan`, clearly label which plan days use it so edits feel intentional.
  3. **Immutable History Guarantee**: Editing a routine **never** alters completed `sessions` or in-progress `routine_snapshot_json`.
  4. **Orphaned Proposal Cleanup**: Deleting an exercise from a routine marks any `pending` progression proposal for that `routine_exercise_id` as `deferred`/`cancelled`.
- **UX Map Effect**: Closes the loop between `Train (Q6)`, `Progression Engine (F5)`, and `Batch Review (F6)` — users finally have full transparent control.

---

### U5 — Strong / Hevy CSV Importer (`Q2`)
- **Parent Map Node**: `Q2 → DB → F4 → F2`
- **Steelman (The #1 switcher growth lever)**:
  - Lifters with 1–5 years of logs in **Hevy** or **Strong** refuse to start from zero. A clean **10-second CSV import** turns Sinew into an instant dopamine reveal: *"You just imported 142 workouts → your Bench is Gold II, Quads are Platinum I, and your Shoulder/Elbow tendon load jumped 1.4× over the past month!"*
- **Supported Formats & Auto-Detection**:
  - **Hevy CSV**: `title,start_time,end_time,exercise_title,set_index,set_type,weight_lbs|weight_kg,reps,distance_km,duration_seconds,rpe`
  - **Strong CSV**: `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE`
  - **Sinew JSON/CSV**: Lossless round-trip restore!
- **Exact 3-Step Import UX**:
  1. Pick file (`expo-document-picker`) → auto-detect format & unit (`lb`/`kg` or ask once if Strong omits header unit!).
  2. **Match Preview Screen**: Shows *`142 workouts · 28 exercises auto-matched · 3 unmatched`*. For each unmatched name, 1-tap: `Map to existing`, `Create custom (with auto 2× DB check!)`, or `Skip`.
  3. **Commit Transaction**: Inserts with `is_imported = 1`, `import_source = 'hevy_csv' | 'strong_csv'`, skips duplicate sessions matching `(workoutDate, name, totalSets)`, runs `recalcService` → displays instant **Import Summary & Starter Bodygraph**!
- **Critical Edge Cases**:
  1. **Encoding / Quoted Commas / Semicolons**: Proper RFC-4180 CSV parser (handles commas inside exercise notes like `"bench, seat 4"` and UTF-8 BOM from Excel!).
  2. **Dumbbell Double-Volume Warning**: Strong/Hevy users often logged DB weight differently (per-hand vs total). Show a clear 1-line check: *"Dumbbells imported as per-hand (2× volume)."*
  3. **Historical Bodyweight Gap**: Imported sessions use nearest prior `bodyweight_logs` entry (falling back to current BW).
  4. **Never Trigger Fake Pending Proposals or Morning Checks**: Imported workouts build **PRs, Charts, Ranks, and chronic 28d tendon load** — they must **NOT** generate 142 old pending progression proposals or wake up a 24h morning ping!
  5. **Undo Import**: Because every row carries `import_source`, offer a 1-tap *"Remove imported batch"* if anything looked wrong.
- **UX Map Effect**: Eliminates cold-start friction directly into `F2 (Bodygraph)`, `Q8 (History)`, and `Q18 (Gifted Charts)`.

---

### U6 — Interactive Bodygraph SVG Silhouette (`F2`)
- **Parent Map Node**: `F2` (Body tab centerpiece + `F8` share card anchor)
- **Steelman (The viral visual hook)**:
  - Lists of 11 cards + 8 cards are informative, **but nobody screenshots a card list for TikTok or Instagram**. A crisp **Front / Back SVG Bodygraph** colored by **Muscle Rank (`Wood → Olympian`)** with toggleable **Tendon Anchor Nodes (`Cord → Adamant` + dashed/solid/glowing Confidence Rings + pulsing ACWR warning dots)** instantly communicates Sinew's entire moat in **one glance**.
- **Exact UX Interactions**:
  - **2 Segmented Toggles above silhouette**: `Front | Back` and `Muscles | Tendons | Overlay`.
  - **Tap any Muscle region** (e.g., `Biceps`): opens compact summary sheet showing:
    - Muscle Rank (`Gold II · 440`) + Top-3 contributing lifts (tap → `/exercise/[id]`)
    - **Both linked tendon anchors** underneath (e.g., `Shoulder Complex / LHBT` AND `Anterior Elbow / Distal Biceps`) — solving the overlap question visually!
  - **Tap any Tendon node**: highlights `ACWR`, `Confidence Ring`, `Source Badge` (`Clinical Norm` vs `BW Coaching Benchmark`), `Affected Side (L/R)`, and 1-tap **`Calibrate`** or **`Run Armor Micro-Routine`**!
- **Edge Cases**:
  - **Hit-target size**: Small joints (wrists, ankles, elbows) need invisible **`44×44pt` touch circles** in SVG so sweaty gym thumbs never miss!
  - **Colorblind safety**: Pair color shading with subtle rank/confidence badge text inside the sheet (never rely on red vs green alone).
  - **Zero-data state**: Unranked muscles render clean neutral slate outline with `"Start a lift to illuminate"` instead of harsh `Wood` mud brown.
- **UX Map Effect**: Becomes the visual anchor of `F2 (Body)` and directly feeds `F8 (Verified Share Card)`.

---

### U7 — Critical Daily-Use Logger & Safety Fixes (Don't Leave Behind!)
| Gap | Current State in `src/` | Target Fix | UX Node |
| --- | --- | --- | --- |
| **Set Delete Safety** | Tap index number = instant delete! | Swipe-to-delete (or trash icon in expanded row) + **5s Undo Snackbar** | `Q15` |
| **Inline RPE/RIR & Pain Quick-Toggle** | Stored in `domain.ts`, **no UI input** in `active.tsx`! | Optional expandable mini-row under active set (`RIR 0–4`, `RPE 6–10`, `Pain 0–10`) so progression engines `rpe_autoreg`, `apre`, `tendon_iso_eccentric` have real inputs! | `F3 → F5` |
| **Tap-to-Fill Previous Ghost Set** | Pre-fills blank values silently; no visible `"Prev: 135×8"` column | Add compact muted **`Prev`** cue above/beside inputs so users always see what to beat! | `F3` |
| **Circuits (`A1/A2/A3`) Auto-Scroll** | Schema supports `supersetGroupId`, UI doesn't render or advance | Colored left border linking grouped exercises + auto-scroll on check before starting rest timer | `Q13` |
| **Pause Workout & Edit Past Workout** | Only `Finish` / `Discard` / `Delete` | Pause clock + edit `started_at`/`completed_at` + edit sets on past sessions (triggers recalc!) + **`Repeat Workout`** & **`Save Session as Routine`** | `Q17 · Q8` |
| **Inline Unconfirmed Proposal Resurface** | Banner on `Today` only | Also show inline chip right above Set 1 inside `workout/active.tsx` if skipped earlier | `F6 → F3` |
| **Shareable PNG Progress Card** | Text-only `Share.share` | Render styled card (Bodygraph / Tendon Material Delta / PR) via `react-native-view-shot` | `F8` |
| **Body Measurements & Standalone Calculators** | Actions exist in store, **no route screens yet** | Add `/tools/measurements` (w/ Gifted Charts trend!) + `/tools/calculators` (`1RM %` + `Plate Calc`) | `Q5 · Q9` |
| **Custom Numeric Keypad** | Uses native OS keyboard | Optional docked keypad with `+2.5/+5`, `RPE/RIR`, `Next`, `Plate Calc` | `Q12` |
| **Dead v1.0 File Cleanup** | 8+ unused prototype files remain | Delete legacy v1.0 files once `U1–U2` land | Hygiene |

---

## 2. Recommended Execution Order (Dependency-Safe)

```mermaid
flowchart LR
    P1["Wave 1: U1 Visual QA & Theme Fix + Set Undo + Dead v1 Cleanup"] --> P2["Wave 2: U3 Onboarding + U4 Routine & Rule Editor"]
    P2 --> P3["Wave 3: U6 Interactive Bodygraph SVG + U7 Logger Inputs (Prev/RPE/Pain/Circuits)"]
    P3 --> P4["Wave 4: U2 True expo-sqlite Repo Adapter + U5 Strong/Hevy CSV Importer"]
    P4 --> P5["Wave 5: Tools (Measurements, Calculators, Edit Past, PNG Share Cards)"]
```

> **Why this order?**
> 1. **Wave 1** makes every existing screen visually crisp, safe, and theme-consistent immediately.
> 2. **Wave 2** unlocks Day 1 personalization (`Onboarding`) and makes routines/progression rules genuinely editable (`Routine Editor`).
> 3. **Wave 3** delivers Sinew's signature viral centerpiece (**Bodygraph SVG**) and wires the real `RPE/RIR/Pain` + `Prev` inputs inside the Live Logger.
> 4. **Wave 4** swaps persistence cleanly onto `expo-sqlite` (with one-time AsyncStorage migration) and unlocks zero-friction switching via the **CSV Importer**.
> 5. **Wave 5** completes all remaining polish tools & PNG sharing.

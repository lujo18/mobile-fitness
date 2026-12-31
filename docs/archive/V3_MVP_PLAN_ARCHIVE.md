# [ARCHIVED · COMPLETED] PLAN.md — Sinew v3.0 Original Source of Truth

> **Archive Status**: ✅ **COMPLETED** — Phases A–C and all v3.0 core specs are shipped in `src/`. Kept as historical design record; see current index at [PLAN.md](../../PLAN.md) and open work in [NEXT_FEATURES_SPEC.md](../active/NEXT_FEATURES_SPEC.md).
> **App Root**: `/home/antigravity/my-app` (Expo SDK 58 + Expo Router + TypeScript + `expo-sqlite`)
> **Architecture Blueprint**: [ARCHITECTURE.md](../reference/ARCHITECTURE.md)
> **Technical Companion**: [DATABASE_AND_MODELS.md](../reference/DATABASE_AND_MODELS.md)
> **Research Companion**: [CORE_SYSTEMS_RESEARCH.md](../reference/CORE_SYSTEMS_RESEARCH.md)
> **QoL Audit**: [QOL_AUDIT_DONE.md](./QOL_AUDIT_DONE.md)
> **Note on Sync**: Phases A–C and Waves 1–5 (including normalized SQLite sync, `recalc.ts`, 10 progression engines, Bodygraph SVG, CSV Importer, Routine/Rule Editor, Custom Plans, and Monthly Calendar Heatmap) are implemented in `src/`. Native-only stretch items moved to [NATIVE_AND_RELEASE.md](../active/NATIVE_AND_RELEASE.md).

---

## 1. Locked Product Decisions (From Grilling Session)

| # | Decision | Locked Spec |
| --- | --- | --- |
| 1 | **Tendon Alert Behavior** | **Soft Warning + Suggested Weight Adaptation** (never hard-block). Delivered through **3-stage anticipated UX** (see Section 2). |
| 2 | **Strength Rank Scaling** | **Age + Bodyweight + Sex** on Day 1 using offline parametric curves (inspired by Strength Level's 5/20/50/80/95% percentile model + McCulloch age scaling + allometric BW ratios). Zero backend required. |
| 3 | **Unilateral L/R Logging** | **Always optional** via clean `Split L/R` toggle per exercise. Automatically prevents double-volume miscounting when split. |
| 4 | **Plan Scheduling** | **Hybrid Anchor Model**: **Rolling Queue** is default (zero guilt, best retention), with optional **Calendar-Bound pinned weekdays** + explicit Missed-Day policy (see Section 4). |
| 5 | **Plans Catalog** | **Full catalog upfront** (7 flagship plans + standalone & Tendon Armor routines) once core SQLite models are locked. |
| 6 | **Mid-Workout Routine Edit** | **Always prompt**: *"Today only vs. update Routine going forward"* — past sessions stay immutable snapshots. |
| 7 | **Double vs. Single Volume** | Built directly into the **Exercise model** (`volume_multiplier: 1 | 2`). Dumbbell / single-limb exercises default to `per_hand` + `double_volume` (`10 reps` shown, `2×` tonnage counted). |
| 8 | **Post-Workout Review** | **One Batch Review Card** after saving: highlights **PRs**, **subtle Routine Diffs** (`+set`, `-set`, swapped, load/rep delta), and **checkboxes for all progression proposals** (skipped items resurface inline next session). |
| 9 | **Progression Engines** | **Full pluggable architecture upfront** (`linear`, `double_classic`, `double_dynamic`, `triple`, `reps_sum`, `stage_gzclp`, `wave_531`, `rpe_autoreg`, `apre`, `tendon_iso_eccentric`). |
| 10 | **Fluid / Non-Blackboxed Rules** | Ship sensible **"Standard"** presets to eliminate decision fatigue, while letting users inspect & edit every parameter (`increment`, `deloadPct`, `failLimit`, `repMin/Max`, `tendonGate`) transparently. |
| 11 | **Tendon Rank Tiers** | **6 Material Tiers** (`Cord → Cable → Kevlar → Carbon → Titanium → Adamant`) mapped over `1–1000` with matched durability colors (see Section 5). Muscle/Exercise ranks use **9 Liftoff-parity tiers** (`Wood → Olympian`). |
| 12 | **Benchmark Transparency** | Explicitly badge **`Clinical Norm`** (Achilles HRET, Grip) vs **`BW Coaching Benchmark`** (other tendons) vs **`Estimated Prior`**. |
| 13 | **Exercise Library & Ownership** | **Full ~320-exercise library** seeded locally in SQLite (`yuhonas/free-exercise-db` Unlicense base). Strict **`is_system = 1`** (versioned, read-only, soft-deprecate) vs **`is_system = 0`** (user CRUD, soft-delete). **`mapping_confidence: 'curated' | 'mapped' | 'generic'`** clearly differentiates high-precision tendon impact (`~55` core lifts) from general mappings (`~265` lifts). |

---

## 2. Deep Answer to the Biggest Question: ROI & Intuitive UX of the Tendon System

### A. What Is the Real ROI of Tendon Development?
If the tendon layer is **hidden behind a tiny toggle**, nobody uses it and the app becomes a generic Hevy/Liftoff clone with zero moat. If it's a **noisy popup blocking PRs**, lifters hate it and churn.

**Its real, lasting ROI comes from 4 concrete outcomes users feel and see:**
1. **Zero-Friction Differentiation**: Regular workout logging *automatically* powers tendon load tracking (`ACWR` + `M:T Gap`). Users get real value even if they never touch a separate rehab screen.
2. **Anticipated Injury Prevention (The "Smart Spotter" Effect)**: Lifters *know* when their elbow, knee, or shoulder is starting to get cranky after heavy jumps. Showing a visual warning *before* the flare-up builds immediate trust ("this app actually understands my body").
3. **Visual Collectible Progress**: Turning dashed `Estimated` rings into crisp `Calibrated` / `Verified` material badges (`Cord → Titanium`) gives a **second meaningful progression loop** that doesn't stall when your Bench Press plateaus.
4. **Actionable 2-Tap Adjustments**: Instead of saying *"careful, knee stress high!"*, the app hands you the exact adjusted weight/tempo/isometric finisher.

### B. Should Tendon Mode Be Optional or Ambient?
**Make it Ambient by default — NOT a buried toggle, and NOT an intrusive gate.**
In `user_profile.tendon_mode` (changeable in Settings):
- **`ambient` (Default for everyone)**: Compact colored tendon dots + `M:T` gap bar on Bodygraph & subtle inline chip on exercises. Batch review shows tendon-adapted suggestions *alongside* normal progression.
- **`focused`**: Surfaces a daily 5-min Tendon Armor card + next-morning 24h pain check prompt on `Today`.
- **`minimal`**: For pure strength loggers — hides visual chips until a joint pain flag (`≥ 3/10`) or extreme `ACWR ≥ 1.5` spike occurs.

### C. The 3-Stage "Anticipated Alert" UX (Never Abrupt!)
Goal: *The user consciously expects the suggestion before it ever appears.*

```mermaid
flowchart LR
    S1["Stage 1: Ambient Signal (During Exercise List & Set Logging)"] -->|"User sees tiny Amber dot / ACWR 1.3x pill beside Elbow tag"| S2["Stage 2: Inline Pre-Set Whisper (If Jumping Weight Rapidly)"]
    S2 -->|"Subtle 1-line note under weight input: 'Elbow ramping · 3s lower rec.'"| S3["Stage 3: Post-Workout Batch Adaptation Card"]
    S3 -->|"Side-by-side choice: [Muscle Earned: 145 lb] vs [Tendon-Safe: 140 lb + 3s lower]"| S4["User Consciously Chooses (Zero Surprise!)"]
```

- **Stage 1 (Ambient)**: On the exercise header inside a live workout, show a tiny pill next to the linked anchor: e.g., `Elbow ●` (Green = clear, Amber = `ACWR 1.26–1.49×` or `Gap > 80`, Coral = `ACWR ≥ 1.5×` or `pain ≥ 5`).
- **Stage 2 (Pre-Set Whisper)**: If the user manually types a weight `+10%+` higher OR starts a set on an Amber/Coral tendon, render **one quiet inline line** under the set table (*no modal!*): *"Elbow load is 1.4× your 4-week norm — tap to log 0–10 feel after set."*
- **Stage 3 (Post-Workout Batch Review)**: When saving the workout, the suggestion card feels completely logical:
  - **Normal flow (Green tendon)**: Single checked checkbox — `Bench Press: 135 → 140 lb (Hit 3×8)`
  - **Amber tendon**: Unchecked by default with side-by-side toggle — `[Suggested Safe: Hold 135 lb, aim 3×9 @ 3s lower]` vs `[Take +5 lb: 140 lb]`
  - **Red tendon / Pain ≥ 5**: Highlighted card offering **`-12%` to `-20%` pull-back** OR **swap to `3×35s` analgesic isometric hold**, plus a 1-tap `Override anyway` link.
- **How it differs inside Auto-Progression Plans vs. Ad-Hoc Free Workouts**:
  - **Inside a Plan/Routine**: Writes an explicit `progression_proposal` tied to `routine_exercise_id`. Approved choice updates the template's *next* target.
  - **Ad-Hoc Free Workout (no `routine_id`)**: Still updates `M` rank, `T` score, `ACWR`, and PR badges! Offers a one-tap `"Save as Routine"` + still shows tendon load summary in Batch Review (no routine diff shown).

---

## 3. Master End-to-End Cause-Effect Architecture

```mermaid
flowchart TD
    SEED["Bundled Catalog v1 (320+ exercises from free-exercise-db + 7 plans + 5 tendon routines)"] -->|"Versioned idempotent upsert (is_system=1)"| DB[("Local SQLite (WAL + FK + user_version migrations)")]
    PROF["F1: Onboarding (Age, Sex, BW, Training Age, Optional Lifts, Unit)"] -->|"Seeds parametric M standards + Estimated T prior"| DB

    DB --> HOME["F2: Today & Bodygraph (1-1000 Ranks + Confidence Rings + Active Plan Slot)"]
    HOME -->|"Start Planned / Routine / Empty Workout"| LOG["F3: Full Workout Logger (Single/Double Vol, Split L/R, Tempo, Set Types, Rest Timer, Ambient Tendon Dot)"]

    LOG -->|"Save Session (immutable snapshot!)"| AGG["F4: Transaction Aggregator (Volume, e1RM, PRs, Routine Diff, ACWR, M/T Updates)"]
    AGG --> PRG["F5: Pluggable Progression Engine (10 declarative rules + Tendon Safety Gate)"]
    PRG --> REV["F6: Single Batch Review Screen (PR Highlights, Faint Routine Diff, Pending Proposals, 2-option Safe Adapt)"]

    REV -->|"Accept / Modify / Hold / Override"| DB
    AGG -->|"If heavy load or amber/red tendon"| MC["F7: 24h Next-Morning Stiffness Check (0-10 VISA-style)"]
    MC -->|"Green 0-2 / Amber 3-4 / Red 5+"| DB
    DB -->|"Updates exercise_rank_cache, area_rank_cache, tendon_state"| HOME
    AGG -->|"Real PR / Balanced Tier Up / Verified Tendon"| SHARE["F8: Shareable Progress Card (Engine vs Chassis)"]
```

---

## 4. Practical Assessment: Rolling Queue vs. Calendar-Bound Plans

| Mode | Practicality Verdict | How It Works | Missed-Day Behavior |
| --- | --- | --- | --- |
| **Rolling Queue (Recommended Default)** | **Highest retention** for everyday lifters & busy schedules | Cycle through `[Workout A → B → C → D]` regardless of weekday. Track weekly goal (`"3/4 this week"`). | Zero guilt, zero broken calendar. Miss Wednesday → Thursday simply shows Workout B. |
| **Calendar-Bound (Optional Setting)** | **Best for strict powerlifters / structured runners** | Pin routines to specific weekdays (`Mon/Tue/Thu/Fri`). | User chooses `missed_day_policy`: **`shift_next`** (pushes rest of week +1 day), **`skip`** (jumps to today's scheduled routine), or **`roll_window`** (carry missed session into next open rest day). |

**UX Recommendation**: Make **Rolling Queue** the default when starting any plan, with a single clean option `"Pin to weekdays"` inside Plan Settings that reveals the weekday chips + Missed-Day Policy picker.

---

## 5. Why 6 Tendon Material Tiers Beat 9

1. **Biological Resolution Reality**: Muscle e1RM can reliably separate 20 lb jumps across 9 fine-grained percentile bands (`Wood → Olympian`). Tendons adapt **3–6× slower** and don't have dense clinical percentiles for every joint—claiming 9 granular tendon ranks implies false precision!
2. **Cognitive Load**: Remembering *two* unrelated 9-tier ladders side-by-side forces users to translate `"Diamond vs. Kevlar? Champion vs. Carbon?"`.
3. **Clean 6-Tier Mapping (1–1000 Scale + Matched Color Accents)**:

| Score (1–1000) | Tendon Material Tier | Paired Muscle Equivalent | Meaning |
| --- | --- | --- | --- |
| `1–199` | **Cord** | Wood / low Bronze | Unconditioned or early baseline |
| `200–349` | **Cable** | Bronze / low Silver | Adapting to regular loading |
| `350–499` | **Kevlar** | Silver / Gold | Solid everyday athletic tolerance |
| `500–699` | **Carbon** | Gold / Platinum | High tensile capacity & clean 24h recovery |
| `700–849` | **Titanium** | Diamond / Champion | Elite verified structural resilience |
| `850–1000` | **Adamant** | Titan / Olympian | Peak multi-month longevity durability |

> Paired with the **Confidence Ring** (`Estimated` dashed · `Calibrated` solid amber · `Verified` glowing emerald · `Flagged` coral) and **Source Badge** (`Clinical Norm` vs `BW Coaching Benchmark`).

---

## 6. Clean Build Sequence (Production Foundation First)

1. **Phase A — Foundation (Next Step!)**:
   - Install `expo-sqlite` + configure WAL, FK, `user_version` migrations in `src/db/`.
   - Write full TypeScript domain models matching [DATABASE_AND_MODELS.md](../reference/DATABASE_AND_MODELS.md).
   - Build seed script parsing `free-exercise-db` (Unlicense) → ~320 exercises with `load_mode`, `volume_multiplier`, `muscle_weights`, `tendon_weights` (`~55 curated`, `~265 mapped/generic`), parametric `strength_standard_curves`, 10 `progression_rules`, 7 `plans`, and 15+ `routines`.
2. **Phase B — Pure Deterministic Engines (Unit-Tested!)**:
   - `calc.ts`: double-volume, e1RM (RIR + 30-rep cap), loadable rounding/plate math, age/BW/sex percentile scorer, top-3 area blend.
   - `progression.ts`: all 10 rule engines + Tendon Gate (`ACWR` + `M:T Gap` + `24h pain`) + `progression_proposals` builder.
   - `tendon.ts`: musculotendinous attribution (incl. Biceps LHBT vs Distal Elbow!), slow EMA update, 24h pain check transitions, `Estimated → Calibrated → Verified`.
   - `diff.ts`: immutable `routine_snapshot_json` vs completed session diffing.
3. **Phase C — Core App Screens**:
   - `Onboarding` (Age, Sex, BW, Training Age, Unit, optional starter lifts).
   - `Today` (Active Plan next workout / rolling queue, due 24h check, quick empty workout, ambient Bodygraph snapshot).
   - `Live Workout Logger` (auto-filled previous sets, plate calc, single/double volume display, optional `Split L/R`, tempo, rest timer, inline ambient tendon dot + whisper, scoped swap dialog).
   - `Post-Workout Batch Review` (PRs, faint routine diffs, Approve/Modify/Hold proposals, side-by-side tendon-safe alternative).
   - `Routines & Plans Hub` (Browse 7 pre-coded plans + custom builder + fluid progression rule editor + Rolling/Calendar toggle).
   - `Exercises Library` (Search/filter 320+ system exercises + full custom CRUD with auto-checked double-volume for dumbbells/unilateral).
   - `Bodygraph & Tendon Detail` (11 muscle areas `Wood → Olympian` + 8 tendon anchors `Cord → Adamant`, tap *Biceps* to see both Elbow Distal & Shoulder LHBT, plus Benchmarks & Share Cards).

---

## 7. Remaining Quick Clarifications (Optional Before Coding Phase A)
Everything else is locked and specified. Only ping me if you want to override any of these sensible defaults:
1. **Default `tendon_mode`**: `ambient` (visible subtle dots & gap, zero nag).
2. **System strength curves**: Legal parametric curves anchored to Strength Level's published 5/20/50/80/95% definitions + allometric BW + McCulloch age scaling (instead of scraping Strength Level's proprietary HTML).
3. **Default scheduling**: Rolling Queue with optional Calendar-Bound weekday pinning.

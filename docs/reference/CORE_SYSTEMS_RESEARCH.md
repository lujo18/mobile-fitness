# Core Systems Research & Edge-Case Reference

> **Purpose**: Domain and technical research backing **Workout Logging**, **Routines**, **Plans/Programs**, **Progression Engines (mandatory user verification)**, **Exercise → Muscle Area → Tendon Mapping (incl. Biceps LHBT vs. distal elbow)**, and **Dual-Layer Ranking Math**.
> **Status**: Living Reference Document — shipped in `src/`. See master index at [PLAN.md](../../PLAN.md) and open work in [NEXT_FEATURES_SPEC.md](../active/NEXT_FEATURES_SPEC.md).

---

## 1. Domain Hierarchy & Lifecycle Architecture

```mermaid
flowchart TD
    EX["Exercise Catalog (atomic movement + equipment + tendon/muscle weights)"] -->|"arranged into ordered slots"| RT["Routine (single workout template: exercises, sets, tempo, progression rule)"]
    RT -->|"assigned to day slots"| PL["Plan / Program (weekly or N-week schedule, rolling vs calendar, deload weeks)"]
    PL -->|"instantiates"| SES["Session (immutable runtime snapshot when user taps Start)"]
    SES -->|"records"| SET["Logged Set (type, weight, reps, RIR/RPE, side L/R, TUT, pain tag)"]
    SET -->|"triggers"| PRG["Progression Engine (evaluates rules + tendon safety gate)"]
    PRG -->|"creates"| PROP["Progression Proposal (status: PENDING_USER_CONFIRM)"]
    PROP -->|"User accepts / edits / defers"| UPD["Updates Next Routine Target (never silently mutates!)"]
    SET -->|"updates fast"| MR["Muscle & Exercise Rank (Wood -> Olympian, 1-1000)"]
    SET -->|"updates slow + 24h check"| TR["Tendon Durability Rank (1-1000 + Confidence Ring)"]
```

### Critical Structural Edge Cases
1. **Template Mutation vs. History Integrity**: If a user edits a `Routine` (changes `3×10` to `4×8` or swaps Barbell Bench for Dumbbell Press), **past `Session` logs must remain immutable snapshots**. Only future unstarted sessions reflect the edit.
2. **Scoped Exercise Swap**: When a machine is taken in the gym, prompt the user on completion: *"Keep Dumbbell Press **today only**, or **update this Routine going forward**?"* Swapping permanently must also ask whether to transfer the progression history or start fresh.
3. **Mid-Plan Routine Editing**: If a `Plan` references a `Routine` used across Weeks 1–8, editing it must ask: *"Apply to remaining weeks of this plan, or fork as a new routine?"*
4. **Calendar-Bound vs. Rolling Queue Scheduling**:
   - *Calendar-Bound* (`Mon=Upper, Tue=Lower, Thu=Upper, Fri=Lower`): breaks cleanly when life intervenes—needs a **Missed Day Policy** (`shift_all`, `skip_to_today`, or `compress`).
   - *Rolling Queue* (`Next workout is always Workout B regardless of weekday`): dramatically reduces guilt and churn; handles missed days natively with zero re-scheduling math.
   - *Recommended default*: **Rolling Queue with target days/week** (e.g., "4 sessions/week"), with optional weekday pinning for power-users.
5. **Partial / Abandoned Sessions**: If a user completes 3 of 6 exercises and leaves the gym:
   - Logged sets still count toward **volume**, **exercise PRs**, **muscle stimulus**, and **tendon stress**.
   - Progression evaluates **only** exercises where all prescribed working sets were completed (never mark skipped exercises as "failed/missed reps"!).
6. **Unit System Switching (`lb` ↔ `kg`)**: Store weights canonically (e.g., integer grams or `kg` float with full precision) + remember the user's `entryUnit` per equipment/gym profile, so toggling `lb`/`kg` never accumulates rounding drift (`135 lb → 61.23 kg → 135 lb`).

---

## 2. Full Workout Logger Spec & Edge Cases

### A. Set Types (Working vs. Non-Working Semantics)
Every set slot needs a `setType`, because ranking, progression, and tendon stress treat them differently:

| Set Type | Counts toward `M` Rank? | Counts toward Progression? | Counts toward Tendon Stress `S`? | Notes |
| --- | --- | --- | --- | --- |
| `warmup` | **No** | **No** | Low (`0.15×`) | Prevents low-load sets from skewing stats or triggering PRs |
| `working` | **Yes** | **Yes** | **Yes** | Standard straight/top/backoff set |
| `amrap` (`+` set) | **Yes** | **Yes** | **Yes** (`1.15×` if high effort) | Drives 5/3/1 & GZCLP progression math |
| `dropset` | First drop only (optional) | **No** | High local fatigue (`0.8×`) | Metabolic fatigue ≠ high mechanical tendon tension |
| `failure` | **Yes** (`RIR = 0`) | **Yes** | **Yes** | Explicit failure marker avoids needing user to type RPE 10 |
| `isometric_hold` | **No** (separate tendon/iso metric) | **Yes** (seconds / added load) | **Yes** (`1.3×`) | Primary tendon-remodeling set type |
| `myorep` | Activation set only | **No** | Moderate | High fatigue; cluster rest 15–20s |

### B. Load Modalities (The #1 Bug Source in Fitness Apps)
An exercise must declare its `loadMode` explicitly so volume, e1RM, and progression increments don't break:
1. **`barbell_total`**: Total weight including bar (default `45 lb` / `20 kg`, configurable for women's `35 lb`/`15 kg`, EZ-bar `25 lb`, trap bar `55–65 lb`). Supports **plate calculator**.
2. **`dumbbell_per_hand`** vs **`dumbbell_total`**: *Huge edge case!* Most lifters log `50 lb` meaning **50 lb in each hand** (`100 lb` total moved). Store `weightMode: 'per_hand' | 'total'` explicitly per exercise and display `50 lb / hand` inside the logger so e1RM and volume aren't halved or doubled.
3. **`machine_stack` / `cable`**: Pin stacks have non-uniform jumps (`+10 lb`, `+15 lb`, or numbered pins `1–20`) and pulley ratios (`1:2` vs `1:1`). Needs custom `increment` override and optional micro-plate/add-on weight.
4. **`bodyweight_plus`**: Pull-ups, dips, push-ups, Nordic curls. Effective load = `(bodyweightKg × bwCoefficient) + addedKg` (e.g., pull-up `~0.95–1.0`, push-up `~0.64–0.70`, dip `~0.95`). Requires user bodyweight history synced from profile!
5. **`bodyweight_assisted`**: Assisted pull-up / dip machine. Effective load = `(bodyweightKg × bwCoefficient) - counterweightKg`. Progression **decreases** the counterweight number (`-5 lb`), *reversed* from normal weight jumps!
6. **`unilateral` (`per_side`)**: Bulgarian split squat, single-arm row, single-leg calf raise.
   - **Critical for tendons**: Tendinopathy and ruptures are often asymmetric. Logger should optionally capture `side: 'both' | 'left' | 'right'` and flag **≥15% L/R asymmetry**!
   - Progression rule for unilateral: **never advance load until the weaker side hits the target** (prevents compounding imbalances).
7. **`timed` / `distance`**: Dead hang, wall sit, plank, farmer's carry. Tracks `seconds` (and optional `loadKg` + `meters`).

### C. In-Gym Ergonomics & Metadata
- **Auto-fill previous performance** (ghost text showing last session's `weight × reps @ RIR`).
- **Tempo field** (`eccentric-bottomPause-concentric-topPause`, e.g., `3-1-1-0`): optional toggle, essential for tendon credit (`eccentric ≥ 3s` unlocks the `1.0×` tendon multiplier; `bouncy/unknown` gets discounted).
- **Superset / Circuit grouping**: Shared `groupId` auto-advances focus `A1 → A2 → Rest` instead of resting after A1.
- **Per-exercise rest timer** (different for heavy T1 compounds `180s`, T2 `120s`, isolations `60–90s`, tendon isometrics `90–120s`).
- **Live RPE / RIR quick-picker** (optional; never mandatory so casual loggers stay fast).
- **Pain/Discomfort inline flag** (only pops the 0–10 joint check when tapped OR on flagged/high-gap tendons—prevents nagging on every set).

---

## 3. Pre-Coded Routine Archetypes (Template Library)

All routines are built from the same `Routine` schema, tagged by `goal`, `equipment`, `durationMin`, and `tendonLoad`:

### A. Core Strength & Hypertrophy Routines
1. **Push (Chest / Delts / Triceps)** — ~50 min: Barbell/DB Bench (`3×5–8`), Overhead Press or Incline DB (`3×8–10`), Cable/DB Lateral Raise (`3×12–15`), Overhead Triceps Extension or Rope Pushdown (`3×10–15`), *Tendon Finisher*: External Rotation Iso or Scapular Push-Up (`2×30s`).
2. **Pull (Back / Rear Delts / Biceps / Grip)** — ~50 min: Weighted/Assisted Pull-Up or Lat Pulldown (`3×6–10`), Chest-Supported Row (`3×8–12`), Face Pull (`3×15`), Incline/Hammer Curl (`3×10–12`, controlled `3s` eccentric), *Tendon Finisher*: Dead Hang or Wrist Extension Eccentric (`2×30–45s`).
3. **Legs (Quads / Hams / Glutes / Calves)** — ~55 min: Back/Goblet Squat (`3×5–8`), Romanian Deadlift (`3×8–10`), Bulgarian Split Squat or Leg Press (`3×8–12`), Leg Curl (`3×10–12`), Standing Single-Leg Calf Raise (`3×10–15`, `2s` pause bottom), *Tendon Finisher*: Wall Sit / Spanish Squat Iso (`2×35s`).
4. **Upper A (Strength Bias)** & **Upper B (Hypertrophy / Joint-Friendly)** — ~55 min each.
5. **Lower A (Quad / Knee Focus)** & **Lower B (Posterior / Hip Focus)** — ~55 min each.
6. **Full Body A / B / C** — ~45–55 min each (rotates squat/hinge/push/pull emphasis; ideal for 2–3×/week).

### B. Dedicated Longevity / Tendon Armor Micro-Routines (5–12 min)
Stackable after any workout OR runnable solo on rest days without violating muscle recovery:
1. **Knee & Patellar Shield**: Spanish/Wall Squat Isometric (`3×35–45s`), Tibialis Raise (`3×15–20`), Slow Eccentric Step-Down (`2×10/side`).
2. **Achilles & Ankle Armor**: Straight-Leg Isometric Calf Hold (`3×35s`), Bent-Knee Soleus Iso (`2×35s`), Controlled Slow Eccentric Heel Lower (`3×10/side`, `4s` lower).
3. **Elbow & Grip Bulletproof** (Golfer's + Tennis + Distal Biceps protection): Slow Eccentric Wrist Extension (`3×12`), Slow Eccentric Wrist Flexion (`3×12`), Neutral-Grip Hammer Iso Hold at 90° (`2×30s`), Dead Hang (`2×max`).
4. **Shoulder & Cuff Durability**: Side-Lying/Cable ER Hold (`3×30s`), Active Scapular Dead Hang (`3×20s`), Controlled Wall Slides / CARs (`2×8`).
5. **Hip & Spine Longevity**: Heels-Down Deep Squat Hold (`3×45s`), Couch Stretch / Hip Flexor Iso (`2×30s/side`), Dead Bug / McGill Curl-Up (`2×10`).

### C. Zero-Equipment Home / Travel Routine
- Bodyweight Split Squat, Tempo Push-Up (`3-1-1-0`), Single-Leg Calf Raise (HRET), Wall Sit Iso, Deep Squat Hold, Towel Doorframe Row Iso.

---

## 4. Pre-Coded Plans / Programs Matrix

Each `Plan` binds `Routine` templates across a weekly or multi-week cycle, declares its **default progression engine per tier**, and ships with a **deload rule**.

| Plan Name | Level | Days / Wk | Cycle Length | Split Pattern | Progression Rule(s) | Deload / Stall Policy | Tendon Safety Fit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1. Foundational 3-Day Full Body (5×5 LP)** | Beginner | 3 | Rolling (8–12 wk) | A / B alternating (M/W/F) | **Linear Progression** (`+5 lb` upper, `+5–10 lb` lower) | Miss 3× → `-10%` deload; 2 deloads → graduate to GZCLP | **Watch carefully**: rapid neural `M` gains often outpace `T`! Pair with tendon finishers. |
| **2. GZCLP (Tiered Linear)** | Beg–Int | 3 or 4 | Rolling (12 wk) | A1 / B1 / A2 / B2 | T1: `5×3+ → 6×2+ → 10×1+`; T2: `3×10 → 3×8 → 3×6`; T3: `3×15+` (Double Prog) | Built-in stage transitions; fresh 5RM reset after `10×1` fail | **High** — built-in volume-to-intensity transitions prevent endless grinding. |
| **3. Upper / Lower (PHUL-Style)** | Intermediate | 4 | 8 wk + Deload | U-Power / L-Power / U-Hyp / L-Hyp | Compounds: **Double Prog** (`4–6`, `6–8`); Hypertrophy: **Dynamic Double Prog** (`8–12`, `10–15`) | Scheduled Wk 9 deload (60% sets, keep load) or autoregulated | **High** — every tendon gets ~72–96h between heavy sessions. |
| **4. 5/3/1 Training Max Wave** | Intermediate | 4 | 4 wk repeating | Squat / Bench / Deadlift / OHP + accessories | **% of TM** (`90% e1RM`): Wk1 `65/75/85%`, Wk2 `70/80/90%`, Wk3 `75/85/95%`, Wk4 Deload (`40/50/60%`) | `+5 lb` upper / `+10 lb` lower TM per 4-wk cycle (only if Wk3 AMRAP hits min reps!) | **Very High** — slow, sustainable submaximal progression aligns beautifully with collagen remodeling. |
| **5. Push / Pull / Legs (PPL 6-Day)** | Int–Adv | 6 | 6–8 wk + Deload | P / P / L / P / P / L / Rest | Compounds: **DP**; Isolations: **DDP** or **Triple Prog** | Mandatory Wk 7 deload; auto-warns if elbow/shoulder gets back-to-back high load | **Medium/Low** — frequent Push+Pull elbow/shoulder overlap requires strict `k_window` monitoring! |
| **6. Hybrid Runner/Lifter (2×/wk)** | All | 2 | Rolling | Full Body A / Full Body B | **Double Progression** (`6–10` / `8–12`) + mandatory Achilles/Patellar iso | Auto-skip heavy lower day if race/long run < 24h | **Very High** — matches Strava 2026 #1 sustainable cadence (`2×/wk`). |
| **7. Bulletproof Hypertrophy (Signature)** | All | 3 or 4 | 6 wk + 1 wk Deload | Upper/Lower or Full Body + **built-in Tendon Armor slot** | **Dynamic Double Progression** + **Tendon Gate** (pauses muscle weight jump if `Gap > 150` or 24h pain ≥ 5) | Built-in tendon-friendly eccentric week & Wk 7 deload | **Signature / Optimal** — showcases Sinew's entire value prop out of the box. |

---

## 5. Progression Calculations Engine (All 8 Models + Mandatory User Verification)

### A. Standardized Progression Models (Exact Deterministic Rules)

1. **Linear Progression (LP)** — *Best for novice compounds*
   - **Rule**: If *all* working sets complete `reps >= targetReps` (with `RIR >= 0` and no red pain tag), propose `nextWeight = currentWeight + increment`.
   - **Edge case**: If `consecutiveFailures >= failThreshold` (default `3`), propose `nextWeight = round(currentWeight * (1 - deloadPct))` (default `10%`).
   - **Time-to-deload counter**: Resets on success or accepted deload.

2. **Classic Double Progression (DP)** — *Best general-purpose default*
   - **Parameters**: `repMin`, `repMax`, `sets`, `increment`.
   - **Rule**:
     - If **every** working set achieves `reps >= repMax` → propose `nextWeight = currentWeight + increment`, `nextTargetReps = repMin`.
     - Else if **at least 1** set improved reps over last session → keep `currentWeight`, nudge target `+1 rep` on lagging sets.
     - Else if stalled `N` sessions → hold weight or propose micro-deload.
   - **Flaw**: Set 1 gets held back waiting for fatigued Set 3 to catch up.

3. **Dynamic Double Progression (DDP)** — *Best for hypertrophy & uneven fatigue*
   - **Parameters**: `repMin`, `repMax`, `increment`, per-set independent history.
   - **Rule**: **Each set progresses independently.**
     - When `set[i].reps >= repMax` at `set[i].weight` → propose `set[i].nextWeight = set[i].weight + increment`, `set[i].nextTargetReps = repMin`.
     - *Alternative ("Top Set Driven")*: When `set[0].reps >= repMax`, bump `set[0]` (and optionally back-off sets at `-10%`).
   - **UX note**: Must clearly display different target weights per set so users aren't confused.

4. **Triple Progression (TP)** — *Best for calisthenics & small isolation jumps (e.g., lateral raises)*
   - **Parameters**: `setsMin..setsMax`, `repMin..repMax`, `increment`.
   - **Rule**: Progress in order: **Reps** (`8 → 12`) → **Sets** (`2 → 3 → 4`, resetting reps to `8` or keeping) → **Weight** (`+increment`, resetting to `setsMin × repMin`).
   - **Why it matters**: Solves the "I can't jump from 10 lb to 15 lb lateral raises yet" problem (a 50% jump!).

5. **Reps-Sum Progression** — *Best for total-volume tracking & messy gym days*
   - **Parameters**: `totalRepsThreshold`, `increment`.
   - **Rule**: If `sum(workingSets.reps) >= totalRepsThreshold` (e.g., 3 sets totaling `≥ 30` reps, whether `12/10/8` or `10/10/10`) → propose `currentWeight + increment`.

6. **Stage / Wave / % of Training Max** — *Best for GZCLP & 5/3/1*
   - **GZCLP Stage Machine**:
     - `T1`: `Stage 1 (5×3+)` --fail--> `Stage 2 (6×2+)` --fail--> `Stage 3 (10×1+)` --fail--> `Reset (test 5RM, set 85% for Stage 1)`.
     - `T2`: `Stage 1 (3×10)` --fail--> `Stage 2 (3×8)` --fail--> `Stage 3 (3×6)` --fail--> `Reset (+15–20 lb over old Stage 1)`.
   - **5/3/1 Wave**:
     - Computes prescribed load = `roundToLoadable(TM * pct[week][set])`.
     - At cycle end, proposes `TM + upperStep (+5 lb)` or `TM + lowerStep (+10 lb)` **only** if final AMRAP hit minimum required reps (and confirms with user).

7. **Autoregulated Progression (RPE / RIR / APRE)** — *Best for intermediate–advanced*
   - **RIR/e1RM Adjustment**: Compute `actual_e1RM` using RPE-adjusted effective reps (`effectiveReps = reps + (10 - RPE)` capped at 30).
     - Compare `actual_e1RM` vs `target_e1RM`. If `>= +2%` → propose small upward bump. If `<= -5%` → propose fatigue hold or `-5%` session pull-back.
   - **APRE (6RM/10RM table)** *(adapted from clinical protocols)*: e.g., on APRE6, hitting `8–10` reps → `+5 lb` next set/session; `11+` → `+10 lb`; `0–2` → `-5 to -10 lb`.

8. **Tendon Isometric / Eccentric Progression** — *Unique to Sinew!*
   - **Parameters**: `holdMin..holdMax` (e.g., `25s → 45s`), `eccentricTempoSec`, `loadKg`, **mandatory 24h morning pain gate**.
   - **Rule**:
     - Only evaluates **after** the 24h morning stiffness check returns **Green (`0–2/10`)**.
     - Ladder: `duration (25s → 45s)` → `added load (+5 lb / +2.5 kg)` (reset duration to `30s`) OR `tempo slow-down (3s → 4s eccentric)`.
     - **Amber (`3–4/10`)**: hold steady, repeat same dose.
     - **Red (`5+/10`)**: **block progression**, propose `-20%` load / revert to pure isometric analgesic hold (`4 × 30s` moderate intensity).

### B. Rounding & Loadable Equipment Edge Cases
Never prescribe `162.5 lb` to someone who only has `5 lb` plates or `17.5 lb` dumbbells when the rack jumps by `5 lb`!
- Each exercise / gym profile supports:
  - `incrementKg` (or `lb`): Barbell `5 lb` (`2.5 kg`), Upper microload `2.5 lb` (`1.25 kg`), Dumbbells `5 lb` (up to 50) or `10 lb` (above 50!), Cable stack `5/10/15 lb`, Custom plate inventory (`[45, 25, 10, 5, 2.5]`).
- **Two-part storage** (like Liftosaur's clean design):
  - `internalExactWeight` (tracks true algorithmic math, e.g., `164.5 lb`)
  - `displayedLoadableWeight` (rounded to nearest loadable weight, e.g., `165 lb`, underlined with tap-to-inspect *"Why 165 lb?"*).
- **Big Jump Protection (DB / Cable)**: If `increment / currentWeight > 15%` (e.g., jumping `15 lb → 20 lb` DB curl = `+33%`), auto-recommend extending `repMax` by `+2–4 reps` (**Rep Buffer**) instead of forcing a painful jump!

### C. Mandatory User Verification State Machine
Per user requirement: *"it'll automatically progress, but it always needs to verify that with the user."*

```mermaid
stateDiagram-v2
    [*] --> evaluating: Session completed (or 24h check logged)
    evaluating --> no_change: Did not hit rule / deload week / incomplete exercise
    evaluating --> pending_confirmation: Rule triggered (weight, reps, stage, deload, or tendon gate)
    pending_confirmation --> accepted: User taps Approve (or Approve Selected)
    pending_confirmation --> modified: User adjusts number (saves custom override)
    pending_confirmation --> held: User taps Keep Current (records reason optional)
    pending_confirmation --> tendon_paused: User respects amber/red tendon warning
    accepted --> [*]: Writes new target to Routine/Plan
    modified --> [*]: Writes user value to Routine/Plan
    held --> [*]: Retains previous target
    tendon_paused --> [*]: Logs safety hold without resetting muscle history
```

- **Edge case — Unconfirmed Queue**: What if the user skips the confirmation sheet after a workout and returns 3 days later? Surface the pending proposal inline on the exercise card (`Last time hit 3×12! Accept 140 lb? [Yes] [Keep 135]`) right before Set 1!
- **Edge case — Verification Fatigue**: Don't pop 8 separate modals! Show **one compact post-workout "Progression Summary" card** with checkboxes (`All checked by default` except *deloads* and *tendon-gated jumps*, which require deliberate opt-in).

---

## 6. Resolving the Gray Area: Where Muscles & Tendons Combine (The Bicep Problem)

> User's exact question: *"The only gray area I have is where tendons and muscles combine, like for example, the tendon in your bicep."*

### A. The Anatomical Reality
A muscle **cannot** pull on bone without tendons at **both ends** (origin & insertion). One muscle often loads **two completely different joints and tendons** depending on the exercise!

#### Canonical Worked Example: **Biceps Brachii**
- **Proximal Tendon (Top — Shoulder)**: **Long Head of Biceps Tendon (LHBT)** — runs up through the bicipital groove into the **anterior shoulder**.
  - *Spiked by*: Incline Dumbbell Curls (shoulder extended behind torso), Weighted Dips (shoulder hyperextension), Behind-the-back Cable Curls, Heavy Flyes/Pressing bottom stretch.
- **Distal Tendon (Bottom — Elbow)**: **Distal Biceps Tendon** — attaches to the radial tuberosity at the **anterior elbow crease**.
  - *Spiked by*: Supinated Heavy Barbell/EZ Curls, Preacher Curls (extreme stretch at bottom elbow extension!), Weighted Chin-Ups, **Mixed-Grip Deadlifts** (supinated arm in full extension under huge static load — classic rupture risk!).
- *Neutral/Lower Elbow Shear*: Hammer Curls (neutral grip shifts more load to brachioradialis/brachialis and reduces distal biceps twist torque).

### B. The Two-Layer Graph Architecture (Simple UI, Accurate Under the Hood)
**Never expose 40 obscure Latin tendon names on the main Bodygraph.** Use a clean **two-tier resolution**:

1. **User-Facing Layer**
   - **Body Areas** (muscle ranks, `Wood → Olympian`): `Chest`, `Back`, `Shoulders`, `Biceps`, `Triceps`, `Forearms`, `Core`, `Quads`, `Hamstrings`, `Glutes`, `Calves`.
   - **Joint / Tendon Anchors** (durability ranks, Material theme): **8 Trackable Structural Anchors** grouped under adjacent joints — NOT awkwardly duplicated inside a single muscle:
     1. **Shoulder Complex** *(Rotator Cuff + **Long Head Biceps Tendon** + Pec Tendon)*
     2. **Elbow Anterior & Flexors** *(**Distal Biceps Tendon** + Golfer's / Common Flexor)*
     3. **Elbow Posterior & Extensors** *(Distal Triceps Tendon + Tennis / Common Extensor)*
     4. **Wrists & Grip** *(Finger Flexor Tendons / Forearm Endurance)*
     5. **Spine & Core** *(Thoracic / Lumbar Resilience + Hip Flexor Balance)*
     6. **Hips & Posterior Chain** *(Proximal Hamstring Tendon + Hip Capsule)*
     7. **Knees & Quads** *(Patellar Tendon + Quad Tendon)*
     8. **Ankles & Calves** *(Achilles Tendon + Plantar/Dorsiflexion)*

2. **Internal Exercise Biomechanical Vector** (how the engine handles overlap accurately!)
   Every exercise carries **separate** `muscleWeights` and `tendonWeights` (plus `stressType`):

```json
{
  "exerciseId": "preacher_curl_ez",
  "muscleWeights": { "biceps": 1.0, "forearms": 0.25 },
  "tendonWeights": {
    "elbow_anterior_flexor": 1.0,   // distal biceps tendon VERY high (loaded bottom stretch!)
    "shoulder_complex": 0.10,       // minimal LHBT stretch (arm in front of body)
    "wrist_grip": 0.30
  },
  "stressType": "long_length_tensile",
  "tendonMultiplier": 1.25
}
```
Compare with **Incline Dumbbell Curl**:
```json
{
  "exerciseId": "incline_db_curl",
  "muscleWeights": { "biceps": 1.0, "forearms": 0.20 },
  "tendonWeights": {
    "shoulder_complex": 0.75,       // HIGH LHBT stretch (arm behind torso!)
    "elbow_anterior_flexor": 0.65,
    "wrist_grip": 0.25
  },
  "stressType": "long_length_tensile",
  "tendonMultiplier": 1.15
}
```
Compare with **Mixed-Grip Deadlift**:
```json
{
  "exerciseId": "deadlift_mixed_grip",
  "muscleWeights": { "hamstrings": 0.8, "glutes": 0.8, "back": 0.7, "forearms": 0.5 },
  "tendonWeights": {
    "hip_posterior": 0.9,
    "spine_core": 0.9,
    "wrist_grip": 0.8,
    "elbow_anterior_flexor": 0.55   // Supinated side ONLY! Huge acute distal biceps spike
  }
}
```

### C. Why This Completely Solves the Gray Area
- **User taps "Biceps"** → sees their **Biceps Muscle Rank** (`Gold II`, from Curl / Chin-Up / Preacher ranks), **AND** two clean linked chassis chips right underneath:
  - `Elbow / Distal Biceps Tendon` (`Steel Cable` · `Calibrated`)
  - `Front Shoulder / LHBT` (`Kevlar` · `Estimated`)
- **Cross-muscle accumulation works automatically**: Heavy Chin-Ups (Back), Bench/Dips (Chest), and Incline Curls (Biceps) ALL feed into `shoulder_complex` fatigue and adaptation without double-counting inside `Biceps` vs `Back`!
- **Specific tendon pain rerouting works intelligently**: If the user flags **anterior elbow pain** (`5+/10` next morning), the app knows to flag `elbow_anterior_flexor` — so it recommends **Hammer Curls / Neutral Pulldowns** instead of blaming the whole Biceps muscle or banning Incline/Leg work!

---

## 7. Ranking Formulas (Exercises, Body Areas, & Tendons)

### A. Exercise Strength Rank (Liftoff-Parity, 1–1000)
Matches [Liftoff's published methodology](https://liftoffrank.com/research/strength-standards):
- **9 Ranks** (sub-divisions `I, II, III` inside ranks 1–8):
  `Wood (0–119)` · `Bronze (120–239)` · `Silver (240–359)` · `Gold (360–479)` · `Platinum (480–599)` · `Diamond (600–719)` · `Champion (720–839)` · `Titan (840–919)` · `Olympian (920–1000)` *(exact bucket widths tunable)*.
- **Eligibility**: `working` / `amrap` / `failure` sets only; warmups & imported history excluded from leaderboard integrity (or optional for personal view).
- **Epley e1RM with RIR + Rep Cap**:
  - `effectiveReps = min(30, reps + (rir ?? 0))` *(cap at 30 so high-rep cardio doesn't blow up e1RM)*.
  - `e1RM = effectiveLoad * (1 + effectiveReps / 30)`.
  - Scaled continuously by `bodyweightKg` and `sex` (monotonicity enforced: more load at same BW never drops rank!).
- **Age adjustment toggle**: Should `Olympian` be **absolute BW/sex** (competitive Liftoff standard) with an optional **Age-Adjusted Percentile** badge underneath (longevity friendly)? *(See Grilling Question!)*

### B. Body Area Strength Rank (Top-Weighted Accumulation Blend)
User preference: *accumulation blend favoring top lifts, NOT dragged down by small/untrained accessories.*
Let sorted descending exercise scores for a body area (weighted by `muscleWeight ≥ 0.4`, keeping **best recent 90-day e1RM** per exercise) be $r_1 \ge r_2 \ge r_3 \ge \dots$:
- **Recommended Top-3 Weighted Blend** (with breadth modifier):
  - If 1 logged exercise: $R_{\text{area}} = r_1 \times 0.85$ *(small 1-lift penalty so you can't cheat Gold Chest with just cable flyes — encourages at least 2 movements!)*
  - If 2 logged exercises: $R_{\text{area}} = 0.65 r_1 + 0.35 r_2$
  - If 3+ logged exercises: $R_{\text{area}} = 0.50 r_1 + 0.30 r_2 + 0.20 r_3$
- **Edge Case — Anti-Gaming**: Only exercises where `isPrimaryCompoundOrMain === true` OR `muscleWeight >= 0.6` can claim the `0.50` top slot; obscure/noisy isolations (like forearm curl or partial machine shrugs) are capped or use stricter curves.
- **Staleness Decay (Optional)**: If an exercise hasn't been logged in `> 90 days`, gently decay its contribution weight toward the area rank (while preserving the **All-Time PR** badge forever!).

### C. Tendon Durability Rank (1–1000 Scale, Locked 6 Material Tiers)
*(Updated from pre-grill draft to match locked `PLAN.md` v3.0 decision: 6 tiers beat 9 because tendons adapt 3–6× slower.)*

| Band (1–1000) | Tendon Material Tier | Paired Muscle Equivalent | Meaning |
| --- | --- | --- | --- |
| 1–199 | **Cord** | Wood / low Bronze | Unconditioned or early baseline |
| 200–349 | **Cable** | Bronze / low Silver | Adapting to regular loading |
| 350–499 | **Kevlar** | Silver / Gold | Solid everyday athletic tolerance |
| 500–699 | **Carbon** | Gold / Platinum | High tensile capacity & clean 24h recovery |
| 700–849 | **Titanium** | Diamond / Champion | Elite verified structural resilience |
| 850–1000 | **Adamant** | Titan / Olympian | Peak multi-month longevity durability |

### D. Tendon Capacity Calculation (`T`, 1–1000)
1. **Starter Prior (`T_0`, `confidence: 'estimated'`)**:
   - Baseline from `trainingAge` (`250 / 380 / 500 / 620`), shifted by `age` curve & `sex` baseline factor, capped at `<= 380` if user flags the joint as `cranky`.
   - When the user logs lifts with no tendon tests, `T_0` **stays below** `M` by a small uncertainty offset (`min(T_0, M - 80)` if `M > 450`) to visually remind them: *"Engine measured, Chassis unverified."*
2. **Per-Session Mechanical Stimulus (`S`)**:
   - Accumulated across **all** exercises hitting that tendon (`tendonWeight > 0`):
     $$S_{\text{session}} = \sum_{e} \text{sets}_e \times \text{tendonWeight}_e \times \text{RelLoad}_e \times \text{TUT}_e \times k_{\text{tempo}} \times k_{\text{stress}}$$
   - Multiplied by the **Collagen Window Factor (`k_window`)**: `< 24h` = `0.2×` (adds fatigue, minimal adaptation), `24–35h` = `0.6×`, `36–72h` = `1.0×`, `> 7 days` = `0.85×` (detraining drift starts).
3. **Slow Dual-Rate EMA Update + 24h Pain Gate**:
   - Green (`0–2/10` pain/stiffness next morning): `T_next = T + alpha_age * (Target(S) - T)` *(hard weekly ceiling, e.g. max `+10 to +15 pts/week` — roughly **3–6× slower** than muscle rank jumps!)*.
   - Amber (`3–4/10`): freeze `T`.
   - Red (`5+/10`): freeze `T`, set `confidence = 'flagged'`, lower allowable exercise intensity/recommend iso deload.
4. **Field Test Anchoring (`confidence: 'calibrated'`)**:
   - Blending formula when user completes a normed test (e.g., Single-Leg Calf Raise HRET, Wall Sit, Dead Hang, Deep Squat, Wrist Eccentric):
     `T_new = 0.70 * T_norm_test + 0.30 * T_current` (pulls wild estimates straight back to reality!).
5. **Pain-Free Multi-Week Verification (`confidence: 'verified'`)**:
   - Requires: `1 Field Test` + `≥ 3 consecutive weeks` of `≥ 1 valid S session/week` + `≥ 3 green 24h morning checks` + `0 red flags`.
   - *Note*: If a tendon has **no clinical normative test** (e.g., `elbow_posterior`), it calibrates via **sustained loaded pain-free control** (e.g., 30s weighted eccentric / isometric hold benchmark mapped to BW ratio).

---

## 8. Brutal Self-Challenge & Conflict Audit

Before we build a single line of v3.0 code, here are the **5 hardest flaws** in everything above:

1. **The Fundamental Product Contradiction (Liftoff vs. Longevity)**
   - Liftoff makes users *chase higher numbers and daily streaks*. Tendon longevity tells users *to wait 48h, slow down the tempo, and cap jumps*.
   - **Risk**: If our app *blocks* a user from hitting a PR because their `T` is lagging, hardcore lifters will rage-quit. If our app *ignores* `T`, we're just a Liftoff clone.
   - **Resolution needed**: Should the Tendon Gate be a **Soft Warning (default, user can override)** or a **Hard Block**?

2. **Scope Explosion Risk (Logger + Routines + Plans + 8 Progressions + 2-Layer Tendon Engine)**
   - Building Hevy + Boostcamp + Liftoff + a Physio Biomechanics engine simultaneously in v1 is how indie apps stall for 18 months.
   - **Resolution needed**: What is the **strict vertical slice** we code into `my-app` first vs. what gets phased into Phase 2/3? (e.g., ship 3 progression models first: `LP`, `Double Prog`, `Tendon Iso` — pluggable architecture for the other 5!)

3. **Confirmation Fatigue (Verifying Every Progression)**
   - If you run PPL with 6 exercises and all 6 propose changes at the end of a workout, 6 pop-up modals will feel awful.
   - **Fix**: Single end-of-workout **Batch Review Card** (`Accept All`, toggle individual rows, or edit inline). Only **deloads** and **tendon-gated warnings** require an explicit tap.

4. **Missing Population Norms for Specific Tendons**
   - `Achilles` (HRET) and `Grip` (handgrip → dead hang) have real published age/sex tables. **Distal Biceps, Long Head Biceps, Triceps, and Wrist Extensors do NOT have large universal age/sex norms.**
   - **Honesty rule**: Label those curves clearly as **Relative Capacity Benchmarks (BW-scaled coaching standards)**, *never* pretend they are peer-reviewed percentiles.

5. **9 Material Names = Memorization Tax**
   - Asking a user to remember *both* `Wood → Bronze → ... → Olympian` **and** `Twine → Cord → Hemp Rope → Steel Cable → Braided Wire → Kevlar → Carbon → Titanium → Adamant` adds cognitive friction.
   - **Alternative**: Fewer durability tiers (e.g. 5–6 iconic materials: `Cord → Cable → Kevlar → Carbon → Titanium → Adamant`), OR pairing each material badge with a matching **color tier** (Bronze/Silver/Gold/etc.) so the visual language is instant at a glance.

6. **Unilateral & Mixed-Grip Blindness**
   - A user logging `Deadlift 315 × 5` won't naturally specify *"mixed grip, left hand supinated"*. Should grip type be an optional tag on Deadlift, or ignored until they flag elbow pain?

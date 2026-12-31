# [ARCHIVED · COMPLETED] Boilerplate & QoL Audit (Weight-Training Apps)

> **Archive Status**: ✅ **COMPLETED** — All JS/Expo table-stakes QoL features below are implemented in `src/` (note: inline `IN SPEC`/`GAP` tags in the original table below reflect the pre-implementation audit snapshot).
> **Implemented in `src/`**: Dual-layer Muscle/Tendon models, **860 seeded exercises (675 animated RepDB loops)**, 10 progression engines, **5-step fitness onboarding**, **full Profile & Settings Hub**, **docked Gym Numeric Keypad**, **local-only Progress Photos**, 3-tier notes, warm-up generator, visual plate calculator + owned plate editor, multi-exercise circuits w/ auto-scroll, background-safe rest timer, `expo-keep-awake`, minimized resume bar, mid-workout reorder, 1-tap Copy Set, 5s set Undo + discard guard, favorites/multi-filter/multi-select picker, exercise cloning, 4-metric × 5-timeframe Exercise Detail + Rep-Max Ladder, monthly calendar heatmap, past set editing w/ `recalc.ts`, Repeat/Save Routine, Routine Folders + Unarchive, **3-Tab Measurements & Weight Hub** (Relative Size area graph, L/R symmetry, 3 Body Area modes), **Sculpted 4-View SVG Bodygraph**, Morning Joint Pain History chart, 1RM/Warm-Up/Unit Converter calculators, JSON export/restore, Strong/Hevy CSV importer, Plan Volume/Tendon Preview, Custom Plan Builder, Light/Dark/OLED/Citron Cadre modes, unit/rest overrides, `weekStartDay`, weekly goal & streak strip, and disclaimer checkbox.
> **Open / Deferred Follow-Ups**: Gesture drag-and-drop reorder & timer audio ducking moved to [NEXT_FEATURES_SPEC.md](../active/NEXT_FEATURES_SPEC.md); native stretch tier (Live Activities, Watch, HealthKit/Health Connect, Widgets) moved to [NATIVE_AND_RELEASE.md](../active/NATIVE_AND_RELEASE.md).

---

## 1. Status Matrix (Have in Spec vs. Missing Boilerplate)

Legend:
- `IN SPEC` = Covered in `PLAN.md` v3.0 / `DATABASE_AND_MODELS.md` (not yet coded in `src/`)
- `GAP` = Missing or under-specified — **must be added before/during Phase A–C**
- `NATIVE` = Requires Expo Prebuild / Dev Client + native Swift/Kotlin widgets (post-Expo-Go tier)

### A. Live Workout Logging Ergonomics (Make-or-Break Retention)
| Feature | Status | Details & Edge Cases |
| --- | --- | --- |
| **Inline "Previous" column + 1-tap autofill** | `IN SPEC` | Show last session's exact `weight × reps (@RIR)` as ghost text; tapping checkmark auto-fills if fields empty. |
| **3-Tier Notes** (*Pinned Exercise* vs *Routine* vs *Session*) | `GAP` | **Top community demand on Reddit!** `Pinned Note` (e.g. *"seat #4, pin 3, thumb over"*) sticks to the exercise across **every routine & empty workout**. Separate from `Routine Note` (today's template cue) and `Session Note` (how today felt). |
| **Custom In-App Numeric Keypad** | `GAP` | Native keyboard is slow in the gym. Build a docked keypad with `+/-` increment step, `RPE/RIR` quick row, `Warm-Up`, `Plate Calc`, and `Next Field / Done` keys. |
| **Warm-Up Set Generator** | `GAP` | 1-tap button computes ramp sets from first working set weight (e.g., `Bar × 10`, `50% × 5`, `70% × 3`, `85% × 1`), tagged `set_type = 'warmup'`, rounded to loadable plates. |
| **Plate Calculator (Visual Barbell)** | `IN SPEC` (needs UI spec) | Visual sleeve showing exact plates **per side** using user's `equipment_profiles` bar weight & owned plates (handles missing 2.5 lb plates cleanly). |
| **Multi-Exercise Circuits + Smart Auto-Scroll** | `GAP` | Support **2, 3, 4+ exercises** in a shared `superset_group_id` (not capped at 2!). Checking off `A1` automatically scrolls/focuses `A2`, then starts rest timer after the last exercise in the round. |
| **Background-Safe Rest Timer** | `GAP` | Store `ends_at` timestamp (never trust JS `setInterval`!). Schedule **local notification** (`expo-notifications`) with sound/vibration when app is backgrounded/locked. Include `+15s / -15s / Skip / Custom per exercise` + optional auto-start off. |
| **Keep Screen Awake** | `GAP` | Toggle using `expo-keep-awake` while a live session is active (huge complaint on Android & iOS!). |
| **Minimized Live Workout Bar + Crash Recovery** | `GAP` | Live-persist `in_progress` session directly to SQLite on every set change. Floating bottom bar (`Upper A · 32:14 · Resume`) lets user browse History/Body/Charts mid-workout without losing state—survives force-quit or battery death. |
| **Drag-and-Drop Reorder + Swipe-to-Delete w/ Undo** | `GAP` | Reorder exercises mid-workout; swipe left on a set row to delete with a **5-second Undo snackbar** (prevents sweaty-thumb data loss!). |
| **Pause Workout & Edit Session Time** | `GAP` | Track `paused_duration_sec` and allow editing `started_at` / `completed_at` (for forgetting to tap Finish until 2 hours later!). |
| **Proper Dumbbell / Double-Volume Logging** | `IN SPEC` | Auto-set `volume_multiplier = 2` for DB/single-limb; show `35 lb / hand` + `10 reps`, count `700 lb` volume; `Split L/R` automatically switches rows to `1×`. |
| **Undo Accidental Finish / Discard Guard** | `GAP` | Confirm sheet on Discard; allow re-opening/editing a just-finished workout. |

### B. Exercise Library & Picker QoL
| Feature | Status | Details & Edge Cases |
| --- | --- | --- |
| **Favorites & Recently Used** | `GAP` | Star exercises (`is_favorite`) and bubble `last_performed_at` to top of the Add Exercise picker. |
| **Fast Multi-Filter Search** | `GAP` | Fuzzy search by `name` + `aliases_json` ("RDL", "OHP", "DB Bench") + filter pills (`Muscle`, `Equipment`, `Tendon Anchor`, `Curated`, `Custom`). |
| **Multi-Select "Add Multiple Exercises"** | `GAP` | Tap 4 exercises and confirm once (`Add 4`), instead of reopening the picker 4 times. |
| **Duplicate / Clone System Exercise** | `GAP` | Let users clone a read-only system exercise (e.g., `"Bench Press (Pause)"` or `"Gym B Cable Row"`) into a custom `is_system = 0` entry that inherits muscle/tendon weights! |
| **Exercise Detail Hub (4 Tabs)** | `GAP` | `Summary` (Rank + Tendon links + Pinned Note), `History` (every past session set), `Charts` (`e1RM`, `Max Weight`, `Best Set Volume`, `Total Volume`, `Max Reps` w/ `1M/3M/6M/1Y/All`), `Instructions` (form cues + `muscle`/`tendon` breakdown). |

### C. History, Analytics & Data Portability
| Feature | Status | Details & Edge Cases |
| --- | --- | --- |
| **Workout Calendar Heatmap** | `GAP` | Monthly grid highlighting workout days (color-coded by routine/volume or Tendon Armor). Tap any day to inspect/edit. |
| **Edit / Delete Past Workouts** | `GAP` | Full post-hoc edit triggers transactional recalc of PRs, rank caches, and tendon load (`ACWR`). |
| **"Repeat Workout" & "Save Session as Routine"** | `GAP` | Turn any past session in History into a fresh live workout or reusable Routine template in 1 tap. |
| **Body Measurements Log** | `GAP` | Beyond `bodyweight_logs`: neck, shoulders, chest, waist, hips, L/R bicep, L/R forearm, L/R thigh, L/R calf, body fat %. |
| **Progress Photos (Local-Only)** | `GAP` | Optional encrypted/local app-document storage tagged by date & pose (never uploaded). |
| **Full CSV / JSON Export (Backup & Restore)** | `GAP` | 1-tap full database backup (`JSON`) + spreadsheet-friendly workout history (`CSV`) via `expo-sharing` + `expo-file-system`. |
| **Strong / Hevy CSV Importer** | `GAP` | Massive switching magnet! Parse Hevy/Strong CSV columns, map known exercise names via `aliases_json`, create custom exercises for unmatched names, import history cleanly (flagging `is_imported = 1` for optional leaderboard exclusion). |
| **Standalone Calculators Screen** | `GAP` | Quick `1RM / % Table` calculator + `Plate Calculator` accessible outside live workouts. |

### D. Routines & Plans QoL
| Feature | Status | Details & Edge Cases |
| --- | --- | --- |
| **Unlimited Free Routines & Custom Exercises** | `IN SPEC` | Strong caps at 3 routines and Hevy caps at 4 routines / 7 custom exercises — being **local & unlimited** is a huge competitive hook! |
| **Routine Folders / Archive** | `GAP` | Group routines (`"Current Block"`, `"Travel"`, `"Tendon Armor"`) and archive old routines without deleting them. |
| **Duplicate / Reorder Routines & Plans** | `GAP` | Clone a routine to build `Upper A → Upper B` in seconds. |
| **Replace Exercise (Scoped)** | `IN SPEC` | Always ask: *"Today only vs. update Routine going forward"* + option to copy progression history or start fresh. |
| **Plan Preview & Total Weekly Volume Check** | `GAP` | Before starting a plan, show **Weekly Hard Sets per Muscle** & **Tendon Load Preview** (flags high-overlap plans like PPL!). |

### E. System, Accessibility & Platform Polish
| Feature | Status | Details & Edge Cases |
| --- | --- | --- |
| **OLED True-Black Dark Mode + High Contrast** | `GAP` | Popular gym preference (`System / Light / Dark / OLED Black`) + large `tabular-nums` typography readable at arm's length. |
| **Unit Toggle + Per-Exercise Unit Override** | `GAP` | Global `lb`/`kg` default, **plus** per-exercise override (classic gym reality: barbell in `kg`, dumbbells/cables in `lb`!). |
| **Sound / Haptic / Auto-Timer Settings** | `GAP` | Timer chime volume, vibrate-only mode (doesn't interrupt gym music/podcasts — duck audio gently!), auto-start rest toggle, first day of week (`Sun`/`Mon`). |
| **100% Offline-First Reliability** | `IN SPEC` | SQLite works flawlessly in basement gyms with zero bars; zero spinner-blocking network calls. |
| **Accessibility & One-Handed Reach** | `GAP` | Primary actions pinned in bottom thumb zone; `44pt+` tap targets; screen-reader labels on checkmarks & numeric inputs. |
| **Medical / Non-Diagnostic Disclaimer** | `GAP` | Required legal hygiene for tendon/pain features (`"Not medical advice — consult a clinician for acute injury or persistent pain"`). |

### F. Native-Only Stretch Tier (Post-Expo-Go / Dev Client)
| Feature | Status | Why Deferred |
| --- | --- | --- |
| **iOS Live Activity / Dynamic Island Rest Timer** | `NATIVE` | Requires Swift Widget Extension + Expo Prebuild. |
| **Android Ongoing Rest Timer Notification** | `NATIVE` | Foreground service/chronometer notification (beyond basic `expo-notifications`). |
| **Apple Watch / Wear OS Companion** | `NATIVE` | Separate watchOS/Wear OS target + phone sync. |
| **Apple Health / Android Health Connect Sync** | `NATIVE` | Native HealthKit / Health Connect plugins (write workout duration + calories; read bodyweight!). |
| **Home Screen Widgets** | `NATIVE` | Streak/Readiness/Next Workout widget. |

---

## 2. Exact Additional Expo Packages Needed

Beyond `@react-native-async-storage/async-storage` and `expo-haptics` (already installed):
- **`expo-sqlite`** — Core relational local database (WAL, FK, migrations).
- **`expo-keep-awake`** — Keep screen on during live workouts.
- **`expo-notifications`** — Background-safe rest timer & 24h morning stiffness check pings.
- **`expo-file-system`** + **`expo-sharing`** + **`expo-document-picker`** — Full JSON backup/restore, CSV export, and Strong/Hevy CSV import.
- **`react-native-svg`** — Interactive Bodygraph silhouette, plate calculator visual, & clean sparkline/progress charts (no heavy charting bloat!).
- **`react-native-draggable-flatlist`** (or pure up/down + gesture reorder) — Mid-workout exercise reordering.

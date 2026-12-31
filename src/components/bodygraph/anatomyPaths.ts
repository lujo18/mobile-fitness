// Anatomically sculpted bilateral vector muscle charts: Male & Female, Front & Back.
// ViewBox: 0 0 260 560 (centerline CX = 130).
// Every left-side path is mirrored mathematically to the right side for exact symmetry.

import type { BodyAreaId } from '@/types/domain';

export type AnatomySex = 'male' | 'female';
export type AnatomySide = 'front' | 'back';

export interface MuscleShape {
  areaId: BodyAreaId;
  part: string;
  d: string;
  tone?: 'primary' | 'secondary';
}

export interface AnatomyFigure {
  sex: AnatomySex;
  side: AnatomySide;
  viewBox: string;
  silhouette: string;
  head: string;
  details: Array<{ d: string; kind: 'hair' | 'crease' }>;
  muscles: MuscleShape[];
}

const CX = 130;

/** Mirrors an absolute SVG path string horizontally across CX = 130. */
export function mirrorPathX(d: string, cx: number = CX): string {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)/g);
  if (!tokens) return d;

  const out: string[] = [];
  let i = 0;
  let cmd = '';

  const num = () => Number(tokens[i++]);
  const fx = (x: number) => (2 * cx - x).toFixed(1).replace(/\.0$/, '');
  const fy = (y: number) => y.toFixed(1).replace(/\.0$/, '');

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      out.push(cmd);
      if (cmd === 'Z' || cmd === 'z') continue;
    }

    if (cmd === 'M' || cmd === 'L') {
      out.push(fx(num()), fy(num()));
    } else if (cmd === 'Q') {
      const x1 = num();
      const y1 = num();
      out.push(fx(x1), fy(y1), fx(num()), fy(num()));
    } else if (cmd === 'C') {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      out.push(fx(x1), fy(y1), fx(x2), fy(y2), fx(num()), fy(num()));
    } else {
      out.push(tokens[i++]);
    }
  }
  return out.join(' ');
}

function pair(
  areaId: BodyAreaId,
  part: string,
  leftD: string,
  tone: 'primary' | 'secondary' = 'primary'
): MuscleShape[] {
  return [
    { areaId, part: `${part}_l`, d: leftD, tone },
    { areaId, part: `${part}_r`, d: mirrorPathX(leftD), tone },
  ];
}

/** Builds a single continuous closed symmetric silhouette (no center seam under stroke/glow). */
function closedSymmetricPath(leftSegmentFromTopToBottom: string): string {
  const tokens = leftSegmentFromTopToBottom.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  type Seg =
    | { type: 'M'; x: number; y: number }
    | { type: 'L'; x: number; y: number }
    | { type: 'Q'; x1: number; y1: number; x: number; y: number }
    | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number };
  const segs: Seg[] = [];
  let i = 0;
  let cmd = '';
  const n = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === 'M') segs.push({ type: 'M', x: n(), y: n() });
    else if (cmd === 'L') segs.push({ type: 'L', x: n(), y: n() });
    else if (cmd === 'Q') segs.push({ type: 'Q', x1: n(), y1: n(), x: n(), y: n() });
    else if (cmd === 'C') segs.push({ type: 'C', x1: n(), y1: n(), x2: n(), y2: n(), x: n(), y: n() });
    else i++;
  }
  const mx = (x: number) => (2 * CX - x).toFixed(1).replace(/\.0$/, '');
  const f = (v: number) => v.toFixed(1).replace(/\.0$/, '');

  const parts: string[] = [];
  for (const s of segs) {
    if (s.type === 'M') parts.push(`M ${f(s.x)} ${f(s.y)}`);
    else if (s.type === 'L') parts.push(`L ${f(s.x)} ${f(s.y)}`);
    else if (s.type === 'Q') parts.push(`Q ${f(s.x1)} ${f(s.y1)} ${f(s.x)} ${f(s.y)}`);
    else if (s.type === 'C') parts.push(`C ${f(s.x1)} ${f(s.y1)} ${f(s.x2)} ${f(s.y2)} ${f(s.x)} ${f(s.y)}`);
  }

  for (let k = segs.length - 1; k >= 1; k--) {
    const s = segs[k];
    const prev = segs[k - 1];
    if (s.type === 'L') parts.push(`L ${mx(prev.x)} ${f(prev.y)}`);
    else if (s.type === 'Q') parts.push(`Q ${mx(s.x1)} ${f(s.y1)} ${mx(prev.x)} ${f(prev.y)}`);
    else if (s.type === 'C') parts.push(`C ${mx(s.x2)} ${f(s.y2)} ${mx(s.x1)} ${f(s.y1)} ${mx(prev.x)} ${f(prev.y)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

// =============================================================================
// 1. MALE SILHOUETTE (Athletic V-Taper, broader forearms/calves, natural hands & grounded feet)
// =============================================================================

const MALE_SILHOUETTE = closedSymmetricPath(`
  M 130 22
  C 113 22 105 32 105 47
  C 102 48 102 55 106 60
  C 108 72 113 82 118 85
  L 117 97
  C 106 105 90 112 75 116
  C 61 120 53 132 52 148
  C 51 163 47 179 41 198
  C 36 213 30 232 25 251
  C 21 255 14 261 10 269
  C 8 273 12 275 16 271
  L 22 264
  L 12 282
  C 10 286 14 288 17 284
  L 26 270
  L 17 291
  C 16 295 21 297 23 293
  L 31 273
  L 26 295
  C 25 299 30 299 32 294
  L 36 275
  L 37 289
  C 38 293 42 293 42 287
  L 43 265
  C 44 258 43 252 41 247
  C 48 232 56 216 62 200
  C 68 189 74 176 77 166
  C 79 180 82 196 86 212
  C 89 224 91 236 91 246
  C 85 262 81 282 80 304
  C 79 327 83 353 89 376
  C 91 386 91 394 92 403
  C 86 418 84 437 88 456
  C 91 474 96 490 97 507
  C 91 515 80 523 70 529
  C 65 532 67 540 77 540
  L 111 540
  C 117 540 119 533 118 525
  L 115 505
  C 115 487 118 469 121 450
  C 124 432 122 413 116 399
  C 116 390 116 382 117 374
  C 121 350 125 322 127 294
  C 128 286 129 282 130 282
`);

const MALE_HEAD = closedSymmetricPath(`
  M 130 22
  C 113 22 105 32 105 47
  C 103 48 103 55 106 59
  C 107 69 112 79 120 85
  C 124 87 127 88 130 88
`);

const MALE_HAIR_FRONT = closedSymmetricPath(`
  M 130 20
  C 111 20 103 30 104 45
  C 106 44 108 38 112 34
  C 117 31 124 30 130 30
`);

const MALE_HAIR_BACK = closedSymmetricPath(`
  M 130 20
  C 111 20 103 30 104 46
  C 105 56 108 66 113 73
  C 118 76 124 77 130 77
`);

// =============================================================================
// 2. FEMALE SILHOUETTE (Hourglass waist, refined clavicle, broader hips & glutes)
// =============================================================================

const FEMALE_SILHOUETTE = closedSymmetricPath(`
  M 130 24
  C 115 24 108 34 108 48
  C 105 49 105 55 108 59
  C 110 70 115 79 122 83
  L 121 98
  C 112 106 98 113 85 117
  C 72 121 65 132 64 146
  C 62 161 57 179 52 197
  C 47 213 41 231 35 251
  C 31 255 24 261 20 269
  C 18 273 22 275 26 271
  L 31 264
  L 22 282
  C 20 285 24 287 27 284
  L 35 270
  L 27 291
  C 26 294 30 296 32 292
  L 40 273
  L 35 294
  C 34 298 39 298 41 293
  L 45 275
  L 46 289
  C 47 293 50 292 50 287
  L 51 265
  C 52 258 51 252 49 247
  C 56 232 63 217 69 201
  C 74 190 79 176 83 166
  C 86 180 91 196 96 212
  C 98 221 97 229 94 237
  C 87 251 80 269 78 290
  C 77 312 82 342 89 370
  C 92 381 93 392 94 403
  C 89 418 88 437 92 456
  C 95 474 99 490 100 508
  C 93 516 83 524 75 530
  C 70 533 72 540 81 540
  L 110 540
  C 116 540 118 533 117 526
  L 115 506
  C 115 488 118 469 121 450
  C 123 432 122 414 117 399
  C 117 390 117 382 117 372
  C 121 348 125 322 127 294
  C 128 286 129 282 130 282
`);

const FEMALE_HEAD = closedSymmetricPath(`
  M 130 24
  C 115 24 108 34 108 48
  C 106 49 106 55 108 58
  C 109 67 114 76 122 82
  C 125 84 128 85 130 85
`);

const FEMALE_HAIR_FRONT = closedSymmetricPath(`
  M 130 18
  C 113 18 103 29 104 47
  C 104 59 106 69 110 77
  C 113 75 113 65 111 56
  C 110 47 112 36 118 32
  C 122 29 126 28 130 28
`);

const FEMALE_HAIR_BACK = closedSymmetricPath(`
  M 130 18
  C 113 18 103 29 104 47
  C 104 61 109 73 115 81
  C 119 86 125 89 130 89
`);

const FEMALE_BUN = `
  M 120 19
  C 121 10 139 10 140 19
  C 141 25 136 28 130 28
  C 124 28 119 25 120 19 Z
`;

// =============================================================================
// MUSCLE LAYERS — 1. MALE FRONT
// =============================================================================

const MALE_FRONT_MUSCLES: MuscleShape[] = [
  ...pair('back', 'trap_front', `
    M 116 95
    C 106 105 93 112 80 117
    C 93 119 107 121 119 122
    C 119 113 118 104 116 95 Z
  `, 'secondary'),
  ...pair('core', 'scm_neck', `
    M 120 86
    L 128 115
    C 124 115 120 114 118 112
    C 117 103 118 93 120 86 Z
  `, 'secondary'),

  // Deltoid cap
  ...pair('shoulders', 'deltoid', `
    M 78 119
    C 64 121 55 132 54 147
    C 54 157 57 165 63 170
    C 71 163 79 152 84 140
    C 87 132 85 124 78 119 Z
  `),

  // Pectoralis Major (sculpted sweep wrapping snugly around deltoid)
  ...pair('chest', 'pec', `
    M 129 125
    C 115 122 97 119 84 123
    C 83 135 81 147 75 158
    C 82 167 96 169 111 167
    C 121 166 127 162 129 156 Z
  `),

  // Biceps (tucked snugly beneath deltoid cap)
  ...pair('biceps', 'bicep', `
    M 64 169
    C 58 161 52 164 48 174
    C 45 186 44 198 48 206
    C 55 206 63 199 68 189
    C 71 180 69 174 64 169 Z
  `),

  // Fuller athletic Forearms (rounded brachioradialis bulge)
  ...pair('forearms', 'forearm_outer', `
    M 46 204
    C 37 215 31 231 27 249
    C 31 251 35 249 38 245
    C 46 232 52 218 56 206
    C 53 203 49 203 46 204 Z
  `),
  ...pair('forearms', 'forearm_inner', `
    M 57 206
    C 52 218 46 232 39 247
    C 42 249 44 248 46 245
    C 54 231 60 218 63 205
    C 61 205 59 205 57 206 Z
  `, 'secondary'),

  // Sculpted organic Ab plates (soft anatomical corners!)
  ...pair('core', 'ab_upper', `
    M 128 170
    C 119 169 111 170 105 174
    C 103 180 104 186 108 190
    C 115 192 122 191 128 189 Z
  `),
  ...pair('core', 'ab_mid', `
    M 128 193
    C 120 193 113 193 108 195
    C 106 203 107 210 110 215
    C 116 217 123 216 128 214 Z
  `),
  ...pair('core', 'ab_lower', `
    M 128 218
    C 120 219 114 219 110 221
    C 109 230 111 239 114 246
    C 119 248 124 248 128 246 Z
  `),
  ...pair('core', 'ab_bottom', `
    M 128 250
    C 123 250 119 250 115 251
    C 118 263 122 272 128 276 Z
  `),
  ...pair('core', 'oblique_upper', `
    M 83 169
    C 84 182 88 196 93 207
    C 97 208 101 205 103 199
    C 101 188 100 177 101 171
    C 95 172 89 171 83 169 Z
  `, 'secondary'),
  ...pair('core', 'oblique_lower', `
    M 92 212
    C 93 226 96 240 100 254
    C 104 256 108 254 111 250
    C 109 236 106 223 103 211
    C 99 209 95 210 92 212 Z
  `, 'secondary'),

  // TFL / Hip flexor
  ...pair('quads', 'tfl', `
    M 92 254
    C 87 266 83 282 82 300
    C 87 294 91 286 94 275
    C 96 267 96 259 92 254 Z
  `, 'secondary'),

  // Quads (tucked high under hip crease)
  ...pair('quads', 'vastus_lat', `
    M 94 274
    C 85 294 81 318 84 344
    C 87 358 91 370 95 377
    C 98 364 98 345 98 324
    C 99 304 98 286 94 274 Z
  `),
  ...pair('quads', 'rectus_femoris', `
    M 103 268
    C 99 292 98 320 99 348
    C 100 360 103 368 107 369
    C 112 365 114 352 114 333
    C 114 308 111 286 103 268 Z
  `),
  ...pair('quads', 'vastus_med', `
    M 116 320
    C 116 339 114 356 109 370
    C 108 376 111 381 115 379
    C 120 374 123 360 123 343
    C 123 330 120 323 116 320 Z
  `),

  // Adductors
  ...pair('hamstrings', 'adductor', `
    M 109 270
    C 114 287 117 307 119 324
    C 123 310 126 294 127 282
    C 121 278 115 273 109 270 Z
  `, 'secondary'),

  // Fuller athletic calves flanking the dark shinbone
  ...pair('calves', 'calf_lat', `
    M 91 413
    C 86 428 87 450 92 472
    C 95 483 98 492 100 500
    C 102 479 100 456 97 434
    C 96 423 94 417 91 413 Z
  `),
  ...pair('calves', 'calf_med', `
    M 115 415
    C 121 428 121 446 117 465
    C 114 475 112 485 110 494
    C 109 475 111 455 113 436
    C 114 426 114 419 115 415 Z
  `),
];

// =============================================================================
// 2. MALE BACK (Tighter anatomical trap/rhomboid/lat grooves + fuller erectors & calves)
// =============================================================================

const MALE_BACK_MUSCLES: MuscleShape[] = [
  ...pair('back', 'trap_upper', `
    M 129 88
    L 117 89
    C 109 100 96 109 82 115
    C 95 123 107 136 117 153
    C 122 161 126 167 129 170 Z
  `),
  ...pair('shoulders', 'rear_delt', `
    M 79 118
    C 65 120 55 132 54 147
    C 55 157 60 164 66 168
    C 75 161 82 149 85 137
    C 87 128 85 121 79 118 Z
  `),
  // Tighter Rhomboid / Scapula tucked cleanly along trap edge
  ...pair('back', 'rhomboid', `
    M 87 123
    C 84 136 81 149 80 162
    C 91 163 104 160 115 153
    C 106 138 97 128 87 123 Z
  `, 'secondary'),
  // Full Latissimus Dorsi wings
  ...pair('back', 'lat', `
    M 79 165
    C 82 185 87 206 94 228
    C 101 226 108 223 114 218
    C 115 194 115 173 114 157
    C 103 163 91 165 79 165 Z
  `),
  // Full Erector Spinae columns tapering into lumbar curve
  ...pair('back', 'erector', `
    M 128 173
    C 122 173 117 177 116 196
    C 115 215 111 232 103 246
    C 112 248 120 248 128 248 Z
  `),

  // Triceps Horseshoe
  ...pair('triceps', 'tricep_lat', `
    M 62 169
    C 56 161 50 164 47 174
    C 45 186 44 196 47 205
    C 53 204 58 197 61 188
    C 64 180 65 174 62 169 Z
  `),
  ...pair('triceps', 'tricep_long', `
    M 66 171
    C 64 182 59 194 55 204
    C 61 205 67 199 71 190
    C 74 181 72 175 66 171 Z
  `),

  // Fuller Forearm Extensors
  ...pair('forearms', 'forearm_ext', `
    M 46 204
    C 37 215 31 231 27 249
    C 31 251 36 249 39 245
    C 47 231 54 217 58 206
    C 54 203 49 203 46 204 Z
  `),

  // Gluteus Medius + Maximus
  ...pair('glutes', 'glute_med', `
    M 98 236
    C 90 245 85 258 84 271
    C 92 263 100 255 109 248
    C 105 244 101 240 98 236 Z
  `, 'secondary'),
  ...pair('glutes', 'glute_max', `
    M 128 250
    C 115 250 104 253 95 260
    C 86 268 82 281 84 295
    C 86 304 95 308 107 307
    C 118 305 125 299 128 291 Z
  `),

  // Hamstrings
  ...pair('hamstrings', 'biceps_femoris', `
    M 86 309
    C 82 327 83 349 88 370
    C 91 379 95 386 99 389
    C 102 372 103 348 103 324
    C 103 316 102 311 100 309 Z
  `),
  ...pair('hamstrings', 'semitendinosus', `
    M 105 310
    C 104 329 105 353 107 375
    C 109 383 112 388 115 388
    C 120 370 123 342 124 316
    C 124 307 123 302 120 300
    C 115 305 110 308 105 310 Z
  `),

  // Fuller Gastrocnemius Diamond + Soleus
  ...pair('calves', 'gastroc_lat', `
    M 92 409
    C 86 423 86 441 92 458
    C 96 464 100 465 103 461
    C 103 443 102 426 98 411
    C 96 408 94 408 92 409 Z
  `),
  ...pair('calves', 'gastroc_med', `
    M 111 411
    C 108 426 106 443 106 461
    C 110 465 115 460 119 452
    C 122 436 121 421 116 411
    C 114 408 112 409 111 411 Z
  `),
  ...pair('calves', 'soleus', `
    M 96 462
    C 99 474 101 486 102 499
    C 106 499 109 499 111 497
    C 112 484 114 472 117 460
    C 111 467 102 467 96 462 Z
  `, 'secondary'),
];

// =============================================================================
// 3. FEMALE FRONT (Hourglass waist, refined shoulders, fuller glutes/thighs curve)
// =============================================================================

const FEMALE_FRONT_MUSCLES: MuscleShape[] = [
  ...pair('back', 'trap_front', `
    M 121 94
    C 112 104 100 111 89 116
    C 99 118 111 119 122 120
    C 122 111 121 102 121 94 Z
  `, 'secondary'),
  ...pair('core', 'scm_neck', `
    M 122 84
    L 128 113
    C 125 113 122 112 121 110
    C 120 101 121 92 122 84 Z
  `, 'secondary'),

  // Refined deltoid cap
  ...pair('shoulders', 'deltoid', `
    M 87 120
    C 75 122 66 132 66 146
    C 66 155 69 162 75 166
    C 82 159 88 148 91 138
    C 93 130 92 124 87 120 Z
  `),

  // Contoured upper torso / chest
  ...pair('chest', 'pec', `
    M 129 125
    C 117 123 102 121 92 124
    C 90 135 88 146 84 157
    C 90 166 102 168 114 166
    C 122 165 127 161 129 156 Z
  `),

  // Sleek biceps tucked beneath deltoid
  ...pair('biceps', 'bicep', `
    M 74 167
    C 69 160 63 163 60 173
    C 57 184 56 196 59 205
    C 65 205 72 198 76 188
    C 79 179 78 173 74 167 Z
  `),

  // Fuller tapered forearms
  ...pair('forearms', 'forearm_outer', `
    M 56 204
    C 49 215 43 231 38 249
    C 42 251 46 249 48 245
    C 55 231 61 218 65 205
    C 62 203 58 203 56 204 Z
  `),
  ...pair('forearms', 'forearm_inner', `
    M 65 205
    C 61 218 55 232 49 246
    C 52 248 54 247 55 245
    C 62 231 67 218 70 205
    C 68 205 66 205 65 205 Z
  `, 'secondary'),

  // Softly sculpted narrow ab plates
  ...pair('core', 'ab_upper', `
    M 128 171
    C 121 170 115 171 110 174
    C 109 180 110 186 112 190
    C 118 191 123 191 128 189 Z
  `),
  ...pair('core', 'ab_mid', `
    M 128 193
    C 122 193 116 193 111 195
    C 110 203 110 210 112 215
    C 117 216 123 216 128 214 Z
  `),
  ...pair('core', 'ab_lower', `
    M 128 218
    C 122 218 116 219 111 221
    C 110 230 112 239 114 246
    C 119 248 124 248 128 246 Z
  `),
  ...pair('core', 'ab_bottom', `
    M 128 250
    C 123 250 119 250 115 251
    C 117 262 122 272 128 276 Z
  `),
  ...pair('core', 'oblique_upper', `
    M 91 170
    C 93 182 97 195 101 206
    C 104 206 107 203 108 199
    C 107 188 106 178 107 172
    C 102 173 96 172 91 170 Z
  `, 'secondary'),
  ...pair('core', 'oblique_lower', `
    M 100 212
    C 98 225 94 238 89 251
    C 95 255 103 254 110 249
    C 108 236 107 223 106 212
    C 104 210 102 210 100 212 Z
  `, 'secondary'),

  // TFL / Hip sweep
  ...pair('quads', 'tfl', `
    M 87 252
    C 82 267 80 284 80 303
    C 86 296 91 286 95 275
    C 96 265 94 257 87 252 Z
  `, 'secondary'),

  // Fuller athletic female Quads
  ...pair('quads', 'vastus_lat', `
    M 93 272
    C 84 294 80 320 84 345
    C 87 359 91 369 95 376
    C 99 363 99 344 99 324
    C 99 302 97 285 93 272 Z
  `),
  ...pair('quads', 'rectus_femoris', `
    M 103 268
    C 99 292 98 320 100 347
    C 101 359 104 367 108 368
    C 113 364 115 352 115 333
    C 115 308 112 286 103 268 Z
  `),
  ...pair('quads', 'vastus_med', `
    M 117 322
    C 116 341 114 357 110 369
    C 109 375 112 380 116 378
    C 120 373 122 360 122 343
    C 122 331 120 325 117 322 Z
  `),

  // Adductors
  ...pair('hamstrings', 'adductor', `
    M 109 270
    C 114 287 117 307 119 324
    C 123 310 126 294 127 282
    C 121 278 115 273 109 270 Z
  `, 'secondary'),

  // Tapered athletic calves
  ...pair('calves', 'calf_lat', `
    M 94 414
    C 89 428 90 450 95 471
    C 98 482 100 492 102 500
    C 104 479 102 456 99 434
    C 98 423 96 418 94 414 Z
  `),
  ...pair('calves', 'calf_med', `
    M 116 416
    C 121 429 121 446 117 464
    C 115 474 113 484 111 494
    C 110 475 112 455 114 436
    C 115 426 115 420 116 416 Z
  `),
];

// =============================================================================
// 4. FEMALE BACK (Tighter anatomical grooves, sculpted hourglass glutes & hams)
// =============================================================================

const FEMALE_BACK_MUSCLES: MuscleShape[] = [
  ...pair('back', 'trap_upper', `
    M 129 90
    L 120 91
    C 113 101 102 109 90 116
    C 101 124 111 136 119 152
    C 123 160 126 165 129 168 Z
  `),
  ...pair('shoulders', 'rear_delt', `
    M 87 120
    C 75 122 66 132 66 146
    C 66 155 71 162 76 166
    C 84 159 89 148 92 137
    C 94 129 92 123 87 120 Z
  `),
  ...pair('back', 'rhomboid', `
    M 93 124
    C 91 137 89 149 87 161
    C 96 162 107 159 117 152
    C 109 138 101 129 93 124 Z
  `, 'secondary'),
  ...pair('back', 'lat', `
    M 86 165
    C 90 184 96 204 103 224
    C 109 222 114 218 117 213
    C 118 192 118 171 116 157
    C 107 162 97 164 86 165 Z
  `),
  ...pair('back', 'erector', `
    M 128 173
    C 122 173 118 177 117 195
    C 116 213 112 229 106 242
    C 114 244 121 244 128 244 Z
  `),

  // Triceps
  ...pair('triceps', 'tricep_lat', `
    M 73 167
    C 68 160 62 163 60 173
    C 57 184 57 195 59 204
    C 64 203 68 196 71 187
    C 74 179 75 172 73 167 Z
  `),
  ...pair('triceps', 'tricep_long', `
    M 76 169
    C 74 180 70 193 66 203
    C 71 204 76 198 79 189
    C 82 180 81 173 76 169 Z
  `),

  // Forearms
  ...pair('forearms', 'forearm_ext', `
    M 56 204
    C 49 215 43 231 38 249
    C 42 251 46 249 49 245
    C 56 230 62 217 66 205
    C 62 203 58 203 56 204 Z
  `),

  // Sculpted Glutes (fuller hourglass sweep)
  ...pair('glutes', 'glute_med', `
    M 97 234
    C 89 243 82 256 80 270
    C 89 262 99 253 109 245
    C 105 241 101 237 97 234 Z
  `, 'secondary'),
  ...pair('glutes', 'glute_max', `
    M 128 246
    C 113 246 101 250 91 258
    C 81 268 78 283 81 297
    C 84 307 94 312 107 311
    C 118 309 125 302 128 293 Z
  `),

  // Hamstrings
  ...pair('hamstrings', 'biceps_femoris', `
    M 86 313
    C 82 331 84 351 89 370
    C 92 379 96 386 100 389
    C 103 372 104 348 103 326
    C 103 319 102 314 100 313 Z
  `),
  ...pair('hamstrings', 'semitendinosus', `
    M 105 314
    C 105 333 105 354 108 375
    C 110 383 113 388 116 388
    C 120 370 123 344 124 319
    C 124 310 123 305 120 303
    C 115 309 110 312 105 314 Z
  `),

  // Fuller athletic Calves
  ...pair('calves', 'gastroc_lat', `
    M 94 411
    C 89 424 89 442 95 459
    C 98 465 101 466 104 462
    C 104 444 103 428 100 413
    C 98 410 96 410 94 411 Z
  `),
  ...pair('calves', 'gastroc_med', `
    M 112 413
    C 109 428 107 444 107 462
    C 111 466 116 461 119 453
    C 122 437 121 423 117 413
    C 115 410 113 411 112 413 Z
  `),
  ...pair('calves', 'soleus', `
    M 97 463
    C 100 475 102 487 103 499
    C 107 499 109 498 111 497
    C 112 485 114 473 117 461
    C 112 467 103 467 97 463 Z
  `, 'secondary'),
];

export const ANATOMY_FIGURES: Record<AnatomySex, Record<AnatomySide, AnatomyFigure>> = {
  male: {
    front: {
      sex: 'male',
      side: 'front',
      viewBox: '0 0 260 560',
      silhouette: MALE_SILHOUETTE,
      head: MALE_HEAD,
      details: [
        { d: MALE_HAIR_FRONT, kind: 'hair' },
        { d: 'M 124 72 Q 130 74 136 72', kind: 'crease' },
      ],
      muscles: MALE_FRONT_MUSCLES,
    },
    back: {
      sex: 'male',
      side: 'back',
      viewBox: '0 0 260 560',
      silhouette: MALE_SILHOUETTE,
      head: MALE_HEAD,
      details: [
        { d: MALE_HAIR_BACK, kind: 'hair' },
        { d: 'M 130 92 L 130 248', kind: 'crease' },
      ],
      muscles: MALE_BACK_MUSCLES,
    },
  },
  female: {
    front: {
      sex: 'female',
      side: 'front',
      viewBox: '0 0 260 560',
      silhouette: FEMALE_SILHOUETTE,
      head: FEMALE_HEAD,
      details: [
        { d: FEMALE_BUN, kind: 'hair' },
        { d: FEMALE_HAIR_FRONT, kind: 'hair' },
        { d: 'M 125 70 Q 130 72 135 70', kind: 'crease' },
      ],
      muscles: FEMALE_FRONT_MUSCLES,
    },
    back: {
      sex: 'female',
      side: 'back',
      viewBox: '0 0 260 560',
      silhouette: FEMALE_SILHOUETTE,
      head: FEMALE_HEAD,
      details: [
        { d: FEMALE_BUN, kind: 'hair' },
        { d: FEMALE_HAIR_BACK, kind: 'hair' },
        { d: 'M 130 92 L 130 244', kind: 'crease' },
      ],
      muscles: FEMALE_BACK_MUSCLES,
    },
  },
};

/** Tendon anchor node coordinates aligned to the 260x560 anatomy figures. */
export const ANATOMY_TENDON_NODES: Record<
  AnatomySex,
  Record<AnatomySide, Array<{ id: string; x: number; y: number; short: string }>>
> = {
  male: {
    front: [
      { id: 'shoulder_complex', x: 74, y: 132, short: 'Shldr L' },
      { id: 'shoulder_complex', x: 186, y: 132, short: 'Shldr R' },
      { id: 'elbow_anterior_flexor', x: 52, y: 204, short: 'Elbow L' },
      { id: 'elbow_anterior_flexor', x: 208, y: 204, short: 'Elbow R' },
      { id: 'wrist_grip', x: 32, y: 252, short: 'Wrist L' },
      { id: 'wrist_grip', x: 228, y: 252, short: 'Wrist R' },
      { id: 'knee_patellar_quad', x: 105, y: 392, short: 'Knee L' },
      { id: 'knee_patellar_quad', x: 155, y: 392, short: 'Knee R' },
    ],
    back: [
      { id: 'elbow_posterior_extensor', x: 52, y: 204, short: 'Tri L' },
      { id: 'elbow_posterior_extensor', x: 208, y: 204, short: 'Tri R' },
      { id: 'spine_core', x: 130, y: 214, short: 'Spine' },
      { id: 'hip_posterior', x: 130, y: 288, short: 'Hip' },
      { id: 'ankle_achilles', x: 106, y: 500, short: 'Achilles L' },
      { id: 'ankle_achilles', x: 154, y: 500, short: 'Achilles R' },
    ],
  },
  female: {
    front: [
      { id: 'shoulder_complex', x: 83, y: 132, short: 'Shldr L' },
      { id: 'shoulder_complex', x: 177, y: 132, short: 'Shldr R' },
      { id: 'elbow_anterior_flexor', x: 63, y: 204, short: 'Elbow L' },
      { id: 'elbow_anterior_flexor', x: 197, y: 204, short: 'Elbow R' },
      { id: 'wrist_grip', x: 43, y: 252, short: 'Wrist L' },
      { id: 'wrist_grip', x: 217, y: 252, short: 'Wrist R' },
      { id: 'knee_patellar_quad', x: 106, y: 392, short: 'Knee L' },
      { id: 'knee_patellar_quad', x: 154, y: 392, short: 'Knee R' },
    ],
    back: [
      { id: 'elbow_posterior_extensor', x: 63, y: 204, short: 'Tri L' },
      { id: 'elbow_posterior_extensor', x: 197, y: 204, short: 'Tri R' },
      { id: 'spine_core', x: 130, y: 212, short: 'Spine' },
      { id: 'hip_posterior', x: 130, y: 286, short: 'Hip' },
      { id: 'ankle_achilles', x: 108, y: 502, short: 'Achilles L' },
      { id: 'ankle_achilles', x: 152, y: 502, short: 'Achilles R' },
    ],
  },
};

/**
 * Exports 12 standalone future-proof SVG muscle-highlight character icons
 * (all 11 Sinew ranked body areas + neck) from the bundled MIT MuscleMap JSON datasets.
 *
 * Output: assets/icons/body-areas/<area>.svg (and -full.svg optional via --full flag)
 * Usage:  node scripts/export-body-area-icons.mjs [--full]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src/components/bodygraph/musclemap/data');
const OUT_DIR = path.join(ROOT, 'assets/icons/body-areas');

const PRIMARY_SLUGS = new Set([
  'head', 'neck', 'trapezius', 'deltoids', 'chest', 'biceps', 'triceps',
  'forearm', 'hands', 'abs', 'obliques', 'upper-back', 'rhomboids', 'lower-back',
  'gluteal', 'quadriceps', 'adductors', 'hamstring', 'knees',
  'calves', 'tibialis', 'ankles', 'feet',
]);

const SPECS = {
  neck: { side: 'front', slugs: ['neck'], crop: { cx: 0.5, cy: 0.145, span: 0.44 } },
  shoulders: { side: 'front', slugs: ['deltoids'], crop: { cx: 0.5, cy: 0.222, span: 0.66 } },
  chest: { side: 'front', slugs: ['chest'], crop: { cx: 0.5, cy: 0.252, span: 0.62 } },
  biceps: { side: 'front', slugs: ['biceps'], crop: { cx: 0.5, cy: 0.285, span: 0.68 } },
  forearms: { side: 'front', slugs: ['forearm'], crop: { cx: 0.5, cy: 0.39, span: 0.78 } },
  core: { side: 'front', slugs: ['abs', 'obliques'], crop: { cx: 0.5, cy: 0.355, span: 0.6 } },
  quads: { side: 'front', slugs: ['quadriceps'], crop: { cx: 0.5, cy: 0.562, span: 0.64 } },
  back: { side: 'back', slugs: ['upper-back', 'rhomboids', 'lower-back', 'trapezius'], crop: { cx: 0.5, cy: 0.295, span: 0.72 } },
  triceps: { side: 'back', slugs: ['triceps'], crop: { cx: 0.5, cy: 0.295, span: 0.68 } },
  glutes: { side: 'back', slugs: ['gluteal'], crop: { cx: 0.5, cy: 0.475, span: 0.64 } },
  hamstrings: { side: 'back', slugs: ['hamstring'], crop: { cx: 0.5, cy: 0.608, span: 0.64 } },
  calves: { side: 'back', slugs: ['calves'], crop: { cx: 0.5, cy: 0.79, span: 0.62 } },
};

const includeFull = process.argv.includes('--full');
const datasets = {
  front: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'maleFront.json'), 'utf8')),
  back: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'maleBack.json'), 'utf8')),
};

fs.mkdirSync(OUT_DIR, { recursive: true });

function renderSvg(areaId, spec, variant) {
  const ds = datasets[spec.side];
  const dvb = ds.viewBox;
  const vb =
    variant === 'full'
      ? { x: dvb.x, y: dvb.y, w: dvb.width, h: dvb.height }
      : (() => {
          const s = Math.round(dvb.width * spec.crop.span);
          return {
            x: Math.round(dvb.x + dvb.width * spec.crop.cx - s / 2),
            y: Math.round(dvb.y + dvb.height * spec.crop.cy - s / 2),
            w: s,
            h: s,
          };
        })();

  const targets = new Set(spec.slugs);
  const base = [];
  const hi = [];
  for (const part of ds.parts) {
    if (!PRIMARY_SLUGS.has(part.slug)) continue;
    const all = [...part.common, ...part.left, ...part.right];
    if (targets.has(part.slug)) hi.push(...all);
    else base.push(...all);
  }

  const sw = Math.max(2, Number(((vb.w / 100) * 0.95).toFixed(2)));
  const gsw = Math.max(4, Number(((vb.w / 100) * 2.1).toFixed(2)));
  const hsw = Math.max(1.5, Number((sw * 0.65).toFixed(2)));

  const lines = [
    `<!-- Sinew Body Area Icon: ${areaId} (${variant}) | Geometry: melihcolpan/MuscleMap (MIT) -->`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="128" height="128" fill="none">`,
    `  <g fill="#32323B" stroke="#121216" stroke-width="${sw}" stroke-linejoin="round">`,
    ...base.map((d) => `    <path d="${d}"/>`),
    `  </g>`,
    `  <g fill="none" stroke="#E3FF1F" stroke-opacity="0.34" stroke-width="${gsw}" stroke-linejoin="round">`,
    ...hi.map((d) => `    <path d="${d}"/>`),
    `  </g>`,
    `  <g fill="#E3FF1F" stroke="#121216" stroke-width="${hsw}" stroke-linejoin="round">`,
    ...hi.map((d) => `    <path d="${d}"/>`),
    `  </g>`,
    `</svg>`,
    '',
  ];
  return lines.join('\n');
}

for (const [areaId, spec] of Object.entries(SPECS)) {
  const file = path.join(OUT_DIR, `${areaId}.svg`);
  fs.writeFileSync(file, renderSvg(areaId, spec, 'crop'), 'utf8');
  if (includeFull) {
    fs.writeFileSync(path.join(OUT_DIR, `${areaId}-full.svg`), renderSvg(areaId, spec, 'full'), 'utf8');
  }
}

console.log(`Exported ${Object.keys(SPECS).length}${includeFull ? '×2' : ''} SVG icons to ${path.relative(ROOT, OUT_DIR)}`);

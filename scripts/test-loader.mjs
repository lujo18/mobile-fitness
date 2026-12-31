import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const base = path.resolve(process.cwd(), 'src', specifier.slice(2));
    const candidate = fs.existsSync(base + '.ts') ? base + '.ts' : base;
    return { shortCircuit: true, url: pathToFileURL(candidate).href };
  }
  return nextResolve(specifier, context);
}

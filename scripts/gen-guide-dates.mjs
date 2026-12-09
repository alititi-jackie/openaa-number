#!/usr/bin/env node
/** Guide dates from git history of each body file:
 * publishedAt = first commit date, updatedAt = last commit date.
 * Writes src/data/guide-dates.json keyed by slug. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const guides = JSON.parse(
  execFileSync('cat', [join(root, 'src/data/guides.json')], { encoding: 'utf8' }),
);
const out = {};
for (const g of guides) {
  const file = `src/content/guides/${g.slug}.html`;
  const log = execFileSync('git', ['log', '--format=%ad', '--date=short', '--', file], {
    cwd: root,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .filter(Boolean);
  if (!log.length) throw new Error(`no git history for ${file}`);
  out[g.slug] = { publishedAt: log[log.length - 1], updatedAt: log[0] };
}
writeFileSync(join(root, 'src/data/guide-dates.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`guide dates: ${Object.keys(out).length} guides`);

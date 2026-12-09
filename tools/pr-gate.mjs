#!/usr/bin/env node
/**
 * PR render gate (steady-state): screenshot key pages from the PR build and
 * from a fresh build of the PR's base branch, byte-compare them, and fail on
 * any visual difference that is not registered in tools/pr-gate-allow.json.
 *
 * Usage: node tools/pr-gate.mjs <baseline-dist-dir> [current-dist-dir]
 *
 * Same shape as the EN/Tools gates (family standard, 2026-12-09): the comparison
 * target is always the PR's own base, so nothing goes stale. Intentional
 * visual changes are registered in the allow file with a reason.
 * (Gate wired into the workflow 2026-12-09; wiring verified by a comment-only smoke PR (final run, on the pinned ubuntu-24.04 runner).)
 */
import fs from 'node:fs';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const before = process.argv[2];
const after = process.argv[3] || 'dist';
if (!before) throw new Error('usage: pr-gate.mjs <baseline-dist-dir> [current-dist-dir]');

const routes = [
  'index.html',
  'tools/temperature/index.html',
  'tools/401k-calculator/401k-shi-shenme-xinshou-rumen/index.html',
  'usa/dmv/ny-dmv-6-points/index.html',
  'usa/life-ledger/index.html',
  'usa/nyc-attractions/index.html',
  'about/index.html',
  'privacy/index.html',
];
const widths = [390, 1280];

const allow = JSON.parse(fs.readFileSync(new URL('./pr-gate-allow.json', import.meta.url), 'utf8')).pages || {};

fs.mkdirSync('screens', { recursive: true });
const failures = [];
const servers = [before, after].map((dir, i) => spawn('python3', ['-m', 'http.server', String(8120 + i), '--bind', '127.0.0.1', '--directory', dir], { stdio: 'ignore' }));
const browser = await chromium.launch();
try {
  for (const width of widths) {
    for (const route of routes) {
      const captures = [];
      for (const port of [8120, 8121]) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
        await page.route('**/*', (r) => r.request().url().startsWith('http://127.0.0.1:') ? r.continue() : r.abort());
        await page.goto('http://127.0.0.1:' + port + '/' + route);
        await page.locator('.oa-header').waitFor({ state: 'attached' });
        captures.push(await page.screenshot({ animations: 'disabled', fullPage: true }));
        await page.close();
      }
      const slug = route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
      fs.writeFileSync(`screens/${slug}-${width}-base.png`, captures[0]);
      fs.writeFileSync(`screens/${slug}-${width}-pr.png`, captures[1]);
      if (!captures[0].equals(captures[1])) {
        const entry = allow[route];
        if (entry && (entry.widths === 'all' || (entry.widths || []).includes(width))) {
          console.log('Screenshot delta accepted for', route, 'at', width, '—', entry.reason || '');
        } else {
          failures.push(`${route} at ${width}px`);
        }
      }
    }
  }
} finally {
  await browser.close();
  servers.forEach((s) => s.kill());
}
assert(failures.length === 0, 'Rendered pixels differ (unregistered): ' + failures.join('; ') + '. Screenshots saved under screens/. If the change is intentional, register it in tools/pr-gate-allow.json with a reason.');
console.log(`PR render gate passed: ${routes.length} pages x ${widths.length} widths match the base build (or carry a registered reason).`);

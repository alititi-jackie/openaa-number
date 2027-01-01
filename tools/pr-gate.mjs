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
import { chromium, webkit } from '@playwright/test';

const before = process.argv[2];
const after = process.argv[3] || 'dist';
if (!before) throw new Error('usage: pr-gate.mjs <baseline-dist-dir> [current-dist-dir]');

const routes = [
  'index.html',
  'guides/index.html',
  'guides/212-phone-number/index.html',
  'guides/buying-checklist/index.html',
  'about/index.html',
  'purchase-guide/index.html',
];
const widths = [390, 1280];

const allow = JSON.parse(fs.readFileSync(new URL('./pr-gate-allow.json', import.meta.url), 'utf8')).pages || {};

fs.mkdirSync('screens', { recursive: true });
const failures = [];
const servers = [before, after].map((dir, i) => spawn('python3', ['-m', 'http.server', String(8120 + i), '--bind', '127.0.0.1', '--directory', dir], { stdio: 'ignore' }));
const browser = await chromium.launch();
async function verifyContact(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const origin = 'http://127.0.0.1:8121';
  await page.route('**/*', r => r.request().url().startsWith(origin) ? r.continue() : r.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => { window.__nmClipboard = text; }
    }});
  });
  try {
    await page.goto(origin + '/');
    const contact = page.locator('#contact');
    const details = contact.locator('#nmContactDetails');
    const summary = details.locator('summary');
    const copy = details.locator('.nm-fixed-contact button');
    const phone = details.locator('a[href^="tel:"]');
    const open = () => details.evaluate(el => el.open);
    assert.equal(await open(), false, 'initially collapsed');
    assert.equal(await copy.isVisible(), false, 'WeChat hidden');
    assert.equal(await phone.isVisible(), false, 'phone hidden');
    await summary.click();
    assert.equal(await open(), true, 'manual opening');
    assert(await copy.isVisible() && await phone.isVisible(), 'contact buttons visible');
    assert.equal(await phone.getAttribute('href'), 'tel:+15709877777', 'original dial link');
    await copy.click();
    await page.waitForFunction(() => window.__nmClipboard === 'hola24');
    assert.equal(await open(), true, 'copy does not collapse');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no layout overflow');
    await contact.screenshot({ path: 'screens/contact-expanded-' + width + '.png', animations: 'disabled' });
    await summary.click();
    assert.equal(await open(), false, 'manual closing');
    await page.locator('.nm-hero-contact-cta').click();
    assert.equal(await open(), true, 'hero contact link opens');
    await summary.click();
    await page.locator('.oa-sitenav a[href="/#contact"]').click();
    assert.equal(await open(), true, 'same hash navigation reopens');
    await page.goto(origin + '/purchase-guide/');
    await page.locator('a.btn[href="/#contact"]').first().click();
    await page.waitForURL('**/#contact');
    await page.waitForFunction(() => document.getElementById('nmContactDetails')?.open);
    assert.equal(await open(), true, 'cross-page anchor opens');
    await page.goto(origin + '/');
    await page.locator('.nm-number-card[data-sold=""]:visible').first().click();
    assert(await page.locator('.nm-contact-overlay').isVisible(), 'existing number consultation opens');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.nm-contact-overlay').isVisible(), false, 'existing consultation closes');
    console.log('Contact interactions passed at ' + width + 'px');
  } finally { await page.close(); }
}
// Check the rendered glyph bounds, not just the page's scrollWidth: one
// card can overlap its neighbour without increasing the document width.
async function verifyNumberCards(engine, engineName, width) {
  const mobile = width < 768;
  const page = await engine.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: mobile ? 3 : 1, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
  const origin = 'http://127.0.0.1:8121';
  await page.route('**/*', r => r.request().url().startsWith(origin) ? r.continue() : r.abort());
  const check = async (stage) => {
    await page.waitForFunction(() => {
      const cards = [...document.querySelectorAll('.nm-number-card:not(.nm-nav-card)')].filter(card => card.getClientRects().length);
      return cards.length > 0 && cards.every(card => {
        const number = card.querySelector('.nm-number');
        const text = number?.querySelector('.nm-number-text');
        if (!text || text.textContent !== card.dataset.formatted) return false;
        const range = document.createRange();
        range.selectNodeContents(text);
        const glyph = range.getBoundingClientRect();
        const bounds = card.getBoundingClientRect();
        const slot = number.getBoundingClientRect();
        return glyph.width > 0 && glyph.left >= slot.left + 1 && glyph.right <= slot.right - 1 &&
          glyph.left >= bounds.left + 1 && glyph.right <= bounds.right - 1 && glyph.top >= bounds.top && glyph.bottom <= bounds.bottom;
      });
    }, null, { timeout: 5000 });
    console.log('Number bounds passed:', engineName, width, stage);
  };
  try {
    await page.goto(origin + '/');
    await check('initial');
    // Model an enlarged font inside the card, even when browser text
    // autosizing itself is unavailable in the desktop test environment.
    const zoom = await page.addStyleTag({ content: '.nm-number-text { font-size: 150%; }' });
    await check('enlarged text');
    const nav = page.locator('.nm-number-card.nm-nav-card:visible').first();
    if (await nav.count()) {
      await nav.click();
      await check('pagination');
    }
    const search = page.locator('#nmSearchInput');
    const number = await page.locator('.nm-number-card:not(.nm-nav-card):visible').first().getAttribute('data-number');
    await search.fill(number);
    await page.locator('#searchGrid .nm-number:visible').first().waitFor();
    await check('search results');
    await search.fill('');
    await check('cleared search');
    await zoom.evaluate(el => el.remove());
    await page.setViewportSize({ width: mobile ? 402 : 760, height: 900 });
    await check('resized viewport');
  } finally { await page.close(); }
}
try {
  const safari = await webkit.launch();
  try {
    for (const width of [280, 320, 390, 402, 560, 1280]) {
      await verifyNumberCards(browser, 'Chromium', width);
      await verifyNumberCards(safari, 'WebKit', width);
    }
  } finally { await safari.close(); }
  for (const width of widths) {
    await verifyContact(width);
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

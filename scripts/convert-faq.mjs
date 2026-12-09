#!/usr/bin/env node
/** One-time conversion (2026-12-09): rewrite each guide's 「常见问题」
 * section from the three legacy paragraph shapes into the ui .oa-faq
 * details/summary markup, and emit src/data/guide-faq.json for FAQPage
 * JSON-LD. Aborts a file (leaving it untouched) if anything inside the
 * section does not parse, and reports per-guide pair counts. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const guides = JSON.parse(readFileSync(join(root, 'src/data/guides.json'), 'utf8'));
const stripTags = (h) => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function splitCta(segment) {
  // Split out top-level <div class="cta">…</div> blocks (balanced divs).
  const parts = [];
  let rest = segment;
  for (;;) {
    const start = rest.indexOf('<div class="cta">');
    if (start === -1) { parts.push({ type: 'html', html: rest }); break; }
    if (start > 0) parts.push({ type: 'html', html: rest.slice(0, start) });
    let depth = 0, i = start;
    for (;;) {
      const open = rest.indexOf('<div', i);
      const close = rest.indexOf('</div>', i);
      if (close === -1) throw new Error('unbalanced cta div');
      if (open !== -1 && open < close) { depth++; i = open + 4; }
      else { depth--; i = close + 6; if (depth === 0) break; }
    }
    parts.push({ type: 'cta', html: rest.slice(start, i) });
    rest = rest.slice(i);
  }
  return parts.filter((p) => p.type !== 'html' || p.html.trim() !== '' || true);
}

function parsePairs(html, slug) {
  const pairs = [];
  let rest = html.trim();
  const pRe = /^<p>([\s\S]*?)<\/p>/;
  while (rest.length) {
    const m = rest.match(pRe);
    if (!m) throw new Error(`${slug}: unparsed block: ${rest.slice(0, 80)}`);
    const inner = m[1].trim();
    rest = rest.slice(m[0].length).trim();
    const combined = inner.match(/^<strong>([\s\S]*?)<\/strong><br\s*\/?>([\s\S]+)$/);
    if (combined) {
      pairs.push({ q: combined[1].trim(), a: combined[2].trim() });
      continue;
    }
    const solo = inner.match(/^<strong>([\s\S]*?)<\/strong>$/);
    if (solo) {
      const q = solo[1].trim().replace(/^问：/, '');
      const am = rest.match(pRe);
      if (!am) throw new Error(`${slug}: question without answer: ${q}`);
      const a = am[1].trim().replace(/^答：/, '');
      rest = rest.slice(am[0].length).trim();
      pairs.push({ q, a });
      continue;
    }
    throw new Error(`${slug}: unexpected paragraph in FAQ: ${inner.slice(0, 80)}`);
  }
  return pairs;
}

const faqData = {};
const report = [];
for (const g of guides) {
  const file = join(root, 'src/content/guides', `${g.slug}.html`);
  const src = readFileSync(file, 'utf8');
  const h2 = '<h2>常见问题</h2>';
  const at = src.indexOf(h2);
  if (at === -1) { report.push(`${g.slug}: no FAQ section`); continue; }
  const secStart = at + h2.length;
  let secEnd = src.length;
  for (const marker of ['<h2', '<div class="related"']) {
    const i = src.indexOf(marker, secStart);
    if (i !== -1 && i < secEnd) secEnd = i;
  }
  const segment = src.slice(secStart, secEnd);
  try {
    const blocks = [];
    const plain = [];
    for (const part of splitCta(segment)) {
      if (part.type === 'cta') { blocks.push({ type: 'cta', html: part.html.trim() }); continue; }
      if (!part.html.trim()) continue;
      const pairs = parsePairs(part.html, g.slug);
      blocks.push({ type: 'faq', pairs });
      plain.push(...pairs);
    }
    if (!plain.length) throw new Error(`${g.slug}: FAQ section produced no pairs`);
    let out = '';
    for (const b of blocks) {
      if (b.type === 'cta') { out += b.html; continue; }
      out += '<div class="oa-faq">' + b.pairs.map((p) =>
        `<details><summary>${p.q}</summary><div class="oa-faq-a">${p.a}</div></details>`).join('') + '</div>';
    }
    writeFileSync(file, src.slice(0, secStart) + out + src.slice(secEnd));
    faqData[g.slug] = plain.map((p) => ({ q: stripTags(p.q), a: stripTags(p.a) }));
    report.push(`${g.slug}: ${plain.length} pairs`);
  } catch (e) {
    report.push(`${g.slug}: SKIPPED — ${e.message}`);
  }
}
writeFileSync(join(root, 'src/data/guide-faq.json'), JSON.stringify(faqData, null, 2) + '\n');
console.log(report.join('\n'));
console.log(`converted guides: ${Object.keys(faqData).length}, total pairs: ${Object.values(faqData).reduce((n, a) => n + a.length, 0)}`);

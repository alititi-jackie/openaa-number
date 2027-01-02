#!/usr/bin/env node
/**
 * openaa-number 构建产物校验：页面数、死链、SEO 要素、号码渲染计数。
 * 失败时非零退出，CI 直接拦下。
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const DOMAIN = 'https://number.openaa.com';
const errors = [];
const warns = [];

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (e.endsWith('.html')) out.push(p);
  }
  return out;
}

if (!existsSync(dist)) {
  console.error('FAIL: dist/ 不存在，先跑 npm run build');
  process.exit(1);
}

const allPages = walk(dist);
const pages = allPages.filter((p) => !p.endsWith('/404.html'));
console.log(`pages: ${pages.length}（不含 404）`);
if (pages.length !== 68) errors.push(`页面数应为 68，实际 ${pages.length}`);

for (const f of ['sitemap-index.xml', 'sitemap.xml', 'CNAME', 'robots.txt']) {
  if (!existsSync(join(dist, f))) errors.push(`缺失 dist/${f}`);
}
const robotsTxt = existsSync(join(dist, 'robots.txt'))
  ? readFileSync(join(dist, 'robots.txt'), 'utf8')
  : '';
if (!robotsTxt.includes(`Sitemap: ${DOMAIN}/sitemap.xml`))
  errors.push('robots.txt 未指向本站 sitemap.xml');
const cname = existsSync(join(dist, 'CNAME'))
  ? readFileSync(join(dist, 'CNAME'), 'utf8').trim()
  : '';
if (cname !== 'number.openaa.com') errors.push(`CNAME 内容错误: ${cname}`);

const urlToFile = new Map();
for (const p of pages) {
  const rel = p.slice(dist.length).replace(/\\/g, '/');
  const url = rel.endsWith('/index.html') ? rel.slice(0, -10) || '/' : rel;
  urlToFile.set(url, p);
}

let checkedLinks = 0;
for (const p of pages) {
  const html = readFileSync(p, 'utf8');
  const rel = p.slice(dist.length);
  if (html.split('src="https://openaa.com/analytics/tracker.js"').length - 1 !== 1) errors.push(`${rel}: 页面统计脚本缺失或重复`);
  const url = rel.endsWith('/index.html') ? rel.slice(0, -10) || '/' : rel;
  if (!/<title>[^<]{6,}<\/title>/.test(html)) errors.push(`${rel}: 缺 title`);
  if (!/<meta name="description" content="[^"]{20,}"/.test(html))
    warns.push(`${rel}: description 缺失或过短`);
  const canon = html.match(/<link rel="canonical" href="([^"]*)"/);
  if (!canon) errors.push(`${rel}: 缺 canonical`);
  else if (canon[1] !== DOMAIN + url) errors.push(`${rel}: canonical 不符: ${canon[1]} != ${DOMAIN + url}`);
  if (/numbermobi\.com/.test(html)) errors.push(`${rel}: 仍含 numbermobi.com`);
  if (/www\.openaa\.com/.test(html)) errors.push(`${rel}: 含 www.openaa.com`);
  if (/NumberBarn/.test(html)) errors.push(`${rel}: 含保密来源名`);
  for (const m of html.matchAll(/<img [^>]*>/g)) {
    if (!/alt="[^"]*"/.test(m[0])) errors.push(`${rel}: img 缺 alt: ${m[0].slice(0, 80)}`);
  }
  for (const m of html.matchAll(/href="(\/[^"#?]*?)"/g)) {
    const href = m[1];
    if (/\.(css|js|png|jpg|jpeg|svg|ico|json|xml|webmanifest)$/.test(href)) {
      if (!existsSync(join(dist, href))) errors.push(`${rel}: 静态资源 404 ${href}`);
      continue;
    }
    checkedLinks++;
    const key = href.endsWith('/') ? href : href + '/';
    if (!urlToFile.has(key) && !urlToFile.has(href))
      errors.push(`${rel}: 死链 ${href}`);
  }
}
console.log(`checked internal links: ${checkedLinks}`);

for (const route of ['index.html', 'privacy/index.html']) {
  const html = readFileSync(join(dist, route), 'utf8');
  if (html.split('src="https://openaa.com/analytics/tracker.js"').length - 1 !== 1) errors.push(`${route}: 页面统计脚本缺失或重复`);
  if (route.includes('privacy') && !html.includes('网站访问统计')) errors.push('隐私统计声明缺失');
}

// 首页号码渲染计数（与 src/data/numbers.json 对照）
const numbers = JSON.parse(readFileSync(join(root, 'src/data/numbers.json'), 'utf8'));
const expect = {
  triple: numbers.triple.length,
  quad: numbers.quad.length,
  other: numbers.other.length,
};
const homeHtml = readFileSync(join(dist, 'index.html'), 'utf8');
const cardCount = (homeHtml.match(/data-number="/g) || []).length;
const total = expect.triple + expect.quad + expect.other;
if (cardCount !== total) errors.push(`首页号码卡片数 ${cardCount} != 数据总数 ${total}`);
for (const g of Object.keys(expect)) {
  const n = (homeHtml.match(new RegExp(`data-group="${g}"`, 'g')) || []).length;
  if (n !== expect[g]) errors.push(`首页 ${g} 组卡片数 ${n} != 数据 ${expect[g]}`);
}
console.log(`homepage number cards: ${cardCount}（期望 ${total}）`);

// sitemap URL 数
const sm = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
const smCount = (sm.match(/<loc>/g) || []).length;
if (smCount !== 68) errors.push(`sitemap URL 数应为 68，实际 ${smCount}`);
if (!sm.includes(DOMAIN)) errors.push('sitemap 未使用本站域名');

for (const w of warns) console.log('WARN:', w);
if (errors.length) {
  for (const e of errors) console.error('ERROR:', e);
  process.exit(1);
}
console.log('validate: OK');

// OpenAA UI build-time shell generator (scheme B, 0.21.0).
// Sites import this at build time and embed the returned static HTML;
// nothing here runs in the browser. Single source for header, footer
// (all three rows), head asset list, 404 and the search box markup.
// Family links open in the same window (site owner, 2026-12-15).
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

// Bundlers (Astro/Vite) may relocate this module; OA_UI_ROOT points at the
// synced ui directory when import.meta.url no longer sits beside templates/.
const root = process.env.OA_UI_ROOT
  ? path.resolve(process.env.OA_UI_ROOT) + path.sep
  : fileURLToPath(new URL('./', import.meta.url));
const cache = new Map();
const read = p => {
  if (!cache.has(p)) cache.set(p, fs.readFileSync(path.join(root, p), 'utf8'));
  return cache.get(p);
};
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Standard asset lists (item 4): every family site loads exactly these,
// in this order. Sites may append their own files after them.
export const OA_CSS = ['tokens.css','layout.css','header.css','footer.css',
  'navigation.css','subnav.css','controls.css','content.css','feedback.css',
  'install.css','floating-navigation.css','progress.css','dialog.css',
  'lightbox.css','themes/theme.css'];
export const OA_JS = ['scripts/actions.js','toast.js','scripts/install.js',
  'floating-navigation.js','progress.js','dialog.js','lightbox.js'];

function config(c) {
  if (!c || !c.siteId || !c.siteName) throw Error('siteId and siteName required');
  const base = c.uiBase || '/assets/openaa-ui/';
  if (!/^\/(?!\/)[A-Za-z0-9/_-]*\/$/.test(base))
    throw Error('uiBase must be a same-site absolute directory');
  return {...c, uiBase: base, home: c.home || '/', label: c.label || c.siteName};
}
function url(v) {
  if (typeof v !== 'string' || !/^(\/(?!\/)|https:\/\/)/.test(v) || /[\s<>\\]/.test(v))
    throw Error('Invalid link: ' + v);
  return esc(v);
}
const versioned = (c, p) => c.uiBase + p + '?v=' +
  createHash('sha256').update(read(p)).digest('hex').slice(0, 12);

// Family roster from sites.json; current site marked, all same-window.
export function familyLinks(site) {
  const c = config(site);
  return JSON.parse(read('sites.json')).map(x =>
    '<a href="' + url(x.url) + '"' +
    (x.id === c.siteId ? ' aria-current="page"' : '') + '>' +
    esc(x.label) + '</a>').join('');
}

// Shared About content (0.25.0). Build-time only; React/Astro can use
// getAboutContent to render native elements without importing CSS or HTML.
export function getAboutContent(locale = 'zh') {
  const lang = String(locale).toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const roster = JSON.parse(read('sites.json'));
  const copy = JSON.parse(read('about.json'))[lang];
  return {...copy, mainUrl: roster.find(x => x.id === 'main').url,
    sites: roster.map(x => ({
      id: x.id, url: x.url,
      label: lang === 'zh' ? x.label : x.labelEn,
      description: lang === 'zh' ? x.description : x.descriptionEn
    }))};
}

// Render only the two shared sections; site-specific content and contact
// details stay in the site's own article. Reuses oa-content typography.
export function renderAboutOpenAA(locale = 'zh') {
  const a = getAboutContent(locale);
  return '<section class="oa-about-openaa"><h2>' + esc(a.heading) + '</h2>' +
    '<p><strong>' + esc(a.tagline) + '</strong></p>' +
    '<p><a href="' + url(a.mainUrl) + '">' + esc(a.mainLabel) + '</a> ' +
    esc(a.intro) + '</p>' + a.paragraphs.map(p => '<p>' + esc(p) + '</p>').join('') +
    '<h2>' + esc(a.sitesHeading) + '</h2><ul>' +
    a.sites.map(x => '<li><a href="' + url(x.url) + '">' + esc(x.label) +
      '</a> — ' + esc(x.description) + '</li>').join('') + '</ul></section>';
}

export function renderHeader(site) {
  const c = config(site);
  return read('templates/header.html')
    .replace('<a class="oa-brand">', '<a class="oa-brand" href="' + url(c.home) + '">')
    .replace('src="/logo.png"', 'src="' + (c.logo || c.uiBase + 'assets/brand/logo.png') + '"')
    .replace('<small></small>', '<small>' + esc(c.label) + '</small>')
    .replace('aria-label="OpenAA 家族站点"></button>',
      'aria-label="OpenAA 家族站点">' + read('icons/grid.svg') + '</button>')
    .replace('id="sitesMenu" hidden></nav>',
      'id="sitesMenu" hidden>' + familyLinks(c) + '</nav>')
    .replace('aria-label="分享当前页面"></button>',
      'aria-label="分享当前页面">' + read('icons/share.svg') + '</button>');
}

// Footer three rows, fully specified here (the gap that spawned the kit):
// row 1 关于本站 / 隐私政策 / 联系与反馈 / 添加到桌面 (fixed, no slots),
// row 2 family roster, row 3 © year OpenAA · siteName · description.
export function renderFooter(site) {
  const c = config(site);
  const row1 = '<a href="/about/">关于本站</a><a href="/privacy/">隐私政策</a>' +
    '<a href="https://go.openaa.com/feedback/?site=' +
    esc(encodeURIComponent(c.siteId)) + '">联系与反馈</a>' +
    '<button type="button" data-install>添加到桌面</button>';
  const copy = '© ' + esc(c.year || new Date().getUTCFullYear()) +
    ' OpenAA · ' + esc(c.siteName) +
    (c.description ? ' · ' + esc(c.description) : '');
  return read('templates/footer.html')
    .replace('aria-label="页脚导航"></nav>', 'aria-label="页脚导航">' + row1 + '</nav>')
    .replace('aria-label="OpenAA 家族站点"></nav>',
      'aria-label="OpenAA 家族站点">' + familyLinks(c) + '</nav>')
    .replace('<p class="oa-footer-copy"></p>',
      '<p class="oa-footer-copy">' + copy + '</p>');
}

export function renderHead(site) {
  const c = config(site);
  const theme = JSON.stringify(JSON.parse(read('themes/config.json')))
    .replace(/</g, '\\u003c');
  return '<meta name="theme-color" content="#1a73e8">' +
    '<link rel="icon" href="' + c.uiBase + 'assets/brand/favicon.ico">' +
    OA_CSS.map(p => '<link rel="stylesheet" href="' + versioned(c, p) + '">').join('') +
    '<script>window.OpenAAThemeConfig=' + theme + ';</script>' +
    '<script src="' + c.uiBase + 'themes/theme.js"></script>';
}

export function renderScripts(site) {
  const c = config(site);
  return OA_JS.map(p =>
    '<script defer src="' + versioned(c, p) + '"></script>').join('');
}

export function render404(site) {
  const c = config(site);
  return read('templates/404.html')
    .replaceAll('{{SITE_NAME}}', esc(c.siteName))
    .replace('href="/favicon.ico"', 'href="' + c.uiBase + 'assets/brand/favicon.ico"')
    .replace('src="/logo.png"', 'src="' + (c.logo || c.uiBase + 'assets/brand/logo.png') + '"')
    .replace('href="/">回首页', 'href="' + url(c.home) + '">回首页');
}

// Search box (item 6): pill form, clear button, submit. Behaviour
// (filter vs navigate) stays with the site; markup and style are shared.
export function renderSearch(site, opts = {}) {
  const o = {action: '/', name: 'q', placeholder: '搜索', label: '搜索', ...opts};
  return '<form class="oa-search" role="search" action="' + url(o.action) + '">' +
    '<input type="search" name="' + esc(o.name) + '" placeholder="' +
    esc(o.placeholder) + '" aria-label="' + esc(o.placeholder) +
    '" autocomplete="off">' +
    '<button type="button" class="oa-search-clear" aria-label="清除" hidden>×</button>' +
    '<button type="submit">' + esc(o.label) + '</button></form>';
}

// Marker convenience: replace <!-- OA:HEAD/HEADER/FOOTER/SCRIPTS --> once each.
export function renderShell(html, site) {
  const markers = {'<!-- OA:HEAD -->': renderHead(site),
    '<!-- OA:HEADER -->': renderHeader(site),
    '<!-- OA:FOOTER -->': renderFooter(site),
    '<!-- OA:SCRIPTS -->': renderScripts(site)};
  for (const [k, v] of Object.entries(markers)) {
    if (html.split(k).length !== 2) throw Error('Exactly one ' + k + ' required');
    html = html.replace(k, () => v);
  }
  const aboutMarker = '<!-- OA:ABOUT -->';
  if (html.includes(aboutMarker)) {
    if (html.split(aboutMarker).length !== 2) throw Error('At most one ' + aboutMarker + ' allowed');
    html = html.replace(aboutMarker, () => renderAboutOpenAA(site.locale || 'zh'));
  }
  return html;
}

// Site navigation (0.22.0): items [{label, href, current}].
export function renderSitenav(items) {
  return '<nav class="oa-sitenav" aria-label="站内导航"><div class="oa-sitenav-in">' +
    items.map(x => '<a href="' + url(x.href) + '"' +
      (x.current ? ' class="on" aria-current="page"' : '') + '>' +
      esc(x.label) + '</a>').join('') + '</div></nav>';
}
// Breadcrumbs (0.22.0): items [{label, href}]; last item is current page.
export function renderCrumbs(items) {
  return '<nav class="oa-crumbs" aria-label="面包屑">' + items.map((x, i) =>
    i === items.length - 1
      ? '<span aria-current="page">' + esc(x.label) + '</span>'
      : '<a href="' + url(x.href) + '">' + esc(x.label) + '</a>').join('') + '</nav>';
}
// Skip link (0.22.0): first element in body, target is main content id.
export function renderSkipLink(target = '#main') {
  return '<a class="oa-skip" href="' + esc(target) + '">跳到主要内容</a>';
}

// SEO head (0.23.0): title format 页面标题｜OpenAA 站名 (0.17.0 standard),
// description, canonical, Open Graph, Twitter card, optional JSON-LD.
// opts: {title, description, canonical, image, type, publishedAt,
//        updatedAt, section, jsonLd}
export function renderSeoHead(site, opts = {}) {
  const c = config(site);
  const title = opts.title ? opts.title + '｜OpenAA ' + c.siteName
    : 'OpenAA ' + c.siteName;
  const out = ['<title>' + esc(title) + '</title>'];
  if (opts.description)
    out.push('<meta name="description" content="' + esc(opts.description) + '">');
  if (opts.canonical)
    out.push('<link rel="canonical" href="' + url(opts.canonical) + '">');
  out.push('<meta property="og:site_name" content="OpenAA ' + esc(c.siteName) + '">');
  out.push('<meta property="og:type" content="' + esc(opts.type || 'website') + '">');
  out.push('<meta property="og:title" content="' + esc(title) + '">');
  if (opts.description)
    out.push('<meta property="og:description" content="' + esc(opts.description) + '">');
  if (opts.canonical)
    out.push('<meta property="og:url" content="' + url(opts.canonical) + '">');
  if (opts.image) {
    out.push('<meta property="og:image" content="' + url(opts.image) + '">');
    out.push('<meta name="twitter:card" content="summary_large_image">');
  } else out.push('<meta name="twitter:card" content="summary">');
  if (opts.publishedAt)
    out.push('<meta property="article:published_time" content="' + esc(opts.publishedAt) + '">');
  if (opts.updatedAt)
    out.push('<meta property="article:modified_time" content="' + esc(opts.updatedAt) + '">');
  if (opts.section)
    out.push('<meta property="article:section" content="' + esc(opts.section) + '">');
  if (opts.jsonLd)
    out.push('<script type="application/ld+json">' +
      JSON.stringify(opts.jsonLd).replace(/</g, '\\u003c') + '</script>');
  return out.join('');
}

/** Shared privacy copy; selects only the blocks relevant to the named site. */
export function getPrivacyContent(siteId, locale = 'zh', options = {}) {
  const data = JSON.parse(read('privacy.json'));
  const lang = String(locale).toLowerCase().startsWith('en') ? 'en' : 'zh';
  const copy = data[lang].sites[siteId] ? data[lang] : data.zh;
  const site = Object.hasOwn(copy.sites, siteId) && copy.sites[siteId];
  if (!site) throw Error('Unknown privacy site: ' + siteId);
  return { title: copy.title, updatedLabel: copy.updatedLabel, updated: copy.updated,
    intro: site.intro, sections: site.sections.map(id => {
      const key = id === 'navLocation' && options.navLocationEnabled ? 'navLocationEnabled' : id;
      if (!Object.hasOwn(copy.blocks, key)) throw Error('Unknown privacy block: ' + key);
      return copy.blocks[key];
    }), feedbackLabel: copy.feedbackLabel,
    feedbackUrl: 'https://go.openaa.com/feedback/?site=' + encodeURIComponent(siteId),
    mainLabel: copy.mainLabel, mainUrl: siteId === 'main' ? null : 'https://openaa.com/privacy' };
}

// The page owns its h1 and surrounding layout, as with other shared content.
export function renderPrivacyContent(siteId, locale = 'zh', options = {}) {
  const p = getPrivacyContent(siteId, locale, options);
  return '<section class="oa-privacy"><p class="oa-article-meta">' + esc(p.updatedLabel) +
    '：<time datetime="' + esc(p.updated) + '">' + esc(p.updated) + '</time></p><p>' + esc(p.intro) + '</p>' +
    p.sections.map(s => '<h2>' + esc(s.heading) + '</h2>' +
      s.paragraphs.map(t => '<p>' + esc(t) + '</p>').join('')).join('') +
    '<p><a href="' + url(p.feedbackUrl) + '">' + esc(p.feedbackLabel) + '</a>' +
    (p.mainUrl ? ' · <a href="' + url(p.mainUrl) + '">' + esc(p.mainLabel) + '</a>' : '') + '</p></section>';
}

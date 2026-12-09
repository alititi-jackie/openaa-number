/** Shared body enhancement for GuideLayout pages: standard lead/crumbs
 * classes, plus the article meta line for guides. */
export function enhanceBody(html: string, metaLine?: string): string {
  let out = html.replaceAll('class="lead"', 'class="lead oa-lead"');
  out = out.replaceAll('class="crumbs"', 'class="oa-crumbs"');
  if (metaLine) {
    out = out.replace('</h1>', `</h1><p class="oa-article-meta">${metaLine}</p>`);
  }
  return out;
}

#!/usr/bin/env node
// @astrojs/sitemap 产出 sitemap-index.xml + sitemap-0.xml；
// 复制一份 sitemap-0.xml 为 sitemap.xml，让 robots.txt 指向的地址可直接打开。
import { copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const src = join(dist, 'sitemap-0.xml');
if (existsSync(src)) {
  copyFileSync(src, join(dist, 'sitemap.xml'));
  console.log('alias-sitemap: dist/sitemap.xml 已生成');
} else {
  console.error('alias-sitemap: 未找到 dist/sitemap-0.xml');
  process.exit(1);
}

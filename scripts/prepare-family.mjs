// Fetch the versioned shared build modules. Pages use only locally built assets.
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parse} from 'parse5';

const revision = '46a13df88ac7d1eea596dbc8388f55a56f94e7b4';
const upstream = 'https://raw.githubusercontent.com/alititi-jackie/openaa-ui/' + revision + '/';
const cache = resolve('node_modules/.cache/openaa-family', revision);
const [directory, origin] = process.argv.slice(2);
if (!directory || !origin) throw new Error('Expected build directory and production origin');
await mkdir(cache, {recursive:true});
async function read(path) {
  const response = await fetch(upstream + path);
  if (!response.ok) throw new Error('Shared link policy ' + path + ': ' + response.status);
  return response.text();
}
const sites = JSON.parse(await read('sites.json'));
await Promise.all(['family-html.mjs','family-links.mjs','prepare-family-pages.mjs'].map(async name => {
  await writeFile(join(cache, name), await read('scripts/' + name));
}));
const {prepareFamilyPages} = await import(pathToFileURL(join(cache,'prepare-family-pages.mjs')));
await prepareFamilyPages({parse, sites, origin, directory});

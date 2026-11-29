// Fails when the built site loads a third-party host that is not in
// scripts/third-party-allowlist.json. Every third-party host receives the
// visitor's IP address and must be covered by the privacy policy, so adding a
// host to the allowlist is the moment to update the privacy policy (see
// CLAUDE.md, section "Privacy").
//
// Checked: resources the browser loads by itself, i.e. script, iframe, img,
// source, video, audio, track, embed and object sources, form actions,
// <link> with a loading rel (stylesheet, preload, preconnect, icon, ...), and
// url()/@import in inline styles and CSS files. Not checked: plain <a> links
// (nothing is loaded until the visitor clicks) and URLs that JavaScript
// builds at runtime.
//
// Usage: node scripts/check-third-party.mjs [publicDir]  (run after `npm run build`)

import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const FIRST_PARTY = ['tim-koko.ch'];
const publicDir = process.argv[2] || 'public';
const allowlist = JSON.parse(readFileSync(new URL('./third-party-allowlist.json', import.meta.url), 'utf8')).hosts;

const LOADING_REL = /\b(stylesheet|preload|modulepreload|prefetch|preconnect|dns-prefetch|icon|apple-touch-icon|mask-icon|manifest)\b/i;
const SRC_ATTRS = {
  script: ['src'],
  iframe: ['src'],
  frame: ['src'],
  img: ['src', 'srcset', 'data-src', 'data-srcset'],
  source: ['src', 'srcset', 'data-srcset'],
  video: ['src', 'poster'],
  audio: ['src'],
  track: ['src'],
  embed: ['src'],
  object: ['data'],
  form: ['action'],
  link: ['href'],
};

const isFirstParty = (host) => FIRST_PARTY.some((d) => host === d || host.endsWith(`.${d}`));
// An entry is an exact host, or "*.example.com" for example.com and all its subdomains
const matches = (entry, host) =>
  entry.startsWith('*.') ? host === entry.slice(2) || host.endsWith(entry.slice(1)) : host === entry;
const isAllowed = (host) => allowlist.some(({ host: entry }) => matches(entry, host));

const hostOf = (url) => {
  const u = url.trim().replace(/^\/\//, 'https://');
  if (!/^https?:\/\//i.test(u)) return null;
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return null;
  }
};

const parseAttrs = (s) => {
  const attrs = {};
  for (const m of s.matchAll(/([\w:-]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
    attrs[m[1].toLowerCase()] = (m[2] || '').replace(/^["']|["']$/g, '');
  }
  return attrs;
};

const found = new Map(); // host -> { count, example }
const add = (host, file, what) => {
  if (!host || isFirstParty(host)) return;
  const entry = found.get(host) || { count: 0, example: `${file} (${what})` };
  entry.count++;
  found.set(host, entry);
};

const cssUrls = (css, file, what) => {
  for (const m of css.matchAll(/url\(\s*["']?([^"')\s]+)|@import\s+["']([^"']+)/gi)) add(hostOf(m[1] || m[2]), file, what);
};

for (const file of globSync('**/*.{html,css}', { cwd: publicDir })) {
  const text = readFileSync(join(publicDir, file), 'utf8');
  if (file.endsWith('.css')) {
    cssUrls(text, file, 'css');
    continue;
  }
  for (const m of text.matchAll(/<([a-z]+)\b([^>]*)>/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttrs(m[2]);
    if (attrs.style) cssUrls(attrs.style, file, `<${tag} style>`);
    const names = SRC_ATTRS[tag];
    if (!names) continue;
    if (tag === 'link' && !LOADING_REL.test(attrs.rel || '')) continue;
    for (const name of names) {
      const value = attrs[name];
      if (!value) continue;
      const urls = name.endsWith('srcset') ? value.split(',').map((c) => c.trim().split(/\s+/)[0]) : [value];
      for (const url of urls) add(hostOf(url), file, `<${tag} ${name}>`);
    }
  }
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) cssUrls(m[1], file, '<style>');
}

const unknown = [...found].filter(([host]) => !isAllowed(host));
const unused = allowlist.filter(({ host: entry }) => ![...found.keys()].some((h) => matches(entry, h)));

for (const { host } of unused) console.warn(`⚠ Allowlisted but not loaded anywhere: ${host} (remove it from the allowlist and the privacy policy?)`);

if (unknown.length) {
  console.error(`✖ The site loads ${unknown.length} third-party host(s) that are not in scripts/third-party-allowlist.json:\n`);
  for (const [host, { count, example }] of unknown) console.error(`  ${host}  (${count}×, e.g. ${example})`);
  console.error(
    '\nEvery third-party host receives the visitor\'s IP address. Before allowlisting it:' +
      '\n  1. describe it in the privacy policy (content/de/ and content/en/datenschutzerklaerung.md, new lastmod),' +
      '\n  2. ask the privacy process owner to check the ADV register (adv-verzeichnis.md) and the GDPR assessment' +
      '\n     (../processes/prozesse/tk-support-prozesse/datenschutz.md),' +
      '\n  3. add the host with its purpose and privacy policy section to scripts/third-party-allowlist.json.' +
      '\nOr load the resource from our own domain instead (e.g. self-host fonts and scripts).',
  );
  process.exit(1);
}

console.log(`✔ Only allowlisted third-party hosts are loaded: ${[...found.keys()].sort().join(', ') || 'none'}.`);

// Fails when a generated page's <title> is longer than MAX_LENGTH characters
// (Bing Webmaster Tools flags long titles as "Title too long").
// html-validate's long-title rule counts raw HTML ("&amp;" = 5 chars), so this
// script decodes entities first and counts what search engines actually show.
// Fix: add a shorter `seoTitle` to the page's front matter (DE + EN).
//
// Usage: node scripts/check-seo-titles.mjs [publicDir]  (run after `npm run build`)

import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LENGTH = 60;
const publicDir = process.argv[2] || 'public';

const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    }
    return named[e.toLowerCase()] ?? m;
  });

const failures = [];
for (const file of globSync('**/*.html', { cwd: publicDir })) {
  const html = readFileSync(join(publicDir, file), 'utf8');
  // Skip Hugo alias pages (meta refresh redirects)
  if (/http-equiv=["']?refresh/i.test(html)) continue;
  // Only the document title in <head>, not inline SVG <title> elements
  const head = html.split(/<\/head>/i)[0];
  const match = head.match(/<title>([\s\S]*?)<\/title>/i);
  if (!match) continue;
  const title = decode(match[1]).trim();
  if ([...title].length > MAX_LENGTH) failures.push({ file, title });
}

if (failures.length) {
  console.error(`✖ ${failures.length} page title(s) longer than ${MAX_LENGTH} characters:\n`);
  for (const { file, title } of failures.sort((a, b) => a.file.localeCompare(b.file))) {
    console.error(`  ${[...title].length}  ${file}\n      ${title}`);
  }
  console.error(
    '\nAdd a shorter "seoTitle" to the front matter of these pages (DE and EN).' +
      `\nThe site suffix " - tim&koko" takes 11 characters, so keep seoTitle at ${MAX_LENGTH - 11} characters or less.`
  );
  process.exit(1);
}
console.log(`✔ All page titles are ${MAX_LENGTH} characters or less.`);

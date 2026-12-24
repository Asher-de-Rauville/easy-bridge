// After `expo export --platform web`: add the iPhone home-screen icon and app name, and a fallback page for GitHub Pages.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(app, process.argv[2] ?? 'dist');
const base = process.argv[3] ?? '/easy-bridge';
copyFileSync(join(app, 'assets', 'apple-touch-icon.png'), join(dist, 'apple-touch-icon.png'));
const file = join(dist, 'index.html');
const tags = [
  `<link rel="apple-touch-icon" href="${base}/apple-touch-icon.png">`,
  '<meta name="apple-mobile-web-app-title" content="Easy Bridge">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
  '<meta name="theme-color" content="#0d5536">',
].join('');
let html = readFileSync(file, 'utf8');
if (!html.includes('apple-touch-icon')) html = html.replace('</head>', tags + '</head>');
writeFileSync(file, html);
writeFileSync(join(dist, '404.html'), html);
writeFileSync(join(dist, '.nojekyll'), '');
console.log('web post-build done');

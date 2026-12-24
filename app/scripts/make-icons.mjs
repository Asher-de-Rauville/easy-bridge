// Draws the Easy Bridge logo (a gold spade with a red heart, on green felt) and writes every icon file.
// Run: npm run icons   (needs Playwright, used only to render the SVG to PNG)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

const SPADE = 'M50 4C60 22 96 40 96 62C96 76 85 84 73 84C64 84 57 79 54 73C55 82 58 90 68 97L32 97C42 90 45 82 46 73C43 79 36 84 27 84C15 84 4 76 4 62C4 40 40 22 50 4Z';
const HEART = 'M50 90C20 66 4 50 4 31C4 15 16 5 29.5 5C39 5 46 11 50 19C54 11 61 5 70.5 5C84 5 96 15 96 31C96 50 80 66 50 90Z';
const at = (d, x, y, s, attrs) => `<path d="${d}" ${attrs} transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 100})"/>`;

const defs = `<defs>
  <radialGradient id="felt" cx="50%" cy="20%" r="85%"><stop offset="0" stop-color="#1f8a5b"/><stop offset="1" stop-color="#0a4a2f"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd86b"/><stop offset="1" stop-color="#e9a923"/></linearGradient>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity="0.35"/></filter>
  <mask id="cut"><rect width="1024" height="1024" fill="#fff"/>__CUT__</mask>
</defs>`;
const felt = `<rect width="1024" height="1024" fill="url(#felt)"/>`;
/** The spade and heart, centred, spade `s` pixels tall. */
const mark = (s, shadow = true) =>
  `<g ${shadow ? 'filter="url(#sh)"' : ''}>${at(SPADE, 512, 512 - s * 0.02, s, 'fill="url(#gold)"')}</g>` +
  at(HEART, 512, 512 - s * 0.07, s * 0.283, 'fill="#d22b3a"');
const svg = (body, cut = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs.replace('__CUT__', cut)}${body}</svg>`;

const files = {
  'icon.png': [svg(felt + mark(600)), 1024],
  'android-icon-background.png': [svg(felt), 512],
  // Android crops adaptive icons to the middle two-thirds, so the mark is smaller here.
  'android-icon-foreground.png': [svg(mark(440)), 512],
  // Monochrome (themed icons): a white spade with the heart cut out.
  'android-icon-monochrome.png': [svg(`<g mask="url(#cut)">${at(SPADE, 512, 503, 440, 'fill="#fff"')}</g>`, at(HEART, 512, 481, 125, 'fill="#000"')), 432],
  'splash-icon.png': [svg(mark(700, false)), 1024],
  'favicon.png': [svg(felt + mark(700, false)), 48],
  'apple-touch-icon.png': [svg(felt + mark(600)), 180],
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, [content, size]] of Object.entries(files)) {
  await page.setViewportSize({ width: 1024, height: 1024 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${content}</body></html>`);
  const png = await page.locator('svg').screenshot({ omitBackground: true });
  if (size === 1024) writeFileSync(join(out, name), png);
  else {
    // Downscale in the browser for smooth edges.
    const data = 'data:image/png;base64,' + png.toString('base64');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent"><img src="${data}" style="width:${size}px;height:${size}px;display:block"></body></html>`);
    writeFileSync(join(out, name), await page.locator('img').screenshot({ omitBackground: true }));
  }
}
await browser.close();
console.log('wrote', Object.keys(files).join(', '));

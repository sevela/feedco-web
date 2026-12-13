// Vygeneruje rastrové ikony ze SVG v brand/logos/:
//   favicon.ico          16, 32 a 48 px z feedco-icon-small.svg (PNG uvnitř ICO)
//   apple-touch-icon.png 180 px z čtvercové dlaždice bez zaoblení (iOS si rohy ořízne sám)
//
// Chrome se hledá stejně jako v generate-og.js (CHROME_PATH, jinak obvyklá místa).
//
// Spuštění:
//   npm install
//   node scripts/generate-icons.js

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ICO_SIZES = [16, 32, 48];
const APPLE_SIZE = 180;

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/opt/pw-browsers/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

const chrome = CANDIDATES.find((p) => fs.existsSync(p));
if (!chrome) {
  console.error('Chrome nenalezen. Nastav CHROME_PATH na spustitelný soubor prohlížeče.');
  process.exit(1);
}

const small = fs.readFileSync(path.join(ROOT, 'brand/logos/feedco-icon-small.svg'), 'utf8');
const tile = fs.readFileSync(path.join(ROOT, 'brand/logos/feedco-icon-light.svg'), 'utf8');
// dlaždice bez zaoblených rohů pro iOS
const square = tile.replace('rx="22"', 'rx="0"');

const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'] });

async function render(svg, size) {
  const page = await browser.newPage();
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`
  );
  const png = await page.screenshot({ type: 'png', omitBackground: true });
  await page.close();
  return Buffer.from(png);
}

function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size, 0);
    e.writeUInt8(size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

try {
  const images = [];
  for (const size of ICO_SIZES) images.push({ size, png: await render(small, size) });
  fs.writeFileSync(path.join(ROOT, 'favicon.ico'), ico(images));
  console.log('zapsáno favicon.ico');
  fs.writeFileSync(path.join(ROOT, 'apple-touch-icon.png'), await render(square, APPLE_SIZE));
  console.log('zapsáno apple-touch-icon.png');
} finally {
  await browser.close();
}

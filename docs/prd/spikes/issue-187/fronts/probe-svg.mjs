// S1: which namespace do the elements of an SVG partial get, at the first render and at an update?
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const fronts = (process.argv[2] ?? 'angular,react,vue,lit').split(',');
const { base, close } = await serve();
const browser = await chromium.launch();
await Promise.all(fronts.map(async (front) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`${base}/${front}/?svg`);
  await page.waitForSelector('svg', { state: 'attached', timeout: 8000 });
  const look = () => page.evaluate(() => [...document.querySelectorAll('svg g, svg path, svg text')].map((el) => {
    const box = el.getBoundingClientRect();
    return `${el.localName}:${el.namespaceURI.endsWith('svg') ? 'svg' : 'HTML'}:${box.width > 0 ? 'drawn' : 'NOT DRAWN'}`;
  }));
  const first = await look();
  await page.evaluate(() => window.setExtra());
  await page.waitForFunction((n) => document.querySelectorAll('svg *').length > n, first.length, { timeout: 4000 }).catch(() => errors.push('no update'));
  const later = await look();
  const tally = (list) => Object.entries(Object.groupBy(list, (x) => x.split(':').slice(1).join(' '))).map(([k, v]) => `${k} ${v.length}`).join(', ');
  console.log(`${front.padEnd(8)} first: ${tally(first)} | after the update: ${tally(later)} ${errors.join('; ')}`);
}));
await browser.close();
close();

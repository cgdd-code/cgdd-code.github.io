// Erzeugt die Vorschaubilder für geteilte Links (src/og-*.png) aus der gebauten Seite.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { serve } from './serve.mjs';
const site = JSON.parse(await readFile(new URL('../content/site.json', import.meta.url)));
const s = await serve(), base = `http://127.0.0.1:${s.address().port}`;
const b = await chromium.launch();
await Promise.all(['de', 'en'].map(async (l) => {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto(base + (l === 'de' ? '/' : '/en/'));
  await p.evaluate(() => {
    document.querySelectorAll('header, .lead, main > :not(.hero), footer, .strip b, .strip a > span:last-child').forEach((e) => e.remove());
    const h = document.querySelector('.hero');
    h.style.cssText = 'height:630px;padding:48px 56px 44px;grid-template-columns:1fr;align-content:space-between;gap:0';
    document.querySelector('.strip').style.minHeight = '0';
    document.querySelector('h1').style.fontSize = '92px';
  });
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p.screenshot({ path: new URL(`../src/og-${l}.png`, import.meta.url).pathname });
}));
await b.close(); s.close();

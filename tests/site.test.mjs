import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { after, before } from 'node:test';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../scripts/serve.mjs';

let server, base; const browsers = {};
before(async () => {
  server = await serve(); base = `http://127.0.0.1:${server.address().port}`;
  await Promise.all(Object.entries({ chromium, firefox, webkit }).map(async ([n, b]) => { browsers[n] = await b.launch(); }));
});
after(async () => { await Promise.all(Object.values(browsers).map((b) => b.close())); server.close(); });
const O = 'https://cgdd-code.github.io';

test('Darstellung in drei Browsern, drei Breiten, ohne JavaScript und ohne fremde Hosts', async (t) => {
  await Promise.all(['chromium', 'firefox', 'webkit'].map((n) => t.test(n, async () => {
    for (const path of ['/', '/en/']) for (const width of [375, 768, 1440]) {
      const c = await browsers[n].newContext({ viewport: { width, height: 900 }, javaScriptEnabled: true });
      const p = await c.newPage(); const foreign = [], bad = [];
      p.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) foreign.push(r.url()); });
      p.on('response', (r) => { if (r.status() >= 400) bad.push(r.url()); });
      p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
      await p.goto(base + path);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; });
        await Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]);
        return { over: document.documentElement.scrollWidth - innerWidth, scripts: document.querySelectorAll('script:not([type="application/ld+json"])').length, font: document.fonts.check('16px Figtree') };
      });
      assert.ok(r.over <= 0, `${path} ${width}: ${r.over}px zu breit`);
      assert.equal(r.scripts, 0); assert.ok(r.font);
      assert.deepEqual(foreign, []); assert.deepEqual(bad, []);
      await c.close();
    }
  })));
});

test('Metadaten, Sprachwechsel und strukturierte Daten', async () => {
  const p = await browsers.chromium.newPage();
  for (const [lang, path, other] of [['de', '/', '/en/'], ['en', '/en/', '/']]) {
    await p.goto(base + path);
    const m = await p.evaluate(() => ({
      lang: document.documentElement.lang, canonical: document.querySelector('link[rel=canonical]').href, title: document.title,
      desc: document.querySelector('meta[name=description]').content, og: document.querySelector('meta[property="og:image"]').content,
      alt: Object.fromEntries([...document.querySelectorAll('link[rel=alternate]')].map((a) => [a.hreflang, a.href])),
      ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      ids: [...document.querySelectorAll('[id]')].map((e) => e.id), hash: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash.slice(1)),
      h1: document.querySelectorAll('h1').length, noAlt: document.querySelectorAll('img:not([alt])').length,
      sections: document.querySelectorAll('.project').length, switchTo: document.querySelector('nav a[hreflang]').getAttribute('href'),
    }));
    assert.equal(m.lang, lang); assert.equal(m.canonical, O + path); assert.equal(m.switchTo, other);
    assert.deepEqual(m.alt, { de: `${O}/`, en: `${O}/en/`, 'x-default': `${O}/en/` });
    assert.ok(m.title.length < 70, m.title); assert.ok(m.desc.length < 170, String(m.desc.length));
    assert.equal(m.og, `${O}/assets/og-${lang}.png`); assert.equal(m.h1, 1); assert.equal(m.noAlt, 0);
    assert.equal(new Set(m.ids).size, m.ids.length); for (const h of m.hash) assert.ok(m.ids.includes(h), h);
    assert.equal(m.ld['@graph'][1].numberOfItems, m.sections);
    assert.equal((await p.request.get(base + `/assets/og-${lang}.png`)).status(), 200);
  }
  await p.click('nav a[hreflang]'); assert.equal(new URL(p.url()).pathname, '/');
  assert.equal((await p.goto(base + '/gibt-es-nicht')).status(), 404);
  await p.close();
});

test('Bestätigungen für Google und Bing stehen auf beiden Seiten, Commons-Bilder haben einen Nachweis', async () => {
  for (const f of ['index.html', 'en/index.html']) {
    const h = await readFile(new URL(`../dist/${f}`, import.meta.url), 'utf8');
    assert.ok(h.includes('<meta name="google-site-verification" content="YrLebgZTRsMXvmzjek1rUVztOkbaaMvXKFyPKBWP6H0">'));
    assert.ok(h.includes('<meta name="msvalidate.01" content="FAEB2E672D676FDFBBD193542A453BAC">'));
    assert.ok(h.includes('href="https://cgdd-code.github.io/WikiNachEpub/credits.html"'));
  }
});

test('Tastatur: Sprunglink zuerst, jeder Link hat sichtbaren Fokus und einen Namen', async () => {
  const p = await browsers.chromium.newPage({ reducedMotion: 'reduce' }); await p.goto(base);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.className), 'skip');
  const n = await p.locator('a').count();
  for (let i = 1; i < n; i++) {
    await p.keyboard.press('Tab');
    const f = await p.evaluate(() => { const e = document.activeElement; return { tag: e.tagName, w: getComputedStyle(e).outlineStyle, name: (e.getAttribute('aria-label') || e.textContent).trim() }; });
    assert.equal(f.tag, 'A'); assert.notEqual(f.w, 'none'); assert.ok(f.name);
  }
  await p.close();
});

test('Kontrast der Schrift auf allen Projektfarben mindestens 7:1', async () => {
  const p = await browsers.chromium.newPage(); await p.goto(base);
  const mats = await p.evaluate(() => [...document.querySelectorAll('.project')].map((e) => getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number)));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  for (const m of mats) assert.ok((lum(m) + .05) / (lum([21, 40, 44]) + .05) >= 7, String(m));
  await p.close();
});

test('robots.txt und Sitemap zeigen auf die eigene Domain', async () => {
  const d = new URL('../dist/', import.meta.url);
  assert.match(await readFile(new URL('robots.txt', d), 'utf8'), new RegExp(`Sitemap: ${O}/sitemap.xml`));
  assert.equal((await readFile(new URL('sitemap.xml', d), 'utf8')).match(/<loc>/g).length, 2);
});

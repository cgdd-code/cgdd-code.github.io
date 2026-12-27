// Baut dist/ aus content/, data/ und assets/. --release verlangt ein Vorwort in beiden Sprachen.
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { localImage } from './update.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);
const json = async (...p) => JSON.parse(await readFile(at(...p), 'utf8'));
const release = process.argv.includes('--release');
const ORIGIN = 'https://cgdd-code.github.io';
const LANGS = { de: { path: '/', og: 'de_DE' }, en: { path: '/en/', og: 'en_GB' } };
const UI = {
  de: { projects: 'Projekte', foreword: 'Vorwort', other: 'English', skip: 'Zum Inhalt springen', page: 'Projektseite öffnen', source: 'Quellcode ansehen', zoom: 'Bild vergrößern', version: 'Version', from: 'vom', license: 'Lizenz', runs: 'Läuft auf', name: 'Projekt', what: 'Wofür', missing: 'Hier kommt das persönliche Vorwort hin. Ohne Text wird die Seite nicht veröffentlicht.', draft: 'Ein eigener Text zu diesem Projekt folgt. Bis dahin die Beschreibung von GitHub:', nav: 'Hauptmenü', issue: 'Problem melden', none: 'keine Angabe', nf: 'Diese Seite gibt es nicht.', back: 'Zur Startseite', updates: 'Zu den Projekten auf GitHub' },
  en: { projects: 'Projects', foreword: 'Foreword', other: 'Deutsch', skip: 'Skip to content', page: 'Open project page', source: 'View source code', zoom: 'Enlarge image', version: 'Version', from: 'of', license: 'Licence', runs: 'Runs on', name: 'Project', what: 'What for', missing: 'The personal foreword goes here. The site will not be published without it.', draft: 'A proper text about this project will follow. Until then, here is the description from GitHub:', nav: 'Main menu', issue: 'Report a problem', none: 'not specified', nf: 'This page doesn’t exist.', back: 'Go to the start page', updates: 'See the projects on GitHub' },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const date = (d, l) => new Date(d + 'T12:00:00Z').toLocaleDateString(l === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const anchor = (repo) => repo.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const prose = (s) => esc(s).replace(/\bE-(?:Books?|Readers?)\b/gi, '<span class="nb">$&</span>');

// Kleines Markdown fürs Vorwort: Absätze, ## Zwischentitel, *kursiv*, **fett**, [Text](https://…)
const markdown = (t) => t.replace(/<!--[\s\S]*?-->/g, '').trim().split(/\n\s*\n/).filter(Boolean).map((b) => {
  const inline = (s) => prose(s).replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return b.startsWith('## ') ? `<h3>${inline(b.slice(3))}</h3>` : `<p>${inline(b).replace(/ {2}\n/g, '<br>').replace(/\n/g, ' ')}</p>`;
}).join('\n');

const snapshot = await json('data/snapshot.json');
const site = await json('content/site.json');
// Nachweise für Google und Bing. Ohne sie verliert die Seite ihre Bestätigung, deshalb bricht der Build ab.
for (const n of ['google-site-verification', 'msvalidate.01']) if (!site.verification?.[n]) { console.error(`content/site.json: verification.${n} fehlt.`); process.exit(1); }
const css = await readFile(at('src/style.css'), 'utf8');
const forewords = Object.fromEntries(await Promise.all(Object.keys(LANGS).map(async (l) => {
  const f = at(`content/foreword.${l}.md`);
  return [l, existsSync(f) ? markdown(await readFile(f, 'utf8')) : ''];
})));
if (release && Object.values(forewords).some((f) => !f)) { console.error('Vorwort fehlt: content/foreword.de.md und content/foreword.en.md müssen beide Text enthalten.'); process.exit(1); }

const projects = (await Promise.all((await readdir(at('content/projects'))).filter((f) => f.endsWith('.json')).map(async (f) => {
  const repo = f.slice(0, -5);
  return { repo, id: anchor(repo), ...(await json('content/projects', f)), gh: snapshot.projects[repo] };
}))).filter((p) => p.gh?.public).sort((a, b) => a.order - b.order);

await rm(at('dist'), { recursive: true, force: true });
await mkdir(at('dist/assets/img'), { recursive: true });
await mkdir(at('dist/en'), { recursive: true });

const WIDTHS = [400, 800, 1400];
const pictures = new Map();
await Promise.all([...new Set(projects.flatMap((p) => p.images.flatMap((i) => [i.de, i.en].map((f) => localImage(p.repo, f)))))].map(async (local) => {
  const src = at('assets/projects', local);
  if (!existsSync(src)) { if (release) throw new Error(`Bild fehlt: ${local}`); console.warn('Bild fehlt:', local); return; }
  const meta = await sharp(src).metadata();
  const base = local.replace('/', '--').replace(/\.[a-z]+$/i, '');
  const widths = [...new Set([...WIDTHS.filter((w) => w < meta.width), Math.min(meta.width, 2000)])];
  // sharp übernimmt keine Metadaten der Originale
  await Promise.all(widths.map((w) => sharp(src).resize(w).webp({ quality: 84 }).toFile(at(`dist/assets/img/${base}-${w}.webp`))));
  pictures.set(local, { w: meta.width, h: meta.height, url: (w) => `/assets/img/${base}-${w}.webp`, widths });
}));
const img = (pic, alt, sizes, eager) => {
  const mid = pic.widths.find((w) => w >= 800) || pic.widths.at(-1);
  return `<img src="${pic.url(mid)}" srcset="${pic.widths.map((w) => `${pic.url(w)} ${w}w`).join(', ')}" sizes="${sizes}" width="${pic.w}" height="${pic.h}" alt="${esc(alt)}"${eager ? '' : ' loading="lazy"'} decoding="async">`;
};
const picOf = (p, i, l) => p.images[i] && pictures.get(localImage(p.repo, p.images[i][l]));

const facts = (p, l) => {
  const u = UI[l], t = p[l] || {}, lic = p.license || p.gh.license;
  return `<dl class="facts">
      ${t.needs ? `<div><dt>${u.runs}</dt><dd>${esc(t.needs)}</dd></div>` : ''}
      ${p.gh.version ? `<div><dt>${u.version}</dt><dd>${esc(p.gh.version)}${p.gh.released ? ` ${u.from} ${date(p.gh.released, l)}` : ''}</dd></div>` : ''}
      <div><dt>${u.license}</dt><dd>${esc(lic || u.none)}</dd></div>
    </dl>`;
};
const actions = (p, l) => {
  const u = UI[l], t = p[l] || {}, first = t.try || (p.gh.homepage && { url: p.gh.homepage, label: u.page });
  const list = [first && `<a class="button" href="${esc(first.url)}">${esc(first.label)}</a>`, t.try && p.gh.homepage && `<a href="${esc(p.gh.homepage)}">${u.page}</a>`, `<a ${first ? '' : 'class="button" '}href="${esc(p.gh.url)}">${u.source}</a>`];
  return `<p class="actions">${list.filter(Boolean).join('\n      ')}</p>`;
};
const figure = (p, i, l, sizes, cls) => {
  const pic = picOf(p, i, l); if (!pic) return '';
  const m = p.images[i];
  return `<figure class="${cls}"><a href="${pic.url(pic.widths.at(-1))}" aria-label="${UI[l].zoom}: ${esc(m.alt[l])}">${img(pic, m.alt[l], sizes)}</a><figcaption>${esc(m.caption[l])}${m.credit ? ` <small>${esc(m.credit[l][0])} <a href="${esc(m.credit.url)}">${esc(m.credit[l][1])}</a></small>` : ''}</figcaption></figure>`;
};
const section = (p, l) => {
  const t = p[l];
  const ready = p.status === 'ready' && t;
  const text = ready
    ? `<p class="claim">${esc(t.claim)}</p>${t.body.map((b) => `<p>${esc(b)}</p>`).join('\n      ')}<p class="limits">${esc(t.limits)}</p>`
    : `<p class="claim">${UI[l].draft}</p><p lang="${p.descriptionLang || 'en'}">${esc(p.gh.description || p.name)}</p>`;
  return `<section class="project ${p.layout}${p.images.length ? '' : ' bare'}" id="${p.id}" style="--mat:${/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#dfe7e4'}" aria-labelledby="${p.id}-t">
    ${figure(p, 0, l, p.layout === 'wide' ? '92vw' : '(max-width: 860px) 92vw, 56vw', 'main')}
    <div class="text"><h2 id="${p.id}-t">${esc(p.name)}</h2>${text}${facts(p, l)}${actions(p, l)}</div>
    ${figure(p, 1, l, '(max-width: 860px) 92vw, 40vw', 'detail')}
  </section>`;
};
const paras = (list) => list.map((x) => `<p>${esc(x)}</p>`).join('\n');
const tagline = (p, l) => (p.status === 'ready' && p[l]?.tagline) || '';

const page = (l) => {
  const s = site[l], u = UI[l], o = l === 'de' ? 'en' : 'de', url = ORIGIN + LANGS[l].path;
  const strip = projects.filter((p) => picOf(p, 0, l)).slice(0, 6);
  const big = Math.min(1, strip.length - 1);
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', '@id': `${url}#website`, url, name: s.title, description: s.description, inLanguage: l, publisher: { '@type': 'Organization', name: 'cgdd-code', url: `https://github.com/${snapshot.owner}` } },
    { '@type': 'ItemList', name: s.indexTitle, numberOfItems: projects.length, itemListElement: projects.map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: {
      '@type': 'SoftwareSourceCode', name: p.name, description: p[l]?.claim || p.gh.description, url: p.gh.homepage || p.gh.url, codeRepository: p.gh.url,
      ...(p.gh.version && { version: p.gh.version }), ...(p.gh.released && { dateModified: p.gh.released }), ...((p.license || p.gh.license) && { license: `https://spdx.org/licenses/${p.license || p.gh.license}.html` }) } })) } ] };
  return `<!doctype html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'">
<title>${esc(s.metaTitle)}</title>
<meta name="description" content="${esc(s.description)}">
${Object.entries(site.verification).map(([n, v]) => `<meta name="${esc(n)}" content="${esc(v)}">`).join('\n')}
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${ORIGIN}/">
<link rel="alternate" hreflang="en" href="${ORIGIN}/en/">
<link rel="alternate" hreflang="x-default" href="${ORIGIN}/en/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="cgdd-code">
<meta property="og:title" content="${esc(s.title)}">
<meta property="og:description" content="${esc(s.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/assets/og-${l}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(s.title)}">
<meta property="og:locale" content="${LANGS[l].og}">
<meta property="og:locale:alternate" content="${LANGS[o].og}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">${u.skip}</a>
<header>
  <a class="brand" href="${LANGS[l].path}" rel="home">cgdd-code</a>
  <nav aria-label="${u.nav}"><a href="#projects">${u.projects}</a><a href="#foreword">${u.foreword}</a><a href="${LANGS[o].path}" lang="${o}" hreflang="${o}">${u.other}</a></nav>
</header>
<main id="main">
  <section class="hero">
    <h1>${esc(s.title)}</h1>
    <p class="lead">${prose(s.lead)}</p>
    <ul class="strip">
      ${strip.map((p, i) => `<li${i === big ? ' class="big"' : ''}><a href="#${p.id}" style="--mat:${p.color}"><span class="print">${img(picOf(p, 0, l), '', i === big ? '(max-width: 860px) 92vw, 40vw' : '(max-width: 860px) 46vw, 40vw', true)}</span><b>${esc(p.name)}</b><span>${esc(tagline(p, l))}</span></a></li>`).join('\n      ')}
    </ul>
  </section>
  <section class="foreword" id="foreword" aria-labelledby="foreword-t">
    <h2 id="foreword-t">${u.foreword}</h2>
    <div>${forewords[l] || `<p class="todo">${u.missing}</p>`}</div>
  </section>
  <div id="projects">
  ${projects.map((p) => section(p, l)).join('\n  ')}
  </div>
  <section class="notes">
    <div><h2>${esc(s.howTitle)}</h2>${paras(s.how)}</div>
    <div><h2>${esc(s.startTitle)}</h2>${paras(s.start)}</div>
  </section>
  <section class="index" aria-labelledby="index-t">
    <h2 id="index-t">${esc(s.indexTitle)}</h2>
    <table>
      <thead><tr><th scope="col">${u.name}</th><th scope="col">${u.what}</th><th scope="col">${u.version}</th><th scope="col">${u.license}</th><th scope="col">GitHub</th></tr></thead>
      <tbody>${projects.map((p) => `<tr><th scope="row"><a href="${esc(p.gh.homepage || p.gh.url)}">${esc(p.name)}</a></th><td>${esc(tagline(p, l))}</td><td data-l="${u.version}">${esc(p.gh.version || '–')}</td><td data-l="${u.license}">${esc(p.license || p.gh.license || u.none)}</td><td><a href="${esc(p.gh.url)}/issues" aria-label="${u.issue}: ${esc(p.name)}">${u.issue}</a></td></tr>`).join('\n      ')}</tbody>
    </table>
  </section>
  <section class="contact"><h2>${esc(s.contactTitle)}</h2><div>${paras(s.contact)}<p class="actions"><a class="button" href="https://github.com/${snapshot.owner}">${u.updates}</a></p></div></section>
</main>
<footer><a href="${LANGS[l].path}">cgdd-code</a><a href="${LANGS[o].path}" lang="${o}" hreflang="${o}">${u.other}</a></footer>
</body>
</html>
`;
};
const notFound = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>404 · cgdd-code</title><link rel="stylesheet" href="/assets/style.css"></head><body><main class="lost"><h1>404</h1><p>${UI.de.nf} <a href="/">${UI.de.back}</a></p><p lang="en">${UI.en.nf} <a href="/en/">${UI.en.back}</a></p></main></body></html>\n`;
const alternates = `<xhtml:link rel="alternate" hreflang="de" href="${ORIGIN}/"/><xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/en/"/><xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/en/"/>`;

await Promise.all([
  writeFile(at('dist/index.html'), page('de')),
  writeFile(at('dist/en/index.html'), page('en')),
  writeFile(at('dist/404.html'), notFound),
  writeFile(at('dist/.nojekyll'), ''),
  writeFile(at('dist/assets/style.css'), css),
  writeFile(at('dist/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${['/', '/en/'].map((p) => `<url><loc>${ORIGIN}${p}</loc>${alternates}</url>`).join('\n')}\n</urlset>\n`),
  // robots.txt im Wurzelverzeichnis gilt auch für die Projektseiten, deshalb stehen deren Sitemaps mit drin.
  writeFile(at('dist/robots.txt'), ['User-agent: *', 'Allow: /', '', `Sitemap: ${ORIGIN}/sitemap.xml`, ...projects.filter((p) => p.gh.sitemap).map((p) => `Sitemap: ${new URL('sitemap.xml', p.gh.homepage)}`)].join('\n') + '\n'),
  cp(at('src/fonts/figtree-latin.woff2'), at('dist/assets/figtree-latin.woff2')),
  cp(at('src/fonts/OFL.txt'), at('dist/assets/figtree-OFL.txt')),
  cp(at('src/icon.svg'), at('dist/assets/icon.svg')),
  ...Object.keys(LANGS).map((l) => existsSync(at(`src/og-${l}.png`)) && cp(at(`src/og-${l}.png`), at(`dist/assets/og-${l}.png`))),
]);
console.log(`Gebaut: ${projects.length} Projekte, ${pictures.size} Bilder${Object.values(forewords).some((f) => !f) ? ', Vorwort fehlt noch' : ''}.`);

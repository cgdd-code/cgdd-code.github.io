// Holt öffentliche Projektdaten von GitHub. Schreibt nur data/snapshot.json, assets/projects/
// und Textentwürfe für NEUE Projekte. Vorhandene Dateien unter content/ bleiben unberührt.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const OWNER = 'cgdd-code';
const SELF = `${OWNER}.github.io`;
const API = 'https://api.github.com';
const sha = (v) => createHash('sha256').update(v).digest('hex').slice(0, 16);
const readJson = async (f, fallback) => (existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : fallback);
const safeName = (n) => /^[A-Za-z0-9._-]+$/.test(n) && !/^\.+$/.test(n);

export const localImage = (repo, file) => `${repo}/${file.replace(/[^A-Za-z0-9._-]+/g, '--')}`;

// Sichtbarer Text einer Seite: Änderungen an Markup und Skripten lösen keine Textprüfung aus.
const pageText = (html) => html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const looksGerman = (t) => /\b(und|der|die|das|mit|für|aus|macht|nicht|eine?)\b/i.test(t) && !/\b(the|and|with|your|from)\b/i.test(t);

export async function update({ root, fetchImpl = fetch, token = process.env.GITHUB_TOKEN } = {}) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'portfolio-update' };
  if (token) headers.authorization = `Bearer ${token}`;
  const get = async (url, { optional = false, raw = false } = {}) => {
    const api = url.startsWith(API);
    const h = api ? { ...headers, ...(raw && { accept: 'application/vnd.github.raw+json' }) } : { 'user-agent': 'portfolio-update' };
    const r = await fetchImpl(url, { headers: h, signal: AbortSignal.timeout(60000) });
    if (optional && r.status === 404) return null;
    if (!r.ok) throw new Error(`${url} antwortet mit ${r.status}`);
    return r;
  };

  const snapFile = path.join(root, 'data/snapshot.json');
  const old = await readJson(snapFile, { projects: {} });
  const reviewed = await readJson(path.join(root, 'data/reviewed.json'), {});

  // 1. Alles lesen. Ein Fehler bricht hier ab, bevor etwas geschrieben wird.
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await (await get(`${API}/users/${OWNER}/repos?type=owner&per_page=100&page=${page}`)).json();
    if (!Array.isArray(batch)) throw new Error('Unerwartete Antwort der Repo-Liste');
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const wanted = repos.filter((r) => !r.private && !r.fork && !r.archived && r.name !== SELF && safeName(r.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  if (!wanted.length && Object.values(old.projects).some((p) => p.public)) throw new Error('GitHub meldet gar keine Projekte mehr. Abbruch zur Sicherheit.');

  const projects = {}, writes = [], report = { new: [], changed: [], review: [], gone: [], images: [], warnings: [] };
  // Je Projekt laufen die Abfragen parallel, ausgewertet wird danach in fester Reihenfolge.
  const fetched = await Promise.all(wanted.map(async (r) => {
    const base = `${API}/repos/${OWNER}/${r.name}`;
    const home = r.homepage?.startsWith(`https://${OWNER}.github.io/`) ? r.homepage : (r.has_pages ? `https://${OWNER}.github.io/${r.name}/` : null);
    const [readme, release, site, map] = await Promise.all([
      get(`${base}/readme`, { optional: true, raw: true }),
      get(`${base}/releases/latest`, { optional: true }),
      home && get(home, { optional: true }),
      home && get(new URL('sitemap.xml', home).href, { optional: true }),
    ]);
    return { r, base, home, readme, site, map, rel: release && await release.json() };
  }));
  for (const { r, base, home, readme, site, map, rel } of fetched) {
    const p = {
      public: true, description: r.description || '', url: r.html_url, homepage: home || null, sitemap: !!map,
      license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : null,
      topics: r.topics || [], version: rel?.tag_name?.replace(/^v/, '') || null, released: rel?.published_at?.slice(0, 10) || null,
      readmeHash: readme ? sha(await readme.text()) : null, pageHash: site ? sha(pageText(await site.text())) : null, images: {},
    };
    const contentFile = path.join(root, 'content/projects', `${r.name}.json`);
    const content = await readJson(contentFile, null);
    const before = old.projects[r.name];

    const downloads = [], files = [...new Set((content?.images || []).flatMap((i) => [i.de, i.en]))];
    if (files.length) {
      const tree = await (await get(`${base}/git/trees/${encodeURIComponent(r.default_branch)}?recursive=1`)).json();
      const blobs = new Map(tree.tree.filter((t) => t.type === 'blob').map((t) => [t.path, t.sha]));
      for (const f of files) {
        const target = path.join(root, 'assets/projects', localImage(r.name, f));
        const blob = blobs.get(f);
        if (!blob) {
          if (before?.images?.[f]) p.images[f] = before.images[f];
          report.warnings.push(`${r.name}: Bild ${f} gibt es im Repository nicht mehr${existsSync(target) ? ', die lokale Kopie bleibt' : ''}.`);
          continue;
        }
        p.images[f] = blob;
        if (before?.images?.[f] === blob && existsSync(target)) continue;
        downloads.push(get(`${base}/git/blobs/${blob}`, { raw: true }).then(async (x) => writes.push([target, Buffer.from(await x.arrayBuffer())])));
        report.images.push(`${r.name}: ${f}`);
      }
    }
    await Promise.all(downloads);
    if (!content) {
      const lang = looksGerman(p.description) ? 'de' : 'en';
      const orders = await Promise.all((existsSync(path.dirname(contentFile)) ? await readdir(path.dirname(contentFile)) : [])
        .filter((f) => f.endsWith('.json')).map(async (f) => (await readJson(path.join(path.dirname(contentFile), f))).order || 0));
      const draft = { name: r.name, status: 'draft', order: Math.max(0, ...orders) + 10 + report.new.length, color: '#dfe7e4', layout: 'split', descriptionLang: lang, images: [] };
      writes.push([contentFile, JSON.stringify(draft, null, 2) + '\n']);
      report.new.push(r.name);
    } else {
      const seen = reviewed[r.name];
      if (content.status !== 'draft' && (seen?.readmeHash !== p.readmeHash || seen?.pageHash !== p.pageHash)) report.review.push(r.name);
      if (content.status === 'draft') report.review.push(`${r.name} (Text fehlt noch)`);
      if (before && before.version !== p.version) report.changed.push(`${r.name}: ${before.version || 'ohne Version'} → ${p.version || 'ohne Version'}`);
    }
    if (before?.public === false) report.changed.push(`${r.name}: wieder öffentlich`);
    projects[r.name] = p;
  }
  for (const [name, p] of Object.entries(old.projects)) if (!projects[name]) {
    projects[name] = { ...p, public: false };
    if (p.public) report.gone.push(name);
  }

  // 2. Erst jetzt schreiben.
  const sorted = Object.fromEntries(Object.keys(projects).sort((a, b) => a.localeCompare(b, 'en')).map((k) => [k, projects[k]]));
  writes.push([snapFile, JSON.stringify({ owner: OWNER, projects: sorted }, null, 2) + '\n']);
  for (const [file, data] of writes) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file + '.tmp', data);
    await rename(file + '.tmp', file);
  }
  return report;
}

export function reportText(r) {
  const block = (title, list) => (list.length ? `## ${title}\n\n${list.map((x) => `- ${x}`).join('\n')}\n\n` : '');
  return (block('Neue Projekte, Texte fehlen', r.new) + block('Texte prüfen, Quelle hat sich geändert', r.review) + block('Neue Versionen und Status', r.changed)
    + block('Nicht mehr öffentlich, ausgeblendet', r.gone) + block('Aktualisierte Bilder', r.images) + block('Warnungen', r.warnings)) || 'Keine Änderungen.\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const text = reportText(await update({ root }));
  console.log(text);
  const i = process.argv.indexOf('--report');
  if (i > 0) await writeFile(process.argv[i + 1], text);
}

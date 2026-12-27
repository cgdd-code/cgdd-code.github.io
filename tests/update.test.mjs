import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { update } from '../scripts/update.mjs';

const repo = (name, x = {}) => ({ name, private: false, fork: false, archived: false, description: 'A tool for the test', html_url: `https://github.com/cgdd-code/${name}`, homepage: null, has_pages: false, license: { spdx_id: 'MIT' }, topics: [], default_branch: 'main', ...x });
const world = () => ({ repos: [repo('alpha')], readme: 'eins', blob: 'aaa', image: 'BILD1', fail: null, calls: [] });
const fake = (w) => async (url) => {
  w.calls.push(url);
  const out = (b, status = 200) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status });
  if (w.fail && url.includes(w.fail)) return out('kaputt', 500);
  if (url.includes('/users/')) return out(w.repos);
  if (url.endsWith('/readme')) return out(w.readme);
  if (url.endsWith('/releases/latest')) return out({ tag_name: 'v1.2.0', published_at: '2026-01-02T00:00:00Z' });
  if (url.includes('/git/trees/')) return out({ tree: w.blob ? [{ type: 'blob', path: 'docs/a.png', sha: w.blob }] : [] });
  if (url.includes('/git/blobs/')) return out(w.image);
  return out('nichts', 404);
};
const setup = async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'portfolio-'));
  await mkdir(path.join(root, 'content/projects'), { recursive: true });
  await mkdir(path.join(root, 'data'));
  await writeFile(path.join(root, 'content/foreword.de.md'), 'Mein Vorwort\n');
  await writeFile(path.join(root, 'content/projects/alpha.json'), JSON.stringify({ name: 'Alpha', status: 'ready', order: 10, images: [{ de: 'docs/a.png', en: 'docs/a.png' }] }));
  const w = world();
  const run = () => update({ root, fetchImpl: fake(w), token: null });
  const read = (f) => readFile(path.join(root, f), 'utf8');
  await run();
  await writeFile(path.join(root, 'data/reviewed.json'), JSON.stringify({ alpha: JSON.parse(await read('data/snapshot.json')).projects.alpha }));
  const texts = async () => [await read('content/foreword.de.md'), await read('content/projects/alpha.json')];
  return { root, w, run, read, texts };
};

test('zweiter Lauf ohne Änderung ändert nichts und lädt keine Bilder', async () => {
  const s = await setup(), a = await s.read('data/snapshot.json'); s.w.calls = [];
  const r = await s.run();
  assert.equal(await s.read('data/snapshot.json'), a);
  assert.ok(!s.w.calls.some((c) => c.includes('/blobs/')));
  assert.deepEqual(Object.values(r).flat(), []);
});
test('neues Projekt bekommt einen Entwurf, vorhandene Texte bleiben bytegleich', async () => {
  const s = await setup(), t = await s.texts(); s.w.repos.push(repo('beta', { description: 'Ein Werkzeug für das Archiv' }));
  assert.deepEqual((await s.run()).new, ['beta']);
  const d = JSON.parse(await s.read('content/projects/beta.json'));
  assert.equal(d.status, 'draft'); assert.equal(d.descriptionLang, 'de'); assert.equal(d.order, 20);
  assert.deepEqual(await s.texts(), t);
});
test('geändertes README meldet Textprüfung und ändert keine Texte', async () => {
  const s = await setup(), t = await s.texts(); s.w.readme = 'zwei';
  assert.deepEqual((await s.run()).review, ['alpha']);
  assert.deepEqual(await s.texts(), t);
});
test('neues Bild wird geladen, verschwundenes behält die lokale Kopie', async () => {
  const s = await setup(); s.w.blob = 'bbb'; s.w.image = 'BILD2'; await s.run();
  assert.equal(await s.read('assets/projects/alpha/docs--a.png'), 'BILD2');
  s.w.blob = null; const r = await s.run();
  assert.equal(r.warnings.length, 1);
  assert.equal(await s.read('assets/projects/alpha/docs--a.png'), 'BILD2');
});
test('verschwundenes Projekt wird ausgeblendet, Text bleibt, Rückkehr klappt', async () => {
  const s = await setup(), t = await s.texts(); const alpha = s.w.repos.pop(); s.w.repos.push(repo('beta'));
  assert.deepEqual((await s.run()).gone, ['alpha']);
  assert.equal(JSON.parse(await s.read('data/snapshot.json')).projects.alpha.public, false);
  assert.deepEqual(await s.texts(), t);
  assert.deepEqual((await s.run()).gone, []);
  s.w.repos.push(alpha); await s.run();
  assert.equal(JSON.parse(await s.read('data/snapshot.json')).projects.alpha.public, true);
});
test('private, archivierte, geforkte Repos und das Portfolio selbst bleiben draußen', async () => {
  const s = await setup();
  s.w.repos.push(repo('p', { private: true }), repo('a', { archived: true }), repo('f', { fork: true }), repo('cgdd-code.github.io'));
  await s.run();
  assert.deepEqual(await readdir(path.join(s.root, 'content/projects')), ['alpha.json']);
});
for (const fail of ['/users/', '/readme', '/releases/latest', '/git/trees/', '/git/blobs/']) test(`Fehler bei ${fail} schreibt nichts`, async () => {
  const s = await setup(), a = await s.read('data/snapshot.json'); s.w.readme = 'neu'; s.w.blob = 'ccc'; s.w.repos.push(repo('beta')); s.w.fail = fail;
  await assert.rejects(s.run());
  assert.equal(await s.read('data/snapshot.json'), a);
  assert.deepEqual(await readdir(path.join(s.root, 'content/projects')), ['alpha.json']);
});
test('leere Repo-Liste gilt als Fehler', async () => { const s = await setup(); s.w.repos = []; await assert.rejects(s.run()); });

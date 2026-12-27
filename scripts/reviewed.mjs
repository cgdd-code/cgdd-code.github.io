// Merkt sich, dass die Texte eines Projekts zum aktuellen README und zur Projektseite passen.
// Aufruf: npm run reviewed -- tv2m4b-pub   oder   npm run reviewed -- --all
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const read = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
const root = new URL('../', import.meta.url).pathname;
const { projects } = read(root + 'data/snapshot.json', { projects: {} });
const seen = read(root + 'data/reviewed.json', {});
const args = process.argv.slice(2);
const names = args.includes('--all') ? Object.keys(projects) : args;
if (!names.length) { console.error('Projektnamen angeben oder --all'); process.exit(1); }
for (const n of names) {
  if (!projects[n]) { console.error(`Unbekannt: ${n}`); process.exit(1); }
  seen[n] = { readmeHash: projects[n].readmeHash, pageHash: projects[n].pageHash };
}
writeFileSync(root + 'data/reviewed.json', JSON.stringify(seen, null, 2) + '\n');
console.log('Als geprüft vermerkt:', names.join(', '));

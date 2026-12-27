# cgdd-code.github.io

Portfolio-Seite für die öffentlichen Projekte von [cgdd-code](https://github.com/cgdd-code), auf Deutsch unter `/` und auf Englisch unter `/en/`. Statisches HTML und CSS ohne JavaScript. Schrift und Bilder liegen alle hier im Projekt.

## Lokal ansehen

Node.js 22 oder neuer.

```sh
npm ci
npx playwright install   # nur für Tests und Vorschaubilder
npm run build
npm run preview          # http://127.0.0.1:4173/
npm test
```

## Was wo steht

| Pfad | Inhalt | Wer schreibt |
|---|---|---|
| `content/foreword.de.md`, `content/foreword.en.md` | persönliches Vorwort | nur Menschen |
| `content/site.json` | Überschriften, allgemeine Texte, Nachweise für Google und Bing | nur Menschen |
| `content/projects/<repo>.json` | Texte, Bildauswahl, Farbe, Reihenfolge | Menschen, `update` legt nur neue Entwürfe an |
| `data/snapshot.json`, `assets/projects/` | Versionen, Lizenzen, Prüfsummen, Bilder | `npm run update` |
| `data/reviewed.json` | Stand, zu dem die Texte zuletzt geprüft wurden | `npm run reviewed` |
| `src/` | Gestaltung, Schrift, Vorschaubilder für geteilte Links | Menschen, Vorschaubilder über `npm run og` |

## Änderungen aus den Projekten übernehmen

Jeden Montag vergleicht `.github/workflows/update.yml` die Seite mit den öffentlichen Repositories. Hat sich etwas geändert, entsteht ein Pull Request mit einer Liste. Online geht das erst nach dem Merge. Von Hand geht es auch: `npm run update`.

**Neues Projekt:** Es bekommt eine Datei in `content/projects/` mit `"status": "draft"` und erscheint bis zum eigenen Text mit seiner GitHub-Beschreibung. Zum Ausarbeiten eine fertige Datei als Muster nehmen, Texte und Bildpfade eintragen, `status` auf `ready` setzen, dann noch einmal `npm run update` für die Bilder.

**„Texte prüfen“ im Bericht:** README oder Projektseite haben sich geändert. Texte ansehen, wenn nötig anpassen und mit `npm run reviewed -- <repo>` bestätigen.

**Projekt nicht mehr öffentlich:** Es verschwindet von der Seite, seine Texte bleiben liegen.

GitHub kann geplante Workflows in öffentlichen Repositories nach 60 Tagen ohne Aktivität abschalten. Dann unter *Actions → Projekte abgleichen* wieder einschalten.

## Design-Skill

Die Gestaltung entstand mit [taste-skill](https://github.com/Leonxlnx/taste-skill) (MIT). `scripts/install-skill.sh` lädt ihn in fester Version nach `.claude/skills/`, nur für dieses Projekt. Der Ordner ist nicht Teil des Repositories.

## Rechte

Der Code steht unter der [MIT-Lizenz](LICENSE). Ausgenommen sind das Vorwort und die übrigen Texte unter `content/` sowie die Bilder unter `assets/` und `src/og-*.png`.

Die Schrift Figtree steht unter der [SIL Open Font License](src/fonts/OFL.txt). Die Bildschirmfotos stammen aus den jeweiligen Projekten und zeigen erfundene Daten. Im großen Bild von WikiNachEpub sind Fotos von Wikimedia Commons zu sehen, dazu gehören die [Bildnachweise](https://cgdd-code.github.io/WikiNachEpub/credits.html).

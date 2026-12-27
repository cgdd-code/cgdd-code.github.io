# AGENTS.md

Hinweise für Agenten, die an diesem Projekt weiterarbeiten. Bedienung und Dateiübersicht stehen in [README.md](README.md).

## Worum es geht

Statische Portfolio-Seite für die öffentlichen Projekte von `cgdd-code`, Ziel ist https://cgdd-code.github.io/. Deutsch liegt auf `/`, Englisch auf `/en/`. Das Repository muss `cgdd-code/cgdd-code.github.io` heißen und öffentlich sein.

## Regeln, die immer gelten

1. **Vorwort nicht umschreiben.** `content/foreword.de.md` und `content/foreword.en.md` sind persönliche Texte des Inhabers. Nur auf ausdrücklichen Auftrag ändern, Änderungen in beiden Sprachen nachziehen.
2. **Bestätigungs-Tags erhalten.** `verification` in `content/site.json` enthält die Tags für Google und Bing. Sie stehen auf beiden Sprachseiten, Build und Tests prüfen das.
3. **Nichts erfinden.** Jede Aussage muss in README oder Projektseite des jeweiligen Repositories belegt sein. Ich-Aussagen gibt es nur im Vorwort.
4. **Einschränkungen stehen lassen.** Kein Medizinprodukt, nur mit einem Gerät getestet, Verschlüsselung nicht unabhängig geprüft: Solche Hinweise bleiben sichtbar.
5. **Nichts von fremden Servern laden.** Keine CDNs, fremden Schriften oder Tracker. Die Seite kommt ohne JavaScript aus, das soll so bleiben.
6. **Beide Sprachen pflegen.** Deutsch und Englisch sind eigenständig formuliert, keine wörtliche Übersetzung. Im Deutschen „du“.
7. **Anonym bleiben.** Kein Klarname, keine private Mail, keine lokalen Pfade. Commits nur mit der GitHub-Noreply-Adresse des Kontos. Ein Impressum ist bewusst nicht vorhanden.
8. **Bildrechte.** Bilder kommen nur aus den Projekt-Repositories. Enthalten sie Fotos von Wikimedia Commons, braucht der Eintrag ein Feld `credit`.
9. **Veröffentlichen nur nach Freigabe.** Ein Push auf `main` geht sofort online.

## Ablauf

```sh
npm ci && npx playwright install
npm run update          # GitHub abfragen, Bericht lesen
npm run build           # erzeugt dist/
npm test                # 12 Tests für den Abgleich, danach die Seite in drei Browsern
npm run preview         # http://127.0.0.1:4173/
```

- `scripts/update.mjs` liest erst alles und schreibt dann. Bei API-Fehlern ändert es nichts. Unter `content/` legt es nur Dateien für neue Projekte an.
- `scripts/build.mjs` ist der ganze Generator, inklusive Oberflächentexten (`UI`), Metadaten und JSON-LD.
- `npm run build:release` bricht ohne Vorwort ab. Diesen Befehl nutzen die Workflows.
- `npm run og` erneuert die Vorschaubilder für geteilte Links. Nötig, wenn sich Überschrift, Bilder oder Farben im Kopfbereich ändern, danach neu bauen.

## Projekttexte

Felder in `content/projects/<repo>.json`: `status` (`ready` oder `draft`), `order`, `color` (heller Ton, Kontrast wird getestet), `layout` (`split`, `flip`, `wide`), `images` (Pfade im Quell-Repository, je Sprache, das erste erscheint oben in der Bilderreihe), `license` (nur wenn GitHub sie nicht erkennt), dazu je Sprache `tagline`, `claim`, `body`, `limits`, `needs` und wahlweise `try`.

Benachbarte Projekte sollten nicht dasselbe Layout haben. Der Ton ist locker, konkret und ein bisschen trocken. `docs/textpruefung.md` listet 20 Muster, die in den Texten nicht vorkommen sollen. Nach einer Textprüfung `npm run reviewed -- <repo>` ausführen.

## Gestaltung

Entwurf „Kontaktbogen“: weißer Grund, eine Farbfläche je Projekt, Schrift Figtree. Entstanden mit `taste-skill`, das `scripts/install-skill.sh` nur lokal nach `.claude/skills/` lädt. `.claude/` und `.taste-skill/` werden nicht eingecheckt.

## Automatik

`deploy.yml` baut, testet und veröffentlicht bei Push auf `main`. `update.yml` gleicht montags ab und öffnet einen Pull Request vom Branch `projekte-abgleichen`. Dafür muss in den Repository-Einstellungen erlaubt sein, dass Actions Pull Requests anlegen.

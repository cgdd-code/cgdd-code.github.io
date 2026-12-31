# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Regeln, Ablauf und Projektfelder stehen in AGENTS.md und gelten vollständig:

@AGENTS.md

Hier steht nur, was dort fehlt. Neue Regeln gehören nach AGENTS.md, nicht hierher.

## Einzelne Tests

```sh
node --test tests/update.test.mjs                                    # Abgleich, ohne Netz und Browser
node --test --test-name-pattern='Kontrast' tests/site.test.mjs       # einzelner Test nach Name
```

`tests/site.test.mjs` prüft das fertige `dist/`, baut aber nicht selbst. Nach jeder Änderung an `content/`, `src/`, `data/` oder `scripts/build.mjs` erst `npm run build`, sonst testest du den alten Stand. Alle Tests dieser Datei starten Chromium, Firefox und WebKit, auch ein einzelner. Einen Linter gibt es nicht.

## Wie die Teile zusammenhängen

```
GitHub-API ── update.mjs ──> data/snapshot.json + assets/projects/ ──┐
                                                                     ├─ build.mjs ──> dist/
Menschen ────────────────> content/ + src/ ──────────────────────────┘
```

- **Der Build geht nie ins Netz.** Version, Datum, Lizenz und Links kommen aus `data/snapshot.json`, die Texte aus `content/projects/<repo>.json`. Verbunden werden sie über den Dateinamen, der dem Repository-Namen entsprechen muss. Auf der Seite erscheint nur, was im Snapshot `public: true` hat.
- **Bilder brauchen zwei Schritte.** Ein neuer Pfad unter `images` wirkt erst, wenn `npm run update` die Datei nach `assets/projects/` geholt hat. Fehlt sie, warnt `build` nur, `build:release` bricht ab. `localImage()` in `update.mjs` legt den lokalen Dateinamen fest und wird auch vom Build benutzt.
- **Textprüfung läuft über Prüfsummen.** `update` vergleicht README und sichtbaren Text der Projektseite mit `data/reviewed.json`. `npm run reviewed` übernimmt die Prüfsummen aus dem Snapshot, also vorher `update` laufen lassen.
- **`update()` ist für Tests gebaut.** `root` und `fetchImpl` werden übergeben, die Tests arbeiten mit einem Temp-Ordner und nachgebauter API. Kommt eine neue Abfrage dazu, muss `fake()` in `tests/update.test.mjs` sie kennen und die Liste der Fehlerfälle sie enthalten. Ohne `GITHUB_TOKEN` gilt das niedrige Anfragelimit von GitHub.

## Doppelt gepflegte Werte

- Bestätigungs-Tags: `content/site.json` und `tests/site.test.mjs`.
- Textfarbe: `src/style.css` und als RGB-Wert im Kontrasttest (mindestens 7:1 auf jeder Projektfarbe).
- Die CSP steht als Meta-Tag in `build.mjs` und erlaubt nur eigene Bilder, Schriften und Styles. Neue Ressourcenarten werden sonst still blockiert.

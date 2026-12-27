#!/usr/bin/env bash
# Kopiert den Design-Skill (MIT, github.com/Leonxlnx/taste-skill) nur in dieses Projekt.
# Fester Commit: zum Aktualisieren COMMIT ändern und die Änderungen vorher ansehen.
set -euo pipefail
COMMIT="033b4aa63209158a6a8dd90c8a20bc2e782efbca"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL "https://codeload.github.com/Leonxlnx/taste-skill/tar.gz/$COMMIT" -o "$TMP/skill.tgz"
mkdir "$TMP/src"
tar -xzf "$TMP/skill.tgz" -C "$TMP/src" --strip-components 1
install_one() {
  local dest="$ROOT/.claude/skills/$2"
  mkdir -p "$ROOT/.claude/skills"
  rm -rf "$dest"
  cp -R "$TMP/src/skills/$1" "$dest"
  cp "$TMP/src/LICENSE" "$dest/LICENSE"
  echo "installiert: $dest"
}
install_one taste-skill design-taste-frontend
install_one taste-copywriting taste-copywriting

#!/usr/bin/env bash
# Genera dist/SHA256SUMS para los artefactos de la versión actual.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(node -p "require('$ROOT/package.json').version")"
DIST="$ROOT/dist"

FILES=(
  "MiVibraTV-Linux-${VERSION}-x86_64.AppImage"
  "MiVibraTV-Linux-${VERSION}-amd64.deb"
  "MiVibraTV-Linux-${VERSION}-x86_64.rpm"
  "MiVibraTV-Linux-${VERSION}-x64.pacman"
  "MiVibraTV-Linux-${VERSION}-x86_64.flatpak"
)

# Los archivos de código fuente son opcionales: se incluyen si existen.
EXTRA=(
  "MiVibraTV-Linux-${VERSION}-codigo-fuente.tar.gz"
  "MiVibraTV-Linux-${VERSION}-codigo-fuente.zip"
)
for f in "${EXTRA[@]}"; do
  [ -f "$DIST/$f" ] && FILES+=("$f")
done

missing=0
for f in "${FILES[@]}"; do
  if [ ! -f "$DIST/$f" ]; then
    echo "Falta: dist/$f" >&2
    missing=1
  fi
done
[ "$missing" -eq 0 ] || exit 1

cd "$DIST"
sha256sum "${FILES[@]}" | tee SHA256SUMS
echo
echo "Listo: dist/SHA256SUMS"

#!/usr/bin/env bash
# Construye la variante Flatpak con aislamiento reforzado.
#
# Requisitos:
#   flatpak, flatpak-builder
#   org.freedesktop.Sdk//25.08
#   org.electronjs.Electron2.BaseApp//25.08
#
# Uso:
#   bash flatpak/build-flatpak.sh
#   flatpak run co.mivibra.tv.linux
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FLATPAK_DIR="$ROOT/flatpak"
APP_DIR="$ROOT/dist/linux-unpacked"
STAGING="$FLATPAK_DIR/staging"
BUILD_DIR="$FLATPAK_DIR/build-dir"
REPO_DIR="$FLATPAK_DIR/repo"
VERSION="$(node -p "require('$ROOT/package.json').version")"
BUNDLE="$ROOT/dist/MiVibraTV-Linux-${VERSION}-x86_64.flatpak"

if ! command -v flatpak-builder >/dev/null 2>&1; then
  echo "Falta flatpak-builder. Instálalo con el gestor de paquetes de tu distribución." >&2
  exit 1
fi

if [ ! -x "$APP_DIR/mivibra-tv" ]; then
  echo "No existe $APP_DIR. Generando la app empaquetada con electron-builder..."
  (cd "$ROOT" && npx electron-builder --linux dir --x64 --publish never)
fi

echo "Preparando staging..."
rm -rf "$STAGING" "$BUILD_DIR"
mkdir -p "$STAGING"
cp -a "$APP_DIR" "$STAGING/app"
chmod 0755 "$STAGING/app/chrome-sandbox" 2>/dev/null || true

echo "Construyendo Flatpak (runtime 25.08)..."
flatpak-builder \
  --user --install --force-clean \
  --repo="$REPO_DIR" \
  "$BUILD_DIR" \
  "$FLATPAK_DIR/co.mivibra.tv.linux.yml"

echo "Generando bundle instalable..."
flatpak build-bundle "$REPO_DIR" "$BUNDLE" co.mivibra.tv.linux

echo
echo "Listo: $BUNDLE"
ls -lh "$BUNDLE"
echo
echo "Para probarlo:"
echo "  flatpak run co.mivibra.tv.linux"
echo "Para instalarlo en otro equipo:"
echo "  flatpak install --user $BUNDLE"

#!/bin/sh
# Lanzador de la variante Flatpak con aislamiento reforzado.
set -e

# Carpeta temporal dentro del sandbox. Flatpak ya aísla /tmp; si XDG_CACHE_HOME
# no está definido se usa /tmp como respaldo.
export TMPDIR="${XDG_CACHE_HOME:-/tmp}/mivibra-tmp"
mkdir -p "$TMPDIR"

# Rutas y límites de la variante Flatpak (también están en finish-args).
export MIVIBRA_FLATPAK=1
export MIVIBRA_FFMPEG=/app/bin/ffmpeg
export MIVIBRA_7Z=/app/bin/7zz

# zypak-wrapper viene de org.electronjs.Electron2.BaseApp: redirige el sandbox
# de Chromium al sandbox de Flatpak. No se usa --no-sandbox.
exec zypak-wrapper /app/mivibra-tv/mivibra-tv "$@"

#!/bin/bash
# MiVibra TV Linux — hook post-desinstalación (deb/rpm/pacman).
set -e

EXE='mivibra-tv'

rm -f "/etc/apparmor.d/$EXE" 2>/dev/null || true
if command -v apparmor_parser >/dev/null 2>&1; then
    apparmor_parser -R "/etc/apparmor.d/$EXE" 2>/dev/null || true
fi

if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove "$EXE" "/opt/MiVibra TV/$EXE" >/dev/null 2>&1 || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi

exit 0

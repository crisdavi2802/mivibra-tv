#!/bin/bash
# MiVibra TV Linux — hook post-instalación (deb/rpm/pacman).
# Mantiene el endurecimiento de electron-builder (chrome-sandbox condicional,
# perfil AppArmor, alternativas y bases de datos) y ajusta el Exec= del
# lanzador cuando la ruta de instalación contiene espacios ("MiVibra TV").
set -e

APP_DIR='/opt/MiVibra TV'
EXE='mivibra-tv'
DESKTOP="/usr/share/applications/$EXE.desktop"

if type update-alternatives >/dev/null 2>&1; then
    if [ -L "/usr/bin/$EXE" ] && [ -e "/usr/bin/$EXE" ] && [ "$(readlink "/usr/bin/$EXE")" != "/etc/alternatives/$EXE" ]; then
        rm -f "/usr/bin/$EXE"
    fi
    update-alternatives --install "/usr/bin/$EXE" "$EXE" "$APP_DIR/$EXE" 100 || ln -sf "$APP_DIR/$EXE" "/usr/bin/$EXE"
else
    ln -sf "$APP_DIR/$EXE" "/usr/bin/$EXE"
fi

# Con user namespaces disponibles, chrome-sandbox queda 0755 (menos privilegio).
# Sin ellos, Electron necesita el helper root:root 4755 para poder usar sandbox.
if ! { [ -L /proc/self/ns/user ] && unshare --user true; } 2>/dev/null; then
    chmod 4755 "$APP_DIR/chrome-sandbox" 2>/dev/null || true
else
    chmod 0755 "$APP_DIR/chrome-sandbox" 2>/dev/null || true
fi

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

if [ -f "$DESKTOP" ] && ! grep -q '^Exec="' "$DESKTOP"; then
    sed -i 's|^Exec=\(.*\) %U$|Exec="\1" %U|' "$DESKTOP" || true
fi

# Perfil AppArmor incluido por electron-builder (Ubuntu 24+). Se omite en
# versiones de AppArmor que no entienden abi/4.0 (p. ej. Ubuntu 22.04).
if command -v apparmor_status >/dev/null 2>&1 && apparmor_status --enabled >/dev/null 2>&1; then
    APPARMOR_PROFILE_SOURCE="$APP_DIR/resources/apparmor-profile"
    APPARMOR_PROFILE_TARGET="/etc/apparmor.d/$EXE"
    if [ -f "$APPARMOR_PROFILE_SOURCE" ] && apparmor_parser --skip-kernel-load --debug "$APPARMOR_PROFILE_SOURCE" >/dev/null 2>&1; then
        cp -f "$APPARMOR_PROFILE_SOURCE" "$APPARMOR_PROFILE_TARGET"
        if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && command -v apparmor_parser >/dev/null 2>&1; then
            apparmor_parser --replace --write-cache --skip-read-cache "$APPARMOR_PROFILE_TARGET" || true
        fi
    fi
fi

exit 0

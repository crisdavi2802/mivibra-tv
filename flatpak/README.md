# Variante Flatpak con aislamiento reforzado

Esta variante es independiente de los instaladores AppImage, deb, rpm y pacman.
Usa `org.electronjs.Electron2.BaseApp` + `zypak-wrapper` para que el sandbox de
Chromium siga funcionando dentro del sandbox de Flatpak.

## Aislamiento

El manifiesto **no** concede `--filesystem=home`. Solo permite:

- Red (`--share=network`): streaming, servidor local y mando del celular.
- Audio (`--socket=pulseaudio`), Wayland/X11, IPC y GPU (`--device=dri`).
- Lectura de las carpetas multimedia estándar: Descargas, Vídeos, Música e
  Imágenes (`xdg-*:ro`). El resto se elige con el portal de archivos.
- Portales del sistema para elegir archivos, abrir enlaces, notificaciones y
  secretos.

Dentro del sandbox no se pueden ejecutar VLC, mpv, RetroArch ni emuladores del
host. La app usa el reproductor interno, EmulatorJS y los binarios incluidos de
`ffmpeg` y `7zz`. Si necesitas reproductor externo o emuladores del sistema,
instala la versión `.deb`, `.rpm`, `.pacman` o AppImage.

## Compilar

Requisitos:

```bash
flatpak install --user flathub org.freedesktop.Sdk//25.08
flatpak install --user flathub org.electronjs.Electron2.BaseApp//25.08
```

Desde la raíz del proyecto:

```bash
npm run build:flatpak
# o
bash flatpak/build-flatpak.sh
```

El script:

1. Genera `dist/linux-unpacked` con `electron-builder` si no existe.
2. Copia la app a `flatpak/staging/app`.
3. Construye e instala la app en la instalación Flatpak del usuario.
4. Genera `dist/MiVibraTV-Linux-1.0.693-x86_64.flatpak`.

## Probar

```bash
flatpak run co.mivibra.tv.linux
```

Los datos de la app quedan en `~/.var/app/co.mivibra.tv.linux/config/MiVibra TV`,
separados de la versión no Flatpak. La sesión de la cuenta no se incluye en el
paquete: se inicia dentro de la app la primera vez.

## Publicar en Flathub

El manifiesto actual usa una fuente `type: dir` con la app ya empaquetada, útil
para construir y probar localmente. Para Flathub hay que:

- Sustituir `type: dir` por módulos reproducibles (git/archivo del código y
  `npm install`/`electron-builder` o el empaquetado que corresponda).
- Añadir capturas al metainfo y validar con `appstreamcli validate`.
- Confirmar el `app-id` y el dominio (`co.mivibra.tv.linux` es provisional).
- Revisar las licencias de los núcleos de EmulatorJS y de `ffmpeg-static`.
- Mantener el `--filesystem=home` fuera del manifiesto.

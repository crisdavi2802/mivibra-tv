# Cambios e integraciones

Resumen de lo cambiado e integrado en esta copia de trabajo de MiVibra TV Linux, basada en la versión oficial **1.0.610**.

## Base y alcance

- **Base oficial 610**: se sustituyó `resources/www` por la interfaz/recursos oficiales extraídos del instalador PC oficial `MiVibraTV-PC-610.exe` (866 archivos, 15 MB). `package.json` quedó en `1.0.610`.
- **Cambios 595 → 610**: solo cambian 6 archivos de la interfaz oficial (`account.js`, `app.css`, `catalog.js`, `core.js`, `libreria.js`, `ui.js`), el permiso de cámara del equipo en `main.js` (`videoCapture`/`audioCapture`) y la versión. El resto del código de escritorio, `resources/ejs`, `neogeo.json` e `intro.ogg` no cambió, así que se conserva lo que ya funcionaba.
- **Port puro**: no se integraron listas M3U, canales, addons, recursos ni overrides de terceros. La interfaz y recursos oficiales se mantienen intactos.
- **Licencia/atribución**: se mantiene GPL-3.0 y la atribución al proyecto original en `LICENSE` y `NOTICE`.
- **Sin cuenta conectada**: el build no incluye datos de sesión del usuario (`Local Storage`, `Cookies`, `IndexedDB`, `firebase:authUser`). La prueba con `--user-data-dir` vacío solo creó claves locales (`mv:introDay`, `mv:tienda`, `mv:prefs`) y arrancó sin sesión.
- **Configuración en el repositorio**: igual que el repo oficial, `resources/www/config.js` se versiona con placeholders (`firebase: null`). Los valores reales se inyectan al compilar y ya están dentro de los instaladores publicados. Así el código fuente no expone las claves de Firebase/Google ni el secreto OAuth, y GitHub no bloquea el push por *secret scanning*.

## Optimizaciones y adaptación Linux

Se conservaron/adaptaron las optimizaciones de bajo consumo y la integración Linux ya presentes en el port:

- Throttling dinámico de fondo, flags de Chromium y VAAPI condicional según GPU/entorno.
- Reproducción HLS/MPEG-TS/archivos locales con reproductor interno; reproductor externo opcional en builds normales (VLC/mpv/Celluloid/Haruna/SMPlayer/Totem).
- EmulatorJS incluido en `resources/ejs`; emuladores externos y RetroArch en builds normales.
- ffmpeg y 7-Zip detectados del sistema o empaquetados según variante.
- Servidor local de la app en `127.0.0.1:47800`; mando del celular en `8765`.

## Variante Flatpak con aislamiento reforzado

Se añadió una variante separada en `flatpak/`, independiente de AppImage/deb/rpm/pacman.

### Aislamiento aplicado

- Base: `org.electronjs.Electron2.BaseApp` + `zypak-wrapper`.
- Runtime/BaseApp: `org.freedesktop.Platform//25.08` y `org.electronjs.Electron2.BaseApp//25.08`.
- **Sin `--filesystem=home`**.
- Acceso de solo lectura a carpetas multimedia estándar: `xdg-download`, `xdg-videos`, `xdg-music`, `xdg-pictures`.
- Portales: escritorio, notificaciones y secretos (`GTK_USE_PORTAL=1`).
- Red/IPC/audio/Wayland/X11 fallback/GPU según manifiesto.
- Variables: `MIVIBRA_FLATPAK=1`, `MIVIBRA_FFMPEG=/app/bin/ffmpeg`, `MIVIBRA_7Z=/app/bin/7zz`.

### Limitaciones por diseño

- No se pueden lanzar VLC/mpv ni otros reproductores externos del host.
- No se pueden lanzar RetroArch ni emuladores del host desde el sandbox.
- Se usa reproductor interno, EmulatorJS y binarios incluidos (`ffmpeg-static`, `7zz` 26.06).

## Cambios de código integrados

- `main.js`
  - `IS_FLATPAK` por `MIVIBRA_FLATPAK`.
  - `setDesktopName` usa `co.mivibra.tv.linux.desktop` en Flatpak.
  - `flatpakApps()` vacío en Flatpak; bloqueos/mensajes para reproductor externo, `playExternal`, `pickEmulator`, `playRetroArch`.
  - `ffmpegPath()` prioriza `MIVIBRA_FFMPEG`, binario en `resources/bin` y luego sistema/ffmpeg-static.
  - `deviceInfo.external` usa `DATA` en Flatpak.
  - `BASE` pasa a `http://127.0.0.1:47800`.
- `lib/archives.js`
  - Selección de 7-Zip prioriza `MIVIBRA_7Z` y binario incluido en `resources/bin`; luego candidatos del sistema.
- `lib/server.js`
  - El servidor local escucha en `127.0.0.1` (no expuesto a la red).
- `flatpak/`
  - `co.mivibra.tv.linux.yml`: manifiesto endurecido.
  - `build-flatpak.sh`: staging, `flatpak-builder`, instalación de usuario y bundle.
  - `mivibra-tv.sh`: lanzador con `zypak-wrapper`.
  - `co.mivibra.tv.linux.desktop`, `co.mivibra.tv.linux.metainfo.xml`, icono, `README.md`.
- `package.json`: script `build:flatpak`.
- `.gitignore`: ignora `.flatpak-builder/`, `flatpak/staging`, `build-dir`, `repo`, etc.
- `README.md` y `NOTICE`: documentan Flatpak, variables y componentes incluidos.

## Artefactos

Todos los artefactos se regeneraron con el código final (loopback 127.0.0.1, `.desktop`
Flatpak y metadatos corregidos):

- `dist/MiVibraTV-Linux-1.0.610-x86_64.AppImage`
- `dist/MiVibraTV-Linux-1.0.610-amd64.deb`
- `dist/MiVibraTV-Linux-1.0.610-x86_64.rpm`
- `dist/MiVibraTV-Linux-1.0.610-x64.pacman`
- `dist/MiVibraTV-Linux-1.0.610-x86_64.flatpak` (218 MB)
- `dist/SHA256SUMS`
- `dist/LEEME.txt` y `dist/RELEASE-1.0.610.md`

SHA-256 del Flatpak final:

```text
257ac31d55f60d3f06b59664f2fff3ba87daef1c1e1e99429427e88051adc58a  MiVibraTV-Linux-1.0.610-x86_64.flatpak
```

Commit Flatpak final: `ad432ced9b0f3884ea2eb5cb7464f6722c0b1eb8d7cc1b4d33cfd720d5…`

## Verificación realizada (bundle final)

- Bundle final (commit `ad432ced…`) instalado con `flatpak install --user --reinstall` sin errores.
- Permisos finales: `xdg-download:ro`, `xdg-videos:ro`, `xdg-music:ro`, `xdg-pictures:ro`; sin `xdg-documents` y sin `home`.
- AppStream valida sin avisos (`developer` moderno) y el `.desktop` valida sin errores.
- Instaladores comprobados: versión 1.0.610, dependencias declaradas y recursos `ejs` incluidos.
- Arranque con datos limpios en `~/.var/app/co.mivibra.tv.linux/config/MiVibra TV`.
- Ventana visible: `WM_CLASS=co.mivibra.tv.linux`, título `MiVibra TV`.
- UI oficial 610 servida: `/index.html` y `/ui.js` responden 200.
- Servidor interno escuchando **solo** en `127.0.0.1:47800` (no expuesto a la red).
- Sin `firebase:authUser`; claves locales observadas: `mv:introDay`, `mv:tienda`, `mv:prefs`, `mv:deviceCode`.
- Dentro del sandbox solo se ven `Descargas`, `Imágenes`, `Música`, `Vídeos` (más `.local`/`.var` privados); no hay `Documentos` ni `Escritorio`.
- `ffmpeg` 7.0.2-static y `7zz` 26.06 ejecutan correctamente dentro del sandbox.

## Listo para subir

`dist/` contiene únicamente los archivos de publicación: los cinco paquetes, `SHA256SUMS`,
`LEEME.txt` y `RELEASE-1.0.610.md`. Los intermedios de compilación se eliminaron.

El repositorio incluye el árbol completo y `resources/ejs` (EmulatorJS y sus núcleos), por lo que la
rama `linux-1.0.610` compila sin descargas adicionales. La guía está en `COMPILAR.md`. También se
adjuntan al release los archivos `MiVibraTV-Linux-1.0.610-codigo-fuente.tar.gz` y `.zip`.

## Pendiente / recomendado

- Probar en la versión final la reproducción interna, EmulatorJS, el mando en `8765` y los mensajes al intentar reproductor/emulador externo (el código está implementado y bloqueado por `IS_FLATPAK`).
- Para Flathub: reemplazar `type: dir` por fuentes reproducibles, añadir capturas públicas con URL y revisar licencias de núcleos/ffmpeg-static. El manifiesto local ya valida AppStream y no pide `home`.

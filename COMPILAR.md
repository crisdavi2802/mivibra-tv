# Compilar MiVibra TV para Linux 1.0.693

Este árbol ya incluye todo lo necesario para compilar: código Electron, interfaz oficial 1.0.693
(`resources/www`), EmulatorJS y sus núcleos (`resources/ejs`), manifiesto Flatpak y scripts.

## Requisitos

- Linux x86_64.
- Node.js 20 o superior y npm 10 o superior.
- `ffmpeg` y `7z`/`7zz` para las funciones que los usan (los paquetes los declaran como dependencias).
- Opcional para Flatpak: `flatpak`, `flatpak-builder`, el SDK `org.freedesktop.Sdk//25.08` y
  `org.electronjs.Electron2.BaseApp//25.08`.

En Debian/Ubuntu:

```bash
sudo apt install nodejs npm ffmpeg p7zip-full
```

## Instalar dependencias

```bash
npm ci
```

Si `npm ci` falla por el lockfile, usa `npm install`.

## Ejecutar sin empaquetar

```bash
npm start
```

## Compilar instaladores

```bash
npm run dist
```

Genera en `dist/`:

- `MiVibraTV-Linux-1.0.693-x86_64.AppImage`
- `MiVibraTV-Linux-1.0.693-amd64.deb`
- `MiVibraTV-Linux-1.0.693-x86_64.rpm`
- `MiVibraTV-Linux-1.0.693-x64.pacman`

También puedes compilar un formato concreto:

```bash
npm run build:appimage
npm run build:deb
npm run build:rpm
npm run build:pacman
```

## Variante Flatpak

```bash
flatpak install --user flathub org.freedesktop.Sdk//25.08
flatpak install --user flathub org.electronjs.Electron2.BaseApp//25.08
npm run build:flatpak
flatpak run co.mivibra.tv.linux
```

El manifiesto está en `flatpak/co.mivibra.tv.linux.yml`. La variante Flatpak no tiene acceso a la
carpeta personal: solo Descargas, Vídeos, Música e Imágenes en lectura y los portales del sistema.

## Checksums

```bash
npm run release:checksums
```

Genera `dist/SHA256SUMS` para los cinco paquetes.

## Estructura del proyecto

| Ruta | Contenido |
| --- | --- |
| `main.js` | Proceso principal de Electron, ventanas, reproductor y bloqueos Flatpak |
| `preload.js`, `player-preload.js`, `game-preload.js` | Puentes seguros con la interfaz |
| `lib/` | Servidor local, red, almacenamiento, EPG, mandos, archivos y emuladores |
| `web/` | Reproductor y página de juegos |
| `resources/www/` | Interfaz y recursos oficiales 1.0.693 |
| `resources/ejs/` | EmulatorJS y núcleos incluidos |
| `flatpak/` | Manifiesto, lanzador, metadatos e icono |
| `build/` | Recursos de electron-builder y scripts de postinstalación |
| `scripts/` | Descarga de EmulatorJS y generación de checksums |

## Notas

- `resources/www/config.js` se versiona con placeholders, igual que el repositorio oficial, para no
  publicar credenciales. Los instaladores del release ya incluyen la configuración oficial.
- `node_modules/` y `dist/` no se versionan; se generan con `npm ci` y `npm run dist`.
- El servidor interno escucha solo en `127.0.0.1:47800`; el mando del celular usa el puerto `8765`.
- Licencia GPL-3.0. Consulta `LICENSE` y `NOTICE`.

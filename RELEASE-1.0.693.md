# MiVibra TV para Linux 1.0.693

Port **no oficial** para Linux de MiVibra TV, basado en el escritorio oficial **1.0.693** (GPL-3.0).
Sin listas, canales, addons ni contenido añadido: la interfaz y los recursos oficiales se mantienen
intactos.

Repositorio: [`crisdavi2802/mivibra-tv`](https://github.com/crisdavi2802/mivibra-tv), fork de
[`simank19/mivibra-tv`](https://github.com/simank19/mivibra-tv). El código del port vive en la rama
`linux-1.0.693`.

## Novedades de la 1.0.693

- Base actualizada al oficial **build-693** (`simank19/mivibra-tv`, commit `2aac31e`).
- Interfaz web oficial 693 actualizada (`account.js`, `app.css`, `catalog.js`, `data.js`, `intro.js`, `libreria.js`, `mbreader/index.html`, `ui.js`, `update.js`). No hubo cambios en `desktop/` respecto a 680.
- Se conservan las optimizaciones Linux que ya funcionaban: Electron/Chromium normal, throttling en reposo, VAAPI condicional, servidor local solo en `127.0.0.1:47800`, Flatpak endurecido (sin `home`), reproductor externo/emuladores fuera de Flatpak y EmulatorJS incluido.

## Archivos incluidos

| Archivo | Formato | Uso |
| --- | --- | --- |
| `MiVibraTV-Linux-1.0.693-x86_64.AppImage` | AppImage | Universal, sin instalar |
| `MiVibraTV-Linux-1.0.693-amd64.deb` | Debian/Ubuntu | `sudo apt install ./archivo.deb` |
| `MiVibraTV-Linux-1.0.693-x86_64.rpm` | Fedora/openSUSE | `sudo rpm -i archivo.rpm` |
| `MiVibraTV-Linux-1.0.693-x64.pacman` | Arch/Manjaro | `sudo pacman -U archivo.pacman` |
| `MiVibraTV-Linux-1.0.693-x86_64.flatpak` | Flatpak | Aislamiento reforzado |
| `MiVibraTV-Linux-1.0.693-codigo-fuente.tar.gz` | Código fuente | Árbol completo listo para compilar |
| `MiVibraTV-Linux-1.0.693-codigo-fuente.zip` | Código fuente | Igual, para Windows/zip |
| `SHA256SUMS` | Checksums | Verificación de descargas |

## Instalación

### AppImage

```bash
chmod +x MiVibraTV-Linux-1.0.693-x86_64.AppImage
./MiVibraTV-Linux-1.0.693-x86_64.AppImage
```

Si la distribución bloquea user namespaces, ejecuta con `--no-sandbox` o usa el paquete `.deb`.

### Debian/Ubuntu

```bash
sudo apt install ./MiVibraTV-Linux-1.0.693-amd64.deb
mivibra-tv
```

### Fedora/openSUSE

```bash
sudo rpm -i MiVibraTV-Linux-1.0.693-x86_64.rpm
mivibra-tv
```

### Arch/Manjaro

```bash
sudo pacman -U MiVibraTV-Linux-1.0.693-x64.pacman
mivibra-tv
```

### Flatpak

```bash
flatpak install --user MiVibraTV-Linux-1.0.693-x86_64.flatpak
flatpak run co.mivibra.tv.linux
```

La variante Flatpak no tiene acceso a la carpeta personal. Solo monta en lectura Descargas, Vídeos,
Música e Imágenes y usa los portales del sistema. No puede abrir VLC/mpv, RetroArch ni emuladores del
host: usa reproductor interno, EmulatorJS y los binarios incluidos de `ffmpeg` y `7zz`. Los datos quedan
en `~/.var/app/co.mivibra.tv.linux/config/MiVibra TV`.

## Requisitos

- Para `.deb`, `.rpm` y `.pacman`: `ffmpeg` y `7z`/`7zz` (el paquete los declara como dependencias).
- Reproductor externo opcional: VLC, mpv, Celluloid, Haruna, SMPlayer o Totem.
- Emuladores modernos y RetroArch son opcionales y solo para las versiones no Flatpak.

## Verificación

```bash
sha256sum -c SHA256SUMS
```

## Código fuente

El árbol completo, incluido `resources/ejs`, está en la rama `linux-1.0.693` y en los archivos
`codigo-fuente` de este release:

```bash
tar xzf MiVibraTV-Linux-1.0.693-codigo-fuente.tar.gz
cd MiVibraTV-Linux-1.0.693
npm ci
npm run dist
```

Guía completa en `COMPILAR.md`.

## Notas

- No incluye sesión ni cuenta: el build no contiene `Local Storage`, `Cookies`, `IndexedDB` ni
  `firebase:authUser`.
- La actualización automática de Windows está deshabilitada en Linux. Para actualizar, descarga el
  paquete nuevo y reinstala.
- El servidor interno de la app escucha solo en `127.0.0.1:47800`; el mando del celular usa el puerto
  `8765` en la red local.
- Widevine/DRM no está incluido.
- Las claves de Firebase/Google son las públicas de la interfaz oficial 1.0.693.

## Licencia y atribución

GPL-3.0, la misma del proyecto original. Consulta `LICENSE` y `NOTICE`. MiVibra TV es un proyecto de
**MiVibra Grupo Empresarial**; este port no oficial no está afiliado al autor original más allá del
permiso para reutilizar su código.

## Checksums SHA-256

```text
fe1aa204cf26f44351495c7537a8726862185e59946e8d896d167bcd1fded52e  MiVibraTV-Linux-1.0.693-x86_64.AppImage
7061ab9d3c2bf8516ef21da36c48db621a38829370544e34c86f20f9145555b2  MiVibraTV-Linux-1.0.693-amd64.deb
393f117d90c44a49fb1b67418f9ff0e5aa666e3063f26041342b6e4836188d6b  MiVibraTV-Linux-1.0.693-x86_64.rpm
807e0b78d27f631750f86de09c85bcbfb95c11fa40b22b416cf2ce4847855e8a  MiVibraTV-Linux-1.0.693-x64.pacman
598b773d18e42d0798eae846c25830ed8cdb4ca7d16490d4319c0c105ad22e7c  MiVibraTV-Linux-1.0.693-x86_64.flatpak
67e9f6135dad80ec5e596df407ecba301db22e6445505ae617145f8251463393  MiVibraTV-Linux-1.0.693-codigo-fuente.tar.gz
b1c6e447ab8dfdfcfc96b5c2b98fd82c6582a468856c73e0636b10b64854f8ae  MiVibraTV-Linux-1.0.693-codigo-fuente.zip
```

Los checksums de los archivos de código fuente también están en el `SHA256SUMS` del release. Verifica
todo con `sha256sum -c SHA256SUMS`.

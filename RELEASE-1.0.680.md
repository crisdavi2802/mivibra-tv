# MiVibra TV para Linux 1.0.680

Port **no oficial** para Linux de MiVibra TV, basado en el escritorio oficial **1.0.680** (GPL-3.0).
Sin listas, canales, addons ni contenido añadido: la interfaz y los recursos oficiales se mantienen
intactos.

Repositorio: [`crisdavi2802/mivibra-tv`](https://github.com/crisdavi2802/mivibra-tv), fork de
[`simank19/mivibra-tv`](https://github.com/simank19/mivibra-tv). El código del port vive en la rama
`linux-1.0.680`.

## Novedades de la 1.0.680

- Base actualizada al oficial **build-680** (`simank19/mivibra-tv`, commit `afde710`).
- Interfaz web oficial 680 actualizada (`app.css`, `catalog.js`, `core.js`, `libreria.js`, `movimiento.js`, `musica.js`, `stremio.js`, `tienda.js`, `ui.js`). No hubo cambios en `desktop/` respecto a 610.
- Se conservan las optimizaciones Linux que ya funcionaban: throttling en reposo, VAAPI condicional, servidor local solo en `127.0.0.1`, Flatpak endurecido, reproductor externo/emuladores fuera de Flatpak y EmulatorJS incluido.

## Archivos incluidos

| Archivo | Formato | Uso |
| --- | --- | --- |
| `MiVibraTV-Linux-1.0.680-x86_64.AppImage` | AppImage | Universal, sin instalar |
| `MiVibraTV-Linux-1.0.680-amd64.deb` | Debian/Ubuntu | `sudo apt install ./archivo.deb` |
| `MiVibraTV-Linux-1.0.680-x86_64.rpm` | Fedora/openSUSE | `sudo rpm -i archivo.rpm` |
| `MiVibraTV-Linux-1.0.680-x64.pacman` | Arch/Manjaro | `sudo pacman -U archivo.pacman` |
| `MiVibraTV-Linux-1.0.680-x86_64.flatpak` | Flatpak | Aislamiento reforzado |
| `MiVibraTV-Linux-1.0.680-codigo-fuente.tar.gz` | Código fuente | Árbol completo listo para compilar |
| `MiVibraTV-Linux-1.0.680-codigo-fuente.zip` | Código fuente | Igual, para Windows/zip |
| `SHA256SUMS` | Checksums | Verificación de descargas |

## Instalación

### AppImage

```bash
chmod +x MiVibraTV-Linux-1.0.680-x86_64.AppImage
./MiVibraTV-Linux-1.0.680-x86_64.AppImage
```

Si la distribución bloquea user namespaces, ejecuta con `--no-sandbox` o usa el paquete `.deb`.

### Debian/Ubuntu

```bash
sudo apt install ./MiVibraTV-Linux-1.0.680-amd64.deb
mivibra-tv
```

### Fedora/openSUSE

```bash
sudo rpm -i MiVibraTV-Linux-1.0.680-x86_64.rpm
mivibra-tv
```

### Arch/Manjaro

```bash
sudo pacman -U MiVibraTV-Linux-1.0.680-x64.pacman
mivibra-tv
```

### Flatpak

```bash
flatpak install --user MiVibraTV-Linux-1.0.680-x86_64.flatpak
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

El árbol completo, incluido `resources/ejs`, está en la rama `linux-1.0.680` y en los archivos
`codigo-fuente` de este release:

```bash
tar xzf MiVibraTV-Linux-1.0.680-codigo-fuente.tar.gz
cd MiVibraTV-Linux-1.0.680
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
- Las claves de Firebase/Google son las públicas de la interfaz oficial 1.0.680.

## Licencia y atribución

GPL-3.0, la misma del proyecto original. Consulta `LICENSE` y `NOTICE`. MiVibra TV es un proyecto de
**MiVibra Grupo Empresarial**; este port no oficial no está afiliado al autor original más allá del
permiso para reutilizar su código.

## Checksums SHA-256

```text
1e1581618ea862eee1b27928ce9826da5135a549cb0202099a35c25c59bd9fda  MiVibraTV-Linux-1.0.680-x86_64.AppImage
c7ffb929d01f3b2314bb3b2044b8b859ae1613874a5cce21541ea4d9eeb1dae9  MiVibraTV-Linux-1.0.680-amd64.deb
b9d373cb6b572d1a1b365a2993d8813f9a4a74eb77a8b5be97951c5ee380ca6f  MiVibraTV-Linux-1.0.680-x86_64.rpm
cbc1883ec88aaa435aab829feb13cefc64b7c70be81b9c14217731eab665beb2  MiVibraTV-Linux-1.0.680-x64.pacman
b9982e697565eeeb85423a07da3abdd161dfb457a0b7d67241db48eb72c8f8dc  MiVibraTV-Linux-1.0.680-x86_64.flatpak
e79f52e7186a763b702da02c891e365b5e2c6c27657c72f1dc14d28decf6125a  MiVibraTV-Linux-1.0.680-codigo-fuente.tar.gz
b97377b4b7facd86d32cd28d33ad5f101610d3349c61b80a6b479514e1d19c72  MiVibraTV-Linux-1.0.680-codigo-fuente.zip
```

Los checksums de los archivos de código fuente también están en el `SHA256SUMS` del release. Verifica
todo con `sha256sum -c SHA256SUMS`.

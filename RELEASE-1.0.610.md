# MiVibra TV para Linux 1.0.610

Port **no oficial** para Linux de MiVibra TV, basado en el escritorio oficial **1.0.610** (GPL-3.0).
Sin listas, canales, addons ni contenido añadido: la interfaz y los recursos oficiales se mantienen
intactos.

Repositorio: [`crisdavi2802/mivibra-tv`](https://github.com/crisdavi2802/mivibra-tv), fork de
[`simank19/mivibra-tv`](https://github.com/simank19/mivibra-tv). El código del port vive en la rama
`linux-1.0.610`.

## Novedades de la 1.0.610

- Interfaz oficial 610 actualizada (6 archivos: cuenta, estilos, catálogo, núcleo, biblioteca y UI).
- Permiso de cámara del equipo para los juegos de Movimiento, también dentro del iframe del juego.
- Versión 1.0.610. Se mantienen intactas las optimizaciones Linux y todo lo que ya funcionaba en la 595.

## Archivos incluidos

| Archivo | Formato | Uso |
| --- | --- | --- |
| `MiVibraTV-Linux-1.0.610-x86_64.AppImage` | AppImage | Universal, sin instalar |
| `MiVibraTV-Linux-1.0.610-amd64.deb` | Debian/Ubuntu | `sudo apt install ./archivo.deb` |
| `MiVibraTV-Linux-1.0.610-x86_64.rpm` | Fedora/openSUSE | `sudo rpm -i archivo.rpm` |
| `MiVibraTV-Linux-1.0.610-x64.pacman` | Arch/Manjaro | `sudo pacman -U archivo.pacman` |
| `MiVibraTV-Linux-1.0.610-x86_64.flatpak` | Flatpak | Aislamiento reforzado |
| `MiVibraTV-Linux-1.0.610-codigo-fuente.tar.gz` | Código fuente | Árbol completo listo para compilar |
| `MiVibraTV-Linux-1.0.610-codigo-fuente.zip` | Código fuente | Igual, para Windows/zip |
| `SHA256SUMS` | Checksums | Verificación de descargas |

## Instalación

### AppImage

```bash
chmod +x MiVibraTV-Linux-1.0.610-x86_64.AppImage
./MiVibraTV-Linux-1.0.610-x86_64.AppImage
```

Si la distribución bloquea user namespaces, ejecuta con `--no-sandbox` o usa el paquete `.deb`.

### Debian/Ubuntu

```bash
sudo apt install ./MiVibraTV-Linux-1.0.610-amd64.deb
mivibra-tv
```

### Fedora/openSUSE

```bash
sudo rpm -i MiVibraTV-Linux-1.0.610-x86_64.rpm
mivibra-tv
```

### Arch/Manjaro

```bash
sudo pacman -U MiVibraTV-Linux-1.0.610-x64.pacman
mivibra-tv
```

### Flatpak

```bash
flatpak install --user MiVibraTV-Linux-1.0.610-x86_64.flatpak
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

El árbol completo, incluido `resources/ejs`, está en la rama `linux-1.0.610` y en los archivos
`codigo-fuente` de este release:

```bash
tar xzf MiVibraTV-Linux-1.0.610-codigo-fuente.tar.gz
cd MiVibraTV-Linux-1.0.610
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
- Las claves de Firebase/Google son las públicas de la interfaz oficial 1.0.610.

## Licencia y atribución

GPL-3.0, la misma del proyecto original. Consulta `LICENSE` y `NOTICE`. MiVibra TV es un proyecto de
**MiVibra Grupo Empresarial**; este port no oficial no está afiliado al autor original más allá del
permiso para reutilizar su código.

## Checksums SHA-256

```text
7f8a7fc66e873ea047efa567e8694c01babf8a31d9cfa076ffd856d731964598  MiVibraTV-Linux-1.0.610-x86_64.AppImage
2c0e8b394345dc8c595a5e8cf28018386216e15909103edab5782679654c90c1  MiVibraTV-Linux-1.0.610-amd64.deb
9fc288ceff783251411177577df0140f8d5be64a6f7ed463b41384ffb8df78ac  MiVibraTV-Linux-1.0.610-x86_64.rpm
bb624eb65fe45ad43fafe44bc266a6c6e675b73483b98411f89ad79e1d1a0a52  MiVibraTV-Linux-1.0.610-x64.pacman
257ac31d55f60d3f06b59664f2fff3ba87daef1c1e1e99429427e88051adc58a  MiVibraTV-Linux-1.0.610-x86_64.flatpak
```

Los checksums de los archivos de código fuente también están en el `SHA256SUMS` del release. Verifica
todo con `sha256sum -c SHA256SUMS`.

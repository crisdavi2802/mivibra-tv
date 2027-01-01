# MiVibra TV para Linux 1.0.731

Port **no oficial** para Linux de MiVibra TV, basado en el escritorio oficial **1.0.731** (GPL-3.0).
Sin listas, canales, addons ni contenido añadido: la interfaz y los recursos oficiales se mantienen
intactos.

Repositorio: [`crisdavi2802/mivibra-tv`](https://github.com/crisdavi2802/mivibra-tv), fork de
[`simank19/mivibra-tv`](https://github.com/simank19/mivibra-tv). El código del port vive en la rama
`linux-1.0.731`.

## Aviso

El desarrollador oficial de MiVibra TV publica versiones nuevas con mucha frecuencia. Este port para Linux lo mantengo en mi tiempo libre, así que puede que no salga una versión Linux por cada versión oficial; aun así, intento mantenerlo actualizado lo antes posible.

## Novedades de la 1.0.731

- Base actualizada al oficial **build-731** (`simank19/mivibra-tv`, commit `4611e56`).
- Interfaz web oficial 731 actualizada (incluye música YouTube, mejoras de lector/estante 3D, minijuegos/movimiento, fuentes y recursos nuevos). No hubo cambios en `desktop/` respecto a 693.
- **Actualización automática en Linux**: la app busca versiones nuevas en este repositorio (`crisdavi2802/mivibra-tv`) y descarga el paquete correcto. En AppImage se descarga y relanza la versión nueva; en Flatpak intenta `flatpak install --user`; en deb/rpm/pacman descarga el paquete a Descargas para instalarlo.
- Se conservan las optimizaciones Linux que ya funcionaban: Electron/Chromium normal, throttling en reposo, VAAPI condicional, servidor local solo en `127.0.0.1:47800`, Flatpak endurecido (sin `home`), reproductor externo/emuladores fuera de Flatpak y EmulatorJS incluido.

## Archivos incluidos

| Archivo | Formato | Uso |
| --- | --- | --- |
| `MiVibraTV-Linux-1.0.731-x86_64.AppImage` | AppImage | Universal, sin instalar |
| `MiVibraTV-Linux-1.0.731-amd64.deb` | Debian/Ubuntu | `sudo apt install ./archivo.deb` |
| `MiVibraTV-Linux-1.0.731-x86_64.rpm` | Fedora/openSUSE | `sudo rpm -i archivo.rpm` |
| `MiVibraTV-Linux-1.0.731-x64.pacman` | Arch/Manjaro | `sudo pacman -U archivo.pacman` |
| `MiVibraTV-Linux-1.0.731-x86_64.flatpak` | Flatpak | Aislamiento reforzado |
| `MiVibraTV-Linux-1.0.731-codigo-fuente.tar.gz` | Código fuente | Árbol completo listo para compilar |
| `MiVibraTV-Linux-1.0.731-codigo-fuente.zip` | Código fuente | Igual, para Windows/zip |
| `SHA256SUMS` | Checksums | Verificación de descargas |

## Instalación

### AppImage

```bash
chmod +x MiVibraTV-Linux-1.0.731-x86_64.AppImage
./MiVibraTV-Linux-1.0.731-x86_64.AppImage
```

Si la distribución bloquea user namespaces, ejecuta con `--no-sandbox` o usa el paquete `.deb`.

### Debian/Ubuntu

```bash
sudo apt install ./MiVibraTV-Linux-1.0.731-amd64.deb
mivibra-tv
```

### Fedora/openSUSE

```bash
sudo rpm -i MiVibraTV-Linux-1.0.731-x86_64.rpm
mivibra-tv
```

### Arch/Manjaro

```bash
sudo pacman -U MiVibraTV-Linux-1.0.731-x64.pacman
mivibra-tv
```

### Flatpak

```bash
flatpak install --user MiVibraTV-Linux-1.0.731-x86_64.flatpak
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

El árbol completo, incluido `resources/ejs`, está en la rama `linux-1.0.731` y en los archivos
`codigo-fuente` de este release:

```bash
tar xzf MiVibraTV-Linux-1.0.731-codigo-fuente.tar.gz
cd MiVibraTV-Linux-1.0.731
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
- Las claves de Firebase/Google son las públicas de la interfaz oficial 1.0.731.

## Licencia y atribución

GPL-3.0, la misma del proyecto original. Consulta `LICENSE` y `NOTICE`. MiVibra TV es un proyecto de
**MiVibra Grupo Empresarial**; este port no oficial no está afiliado al autor original más allá del
permiso para reutilizar su código.

## Checksums SHA-256

```text
6716275a352cbf2573ce33dba9568c8486a4a50f5a519690f696e192026e6d41  MiVibraTV-Linux-1.0.731-x86_64.AppImage
62aca069ba61da2299c74e3f6e0929d67835ba64b73749f4fd195843a7a908a5  MiVibraTV-Linux-1.0.731-amd64.deb
9fac1d8ae788c9eac4695b16a3e5c5ccb65f8a5ca3934a11b3ceecd5b34eab7f  MiVibraTV-Linux-1.0.731-x86_64.rpm
269d92431df3aabc5aa3d5749d79aa891e300e92117eddb42898c6405b8d68f8  MiVibraTV-Linux-1.0.731-x64.pacman
fea98c7d8972d6022a45229266e6b8bdd156b72b523ef32c64b4cbd390780c98  MiVibraTV-Linux-1.0.731-x86_64.flatpak
086ceb5540c8ae29604c4948ed5f449340629c541f2ba9575e72a750311c1fbd  MiVibraTV-Linux-1.0.731-codigo-fuente.tar.gz
8b68b7b2f5ce3137f672909d905f69530bbd6a7e678aacc67a636b1f6de8b4d1  MiVibraTV-Linux-1.0.731-codigo-fuente.zip
```

Los checksums de los archivos de código fuente también están en el `SHA256SUMS` del release. Verifica
todo con `sha256sum -c SHA256SUMS`.

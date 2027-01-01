# MiVibra TV para Linux (port puro)

Port **no oficial** para Linux de [MiVibra TV](https://github.com/simank19/mivibra-tv), hecho a partir del
código oficial de escritorio y de la interfaz/recursos oficiales de la versión **1.0.731**.

No se añaden listas M3U, recursos, canales, addons ni contenido de terceros: la interfaz y los recursos
originales se mantienen intactos. Solo se adaptan las rutas y los programas del sistema a Linux, y se
incorporan optimizaciones técnicas de bajo consumo (patrones de Xuper Desktop y Cactus TV Linux).

## Aviso sobre actualizaciones

El desarrollador oficial de MiVibra TV publica versiones nuevas con mucha frecuencia. Este port para Linux lo mantengo en mi tiempo libre, así que puede que no salga una versión Linux por cada versión oficial; aun así, intento mantenerlo actualizado lo antes posible. La app también puede buscar la última versión publicada en este repositorio desde Ajustes.

## Descargas

Los instaladores están en la release [`linux-1.0.731`](https://github.com/crisdavi2802/mivibra-tv/releases/tag/linux-1.0.731):

- `MiVibraTV-Linux-1.0.731-x86_64.AppImage` (universal)
- `MiVibraTV-Linux-1.0.731-amd64.deb` (Debian/Ubuntu)
- `MiVibraTV-Linux-1.0.731-x86_64.rpm` (Fedora/openSUSE)
- `MiVibraTV-Linux-1.0.731-x64.pacman` (Arch/Manjaro)
- `MiVibraTV-Linux-1.0.731-x86_64.flatpak` (aislamiento reforzado)
- `SHA256SUMS`, `LEEME.txt` y `RELEASE-1.0.731.md`
- `MiVibraTV-Linux-1.0.731-codigo-fuente.tar.gz` y `.zip` (código completo listo para compilar)

Este repositorio es un fork de [`simank19/mivibra-tv`](https://github.com/simank19/mivibra-tv). La rama
`main` conserva el proyecto oficial y esta rama, `linux-1.0.731`, contiene el port para Linux. Los
cambios y verificaciones están documentados en [`CAMBIOS-INTEGRADOS/README.md`](CAMBIOS-INTEGRADOS/README.md).

El árbol ya incluye `resources/ejs` (EmulatorJS y sus núcleos), así que se puede compilar sin descargas
adicionales. Instrucciones completas en [`COMPILAR.md`](COMPILAR.md).

## Qué incluye

- La misma interfaz de MiVibra TV (versión 1.0.731) servida desde `resources/www`.
- Reproducción HLS (`hls.js`), MPEG-TS en vivo (`mpegts.js`) y archivos MP4/MKV/WebM/AVI con el
  reproductor nativo de Chromium.
- Reproductor externo opcional: VLC, mpv, Celluloid, Haruna, SMPlayer… con paso de `User-Agent` y `Referer`.
- Juegos con **EmulatorJS** y sus núcleos incluidos en el paquete (`resources/ejs`).
- Consolas modernas abriendo el juego en el emulador instalado en el sistema: PCSX2, RPCS3, shadPS4,
  Dolphin, Cemu, xemu, Vita3K, Azahar/Lime3DS/Citra, o su versión Flatpak.
- RetroArch nativo, Flatpak o Snap para Dreamcast, GameCube y otros núcleos.
- El celular como mando (servidor local en el puerto `8765`).
- Arreglo de audio AC3/E-AC3/DTS/MP2 con `ffmpeg` (copia el vídeo, convierte solo el audio a AAC).

## Requisitos del sistema

Obligatorios para las funciones que los usan:

- `7z` / `7zz` / `7za` (paquete `p7zip-full` en Debian/Ubuntu, `p7zip` en Fedora/Arch) para comprimidos.
- `ffmpeg` para el arreglo de audio de formatos que Chromium no decodifica.
- Un emulador del sistema solo si vas a jugar consolas modernas.
- RetroArch solo si quieres Dreamcast/GameCube mediante sus núcleos.

Opcionales: `vlc`, `mpv`, `celluloid`, `haruna`, `smplayer` o `totem` para el reproductor externo.

En Debian/Ubuntu:

```bash
sudo apt install ffmpeg p7zip-full
# opcional
sudo apt install vlc
```

## Desarrollo

```bash
npm ci           # instala dependencias
npm start        # inicia con Electron
```

`resources/ejs` ya está incluido en el repositorio; `npm run ejs` solo hace falta si quieres volver a
descargar EmulatorJS. La guía de compilación completa está en [`COMPILAR.md`](COMPILAR.md).

`resources/www/config.js` se versiona con placeholders, igual que el repositorio oficial, para no publicar
credenciales. Los instaladores del release ya incluyen la configuración oficial extraída de la interfaz
1.0.731; si compilas desde el código y quieres habilitar el inicio de sesión, rellena ese archivo con la
configuración del build oficial.

## Compilar instaladores

```bash
npm run dist          # AppImage + deb + rpm + pacman en dist/
npm run build:deb     # solo .deb
npm run build:rpm     # solo .rpm
npm run build:pacman  # solo .pacman
npm run build:appimage
```

Los paquetes incluyen la interfaz oficial (`www`), `neogeo.json`, `intro.ogg` y EmulatorJS (`ejs`) como
recursos externos al `asar`, igual que el escritorio oficial.

### Variante Flatpak con aislamiento reforzado

También se incluye una variante Flatpak separada de los instaladores anteriores. Usa
`org.electronjs.Electron2.BaseApp` y `zypak-wrapper`, no concede acceso a la carpeta personal y solo
monta en lectura las carpetas multimedia estándar (Descargas, Vídeos, Música e Imágenes). El resto de
archivos se eligen mediante los portales del sistema.

```bash
flatpak install --user flathub org.freedesktop.Sdk//25.08
flatpak install --user flathub org.electronjs.Electron2.BaseApp//25.08
npm run build:flatpak          # construye e instala co.mivibra.tv.linux
flatpak run co.mivibra.tv.linux
```

Dentro del sandbox no se pueden abrir VLC/mpv, RetroArch ni emuladores del host. La app usa el
reproductor interno, EmulatorJS y `ffmpeg`/`7zz` incluidos en el paquete. Para reproductor externo o
emuladores del sistema usa la versión `.deb`, `.rpm`, `.pacman` o AppImage. Los datos de la variante
Flatpak quedan en `~/.var/app/co.mivibra.tv.linux/config/MiVibra TV`. Más detalles en
[`flatpak/README.md`](flatpak/README.md).

## Optimizaciones de bajo consumo

Aplicadas sin cambiar la interfaz ni el contenido:

- **Throttling dinámico**: la ventana principal y el reproductor usan `backgroundThrottling: true` y solo
  lo desactivan mientras hay audio/vídeo reproduciéndose (`media-started-playing` / `media-paused`).
  Minimizados o en reposo, Chromium casi no consume CPU; el juego también se estrangula si se oculta.
- **Flags de Chromium en Linux**: `--disable-dev-shm-usage` y `--disable-features=Translate`.
- **VAAPI condicional**: si existe `/dev/dri/renderD128`, se habilitan `VaapiVideoDecoder` y
  `PlatformHEVCDecoderSupport` para decodificar H.264 (y HEVC cuando la GPU lo soporta) con la GPU y
  reducir CPU.
- **RAM dinámica**: cada 5 minutos, y solo en reposo (sin reproductor ni juego abiertos y con la ventana
  minimizada o sin foco), si el conjunto de procesos supera ~900 MB se vacía la caché HTTP de las sesiones.
  Nunca se limpia mientras se reproduce o se juega.
- **Carátulas**: la ventana oculta que extrae fotogramas se destruye tras 60 segundos sin uso.
- **Cierre de ventanas**: al cerrar el reproductor o el juego se liberan sus procesos y se reactiva el
  ahorro de energía.
- **Programas del sistema**: se usa el `ffmpeg` y el `7z` instalados en Linux en lugar de binarios Windows.
- **Sin telemetría ni actualizador en segundo plano**: la actualización automática de Windows está
  deshabilitada en Linux (la app avisa y se descarga la versión nueva manualmente).

### Variables de entorno

- `MIVIBRA_NO_SANDBOX=1`: desactiva el sandbox de Chromium solo si el equipo no soporta user namespaces.
  También puedes ejecutar el binario con `--no-sandbox` en el mismo caso. No se usa en Flatpak.
- `MIVIBRA_LOW_RAM=1`: reservado para forzar una limpieza más agresiva en equipos con poca memoria.
- `MIVIBRA_FLATPAK=1`: activa el modo Flatpak (sin reproductor externo, emuladores del sistema ni
  RetroArch; usa los binarios incluidos).
- `MIVIBRA_FFMPEG=/ruta/ffmpeg`: fuerza el binario de ffmpeg (Flatpak usa `/app/bin/ffmpeg`).
- `MIVIBRA_7Z=/ruta/7zz`: fuerza el binario de 7-Zip (Flatpak usa `/app/bin/7zz`).

## Notas sobre el reproductor

Chromium en Linux **no reproduce HLS de forma nativa**. Por eso el reproductor oficial usa `hls.js` y
`mpegts.js`, y recurre al elemento `<video>` nativo para MP4/MKV/WebM y para los formatos que Chromium sí
decodifica. El "reproductor nativo" de Xuper se traduce aquí en: usar el decodificador de Chromium cuando
puede y ofrecer VLC/mpv como salida externa cuando el formato no es compatible (por ejemplo, algunos HEVC
o audio DTS).

## Limitaciones conocidas

- **Actualizaciones automáticas**: no disponibles en Linux. Descarga el paquete nuevo y reinstala.
- **Emuladores exclusivos de Windows**: Xenia (Xbox 360) no tiene versión Linux estable; la app mostrará
  que no encontró el emulador. Para el resto se admiten binarios nativos y Flatpak.
- **Widevine/DRM**: no se incluye Widevine; los servicios que lo exigen pueden no reproducirse.
- **AppImage y sandbox**: si tu distribución bloquea user namespaces (por ejemplo, Ubuntu 24.04 con
  AppArmor), ejecuta el AppImage con `--no-sandbox` o usa el paquete `.deb`, que ajusta `chrome-sandbox`.
- **Firebase/Google**: se usan las claves públicas incluidas en la interfaz oficial 1.0.731.

## Licencia y atribución

Este port se distribuye bajo **GPL-3.0**, la misma licencia del proyecto original. Consulta `LICENSE` y
`NOTICE`. MiVibra TV es un proyecto de **MiVibra Grupo Empresarial**; este port no oficial no está
afiliado al autor original más allá del permiso para reutilizar su código.

// MiVibra TV para PC. Usa la misma interfaz de la app de Android y reemplaza las funciones
// nativas (red, archivos, reproductor, juegos, celular como mando, actualizaciones) por las del PC.
// Port no oficial para Linux hecho a partir del código oficial (GPL-3.0): solo se adaptaron las rutas
// y los programas del sistema; la interfaz y los recursos originales no se modifican.
'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, session, powerSaveBlocker, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

// Variante Flatpak con aislamiento reforzado: el sandbox no puede ejecutar
// programas del sistema (VLC, mpv, emuladores, RetroArch) ni leer el HOME.
// Se usan el reproductor interno, EmulatorJS y los binarios empaquetados.
const IS_FLATPAK = process.env.MIVIBRA_FLATPAK === '1';
function linuxPkg() {
  if (process.platform !== 'linux') return '';
  if (IS_FLATPAK) return 'flatpak';
  if (process.env.APPIMAGE) return 'appimage';
  try {
    const exe = process.execPath || '';
    const r = (cmd, args) => { try { const p = require('child_process').spawnSync(cmd, args, { encoding: 'utf8', timeout: 1500 }); return p.status === 0; } catch (e) { return false; } };
    if (r('dpkg', ['-S', exe])) return 'deb';
    if (r('rpm', ['-qf', exe])) return 'rpm';
    if (r('pacman', ['-Qo', exe])) return 'pacman';
  } catch (e) {}
  return 'appimage';
}
const LINUX_PKG = linuxPkg();

const net = require('./lib/net');
const mega = require('./lib/mega');
const fetcher = require('./lib/fetch');
const server = require('./lib/server');
const epg = require('./lib/epg');
const stalker = require('./lib/stalker');
const storage = require('./lib/storage');
const gdrive = require('./lib/drive');
const archives = require('./lib/archives');
const remoteLib = require('./lib/remote');
const pcgames = require('./lib/pcgames');

const APP_PORT = 47800;   // fijo: el almacenamiento (perfiles, listas) queda guardado por dirección
const VERSION = app.getVersion();                                   // 1.0.N
const VERSION_CODE = +(VERSION.split('.').pop()) || 0;              // N = número de la versión de Android
const REPO = 'simank19/mivibra-tv';

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('co.mivibra.tv');
if (process.platform === 'linux' && app.setDesktopName) { try { app.setDesktopName(IS_FLATPAK ? 'co.mivibra.tv.linux.desktop' : 'mivibra-tv.desktop'); } catch (e) {} }
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Bajo consumo (patrón de Xuper/Cactus): en Linux se evita la presión sobre /dev/shm,
// se desactiva la traducción automática y se usa VAAPI solo si hay una GPU/DRM real.
const CHROMIUM_FEATURES = ['SharedArrayBuffer'];
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('disable-dev-shm-usage');
  app.commandLine.appendSwitch('disable-features', 'Translate');
  try {
    if (fs.existsSync('/dev/dri/renderD128')) {
      CHROMIUM_FEATURES.push('VaapiVideoDecoder');
      // HEVC por hardware cuando el decodificador de la GPU lo soporta (si no, se ignora).
      CHROMIUM_FEATURES.push('PlatformHEVCDecoderSupport');
    }
  } catch (e) {}
  // El sandbox de Chromium queda activo por defecto. Solo se desactiva si el
  // entorno lo exige explícitamente (kernels sin user namespaces): MIVIBRA_NO_SANDBOX=1
  if (process.env.MIVIBRA_NO_SANDBOX === '1') app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('enable-features', CHROMIUM_FEATURES.join(','));

const DEV = !app.isPackaged;
// Linux: los recursos oficiales viven en ./resources (desarrollo) y en process.resourcesPath (paquete).
const RES = DEV ? path.join(__dirname, 'resources') : process.resourcesPath;
const DIRS = {
  www: path.join(RES, 'www'),
  pc: path.join(__dirname, 'web'),
  intro: path.join(RES, 'intro.ogg'),
  neogeoJson: path.join(RES, 'neogeo.json'),
  ejs: path.join(RES, 'ejs')
};
const DATA = app.getPath('userData');
const NET = path.join(DATA, 'cache', 'net');
fs.mkdirSync(NET, { recursive: true });
gdrive.init(DATA);
storage.init({ roms: path.join(DATA, 'roms'), system: path.join(DATA, 'system'), unzip: path.join(DATA, 'cache', 'unzip'), arcade: path.join(DATA, 'arcade'), neogeoJson: DIRS.neogeoJson });

let win = null, playerWin = null, gameWin = null, srv = null;
const BASE = 'http://127.0.0.1:' + APP_PORT;

// ---------------- Utilidades ----------------
function js(code, w = win) { if (w && !w.isDestroyed()) w.webContents.executeJavaScript(code).catch(() => {}); }
function reply(id, ok, data) { js('window.MV&&MV._cb(' + JSON.stringify(id) + ',' + JSON.stringify({ ok, data: data == null ? null : data }) + ')'); }
function progress(id, pct) { js('window.MV&&MV._progress(' + JSON.stringify(id) + ',' + pct + ')'); }
function netFile(key) { return path.join(NET, crypto.createHash('md5').update(key).digest('hex') + '.txt'); }
function served(f) { return BASE + '/net/' + path.basename(f); }
const SESSION = crypto.randomBytes(16).toString('hex');   // clave de esta sesión para servir archivos del equipo
function romUrl(p) { return BASE + '/rom/' + SESSION + '/' + Buffer.from(p, 'utf8').toString('base64url') + '/' + encodeURIComponent(path.basename(p)); }
/** Clave de vinculación del celular (6 números), guardada en este PC. */
function remoteKey() {
  const f = path.join(DATA, 'remote-key.txt');
  try { const k = fs.readFileSync(f, 'utf8').trim(); if (/^\d{6}$/.test(k)) return k; } catch (e) {}
  const k = String(crypto.randomInt(0, 1000000)).padStart(6, '0'); fs.writeFileSync(f, k); return k;
}
function parseHeaders(j) { try { const o = JSON.parse(j || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function errMsg(e) { return (e && e.message) || String(e || 'Error'); }

// ---------------- Programas del sistema (Linux) ----------------
/** Busca un ejecutable en el PATH o en una ruta absoluta. */
function whichBin(names) {
  for (const n of [].concat(names)) {
    if (!n) continue;
    if (n.indexOf(path.sep) >= 0) { try { if (fs.existsSync(n)) return n; } catch (e) {} continue; }
    try {
      const r = spawnSync('sh', ['-c', 'command -v "$1"', 'sh', n], { encoding: 'utf8', timeout: 3000 });
      const p = String(r.stdout || '').trim().split(/\r?\n/).pop();
      if (r.status === 0 && p && fs.existsSync(p)) return p;
    } catch (e) {}
  }
  return null;
}
/** Aplicaciones Flatpak instaladas (se consulta una vez). */
let flatpakCache = null;
function flatpakApps() {
  if (flatpakCache) return flatpakCache;
  flatpakCache = new Set();
  // Dentro del sandbox Flatpak no existe el comando flatpak del sistema y no
  // debe intentarse lanzar aplicaciones del host.
  if (IS_FLATPAK) return flatpakCache;
  try {
    const r = spawnSync('flatpak', ['list', '--app', '--columns=application'], { encoding: 'utf8', timeout: 5000 });
    if (r.status === 0) for (const l of String(r.stdout || '').split(/\r?\n/)) if (l.trim()) flatpakCache.add(l.trim());
  } catch (e) {}
  return flatpakCache;
}

// ---------------- Juegos: núcleos de EmulatorJS ----------------
const EJS = {
  fceumm: 'fceumm', snes9x: 'snes9x', gambatte: 'gambatte', mgba: 'mgba', mupen64plus_next_gles3: 'mupen64plus_next', mupen64plus_next: 'mupen64plus_next',
  melonds: 'melonds', genesis_plus_gx: 'genesis_plus_gx', pcsx_rearmed: 'pcsx_rearmed', stella: 'stella2014', prosystem: 'prosystem', handy: 'handy',
  mednafen_pce_fast: 'mednafen_pce', mednafen_ngp: 'mednafen_ngp', mednafen_wswan: 'mednafen_wswan', fbneo: 'fbneo', ppsspp: 'ppsspp', prboom: 'prboom',
  picodrive: 'picodrive', yabause: 'yabause', opera: 'opera', mednafen_vb: 'beetle_vb', a5200: 'a5200', virtualjaguar: 'virtualjaguar',
  gearcoleco: 'gearcoleco', vice_x64: 'vice_x64', puae: 'puae', cap32: 'cap32', fuse: 'fuse'
};
const BIOS_FOR = {
  pcsx_rearmed: ['scph5501.bin', 'scph5500.bin', 'scph5502.bin', 'scph1001.bin', 'scph7001.bin', 'scph101.bin'],
  handy: ['lynxboot.img'], fbneo: ['neogeo.zip'], mgba: ['gba_bios.bin'],
  yabause: ['saturn_bios.bin', 'sega_101.bin', 'mpr-17933.bin'], opera: ['panafz10.bin', 'panafz1.bin', 'panafz1j.bin', 'goldstar.bin'],
  a5200: ['5200.rom'], gearcoleco: ['colecovision.rom']
};
// Sega CD usa el mismo núcleo que Mega Drive pero con su BIOS
const BIOS_SYS = { segacd: ['bios_CD_U.bin', 'bios_CD_E.bin', 'bios_CD_J.bin'] };

// ---------------- Emuladores de consolas modernas ----------------
function emuMap() { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'emuladores.json'), 'utf8')) || {}; } catch (e) { return {}; } }
/** Emuladores nativos y Flatpak para cada consola (Linux). */
const LINUX_EMU = {
  ps2: { bins: ['pcsx2-qt', 'pcsx2'], flatpak: ['net.pcsx2.PCSX2'] },
  ps3: { bins: ['rpcs3'], flatpak: ['net.rpcs3.RPCS3'] },
  ps4: { bins: ['shadps4', 'shadPS4'], flatpak: ['net.shadps4.shadPS4'] },
  vita: { bins: ['Vita3K', 'vita3k'], flatpak: ['org.vita3k.Vita3K'] },
  xbox: { bins: ['xemu'], flatpak: ['app.xemu.xemu'] },
  x360: { bins: ['xenia', 'xenia_canary'] },
  wii: { bins: ['dolphin-emu', 'dolphin-emu-qt2'], flatpak: ['org.dolphin_emu.DolphinEmu'] },
  wiiu: { bins: ['Cemu', 'cemu'], flatpak: ['info.cemu.Cemu'] },
  '3ds': { bins: ['azahar', 'lime3ds', 'citra-qt', 'citra'], flatpak: ['org.azahar_emu.Azahar', 'io.github.lime3ds.Lime3DS', 'org.citra_emu.citra'] }
};
const LINUX_APP_DIRS = ['/usr/local/bin', '/usr/bin', '/opt', '/snap/bin', '/var/lib/flatpak/exports/bin'];
function linuxHomeDirs() {
  const h = os.homedir();
  return [path.join(h, 'Applications'), path.join(h, '.local', 'bin'), path.join(h, 'Downloads'), path.join(h, 'Escritorio'), path.join(h, 'Desktop'),
    path.join(h, 'Emuladores'), path.join(h, 'Emulators'), path.join(h, '.local', 'share', 'flatpak', 'exports', 'bin')];
}
/** Busca el ejecutable del emulador: el que eligió el usuario, el del sistema o Flatpak. */
function findEmulator(sys, pc) {
  const saved = emuMap()[sys];
  if (saved) {
    if (/^flatpak:/.test(saved)) { if (flatpakApps().has(saved.slice(8))) return saved; }
    else if (storage.exists(saved)) return saved;
  }
  if (process.platform === 'win32') {
    const names = (pc.exe || []).filter((n) => /^[\w .()-]+\.exe$/i.test(n));
    const dirs = (pc.dirs || []).map((d) => String(d).toLowerCase());
    if (!names.length) return null;
    const env = process.env, home = os.homedir();
    const bases = [env.ProgramFiles, env['ProgramFiles(x86)'], path.join(env.LOCALAPPDATA || '', 'Programs'), env.LOCALAPPDATA, env.APPDATA,
      home, path.join(home, 'Downloads'), path.join(home, 'Desktop'), path.join(home, 'Documents'), path.join(home, 'OneDrive', 'Desktop'),
      'C:\\', 'C:\\Emuladores', 'C:\\Emulators', 'D:\\', 'D:\\Emuladores', 'D:\\Emulators'].filter(Boolean);
    const tryDir = (d) => { for (const n of names) { const f = path.join(d, n); if (storage.exists(f)) return f; } return null; };
    for (const b of bases) {
      let ents = [];
      try { ents = fs.readdirSync(b, { withFileTypes: true }); } catch (e) { continue; }
      for (const e of ents) {
        if (!e.isDirectory()) continue;
        const low = e.name.toLowerCase();
        // "PCSX2", "pcsx2-v2.2.0-windows-x64", "Dolphin-x64"…
        if (!dirs.some((d) => low === d || low.startsWith(d + '-') || low.startsWith(d + ' ') || low.startsWith(d + '_') || low.startsWith(d + '.'))) continue;
        const hit = tryDir(path.join(b, e.name));
        if (hit) return hit;
        // Un nivel más (zip descomprimido dentro de su propia carpeta)
        try { for (const s2 of fs.readdirSync(path.join(b, e.name), { withFileTypes: true })) if (s2.isDirectory()) { const h2 = tryDir(path.join(b, e.name, s2.name)); if (h2) return h2; } } catch (er) {}
      }
    }
    return null;
  }
  // Linux: alias sin .exe de la configuración oficial + nombres propios de Linux.
  const map = LINUX_EMU[String(sys)] || {};
  const aliases = (pc.exe || []).map((n) => String(n).replace(/\.exe$/i, '')).filter(Boolean);
  const names = Array.from(new Set([].concat(map.bins || [], aliases)));
  const hit = whichBin(names);
  if (hit) return hit;
  for (const d of LINUX_APP_DIRS.concat(linuxHomeDirs())) {
    for (const n of names) {
      const f = path.join(d, n);
      try { if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; } catch (e) {}
    }
  }
  const apps = flatpakApps();
  for (const id of map.flatpak || []) if (apps.has(id)) return 'flatpak:' + id;
  return null;
}

// ---------------- RetroArch (Dreamcast, GameCube y quien lo prefiera) ----------------
/** Devuelve cómo lanzar RetroArch: { cmd, pre, dir, flatpak }. */
function findRetroArch() {
  if (process.platform === 'win32') {
    const env = process.env;
    const c = [
      'C:\\RetroArch-Win64\\retroarch.exe', 'C:\\RetroArch\\retroarch.exe',
      path.join(env.ProgramFiles || 'C:\\Program Files', 'RetroArch', 'retroarch.exe'),
      path.join(env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam', 'steamapps', 'common', 'RetroArch', 'retroarch.exe'),
      path.join(env.APPDATA || '', 'RetroArch', 'retroarch.exe'), path.join(env.LOCALAPPDATA || '', 'Programs', 'RetroArch', 'retroarch.exe')
    ];
    const exe = c.find((f) => f && storage.exists(f));
    return exe ? { cmd: exe, pre: [], dir: path.dirname(exe), flatpak: false } : null;
  }
  const bin = whichBin(['retroarch']);
  if (bin) return { cmd: bin, pre: [], dir: path.dirname(bin), flatpak: false };
  if (flatpakApps().has('org.libretro.RetroArch')) {
    return { cmd: 'flatpak', pre: ['run', '--filesystem=home', 'org.libretro.RetroArch'], dir: path.join(os.homedir(), '.var', 'app', 'org.libretro.RetroArch', 'config', 'retroarch'), flatpak: true };
  }
  if (fs.existsSync('/snap/bin/retroarch')) return { cmd: '/snap/bin/retroarch', pre: [], dir: path.join(os.homedir(), 'snap', 'retroarch', 'current', '.config', 'retroarch'), flatpak: false, snap: true };
  return null;
}
function retroArchExe() { const r = findRetroArch(); return r ? r.cmd : null; }
/** Carpetas de configuración de RetroArch (nativa, Flatpak, Snap o del sistema). */
function retroArchBaseDirs(info) {
  const home = os.homedir(), d = [];
  if (process.platform === 'win32') {
    if (info.dir) d.push(info.dir);
    return Array.from(new Set(d.filter(Boolean)));
  }
  if (info.flatpak) d.push(path.join(home, '.var', 'app', 'org.libretro.RetroArch', 'config', 'retroarch'));
  if (info.snap && info.dir) d.push(info.dir);
  d.push(path.join(home, '.config', 'retroarch'), '/etc/retroarch', '/usr/share/retroarch');
  return Array.from(new Set(d.filter(Boolean)));
}
function retroArchCoreDirs(info) {
  const d = retroArchBaseDirs(info).map((b) => path.join(b, 'cores'));
  d.push('/usr/lib/libretro', '/usr/lib/x86_64-linux-gnu/libretro', '/usr/lib/aarch64-linux-gnu/libretro', '/usr/lib/arm-linux-gnueabihf/libretro');
  return Array.from(new Set(d));
}
function retroArchSystemDir(info) {
  for (const b of retroArchBaseDirs(info)) { const s = path.join(b, 'system'); if (storage.exists(s)) return s; }
  return path.join(DATA, 'system');
}
function findRetroArchCore(info, core) {
  for (const d of retroArchCoreDirs(info)) { const f = path.join(d, core + '_libretro.so'); if (storage.exists(f)) return f; }
  return null;
}

// ---------------- Ventanas de juego y reproductor ----------------
function coverBounds() { const b = win && !win.isDestroyed() ? win.getBounds() : screen.getPrimaryDisplay().workArea; return b; }
let blocker = null;
function keepAwake(on) {
  if (on && blocker == null) blocker = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && blocker != null) { try { powerSaveBlocker.stop(blocker); } catch (e) {} blocker = null; }
}

function openGame(cfg) {
  if (gameWin && !gameWin.isDestroyed()) gameWin.close();
  gameWin = new BrowserWindow(Object.assign(coverBounds(), {
    backgroundColor: '#0D0C0B', autoHideMenuBar: true, show: false, icon: iconPath(), title: cfg.title || 'Juego',
    fullscreen: win && win.isFullScreen(),
    // Si se minimiza/oculta, Chromium baja los timers y el emulador deja de consumir CPU.
    webPreferences: { preload: path.join(__dirname, 'game-preload.js'), contextIsolation: false, sandbox: false, spellcheck: false, backgroundThrottling: true }
  }));
  if (win && win.isMaximized()) gameWin.maximize();
  gameWin.loadURL(BASE + '/pc/game.html?c=' + encodeURIComponent(JSON.stringify(cfg)));
  gameWin.once('ready-to-show', () => gameWin.show());
  keepAwake(true);
  remote.broadcastMode();
  gameWin.on('closed', () => { gameWin = null; keepAwake(!!playerWin); remote.broadcastMode(); if (win && !win.isDestroyed()) { win.focus(); js('window.MV&&MV.onResume&&MV.onResume()'); } });
}

let playerReq = null, replacing = null;
const playerHeaders = { ua: '', ref: '' };
function openPlayer(reqJson) {
  if (playerWin && !playerWin.isDestroyed()) {
    // Ya había un video abierto: se cierra (su avance se guarda aparte) y se abre el nuevo
    replacing = reqJson;
    js('window.mvPlayerReplace&&mvPlayerReplace()', playerWin);
    return;
  }
  playerReq = reqJson;
  playerWin = new BrowserWindow(Object.assign(coverBounds(), {
    backgroundColor: '#000000', autoHideMenuBar: true, show: false, icon: iconPath(), title: 'Reproductor',
    fullscreen: win && win.isFullScreen(),
    webPreferences: {
      preload: path.join(__dirname, 'player-preload.js'), contextIsolation: false, sandbox: false, spellcheck: false,
      webSecurity: false, partition: 'persist:player', autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: true
    }
  }));
  // Mientras hay reproducción no se estrangula; al pausar/cerrar vuelve el ahorro.
  const setPlayerActive = (active) => { try { if (playerWin && !playerWin.isDestroyed()) playerWin.webContents.setBackgroundThrottling(!active); } catch (e) {} };
  playerWin.webContents.on('media-started-playing', () => setPlayerActive(true));
  playerWin.webContents.on('media-paused', () => setPlayerActive(false));
  if (win && win.isMaximized()) playerWin.maximize();
  playerWin.loadURL(BASE + '/pc/player.html');
  playerWin.once('ready-to-show', () => playerWin.show());
  keepAwake(true);
  playerWin.on('closed', () => {
    playerWin = null; keepAwake(!!gameWin);
    if (win && !win.isDestroyed()) win.focus();
    if (replacing) { const r = replacing; replacing = null; openPlayer(r); }
  });
}
ipcMain.on('player-ready', (e) => { e.returnValue = playerReq; });

// ---------------- Reproductor externo (VLC, mpv, Celluloid o el que elijas) ----------------
function extPlayerExe() {
  if (IS_FLATPAK) return null;
  try { const c = JSON.parse(fs.readFileSync(path.join(DATA, 'reproductor-externo.json'), 'utf8')); if (c.exe && fs.existsSync(c.exe)) return c.exe; } catch (e) {}
  if (process.platform === 'win32') {
    const pf = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')].filter(Boolean);
    const known = ['VideoLAN\\VLC\\vlc.exe', 'DAUM\\PotPlayer\\PotPlayerMini64.exe', 'DAUM\\PotPlayer\\PotPlayerMini.exe', 'MPC-HC\\mpc-hc64.exe', 'MPC-HC\\mpc-hc.exe', 'MPC-BE x64\\mpc-be64.exe', 'mpv\\mpv.exe'];
    for (const d of pf) for (const k of known) { const f = path.join(d, k); if (fs.existsSync(f)) return f; }
    return null;
  }
  // Linux: reproductores habituales en el PATH (VLC, mpv y sus interfaces).
  return whichBin(['vlc', 'mpv', 'celluloid', 'haruna', 'smplayer', 'totem', 'mplayer']);
}
async function pickExtPlayer() {
  const opts = { title: process.platform === 'win32' ? 'Elige tu reproductor (.exe): VLC, PotPlayer, MPC…' : 'Elige tu reproductor: VLC, mpv, Celluloid…', properties: ['openFile'] };
  if (process.platform === 'win32') opts.filters = [{ name: 'Programas', extensions: ['exe'] }];
  const r = await dialog.showOpenDialog(playerWin && !playerWin.isDestroyed() ? playerWin : win, opts);
  if (r.canceled || !r.filePaths[0]) return null;
  fs.writeFileSync(path.join(DATA, 'reproductor-externo.json'), JSON.stringify({ exe: r.filePaths[0] }));
  return r.filePaths[0];
}
/** Abre un video en el reproductor externo. item: { url, stk, ua, ref, title }, startSec opcional. */
async function openExternalPlayer(item, startSec) {
  if (IS_FLATPAK) {
    const parent = playerWin && !playerWin.isDestroyed() ? playerWin : win;
    await dialog.showMessageBox(parent, {
      type: 'info',
      title: 'Reproductor externo',
      message: 'La versión Flatpak con aislamiento reforzado no puede abrir VLC, mpv ni otros reproductores del sistema.',
      detail: 'Usa el reproductor interno. Si necesitas un reproductor externo, instala la versión .deb, .rpm, .pacman o AppImage.',
      buttons: ['Entendido'],
      defaultId: 0
    });
    return false;
  }
  let exe = extPlayerExe();
  if (!exe) {
    const parent = playerWin && !playerWin.isDestroyed() ? playerWin : win;
    const r = await dialog.showMessageBox(parent, { type: 'question', title: 'Reproductor externo', message: 'No encontré VLC ni otro reproductor en este PC.', detail: 'Puedes elegir el programa que ya tengas o descargar VLC (gratis, de videolan.org): lee casi cualquier audio y video.', buttons: ['Elegir programa…', 'Descargar VLC', 'Cancelar'], defaultId: 0, cancelId: 2 });
    if (r.response === 1) { shell.openExternal('https://www.videolan.org/vlc/'); return false; }
    if (r.response !== 0) return false;
    exe = await pickExtPlayer(); if (!exe) return false;
  }
  let url = item.url;
  if (item.stk) url = await stalker.link(item.stk);
  if (!url) return false;
  const name = path.basename(exe).toLowerCase(), args = [];
  if (name.startsWith('vlc')) {
    if (item.ua) args.push('--http-user-agent=' + item.ua);
    if (item.ref) args.push('--http-referrer=' + item.ref);
    if (item.title) args.push('--meta-title=' + item.title);
    if (startSec > 5) args.push('--start-time=' + Math.floor(startSec));
    args.push(url);
  } else if (name.startsWith('mpv')) {
    if (item.ua) args.push('--user-agent=' + item.ua);
    if (item.ref) args.push('--referrer=' + item.ref);
    if (startSec > 5) args.push('--start=' + Math.floor(startSec));
    args.push(url);
  } else if (name.startsWith('celluloid') || name.startsWith('haruna')) {
    // Interfaces de mpv: se les pasa la URL y ellas aplican su propia configuración.
    args.push(url);
  } else if (name.startsWith('smplayer')) {
    if (startSec > 5) args.push('-start=' + Math.floor(startSec));
    args.push(url);
  } else if (name.startsWith('potplayer')) { args.push(url); if (startSec > 5) args.push('/seek=' + Math.floor(startSec)); }
  else args.push(url);
  spawn(exe, args, { detached: true, stdio: 'ignore' }).unref();
  return true;
}
ipcMain.handle('player-external', async (e, item, startSec) => { try { return await openExternalPlayer(item || {}, startSec || 0); } catch (x) { return false; } });
ipcMain.handle('player-pick-external', async () => !!(await pickExtPlayer()));

// ---------------- Arreglo de audio: AC3, E-AC3, DTS, MP2… (Chromium no los decodifica) ----------------
// ffmpeg copia el video tal cual y pasa el audio a AAC; el reproductor lo recibe como MPEG-TS por el servidor local.
function ffmpegPath() {
  // 1) Binario indicado por el paquete (Flatpak: /app/bin/ffmpeg).
  const envFf = process.env.MIVIBRA_FFMPEG;
  if (envFf && fs.existsSync(envFf)) return envFf;
  // 2) Binario incluido junto a los recursos (variante Flatpak o portable).
  const bundled = path.join(RES, 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(bundled)) return bundled;
  // 3) Linux: el ffmpeg del sistema (sin copia extra y con códecs del distro).
  if (process.platform !== 'win32') { const s = whichBin(['ffmpeg']); if (s) return s; }
  // 4) ffmpeg-static incluido por electron-builder.
  try { const p = require('ffmpeg-static'); if (p) { const f = p.replace('app.asar', 'app.asar.unpacked'); if (fs.existsSync(f)) return f; } } catch (e) {}
  const local = path.join(DATA, 'ffmpeg', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  return fs.existsSync(local) ? local : null;
}
const audioFixJobs = new Map();
ipcMain.on('player-audiofix', (e, o) => {
  if (!ffmpegPath() || !o || !o.url) { e.returnValue = ''; return; }
  const k = crypto.randomBytes(12).toString('hex');
  audioFixJobs.set(k, { url: o.url, ua: o.ua || '', ref: o.ref || '', start: +o.start || 0, at: Date.now() });
  for (const [kk, j] of audioFixJobs) if (Date.now() - j.at > 6 * 3600e3) audioFixJobs.delete(kk);
  e.returnValue = BASE + '/pc/audiofix/' + k + '.ts';
});
function serveAudioFix(req, res, key) {
  const j = audioFixJobs.get(key), exe = ffmpegPath();
  if (!j || !exe) { res.writeHead(404); res.end(); return; }
  const args = ['-hide_banner', '-loglevel', 'error', '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '4'];
  if (j.ua) args.push('-user_agent', j.ua);
  if (j.ref) args.push('-headers', 'Referer: ' + j.ref + '\r\n');
  if (j.start > 0) args.push('-ss', String(j.start));
  args.push('-i', j.url, '-map', '0:v:0?', '-map', '0:a:0?', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-f', 'mpegts', 'pipe:1');
  const ff = spawn(exe, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-cache' });
  ff.stdout.pipe(res);
  const stop = () => { try { ff.kill('SIGKILL'); } catch (e) {} };
  req.on('close', stop); res.on('close', stop); ff.on('exit', () => { try { res.end(); } catch (e) {} });
}

ipcMain.on('player-headers', (e, ua, ref) => { playerHeaders.ua = ua || ''; playerHeaders.ref = ref || ''; });
ipcMain.handle('player-stalker', async (e, stk) => stalker.link(stk));
ipcMain.on('player-full', () => { if (playerWin) playerWin.setFullScreen(!playerWin.isFullScreen()); });
ipcMain.on('player-close', (e, result) => {
  if (replacing) result.replaced = true;
  js('window.MV&&MV.onPlayerClosed&&MV.onPlayerClosed(' + JSON.stringify(result) + ')');
  if (playerWin && !playerWin.isDestroyed()) playerWin.close();
});
ipcMain.on('game-close', () => { if (gameWin && !gameWin.isDestroyed()) gameWin.close(); });
ipcMain.on('game-full', () => { if (gameWin) gameWin.setFullScreen(!gameWin.isFullScreen()); });
ipcMain.on('main-full', () => { if (win) win.setFullScreen(!win.isFullScreen()); });

// ---------------- Celular como mando ----------------
const NAV = { UP: 'Up', DOWN: 'Down', LEFT: 'Left', RIGHT: 'Right', OK: 'Enter', BACK: 'Escape', PLAYPAUSE: 'Space' };
const remote = remoteLib.create({
  www: DIRS.www,
  key: () => remoteKey(),
  romDir: () => storage.init && path.join(DATA, 'roms'),
  importBios: (dir) => storage.importBios([dir]),
  romReceived: (info) => js('window.MV&&MV.onRomReceived&&MV.onRomReceived(' + JSON.stringify(info) + ')'),
  listReceived: (o) => { js('window.MV&&MV.onListReceived&&MV.onListReceived(' + JSON.stringify(o) + ')'); if (win) win.focus(); },
  ocrFile: (f) => ocr(f),
  clients: (n, names) => js('window.MV&&MV.onRemoteClients&&MV.onRemoteClients(' + n + ',' + JSON.stringify(names) + ')'),
  mode: () => (gameWin ? 'game' : 'remote'),
  gameKey: (slot, key, down) => { if (gameWin) js('window.MVpad&&MVpad(' + slot + ',' + JSON.stringify(key) + ',' + (down ? 1 : 0) + ')', gameWin); },
  gameAxis: (slot, stick, x, y) => { if (gameWin) js('window.MVaxis&&MVaxis(' + slot + ',' + JSON.stringify(stick) + ',' + x + ',' + y + ')', gameWin); },
  gameMenu: () => { if (gameWin) { js('window.MVsave&&MVsave()', gameWin); setTimeout(() => { if (gameWin) gameWin.close(); }, 300); } },
  navKey: (key) => {
    if (key === 'HOME') { if (playerWin) js('window.mvPlayerReplace&&mvPlayerReplace()', playerWin); js("window.MV&&MV.go&&MV.go('home')"); return; }
    if (key === 'MENU') { js("window.MV&&MV.onKey&&MV.onKey('menu')"); return; }
    const code = NAV[key]; if (!code) return;
    const w = (playerWin && !playerWin.isDestroyed() && playerWin) || win; if (!w) return;
    w.webContents.sendInputEvent({ type: 'keyDown', keyCode: code });
    if (code === 'Enter' || code === 'Space') w.webContents.sendInputEvent({ type: 'char', keyCode: code === 'Enter' ? '\r' : ' ' });
    w.webContents.sendInputEvent({ type: 'keyUp', keyCode: code });
  },
  text: (v) => js('window.MV&&MV.remoteText&&MV.remoteText(' + JSON.stringify(v) + ')')
});

// ---------------- Leer texto de imágenes (listas en foto) ----------------
let ocrWorker = null;
async function ocr(file) {
  const T = require('tesseract.js');
  if (!ocrWorker) {
    // Diccionario incluido en el instalador: funciona sin internet
    const langPath = path.dirname(require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
    ocrWorker = await T.createWorker('eng', 1, { langPath, cachePath: path.join(DATA, 'cache', 'ocr'), gzip: true });
  }
  const { data } = await ocrWorker.recognize(file);
  return String(data.text || '').split(/\r?\n/).map((l) => l.trim()
    .replace(/h\s*t\s*t\s*p\s*(s?)\s*:\s*\/\s*\//ig, 'http$1://')
    .replace(/\b([0-9A-FO]{2}[:-]){5}[0-9A-FO]{2}\b/ig, (m) => m.toUpperCase().replace(/O/g, '0'))).filter(Boolean).join('\n');
}

// ---------------- Puente: métodos con respuesta (id primero) ----------------
const INFLIGHT = new Map();
const ASYNC = {
  async httpGet(id, url, headersJson, mode) {
    const h = parseHeaders(headersJson);
    if (mode === 'file') {
      // La misma lista pedida dos veces a la vez: se espera la misma descarga
      const f = netFile(url);
      let job = INFLIGHT.get(f);
      if (!job) { job = net.download(url, f, h).finally(() => INFLIGHT.delete(f)); INFLIGHT.set(f, job); }
      const code = await job;
      reply(id, code < 400, { status: code, path: served(f) });
    } else {
      const r = await net.text(url, h);
      reply(id, r.status < 400, { status: r.status, text: r.text });
    }
  },
  async httpPost(id, url, body, ct) { const r = await net.post(url, body, ct); reply(id, true, { status: r.status, text: r.text }); },
  async httpPost2(id, url, body, ct, headersJson) { const r = await net.post(url, body, ct || 'application/json', Object.assign({ Accept: 'application/json' }, parseHeaders(headersJson))); reply(id, true, { status: r.status, text: r.text }); },
  async renderHtml(id, url, waitMs) {
    const w = new BrowserWindow({ show: false, width: 1280, height: 2400, webPreferences: { offscreen: true, javascript: true, images: false, sandbox: true } });
    w.webContents.setAudioMuted(true);
    let done = false;
    const finish = async () => {
      if (done) return; done = true;
      try { const html = await w.webContents.executeJavaScript('window.scrollTo(0,document.body.scrollHeight);document.documentElement.outerHTML'); reply(id, true, { html }); }
      catch (e) { reply(id, false, errMsg(e)); }
      if (!w.isDestroyed()) w.destroy();
    };
    w.webContents.on('did-finish-load', () => setTimeout(finish, Math.max(1000, Math.min(10000, +waitMs || 3000))));
    setTimeout(finish, 25000);
    w.loadURL(url, { userAgent: net.UA }).catch(() => {});
  },
  async probe(id, json) {
    let arr = []; try { arr = JSON.parse(json); } catch (e) {}
    const res = await Promise.all(arr.map(async (o) => {
      const t0 = Date.now(); let ok = false, code = 0;
      const h = {}; if (o.ua) h['User-Agent'] = o.ua; if (o.ref) h.Referer = o.ref;
      try {
        const r = await Promise.race([net.open(o.url, h, 7000), new Promise((_, rej) => setTimeout(() => rej(new Error('t')), 9000))]);
        code = r.statusCode;
        if (code < 400) {
          const head = await new Promise((resolve) => { const s = net.bodyStream(r); let got = false; s.once('data', (c) => { got = true; resolve(c.slice(0, 2048).toString('latin1')); r.destroy(); }); s.once('end', () => { if (!got) resolve(''); }); s.once('error', () => resolve('')); setTimeout(() => resolve(''), 6000); });
          const isPl = /\.m3u8/i.test(o.url) || head.startsWith('#EXTM3U');
          ok = head.length > 0 && (!isPl || head.includes('#EXT'));
        } else r.resume();
      } catch (e) {}
      return { ok, code, ms: Date.now() - t0 };
    }));
    reply(id, true, res);
  },
  async googleSignIn(id) { reply(id, false, 'En el PC entra con “Entrar con el celular (código)”.'); },
  async epg(id, url, idsJson, hours) {
    let wanted = new Set(); try { wanted = new Set((JSON.parse(idsJson || '[]') || []).map((x) => String(x).toLowerCase())); } catch (e) {}
    const r = await net.open(url, {}, 30000);
    const out = await epg.parse(net.bodyStream(r), wanted, +hours || 36);
    const f = netFile('epg:' + url); fs.writeFileSync(f, JSON.stringify(out));
    reply(id, true, { path: served(f), count: out.count });
  },
  async pickFile(id) {
    const r = await dialog.showOpenDialog(win, { title: 'Elegir archivo', properties: ['openFile'], filters: [{ name: 'Listas', extensions: ['m3u', 'm3u8', 'txt', 'gz'] }, { name: 'Todos', extensions: ['*'] }] });
    if (r.canceled || !r.filePaths[0]) return reply(id, false, 'cancel');
    const buf = net.maybeGunzip(fs.readFileSync(r.filePaths[0]));
    const f = netFile('file:' + r.filePaths[0] + Date.now()); fs.writeFileSync(f, buf);
    reply(id, true, { path: served(f), name: path.basename(r.filePaths[0]) });
  },
  async ocrImage(id) {
    const r = await dialog.showOpenDialog(win, { title: 'Elegir la foto de la lista', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }] });
    if (r.canceled || !r.filePaths[0]) return reply(id, false, 'cancel');
    reply(id, true, { text: await ocr(r.filePaths[0]) });
  },
  async readLocalFile(id, p) { const buf = net.maybeGunzip(fs.readFileSync(p)); const f = netFile('local:' + p); fs.writeFileSync(f, buf); reply(id, true, { path: served(f), text: buf.length < 200000 ? buf.toString('utf8') : undefined }); },
  /** Elegir uno o varios juegos (se usan donde están, sin copiarlos). */
  async pickFiles(id, kind) {
    const r = await dialog.showOpenDialog(win, kind === 'photos' ? { title: 'Elegir fotos', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Fotos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'] }] } : kind === 'books' ? { title: 'Elegir libros', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Libros y cómics', extensions: ['pdf', 'epub', 'cbz', 'cbr', 'cb7', 'zip', 'rar', '7z'] }, { name: 'Todos los archivos', extensions: ['*'] }] } : { title: 'Elegir juegos', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Juegos', extensions: ['nes', 'fds', 'sfc', 'smc', 'gb', 'gbc', 'gba', 'n64', 'z64', 'v64', 'nds', 'md', 'gen', 'smd', 'bin', 'sms', 'gg', 'cue', 'chd', 'iso', 'cso', 'pbp', 'img', 'a26', 'a78', 'lnx', 'pce', 'ngp', 'ngc', 'ws', 'wsc', 'neo', 'wad', 'zip', '7z', 'rar'] }, { name: 'Todos los archivos', extensions: ['*'] }] });
    if (r.canceled || !r.filePaths.length) return reply(id, false, 'cancel');
    reply(id, true, r.filePaths.map((f) => { let size = 0; try { size = fs.statSync(f).size; } catch (e) {} const name = path.basename(f); return { name, path: f, size, ext: (name.includes('.') ? name.split('.').pop() : '').toLowerCase() }; }));
  },
  /** Carátula sacada del propio video (una imagen del contenido), con una ventana invisible. */
  async videoFrame(id, url, headers, at) {
    try { reply(id, true, await thumbQueue(() => videoFrame(url, +at || 0.15))); }
    catch (e) { reply(id, false, errMsg(e) || 'No se pudo sacar una imagen de este video'); }
  },
  /** Libros y mangas: descarga y deja listas las páginas (PDF, EPUB, CBZ, CBR, CB7). */
  /** Juegos que el superadministrador carga a la Tienda por enlace. rom: a la carpeta de juegos; pc: a pcgames/<id> (se descomprime y se busca el .exe). */
  async storeGet(id, json) {
    try {
      const o = JSON.parse(json), gid = String(o.gid || 'juego').replace(/[^\w-]/g, '_');
      const name = String(o.name || gid).replace(/[\\/:*?"<>|]/g, '_').slice(-120);
      const fetchTo = (dest) => fetcher.get(o.url, dest, { progress: (p) => progress(id, p) });
      if (o.kind === 'rom') {
        const dest = path.join(DATA, 'roms', name); await fetchTo(dest);
        const hd = Buffer.alloc(4), fd0 = fs.openSync(dest, 'r'); fs.readSync(fd0, hd, 0, 4, 0); fs.closeSync(fd0);
        const ak = hd.toString('latin1', 0, 4) === 'Rar!' ? 'rar' : hd.toString('latin1', 0, 2) === '7z' ? '7z' : '';
        if (!ak) return reply(id, true, { path: dest, size: fs.statSync(dest).size });
        // ROM en .rar/.7z (los emuladores no los leen): se saca a una carpeta y se elige el archivo principal
        const out = path.join(DATA, 'roms', name.replace(/\.[^.]+$/, '') || gid), arc = dest + '.' + ak;
        try { fs.rmSync(out, { recursive: true, force: true }); } catch (e) {}
        fs.renameSync(dest, arc); await archives.extractAll(arc, out, (p) => progress(id, p)); try { fs.unlinkSync(arc); } catch (e) {}
        const files = []; (function walk(d) { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, n.name); if (n.isDirectory()) walk(f); else files.push({ f, s: fs.statSync(f).size }); } })(out);
        const pick = ['m3u', 'cue', 'chd', 'pbp', 'iso', 'gdi', 'cso'].map((e) => files.filter((x) => x.f.toLowerCase().endsWith('.' + e)).sort((a, b) => a.f.localeCompare(b.f))[0]).find(Boolean) || files.sort((a, b) => b.s - a.s)[0];
        if (!pick) throw new Error('El comprimido no trae el juego');
        return reply(id, true, { path: pick.f, size: files.reduce((t, x) => t + x.s, 0) });
      }
      if (o.kind !== 'pc') return reply(id, false, 'Este formato se instala en la app de Android o el TV');
      const dir = path.join(DATA, 'pcgames', gid); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
      const file = path.join(dir, name); await fetchTo(file);
      if (archives.supported(file)) { await archives.extractAll(file, dir, (p) => progress(id, p)); try { fs.unlinkSync(file); } catch (e) {} }
      const exes = []; (function walk(d, depth) { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, n.name); if (n.isDirectory() && depth < 3) walk(f, depth + 1); else if (/\.exe$/i.test(n.name) && !/unins|setup|redist|vcredist|dxsetup|crash/i.test(n.name)) exes.push({ f, s: fs.statSync(f).size, depth }); } })(dir, 0);
      exes.sort((a, b) => a.depth - b.depth || b.s - a.s);
      if (!exes.length) throw new Error('No encontré un .exe dentro del juego');
      reply(id, true, { path: exes[0].f });
    } catch (e) { reply(id, false, errMsg(e)); }
  },
  /** Foto de una carpeta de MEGA: se descarga y descifra una vez (caché de 300). */
  async megaPhoto(id, src) {
    try {
      const dir = path.join(DATA, 'cache', 'photos'); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, crypto.createHash('md5').update(src).digest('hex').slice(0, 16) + '.jpg');
      if (!fs.existsSync(f)) await mega.download(src, f);
      reply(id, true, { url: romUrl(f) });
    } catch (e) { reply(id, false, e.message || 'No se pudo traer la foto de MEGA'); }
  },
  /** Archivos de una carpeta o archivo compartido de MEGA. */
  async megaList(id, link) { try { reply(id, true, await mega.list(link)); } catch (e) { reply(id, false, e.message || 'No se pudo leer el enlace de MEGA'); } },
  /** Colecciones comprimidas (.zip/.rar/.7z con libros): lista sus libros o saca uno. */
  async bookPack(id, json) {
    try {
      const o = JSON.parse(json), src = o.url || o.path;
      const PK = path.join(DATA, 'cache', 'packs'); fs.mkdirSync(PK, { recursive: true });
      const key = crypto.createHash('md5').update(src).digest('hex').slice(0, 16);
      let file = ['zip', 'rar', '7z'].map((e) => path.join(PK, key + '.' + e)).find((f) => fs.existsSync(f));
      if (!file) {
        const tmp = path.join(PK, key + '.bin');
        if (/^mega:/.test(src) || mega.parse(src)) await mega.download(src, tmp, (p) => progress(id, p));
        else if (/^https?:/i.test(src)) {
          const h = {}; if (o.ua) h['User-Agent'] = o.ua; if (o.ref) h.Referer = o.ref; if (o.auth) h.Authorization = o.auth;
          await fetcher.get(src, tmp, { headers: h, decompress: false, progress: (p) => progress(id, p) });
        } else fs.copyFileSync(src, tmp);
        const head = Buffer.alloc(4); const fd = fs.openSync(tmp, 'r'); fs.readSync(fd, head, 0, 4, 0); fs.closeSync(fd);
        const kind = head.toString('latin1', 0, 3) === 'Rar' ? 'rar' : head.toString('latin1', 0, 2) === '7z' ? '7z' : head.toString('latin1', 0, 2) === 'PK' ? 'zip' : '';
        if (!kind) { fs.unlinkSync(tmp); throw new Error('No es un comprimido .zip, .rar o .7z'); }
        file = path.join(PK, key + '.' + kind); fs.renameSync(tmp, file);
      }
      if (!o.entry) {
        const entries = (await archives.list(file)).filter((x) => /\.(pdf|epub|cbz|cbr|cb7)$/i.test(x.name) && !/__MACOSX/.test(x.name)).map((x) => ({ name: x.name, size: x.size || 0 }));
        return reply(id, true, { entries });
      }
      const out = path.join(PK, key + '_x' + crypto.createHash('md5').update(o.entry).digest('hex').slice(0, 10));
      const target = path.join(out, path.basename(o.entry));
      if (!fs.existsSync(target)) await archives.extract(file, [o.entry], out, (p) => progress(id, p));
      if (!fs.existsSync(target)) throw new Error('No se encontró el libro dentro del comprimido');
      reply(id, true, { path: target });
    } catch (e) { reply(id, false, e.message || 'No se pudo abrir el comprimido'); }
  },
  async openBook(id, json) {
    const o = JSON.parse(json), src = o.url || o.path;
    if (!src) return reply(id, false, 'Falta el archivo');
    const BOOKS = path.join(DATA, 'cache', 'books'); fs.mkdirSync(BOOKS, { recursive: true });
    const key = crypto.createHash('md5').update(src).digest('hex').slice(0, 16);
    const served = (f) => BASE + '/books/' + path.relative(BOOKS, f).split(path.sep).map(encodeURIComponent).join('/');
    let file = ['pdf', 'epub', 'zip', 'rar', '7z'].map((e) => path.join(BOOKS, key + '.' + e)).find((f) => storage.exists(f));
    if (!file) {
      if (/^mega:/.test(src) || mega.parse(src)) {
        file = path.join(BOOKS, key + '.bin');
        try { await mega.download(src, file, (p) => progress(id, p)); } catch (e) { return reply(id, false, e.message); }
      } else if (/^https?:/i.test(src)) {
        file = path.join(BOOKS, key + '.bin');
        const h = {}; if (o.ua) h['User-Agent'] = o.ua; if (o.ref) h.Referer = o.ref; if (o.auth) h.Authorization = o.auth;
        try { await fetcher.get(src, file, { headers: h, decompress: false, progress: (p) => progress(id, p) }); } catch (e) { return reply(id, false, e.message); }
      } else file = src;
      const head = Buffer.alloc(8); const fd = fs.openSync(file, 'r'); fs.readSync(fd, head, 0, 8, 0); fs.closeSync(fd);
      let kind = head.toString('latin1', 0, 4) === '%PDF' ? 'pdf' : head.toString('latin1', 0, 3) === 'Rar' ? 'rar' : head.toString('latin1', 0, 2) === '7z' ? '7z' : head.toString('latin1', 0, 2) === 'PK' ? 'zip' : '';
      if (kind === 'zip') { try { const names = (await archives.list(file)).map((x) => x.name); if (names.includes('mimetype') && names.some((n) => /\.opf$/i.test(n))) kind = 'epub'; } catch (e) {} }
      if (!kind) return reply(id, false, 'Formato no compatible (usa PDF, EPUB, CBZ, CBR o CB7)');
      const target = path.join(BOOKS, key + '.' + kind);
      if (path.dirname(file) === BOOKS) fs.renameSync(file, target); else fs.copyFileSync(file, target);
      file = target;
    }
    // Solo los últimos 6 libros en la caché
    try {
      const groups = {}; for (const f of fs.readdirSync(BOOKS)) { const k = f.split('.')[0]; (groups[k] = groups[k] || []).push(path.join(BOOKS, f)); }
      Object.keys(groups).filter((k) => k !== key).sort((a, b) => Math.max(...groups[b].map((f) => fs.statSync(f).mtimeMs)) - Math.max(...groups[a].map((f) => fs.statSync(f).mtimeMs)))
        .slice(5).forEach((k) => groups[k].forEach((f) => fs.rmSync(f, { recursive: true, force: true })));
    } catch (e) {}
    const kind = path.extname(file).slice(1);
    if (kind === 'pdf') return reply(id, true, { fmt: 'pdf', url: served(file) });
    const out = path.join(BOOKS, key);
    if (!storage.exists(path.join(out, '.ok'))) { fs.rmSync(out, { recursive: true, force: true }); await archives.extractAll(file, out, (p) => progress(id, p)); fs.writeFileSync(path.join(out, '.ok'), '1'); }
    if (kind === 'epub') return reply(id, true, { fmt: 'epub', base: served(out) + '/', file: served(file) });
    const imgs = [];
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== '__MACOSX') walk(f); } else if (/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(e.name)) imgs.push(f); } };
    walk(out);
    const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    imgs.sort((a, b) => coll.compare(path.relative(out, a), path.relative(out, b)));
    if (!imgs.length) return reply(id, false, 'El archivo no trae páginas (imágenes)');
    reply(id, true, { fmt: 'comic', pages: imgs.map(served) });
  },
  async pickFolder(id) {
    const r = await dialog.showOpenDialog(win, { title: 'Elegir carpeta', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return reply(id, false, 'cancel');
    reply(id, true, r.filePaths[0]);
  },
  async listDir(id, p) { reply(id, true, storage.listDir(p)); },
  async scanRoms(id, rootsJson, extsJson) {
    const roots = JSON.parse(rootsJson || '[]'), exts = new Set(JSON.parse(extsJson || '[]').map((x) => String(x).toLowerCase()));
    reply(id, true, await storage.scan(roots, exts));
  },
  async importBios(id, rootsJson) { reply(id, true, await storage.importBios(JSON.parse(rootsJson || '[]'))); },
  async unzip(id, p) {
    const out = path.join(path.dirname(p), path.parse(p).name);
    const items = await archives.list(p);
    await archives.extract(p, items.map((x) => x.name), out);
    reply(id, true, { dir: out, files: items.length });
  },
  async downloadFile(id, url, fileName) {
    let name = (fileName || decodeURIComponent((new URL(url).pathname.split('/').pop()) || '') || 'archivo.bin').replace(/[\\/:*?"<>|]/g, '_').slice(-120);
    const dest = path.join(DATA, 'roms', name);
    const code = await net.download(url, dest, {}, (p) => progress(id, p), false);
    if (code >= 400) return reply(id, false, 'Error ' + code + ' al descargar');
    reply(id, true, { path: dest, name, size: fs.statSync(dest).size });
  },
  async unzipRom(id, json) {
    const o = JSON.parse(json);
    try { reply(id, true, await storage.unzipRom(o.path, (o.exts || []).map((x) => String(x).toLowerCase()), (p) => progress(id, p))); }
    catch (e) { reply(id, false, 'No se pudo abrir el comprimido: ' + errMsg(e)); }
  },
  async arcadePrepare(id, json) { const o = JSON.parse(json); reply(id, true, await storage.arcadePrepare(o.path, o.set || '')); },
  async downloadCore(id) { reply(id, true, {}); },
  async playGame(id, json) {
    const o = JSON.parse(json);
    const core = EJS[o.core];
    if (!core) {
      const why = o.core === 'geolith' ? 'Los juegos .neo de Neo Geo se juegan en la TV. En el PC usa el juego en .zip (romset de MAME/FBNeo).'
        : (o.core === 'flycast' || o.core === 'dolphin') ? 'Dreamcast y GameCube se juegan con RetroArch para ' + (process.platform === 'win32' ? 'Windows.' : 'Linux.')
        : 'Esta consola todavía no se puede jugar en el PC.';
      return reply(id, false, why);
    }
    let bios = '';
    for (const b of BIOS_SYS[o.sys] || BIOS_FOR[core] || []) {
      const local = storage.biosPath(b) || (storage.exists(path.join(path.dirname(o.rom), b)) ? path.join(path.dirname(o.rom), b) : null);
      if (local) { bios = romUrl(local); break; }
    }
    openGame({ core, rom: romUrl(o.rom), bios, title: o.title || path.basename(o.rom), save: path.parse(o.rom).name, sys: o.sys, threads: core === 'ppsspp' });
    reply(id, true, {});
  },
  // Consolas modernas: abre el juego en el emulador instalado (PCSX2, RPCS3, Dolphin, Cemu, xemu, Xenia…)
  // Google Drive: el permiso llega desde la cuenta MiVibra (se conecta en la TV o el celular)
  async driveConnect(id) { reply(id, false, gdrive.connected() ? 'Ya está conectado' : 'Conecta Google Drive desde tu TV o celular con esta misma cuenta MiVibra: en el PC aparece solo.'); },
  async driveFolders(id, parent, search) { try { reply(id, true, await gdrive.folders(parent || '', search || '')); } catch (e) { reply(id, false, errMsg(e)); } },
  async driveGames(id, folder) { try { reply(id, true, await gdrive.games(folder)); } catch (e) { reply(id, false, errMsg(e)); } },
  async driveFetch(id, fileId, name) { try { reply(id, true, await gdrive.download(fileId, name, (p) => progress(id, p))); } catch (e) { reply(id, false, 'No se pudo bajar el juego de Drive: ' + errMsg(e)); } },
  async driveSync(id) { reply(id, true, { up: 0, down: 0 }); },
  async playExternal(id, json) {
    if (IS_FLATPAK) return reply(id, false, 'La versión Flatpak con aislamiento reforzado no puede abrir emuladores del sistema. Usa EmulatorJS para las consolas compatibles o instala la versión .deb/.rpm/.pacman/AppImage para emuladores externos.');
    const o = JSON.parse(json), pc = o.pc || {};
    const exe = findEmulator(o.sys, pc);
    if (!exe) return reply(id, false, 'NOEXE');
    try {
      let rom = o.rom;
      if (archives.supported(rom)) rom = await storage.unzipRom(rom, (o.exts || []).map((x) => String(x).toLowerCase()), (p) => progress(id, p));
      const baseArgs = process.platform === 'win32' ? (pc.args || ['{rom}']) : (pc.linuxArgs || pc.args || ['{rom}']);
      let cmd = exe, pre = [], cwd = path.dirname(exe);
      if (/^flatpak:/.test(exe)) { cmd = 'flatpak'; pre = ['run', '--filesystem=host:ro', exe.slice(8)]; cwd = os.homedir(); }
      const args = pre.concat(baseArgs.map((a) => a === '{rom}' ? rom : String(a)));
      spawn(cmd, args, { detached: true, stdio: 'ignore', cwd }).unref();
      reply(id, true, { opened: 'game', exe });
    } catch (e) { reply(id, false, 'No se pudo abrir ' + (pc.name || 'el emulador') + ': ' + errMsg(e)); }
  },
  /** El usuario indica dónde está el emulador (se recuerda por consola). */
  async pickEmulator(id, sys) {
    if (IS_FLATPAK) return reply(id, false, 'La versión Flatpak con aislamiento reforzado no puede ejecutar emuladores del sistema. Usa EmulatorJS o instala la versión .deb/.rpm/.pacman/AppImage.');
    const opts = { title: process.platform === 'win32' ? 'Elige el programa del emulador (.exe)' : 'Elige el programa del emulador', properties: ['openFile'] };
    if (process.platform === 'win32') opts.filters = [{ name: 'Programas', extensions: ['exe'] }];
    const r = await dialog.showOpenDialog(win, opts);
    if (r.canceled || !r.filePaths[0]) return reply(id, true, false);
    const map = emuMap(); map[String(sys)] = r.filePaths[0]; fs.writeFileSync(path.join(DATA, 'emuladores.json'), JSON.stringify(map, null, 1));
    reply(id, true, true);
  },
  async playRetroArch(id, json) {
    if (IS_FLATPAK) return reply(id, false, 'La versión Flatpak con aislamiento reforzado no puede abrir RetroArch ni núcleos del sistema. Usa EmulatorJS o instala la versión .deb/.rpm/.pacman/AppImage.');
    const o = JSON.parse(json), info = findRetroArch();
    if (!info) return reply(id, false, 'Falta RetroArch. En Linux instálalo con tu gestor de paquetes o como Flatpak (org.libretro.RetroArch).');
    let rom = o.rom;
    if (archives.supported(rom)) rom = await storage.unzipRom(rom, (o.exts || []).map((x) => String(x).toLowerCase()), (p) => progress(id, p));
    const core = process.platform === 'win32'
      ? path.join(path.dirname(info.cmd), 'cores', o.core + '_libretro.dll')
      : findRetroArchCore(info, o.core);
    if (!core) return reply(id, false, 'Falta el núcleo “' + o.core + '” en RetroArch. Ábrelo → Actualizador en línea → Descargar núcleos, o instala libretro-' + o.core + ' en tu sistema.');
    // BIOS de MiVibra también para RetroArch (solo en carpetas de usuario; nunca /etc ni /usr)
    for (const sysDir of retroArchBaseDirs(info).filter((b) => process.platform === 'win32' || !/^\/(etc|usr)\//.test(b)).map((b) => path.join(b, 'system'))) {
      try {
        fs.mkdirSync(sysDir, { recursive: true });
        for (const f of fs.readdirSync(path.join(DATA, 'system'))) { const t = path.join(sysDir, f); if (!storage.exists(t)) fs.copyFileSync(path.join(DATA, 'system', f), t); }
      } catch (e) {}
    }
    const args = info.pre.concat(['-L', core, rom]);
    const cwd = process.platform === 'win32' ? info.dir : (info.snap ? info.dir : os.homedir());
    spawn(info.cmd, args, { detached: true, stdio: 'ignore', cwd }).unref();
    reply(id, true, {});
  },
  async installUpdate(id, url) {
    if (process.platform !== 'win32') {
      // Linux: descarga la última versión desde GitHub Releases (crisdavi2802/mivibra-tv).
      try {
        const name = path.basename(String(url || '').split('?')[0]) || ('MiVibraTV-Linux-update');
        const dlDir = path.join(os.homedir(), 'Descargas');
        const destDir = fs.existsSync(dlDir) ? dlDir : os.tmpdir();
        const f = path.join(destDir, name);
        try { fs.unlinkSync(f); } catch (e) {}
        const code = await net.download(url, f, {}, (p) => progress(id, p), false);
        if (code >= 400 || !fs.existsSync(f) || fs.statSync(f).size < 1000000) throw new Error('La descarga falló (' + code + ')');
        // AppImage: reemplazo directo y relanzado (actualización automática real).
        if (LINUX_PKG === 'appimage') {
          try { fs.chmodSync(f, 0o755); } catch (e) {}
          const current = process.env.APPIMAGE || '';
          if (current && fs.existsSync(current) && path.resolve(current) !== path.resolve(f)) {
            try {
              const backup = current + '.old';
              try { fs.unlinkSync(backup); } catch (e) {}
              fs.copyFileSync(f, backup);
              fs.copyFileSync(f, current);
              try { fs.chmodSync(current, 0o755); } catch (e) {}
              try { fs.unlinkSync(f); } catch (e) {}
              reply(id, true, { installed: true, path: current });
              setTimeout(() => { spawn(current, [], { detached: true, stdio: 'ignore' }).unref(); app.quit(); }, 600);
              return;
            } catch (e) {
              // Si no se pudo reemplazar (ej. sin permisos), se deja en Descargas y se ejecuta.
            }
          }
          reply(id, true, { installed: true, path: f });
          setTimeout(() => { spawn(f, [], { detached: true, stdio: 'ignore' }).unref(); app.quit(); }, 600);
          return;
        }
        // Flatpak/deb/rpm/pacman: descarga lista; abrir instalador/carpeta.
        if (LINUX_PKG === 'flatpak') {
          // Intentar instalación de usuario automática; si falla, dejar el archivo.
          try {
            const ok = await new Promise((resolve) => {
              const p = spawn('flatpak', ['install', '--user', '-y', f], { stdio: 'ignore' });
              p.on('error', () => resolve(false));
              p.on('close', (code) => resolve(code === 0));
            });
            if (ok) { reply(id, true, { installed: true, path: f }); setTimeout(() => { app.relaunch(); app.quit(); }, 800); return; }
          } catch (e) {}
        }
        try { shell.showItemInFolder(f); } catch (e) { shell.openPath(destDir).catch(() => {}); }
        reply(id, true, { downloaded: true, path: f });
      } catch (e) { reply(id, false, e.message || 'No se pudo actualizar'); }
      return;
    }
    const f = path.join(os.tmpdir(), 'MiVibraTV-Instalador.exe');
    try { fs.unlinkSync(f); } catch (e) {}
    const code = await net.download(url, f, {}, (p) => progress(id, p), false);
    if (code >= 400 || fs.statSync(f).size < 1000000) throw new Error('La descarga falló (' + code + ')');
    reply(id, true, { installing: true });
    // Instalación silenciosa encima de la actual; se abre sola al terminar
    setTimeout(() => { spawn(f, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref(); app.quit(); }, 600);
  }
};

// ---------------- Soporte MiVibra PC ----------------
// "Diagnóstico / Soporte MiVibra" en PC abre MiVibra PC (simank19/mivibra-pc): un .exe portable de diagnóstico y optimización.
// Se busca la última versión en GitHub, se descarga con verificación TLS y SHA-256 y se guarda en los datos de la app;
// si ya está al día se abre directo. Sin internet se abre la copia guardada.
const SUPPORT_DIR = path.join(DATA, 'soporte');
const SUPPORT_EXE = path.join(SUPPORT_DIR, 'MiVibra-PC.exe');
let supportBusy = false;
function pcToast(msg, ms) { js('window.MV&&MV.toast(' + JSON.stringify(msg) + ',' + (ms || 3000) + ')'); }
async function openSupportPc() {
  if (supportBusy) return pcToast('Abriendo MiVibra PC…');
  supportBusy = true;
  const efetch = require('electron').net.fetch;
  const verFile = path.join(SUPPORT_DIR, 'version.txt');
  const have = fs.existsSync(SUPPORT_EXE) ? (() => { try { return fs.readFileSync(verFile, 'utf8').trim(); } catch (e) { return ''; } })() : '';
  const launch = async () => {
    const err = await shell.openPath(SUPPORT_EXE);   // ShellExecute: pide permisos de administrador si el programa los necesita
    if (err) pcToast('No se pudo abrir MiVibra PC: ' + err, 5000);
  };
  try {
    if (process.platform !== 'win32') { shell.openExternal('https://github.com/simank19/mivibra-pc/releases/latest'); return; }
    pcToast('Buscando MiVibra PC…');
    let rel = null;
    try {
      const r = await efetch('https://api.github.com/repos/simank19/mivibra-pc/releases/latest', { headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'MiVibra-TV' } });
      if (r.ok) rel = await r.json();
    } catch (e) {}
    if (!rel) { if (have) return launch(); pcToast('Sin conexión con GitHub: no se pudo descargar MiVibra PC', 5000); return; }
    const exe = (rel.assets || []).find((a) => /^MiVibra-PC\.exe$/i.test(a.name));
    const sum = (rel.assets || []).find((a) => /^MiVibra-PC\.exe\.sha256$/i.test(a.name));
    if (!exe) { if (have) return launch(); shell.openExternal(rel.html_url || 'https://github.com/simank19/mivibra-pc/releases/latest'); return; }
    if (have && have === rel.tag_name) return launch();
    pcToast('Descargando MiVibra PC ' + (rel.tag_name || '') + '…', 6000);
    fs.mkdirSync(SUPPORT_DIR, { recursive: true });
    const res = await efetch(exe.browser_download_url);
    if (!res.ok) throw new Error('descarga ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500000 || buf[0] !== 0x4d || buf[1] !== 0x5a) throw new Error('el archivo descargado no es un programa válido');
    if (sum) {
      const rs = await efetch(sum.browser_download_url);
      const want = rs.ok ? ((await rs.text()).match(/[a-f0-9]{64}/i) || [''])[0].toLowerCase() : '';
      const got = crypto.createHash('sha256').update(buf).digest('hex');
      if (!want || want !== got) throw new Error('la huella SHA-256 no coincide');
    }
    const tmp = SUPPORT_EXE + '.part';
    fs.writeFileSync(tmp, buf);
    try { fs.unlinkSync(SUPPORT_EXE); } catch (e) {}
    fs.renameSync(tmp, SUPPORT_EXE);
    fs.writeFileSync(verFile, String(rel.tag_name || ''));
    await launch();
  } catch (e) {
    if (have) { pcToast('No se pudo actualizar MiVibra PC; se abre la versión guardada'); await launch(); }
    else { pcToast('No se pudo descargar MiVibra PC (' + e.message + '). Abrimos la página de descarga.', 6000); shell.openExternal('https://github.com/simank19/mivibra-pc/releases/latest'); }
  } finally { supportBusy = false; }
}

// ---------------- Puente: métodos directos ----------------
const SYNC = {
  driveConnected() { return gdrive.connected(); },
  driveKeys(a, b) { gdrive.setKeys(a, b); },
  driveExport() { return gdrive.exportRt(); },
  driveImport(rt) { gdrive.importRt(rt); },
  driveDisconnect() { gdrive.disconnect(); },
  driveClear() { gdrive.clearCache(); },
  openBrowser(url) { openBrowser(url || 'https://www.google.com'); },
  openDiag() { openSupportPc(); },
  setPip() {}, publishHome() {}, setInicio() {},
  play(json) {
    const r = JSON.parse(json);
    // Reproductor externo elegido en Ajustes › Reproducción
    if (r.ext) { const it = (r.queue || [])[r.index || 0] || {}; openExternalPlayer(it, (r.startMs || 0) / 1000).then((ok) => { if (!ok) openPlayer(r); else js('window.MV&&MV.toast&&MV.toast(' + JSON.stringify('Abierto en tu reproductor externo') + ')'); }); return; }
    openPlayer(r);
  },
  hasStorageAccess() { return true; },
  requestStorageAccess() {},
  storageRoots() { return JSON.stringify(storage.roots()); },
  downloadsDir() { return path.join(DATA, 'roms'); },
  deleteFile(p) {
    const ok = [DATA, os.tmpdir()].some((d) => path.resolve(p).toLowerCase().startsWith(path.resolve(d).toLowerCase()));
    if (!ok) return false;
    try { fs.unlinkSync(p); return true; } catch (e) { return false; }
  },
  coreInstalled() { return true; },
  async zipExts(p) { return JSON.stringify(await storage.zipExts(p)); },
  overlay() { return -1; }, setOverlay() {}, overlayStyles() { return '[]'; }, nextOverlay() {},
  async arcadeId(p) { try { return JSON.stringify(await storage.identify(p)); } catch (e) { return 'null'; } },
  async archiveNames(p) { return JSON.stringify((await storage.entryNames(p)).slice(0, 40)); },
  retroArch() {
    const info = findRetroArch();
    const fallbackBios = process.platform === 'win32' ? 'RetroArch\\system' : path.join(os.homedir(), '.config', 'retroarch', 'system');
    return JSON.stringify({ installed: !!info, bios: info ? retroArchSystemDir(info) : fallbackBios, pkg: process.platform === 'win32' ? 'retroarch-windows' : 'retroarch-linux' });
  },
  async remoteStart() {
    const ip = remoteLib.localIp();
    try { await remote.start(); } catch (e) { return JSON.stringify({ ok: false, error: errMsg(e) }); }
    return JSON.stringify({ ok: !!ip, url: ip ? 'http://' + ip + ':' + remoteLib.PORT + '/' : '', key: remoteKey(), clients: remote.clientCount() });
  },
  remoteStop() {},
  deviceInfo() {
    const ramMb = Math.round(os.totalmem() / 1048576);
    const osName = process.platform === 'win32' ? 'Windows' : process.platform === 'linux' ? 'Linux' : process.platform;
    return JSON.stringify({ tv: false, touch: false, desktop: true, linux: process.platform === 'linux', flatpak: IS_FLATPAK, pkg: LINUX_PKG, ramMb, lowRam: ramMb < 4096, model: 'PC ' + osName, sdk: 0, abi: process.arch, version: VERSION, versionCode: VERSION_CODE, external: IS_FLATPAK ? DATA : os.homedir(), cores: os.cpus().length, maxMhz: Math.max(0, ...os.cpus().map((c) => c.speed || 0)) });
  },
  appsInstalled() { return '{}'; },
  /** Dirección para ver un archivo del equipo en la interfaz (fotos). */
  fileUrl(p) { return romUrl(String(p || '')); },
  installedGames() { try { return JSON.stringify(pcgames.list()); } catch (e) { return '[]'; } },
  launchGame(json) { try { return pcgames.launch(JSON.parse(json)); } catch (e) { return false; } },
  /** Abre (o quita) un juego de PC bajado de la Tienda: solo dentro de pcgames/. */
  storeOpen(p) { const root = path.join(DATA, 'pcgames'); if (!path.resolve(p).toLowerCase().startsWith(root.toLowerCase())) return false; shell.openPath(p); return true; },
  storeDel(gid, p) { try { fs.rmSync(path.join(DATA, 'pcgames', String(gid).replace(/[^\w-]/g, '_')), { recursive: true, force: true }); } catch (e) {} if (p && path.resolve(p).toLowerCase().startsWith(path.join(DATA, 'roms').toLowerCase())) { try { fs.unlinkSync(p); } catch (e) {} } return true; },
  canInstallUpdates() { return process.platform === 'win32'; },
  toast() {},
  keepAwake(on) { keepAwake(!!on); },
  openExternal(url) {
    url = String(url || '');
    if (/^market:\/\/details\?id=com\.retroarch/i.test(url)) url = 'https://www.retroarch.com/?page=platforms';
    else if (/^market:/i.test(url)) url = 'https://play.google.com/store/apps/' + url.replace(/^market:\/\//i, '');
    if (/^https?:/i.test(url)) shell.openExternal(url);
  },
  exit() { app.quit(); },
  user() { return null; }
};

ipcMain.on('mv-call', (e, method, args) => {
  const f = ASYNC[method], id = args[0];
  if (!f) return reply(id, false, 'No disponible en el PC');
  Promise.resolve().then(() => f.apply(null, args)).catch((err) => reply(id, false, errMsg(err)));
});
ipcMain.on('mv-sync', async (e, method, args) => {
  const f = SYNC[method];
  try { const v = f ? await f.apply(null, args) : null; e.returnValue = v === undefined ? null : v; }
  catch (err) { e.returnValue = null; }
});
ipcMain.on('mv-methods', (e) => { e.returnValue = { async: Object.keys(ASYNC), sync: Object.keys(SYNC) }; });

// ---------------- Navegador ----------------
function openBrowser(url) {
  const b = new BrowserWindow(Object.assign(coverBounds(), { autoHideMenuBar: true, icon: iconPath(), title: 'Navegador · MiVibra TV', webPreferences: { sandbox: true } }));
  b.webContents.setWindowOpenHandler(({ url: u }) => { b.loadURL(u); return { action: 'deny' }; });
  b.webContents.on('before-input-event', (ev, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'BrowserBack' || (input.alt && input.key === 'ArrowLeft')) { if (b.webContents.navigationHistory.canGoBack()) b.webContents.navigationHistory.goBack(); }
    if (input.key === 'F11') b.setFullScreen(!b.isFullScreen());
  });
  b.loadURL(/^https?:/i.test(url) ? url : 'https://www.google.com/search?q=' + encodeURIComponent(url));
}


// ---------------- Carátulas desde el video ----------------
const THUMBS = path.join(DATA, 'cache', 'thumbs');
let thumbWin = null, thumbChain = Promise.resolve(), thumbIdle = null;
function thumbQueue(fn) { const p = thumbChain.then(fn, fn); thumbChain = p.catch(() => {}); return p; }
/** RAM dinámica: la ventana oculta que saca carátulas se cierra tras 1 minuto sin uso. */
function scheduleThumbClose() {
  if (thumbIdle) clearTimeout(thumbIdle);
  thumbIdle = setTimeout(() => {
    thumbIdle = null;
    try { if (thumbWin && !thumbWin.isDestroyed()) thumbWin.destroy(); } catch (e) {}
    thumbWin = null;
  }, 60000);
}
async function videoFrame(url, at) {
  fs.mkdirSync(THUMBS, { recursive: true });
  const name = crypto.createHash('md5').update(url + '|' + at).digest('hex').slice(0, 20) + '.jpg', f = path.join(THUMBS, name);
  const served = BASE + '/thumbs/' + name;
  if (storage.exists(f)) return served;
  if (!thumbWin || thumbWin.isDestroyed()) {
    thumbWin = new BrowserWindow({ show: false, width: 480, height: 270, webPreferences: { webSecurity: false, partition: 'persist:thumbs', backgroundThrottling: false, offscreen: true, autoplayPolicy: 'no-user-gesture-required' } });
    thumbWin.webContents.setAudioMuted(true);
    await thumbWin.loadURL('about:blank');
  }
  scheduleThumbClose();
  const js = `new Promise((res, rej) => {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    const t = setTimeout(() => { v.src = ''; rej(new Error('El video no respondió')); }, 20000);
    v.onerror = () => { clearTimeout(t); rej(new Error('Formato no compatible')); };
    v.onloadedmetadata = () => { const d = isFinite(v.duration) && v.duration > 0 ? v.duration : 600; v.currentTime = Math.max(1, d * ${Math.min(0.95, Math.max(0.02, at))}); };
    v.onseeked = () => { setTimeout(() => { try { const w = Math.min(480, v.videoWidth || 480), h = Math.round(w * (v.videoHeight || 270) / (v.videoWidth || 480)); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); const u = c.toDataURL('image/jpeg', 0.82); clearTimeout(t); v.src = ''; res(u); } catch (e) { clearTimeout(t); rej(e); } }, 250); };
    v.src = ${JSON.stringify(url)};
  })`;
  const data = await thumbWin.webContents.executeJavaScript(js);
  fs.writeFileSync(f, Buffer.from(String(data).split(',')[1], 'base64'));
  try { const all = fs.readdirSync(THUMBS).map((n) => ({ n, t: fs.statSync(path.join(THUMBS, n)).mtimeMs })).sort((a, b) => b.t - a.t); all.slice(600).forEach((x) => fs.unlinkSync(path.join(THUMBS, x.n))); } catch (e) {}
  return served;
}
// ---------------- Ventana principal ----------------
function iconPath() { const f = path.join(__dirname, 'assets', 'icon.png'); return storage.exists(f) ? f : undefined; }

// ---------------- RAM dinámica ----------------
// Patrón de Xuper/Cactus: no se toca la memoria mientras se reproduce o juega.
// En reposo (ventana minimizada/sin foco y sin reproductor ni juego abiertos),
// si el conjunto de procesos supera ~900 MB se vacía la caché HTTP en disco/RAM.
const LOW_RAM = process.env.MIVIBRA_LOW_RAM === '1';
const TRIM_EVERY = LOW_RAM ? 2 * 60e3 : 5 * 60e3;
const TRIM_ABOVE_MB = LOW_RAM ? 500 : 900;
let lastTrim = 0, trimTimer = null;
function appMemoryMB() {
  try {
    return app.getAppMetrics().reduce((s, m) => {
      const mem = m.memory || {};
      return s + (mem.workingSetSize || mem.privateBytes || 0);
    }, 0) / 1024;
  } catch (e) { return 0; }
}
async function trimMemory(force) {
  if (!force && Date.now() - lastTrim < TRIM_EVERY) return;
  const idle = !playerWin && !gameWin && (!win || win.isMinimized() || !win.isFocused());
  if (!force && !(idle && appMemoryMB() > TRIM_ABOVE_MB)) return;
  for (const ses of [session.defaultSession, session.fromPartition('persist:player'), session.fromPartition('persist:thumbs')]) {
    try { await ses.clearCache(); } catch (e) {}
  }
  lastTrim = Date.now();
}

async function startServer() {
  const extra = (req, res, u) => {
    const p = u.pathname;
    if (p === '/pc/intro.ogg') { server.sendFile(req, res, DIRS.intro); return true; }
    if (p.startsWith('/thumbs/')) {
      const f = path.join(THUMBS, path.basename(decodeURIComponent(p.slice(8))));
      server.sendFile(req, res, f); return true;
    }
    if (p.startsWith('/books/')) {
      // Libros y mangas abiertos (caché de la app)
      const base = path.join(DATA, 'cache', 'books');
      const f = path.normalize(path.join(base, decodeURIComponent(p.slice(7))));
      if (!f.startsWith(path.normalize(base))) { res.writeHead(403); res.end(); return true; }
      server.sendFile(req, res, f); return true;
    }
    if (p.startsWith('/pc/ejs/')) {
      // EmulatorJS y sus núcleos (vienen dentro del instalador)
      const f = path.normalize(path.join(DIRS.ejs, decodeURIComponent(p.slice(8))));
      if (!f.startsWith(path.normalize(DIRS.ejs))) { res.writeHead(403); res.end(); return true; }
      server.sendFile(req, res, f, { 'Cross-Origin-Resource-Policy': 'same-origin' }); return true;
    }
    if (p.startsWith('/pc/audiofix/')) { serveAudioFix(req, res, path.basename(p, '.ts')); return true; }
    if (p === '/pc/vendor/hls.min.js') { server.sendFile(req, res, require.resolve('hls.js/dist/hls.min.js')); return true; }
    if (p === '/pc/vendor/mpegts.js') { server.sendFile(req, res, require.resolve('mpegts.js/dist/mpegts.js')); return true; }
    return false;
  };
  srv = await server.start(APP_PORT, { www: DIRS.www, pc: DIRS.pc, net: NET }, extra, SESSION);
}

function createWindow() {
  const wa = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1600, wa.width), height: Math.min(900, wa.height), minWidth: 900, minHeight: 560,
    backgroundColor: '#0D0C0B', autoHideMenuBar: true, show: false, icon: iconPath(), title: 'MiVibra TV',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: false, sandbox: false, nodeIntegration: false, spellcheck: false, backgroundThrottling: true }
  });
  // Bajo consumo (patrón Xuper Desktop): en reposo la ventana se estrangula; solo
  // mientras hay audio/vídeo reproduciéndose se mantiene activa para no cortar la señal.
  const setMediaActive = (active) => { try { if (win && !win.isDestroyed()) win.webContents.setBackgroundThrottling(!active); } catch (e) {} };
  win.webContents.on('media-started-playing', () => setMediaActive(true));
  win.webContents.on('media-paused', () => setMediaActive(false));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (!url.startsWith(BASE)) { ev.preventDefault(); shell.openExternal(url); } });
  win.on('closed', () => { win = null; for (const w of [playerWin, gameWin]) if (w && !w.isDestroyed()) w.close(); });
  win.loadURL(BASE + '/index.html');
}

// Seguridad: sin <webview>, permisos solo los necesarios (pantalla completa, micrófono para búsqueda por voz)
app.on('web-contents-created', (e, c) => {
  c.on('will-attach-webview', (ev) => ev.preventDefault());
});
app.whenReady().then(async () => {
  for (const s of [session.defaultSession, session.fromPartition('persist:player')]) {
    s.setPermissionRequestHandler((wc, perm, cb) => cb(['fullscreen', 'media', 'clipboard-sanitized-write', 'pointerLock'].includes(perm)));
    // Cámara del equipo para los juegos de Movimiento (también dentro del iframe del juego).
    s.setPermissionCheckHandler((wc, perm) => ['fullscreen', 'media', 'clipboard-sanitized-write', 'pointerLock', 'videoCapture', 'audioCapture'].includes(perm));
  }
  // Cabeceras de cada señal (identificación y página de origen que piden algunos servidores)
  session.fromPartition('persist:player').webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    const h = d.requestHeaders;
    if (!/^http:\/\/localhost:/.test(d.url)) {
      if (playerHeaders.ua) h['User-Agent'] = playerHeaders.ua;
      if (playerHeaders.ref) h.Referer = playerHeaders.ref;
    }
    cb({ requestHeaders: h });
  });
  try { await startServer(); }
  catch (e) {
    dialog.showErrorBox('MiVibra TV', 'No se pudo iniciar (el puerto ' + APP_PORT + ' está ocupado). Cierra otras copias de MiVibra TV e inténtalo de nuevo.\n\n' + errMsg(e));
    app.quit(); return;
  }
  createWindow();
  // Revisión periódica de memoria (solo actúa en reposo y con consumo alto).
  trimTimer = setInterval(() => { trimMemory(false).catch(() => {}); }, TRIM_EVERY);
  if (trimTimer.unref) trimTimer.unref();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  try { if (trimTimer) clearInterval(trimTimer); } catch (e) {}
  try { if (thumbIdle) clearTimeout(thumbIdle); } catch (e) {}
  try { if (ocrWorker) ocrWorker.terminate(); } catch (e) {}
});

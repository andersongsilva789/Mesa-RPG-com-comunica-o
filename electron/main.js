'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  desktopCapturer,
  ipcMain,
  Menu,
  nativeTheme,
  protocol,
  safeStorage,
  session,
  shell
} = require('electron');

const ESQUEMA = 'mesa';
const APP_BUILD = '2.2.0';
let pendingScreenChoice = null; // { sourceId, includeAudio }
const WEB_ROOT = path.resolve(__dirname, '..', 'mesa-rpg-online');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

// Permite autoplay para a trilha sonora sincronizada P2P sem exigir clique extra
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Registra o esquema local seguro (mesa://app/) para habilitar Microfone WebRTC,
// Clipboard, localStorage persistente e cópia correta do ID da sala
protocol.registerSchemesAsPrivileged([
  {
    scheme: ESQUEMA,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
]);

const PERMISSOES_PERMITIDAS = new Set([
  'media',
  'microphone',
  'audioCapture',
  'display-capture',
  'window-management',
  'speaker-selection',
  'mediaKeySystem',
  'clipboard-read',
  'clipboard-sanitized-write',
  'fullscreen'
]);

function configurarProtocoloLocal() {
  protocol.handle(ESQUEMA, async (request) => {
    const url = new URL(request.url);
    let caminhoRel = decodeURIComponent(url.pathname || '/');
    if (caminhoRel === '/' || caminhoRel === '') caminhoRel = '/index.html';

    // Remove barra inicial para resolver relativo à pasta mesa-rpg-online
    const normalizado = path.normalize(caminhoRel).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
    const caminhoAbsoluto = path.resolve(WEB_ROOT, normalizado);

    // Proteção contra path traversal fora de mesa-rpg-online
    if (caminhoAbsoluto !== WEB_ROOT && !caminhoAbsoluto.startsWith(WEB_ROOT + path.sep)) {
      return new Response('Acesso negado', { status: 403 });
    }

    try {
      const dados = await fs.promises.readFile(caminhoAbsoluto);
      const ext = path.extname(caminhoAbsoluto).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      return new Response(dados, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          Pragma: 'no-cache'
        }
      });
    } catch (err) {
      return new Response('Arquivo não encontrado', { status: 404 });
    }
  });
}

function configurarSessaoEMidia() {
  const ses = session.defaultSession;

  // Garante permissão de microfone/mídia para o canal de voz WebRTC/PeerJS
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(PERMISSOES_PERMITIDAS.has(permission));
  });

  ses.setPermissionCheckHandler((_webContents, permission) => {
    return PERMISSOES_PERMITIDAS.has(permission);
  });

  // Handler moderno para getDisplayMedia no Electron (respeita a fonte escolhida no modal e loopback de áudio no Windows)
  if (typeof ses.setDisplayMediaRequestHandler === 'function') {
    ses.setDisplayMediaRequestHandler(async (_request, callback) => {
      try {
        const choice = pendingScreenChoice || {};
        pendingScreenChoice = null;
        const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
        const alvo = (choice.sourceId && sources.find((s) => s.id === choice.sourceId))
          || sources.find((s) => s.id.startsWith('screen:'))
          || sources[0];
        if (!alvo) {
          callback({});
          return;
        }
        const resposta = { video: alvo };
        if (choice.includeAudio) {
          resposta.audio = 'loopback';
        }
        callback(resposta);
      } catch (e) {
        callback({});
      }
    });
  }

  // Garante Referer HTTP válido para o YouTube IFrame Player API tocar dentro do app desktop
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['https://*.youtube.com/*', 'https://*.youtube-nocookie.com/*'] },
    (details, callback) => {
      const headers = Object.assign({}, details.requestHeaders);
      if (!headers.Referer || !headers.Referer.startsWith('http')) {
        headers.Referer = 'https://mesa-rpg.local/';
      }
      callback({ requestHeaders: headers });
    }
  );
}

function criarJanelaPrincipal() {
  // Força tema escuro estilo Discord na barra de título nativa e controles do Windows
  nativeTheme.themeSource = 'dark';
  Menu.setApplicationMenu(null);

  const win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: `Mesa RPG Online P2P — D&D 5e / 2024 (v${APP_BUILD})`,
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: '#141517',
    autoHideMenuBar: true,
    darkTheme: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // Evita cortar voz WebRTC ou trilha sonora quando o usuário alterna para outra janela
      backgroundThrottling: false
    }
  });

  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    win.show();
  });

  // Abre links externos no navegador padrão do Windows
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Atalhos de conveniência (F11 tela cheia, Ctrl+Shift+I / F12 DevTools)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.key === 'F12' || ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i')) {
      event.preventDefault();
      win.webContents.toggleDevTools();
    }
  });

  win.loadURL(`${ESQUEMA}://app/index.html?v=${APP_BUILD}`);
  return win;
}

app.whenReady().then(async () => {
  // Limpa apenas o cache HTTP do Chromium ao abrir para garantir que arquivos
  // atualizados do .exe nunca fiquem presos em cache antigo (preserva localStorage e IndexedDB)
  try {
    await session.defaultSession.clearCache();
  } catch (e) {}

  configurarProtocoloLocal();
  configurarSessaoEMidia();

  // Criptografia local nativa do sistema operacional (DPAPI no Windows) via safeStorage
  ipcMain.handle('mesa:safe-storage-available', () => {
    try {
      return !!(safeStorage && safeStorage.isEncryptionAvailable());
    } catch (e) {
      return false;
    }
  });
  ipcMain.handle('mesa:safe-encrypt', (_event, plainText) => {
    try {
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) return null;
      const buf = safeStorage.encryptString(String(plainText ?? ''));
      return buf.toString('base64');
    } catch (e) {
      return null;
    }
  });
  ipcMain.handle('mesa:safe-decrypt', (_event, cipherBase64) => {
    try {
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) return null;
      const buf = Buffer.from(String(cipherBase64 || ''), 'base64');
      return safeStorage.decryptString(buf);
    } catch (e) {
      return null;
    }
  });

  // Captura nativa de telas e janelas para Transmissão de Tela (Parte B)
  ipcMain.handle('mesa:get-screen-sources', async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 },
        fetchWindowIcons: false
      });
      return sources.map((s) => ({
        id: s.id,
        name: s.name || 'Tela',
        kind: s.id.startsWith('screen:') ? 'screen' : 'window',
        thumbnail: s.thumbnail ? s.thumbnail.toDataURL() : ''
      }));
    } catch (e) {
      return [];
    }
  });

  ipcMain.handle('mesa:prepare-screen-source', (_event, opts) => {
    pendingScreenChoice = {
      sourceId: opts && opts.sourceId ? String(opts.sourceId) : '',
      includeAudio: !!(opts && opts.includeAudio)
    };
    return true;
  });

  criarJanelaPrincipal();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      criarJanelaPrincipal();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

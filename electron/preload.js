'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mesaDesktop', {
  isElectron: true,
  platform: process.platform,
  isSafeStorageAvailable: () => ipcRenderer.invoke('mesa:safe-storage-available'),
  safeEncrypt: (plainText) => ipcRenderer.invoke('mesa:safe-encrypt', plainText),
  safeDecrypt: (cipherBase64) => ipcRenderer.invoke('mesa:safe-decrypt', cipherBase64),
  getScreenSources: () => ipcRenderer.invoke('mesa:get-screen-sources'),
  prepareScreenSource: (opts) => ipcRenderer.invoke('mesa:prepare-screen-source', opts)
});

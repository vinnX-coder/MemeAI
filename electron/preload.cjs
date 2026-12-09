const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('memeaiDesktop', {
  appName: 'MemeAI',
  isDesktop: true,
  getAppInfo: () => ipcRenderer.invoke('memeai:get-app-info'),
  fetchMarketTokens: (heldPositions) => ipcRenderer.invoke('memeai:fetch-market-tokens', heldPositions),
fetchTokenCandles: (args) => ipcRenderer.invoke('memeai:fetch-token-candles', args),
  getAiStatus: () => ipcRenderer.invoke('memeai:ai-status'),
  saveAiApiKey: (apiKey) => ipcRenderer.invoke('memeai:save-ai-key', apiKey),
  clearAiApiKey: () => ipcRenderer.invoke('memeai:clear-ai-key'),
  askAi: (args) => ipcRenderer.invoke('memeai:ask-ai', args),
  getTradeDecision: (context) => ipcRenderer.invoke('memeai:trade-decision', context),
  getUpdateStatus: () => ipcRenderer.invoke('memeai:get-update-status'),
  checkForUpdates: () => ipcRenderer.invoke('memeai:check-for-updates'),
  installUpdate: () => ipcRenderer.invoke('memeai:install-update'),
  openUpdateReleases: () => ipcRenderer.invoke('memeai:open-update-releases'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('memeai:update-status', listener);
    return () => ipcRenderer.removeListener('memeai:update-status', listener);
  }
});

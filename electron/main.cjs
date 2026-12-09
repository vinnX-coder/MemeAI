const { app, BrowserWindow, shell, ipcMain, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { autoUpdater } = require('electron-updater');
const { fetchPumpSwapMarkets, fetchTokenCandles } = require('./market-feed.cjs');
const { createAiBrain } = require('./ai-brain.cjs');

let aiBrain;

let mainWindow;
let updateDownloaded = false;
let updateCheckInFlight = false;
let lastUpdateStatus = { status: 'not-checked', message: 'No update check has run yet.' };
const updateConfigPath = path.join(__dirname, 'update-config.json');
let updateConfig = { provider: 'github', owner: '', repo: 'memeai-desktop' };
try {
  updateConfig = JSON.parse(fs.readFileSync(updateConfigPath, 'utf8'));
} catch (error) {
  console.error('Could not read MemeAI update configuration:', error);
}

const updatesConfigured = Boolean(
  updateConfig.provider === 'github' && updateConfig.owner && updateConfig.repo
);

function sendUpdateStatus(status, message = '', extra = {}) {
  const payload = { status, message, updatedAt: new Date().toISOString(), ...extra };
  lastUpdateStatus = payload;
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('memeai:update-status', payload);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#09090d',
    title: 'MemeAI',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const devUrl = 'http://127.0.0.1:5173';
  if (!app.isPackaged) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

function configureAutoUpdates() {
  // Updates are downloaded in the background, but are installed only after the user
  // explicitly selects "Restart & install" in Settings.
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus('checking', 'Checking the official MemeAI GitHub release channel…');
  });
  autoUpdater.on('update-available', (info) => {
    updateDownloaded = false;
    sendUpdateStatus('available', `MemeAI ${info.version} is available. Downloading it in the background…`, { version: info.version, percent: 0 });
  });
  autoUpdater.on('update-not-available', (info) => {
    updateDownloaded = false;
    sendUpdateStatus('current', `You're using the latest version of MemeAI (${info.version || app.getVersion()}).`);
  });
  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.max(0, Math.min(100, Number(progress.percent) || 0));
    sendUpdateStatus('downloading', `Downloading MemeAI update… ${Math.round(percent)}%`, { percent, bytesPerSecond: progress.bytesPerSecond || 0, transferred: progress.transferred || 0, total: progress.total || 0 });
  });
  autoUpdater.on('update-downloaded', (info) => {
    updateDownloaded = true;
    sendUpdateStatus('downloaded', `MemeAI ${info.version} has downloaded successfully. Restart to install it.`, { version: info.version, percent: 100 });
  });
  autoUpdater.on('update-cancelled', () => {
    updateDownloaded = false;
    sendUpdateStatus('cancelled', 'The update download was cancelled. You can check again at any time.');
  });
  autoUpdater.on('error', (error) => {
    updateCheckInFlight = false;
    const detail = error?.message || 'Unknown updater error';
    console.error('MemeAI updater error:', error);
    sendUpdateStatus('error', `MemeAI could not reach or download from its GitHub release channel. ${detail}`, { errorCode: error?.code || null });
  });

  if (app.isPackaged && updatesConfigured && process.platform === 'win32') {
    // The updater feed is embedded by electron-builder from electron-builder.config.cjs.
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch((error) => {
        console.error('MemeAI startup update check failed:', error);
        sendUpdateStatus('error', `Startup update check failed: ${error?.message || 'Unknown error'}`);
      });
    }, 3500);
  } else if (!app.isPackaged) {
    sendUpdateStatus('development', 'Developer copy detected. In-app updates become available after the first Windows installer is installed.');
  } else if (!updatesConfigured) {
    sendUpdateStatus('not-configured', 'The GitHub update repository is not configured.');
  }
}

ipcMain.handle('memeai:fetch-market-tokens', async (_event, heldPositions = []) => {
  try {
    const safePositions = Array.isArray(heldPositions) ? heldPositions.slice(0, 4).map((position) => ({
      id: String(position?.id || ''),
      address: String(position?.address || position?.id || ''),
      poolAddress: String(position?.poolAddress || ''),
      networkId: String(position?.networkId || 'solana'),
      dexChainId: String(position?.dexChainId || ''),
      provider: String(position?.provider || 'GeckoTerminal'),
      description: String(position?.description || ''),
      tokenUrl: String(position?.tokenUrl || ''),
      imageUrl: String(position?.imageUrl || '')
    })).filter((position) => position.id && position.poolAddress) : [];
    return await fetchPumpSwapMarkets(safePositions);
  } catch (error) {
    console.error('MemeAI market data request failed:', error);
    return { ok: false, message: error.message || 'Could not load live cross-chain meme-market data.' };
  }
});

ipcMain.handle('memeai:get-app-info', () => ({
  name: app.getName(),
  version: app.getVersion(),
  isPackaged: app.isPackaged,
  updatesConfigured,
  updateRepository: updatesConfigured ? `${updateConfig.owner}/${updateConfig.repo}` : null,
  releaseUrl: app.isPackaged && updatesConfigured ? `https://github.com/${encodeURIComponent(updateConfig.owner)}/${encodeURIComponent(updateConfig.repo)}/releases` : null,
  ai: aiBrain?.getStatus?.() || { connected: false, provider: 'OpenAI', model: 'gpt-6.2-sol', secureStorageAvailable: safeStorage.isEncryptionAvailable() }
}));

ipcMain.handle('memeai:fetch-token-candles', async (_event, args = {}) => {
  try {
    const safeArgs = {
      networkId: String(args?.networkId || '').slice(0, 40),
      poolAddress: String(args?.poolAddress || '').slice(0, 150),
      tokenAddress: String(args?.tokenAddress || '').slice(0, 150),
      timeframe: String(args?.timeframe || '')
    };

    if (!['5m', '15m', '1h', '4h', '1D'].includes(safeArgs.timeframe)) {
      throw new Error('Unsupported chart timeframe.');
    }

    return await fetchTokenCandles(safeArgs);
  } catch (error) {
    console.error('MemeAI candle data request failed:', error);
    return {
      ok: false,
      message: error.message || 'Could not load token candle data.'
    };
  }
});
ipcMain.handle('memeai:get-update-status', () => lastUpdateStatus);

ipcMain.handle('memeai:open-update-releases', async () => {
  if (!updatesConfigured) return false;
  const url = `https://github.com/${encodeURIComponent(updateConfig.owner)}/${encodeURIComponent(updateConfig.repo)}/releases`;
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('memeai:check-for-updates', async () => {
  if (!app.isPackaged) {
    const result = { ok: false, status: 'development', message: 'This is a developer copy launched from the project folder. Install the first Windows setup from GitHub Releases once; future updates can then be installed from this Settings screen.' };
    sendUpdateStatus(result.status, result.message);
    return result;
  }
  if (process.platform !== 'win32') {
    const result = { ok: false, status: 'unsupported', message: 'The current MemeAI release channel is configured for Windows desktop builds.' };
    sendUpdateStatus(result.status, result.message);
    return result;
  }
  if (!updatesConfigured) {
    const result = { ok: false, status: 'not-configured', message: 'The GitHub update channel is not configured yet.' };
    sendUpdateStatus(result.status, result.message);
    return result;
  }
  if (updateDownloaded) return { ok: true, status: 'downloaded', message: 'An update is already downloaded and ready to install.' };
  if (updateCheckInFlight) return { ok: true, status: lastUpdateStatus.status, message: lastUpdateStatus.message };
  updateCheckInFlight = true;
  sendUpdateStatus('checking', 'Checking the official MemeAI GitHub release channel…');
  try {
    const result = await autoUpdater.checkForUpdates();
    if (result && result.isUpdateAvailable === false && lastUpdateStatus.status === 'checking') {
      sendUpdateStatus('current', `You're using the latest version of MemeAI (${app.getVersion()}).`);
    }
    return { ok: true, status: lastUpdateStatus.status, message: lastUpdateStatus.message };
  } catch (error) {
    const message = error?.message || 'Unknown update error';
    sendUpdateStatus('error', `Could not check the MemeAI GitHub release channel. ${message}`, { errorCode: error?.code || null });
    return { ok: false, status: 'error', message };
  } finally {
    updateCheckInFlight = false;
  }
});

ipcMain.handle('memeai:ai-status', () => aiBrain?.getStatus?.() || ({ connected: false, provider: 'OpenAI', model: 'gpt-6.2-sol', secureStorageAvailable: safeStorage.isEncryptionAvailable() }));

ipcMain.handle('memeai:save-ai-key', async (_event, apiKey) => {
  try {
    await aiBrain.validateApiKey(apiKey);
    return { ok: true, status: aiBrain.saveApiKey(apiKey) };
  } catch (error) {
    return { ok: false, message: error.message || 'Could not verify the OpenAI API key.' };
  }
});

ipcMain.handle('memeai:clear-ai-key', () => {
  try {
    return { ok: true, status: aiBrain.clearApiKey() };
  } catch (error) {
    return { ok: false, message: error.message || 'Could not remove the API key.' };
  }
});

ipcMain.handle('memeai:ask-ai', async (_event, args) => {
  try {
    return { ok: true, ...(await aiBrain.askAssistant(args || {})) };
  } catch (error) {
    return { ok: false, message: error.message || 'MemeAI Assistant request failed.' };
  }
});

ipcMain.handle('memeai:trade-decision', async (_event, context) => {
  try {
    return { ok: true, decision: await aiBrain.getTradeDecision(context || {}) };
  } catch (error) {
    return { ok: false, message: error.message || 'AI trading decision failed.' };
  }
});

ipcMain.handle('memeai:install-update', () => {
  if (!app.isPackaged || !updatesConfigured || !updateDownloaded) return false;
  autoUpdater.quitAndInstall(false, true);
  return true;
});

app.whenReady().then(() => {
  aiBrain = createAiBrain({ app, safeStorage });
  createWindow();
  configureAutoUpdates();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

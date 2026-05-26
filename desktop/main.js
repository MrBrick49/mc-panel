const path = require('path');
const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require('electron');

let mainWindow = null;
let setupWindow = null;
let panelServer = null;
let panelRuntime = null;

const APP_ICON = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'app-icon.ico' : 'app-icon.png');

function getPanelBindingConfig(runtime) {
    const remoteAccess = runtime.settingsManager.getRemoteAccessConfig();

    if (remoteAccess.enabled) {
        return {
            host: '0.0.0.0',
            port: remoteAccess.port
        };
    }

    return {
        host: '127.0.0.1',
        port: 0
    };
}

function configureRuntimeEnvironment() {
    process.env.MC_PANEL_HOME = app.getPath('userData');

    if (!app.isPackaged) {
        process.env.MC_PANEL_ENV_FILE = path.join(__dirname, '..', '.env');
    } else {
        delete process.env.MC_PANEL_ENV_FILE;
    }
}

function getPanelRuntime() {
    if (!panelRuntime) {
        configureRuntimeEnvironment();
        panelRuntime = require(path.join(__dirname, '..', 'server.js'));
    }

    return panelRuntime;
}

function createMainWindow(port) {
    mainWindow = new BrowserWindow({
        width: 1480,
        height: 960,
        minWidth: 900,
        minHeight: 640,
        backgroundColor: '#06110f',
        autoHideMenuBar: true,
        title: 'MC Panel',
        icon: APP_ICON,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });

    mainWindow.loadURL(`http://127.0.0.1:${port}`);

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function createSetupWindow() {
    if (setupWindow) {
        setupWindow.focus();
        return;
    }

    setupWindow = new BrowserWindow({
        width: 560,
        height: 720,
        minWidth: 520,
        minHeight: 680,
        resizable: false,
        maximizable: false,
        minimizable: true,
        fullscreenable: false,
        autoHideMenuBar: true,
        backgroundColor: '#06110f',
        title: 'MC Panel Einrichtung',
        icon: APP_ICON,
        webPreferences: {
            preload: path.join(__dirname, 'setup-preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });

    setupWindow.loadFile(path.join(__dirname, 'setup.html'));
    setupWindow.on('closed', () => {
        setupWindow = null;
    });
}

async function startPanelIfNeeded() {
    const runtime = getPanelRuntime();
    await runtime.settingsManager.ensureLoaded();

    if (!panelServer || !panelServer.listening) {
        panelServer = await runtime.startPanelServer(getPanelBindingConfig(runtime));
    }

    const address = panelServer.address();
    if (!address || typeof address !== 'object') {
        throw new Error('Panel-Port konnte nicht ermittelt werden.');
    }

    return address.port;
}

async function launchMainWindow() {
    const port = await startPanelIfNeeded();

    if (setupWindow) {
        setupWindow.close();
    }

    if (mainWindow) {
        mainWindow.focus();
        return;
    }

    createMainWindow(port);
}

async function bootDesktopApp() {
    const runtime = getPanelRuntime();
    await runtime.settingsManager.ensureLoaded();

    if (runtime.settingsManager.requiresSetup()) {
        createSetupWindow();
        return;
    }

    await launchMainWindow();
}

ipcMain.handle('setup:submit', async (_event, payload = {}) => {
    const runtime = getPanelRuntime();
    await runtime.settingsManager.ensureLoaded();

    if (!runtime.settingsManager.requiresSetup()) {
        await launchMainWindow();
        return { ok: true, alreadyConfigured: true };
    }

    const password = typeof payload.password === 'string' ? payload.password.trim() : '';
    const confirmPassword = typeof payload.confirmPassword === 'string' ? payload.confirmPassword.trim() : '';
    const curseforgeApiKey = typeof payload.curseforgeApiKey === 'string' ? payload.curseforgeApiKey.trim() : '';

    if (password.length < 6) {
        return { ok: false, message: 'Bitte ein Passwort mit mindestens 6 Zeichen festlegen.' };
    }

    if (password !== confirmPassword) {
        return { ok: false, message: 'Die Passwörter stimmen nicht überein.' };
    }

    await runtime.settingsManager.initialize({ password, curseforgeApiKey });
    await launchMainWindow();
    return { ok: true };
});

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (setupWindow) {
            setupWindow.focus();
            return;
        }

        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    });

    app.whenReady().then(async () => {
        Menu.setApplicationMenu(null);

        try {
            await bootDesktopApp();
        } catch (err) {
            dialog.showErrorBox(
                'MC Panel konnte nicht gestartet werden',
                `${err.message}\n\nPrüfe Java, Ports und Schreibrechte.`
            );
            app.quit();
        }
    });
}

app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length > 0) return;

    try {
        await bootDesktopApp();
    } catch (err) {
        dialog.showErrorBox('MC Panel konnte nicht aktiviert werden', err.message);
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('before-quit', () => {
    if (panelServer && panelServer.listening) {
        panelServer.close();
    }
});

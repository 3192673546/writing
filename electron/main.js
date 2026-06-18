const path = require('path');
const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const { startServer } = require('../server/index');
const { APP_DATA_FOLDER, DEFAULT_SERVER_HOST } = require('../server/app-config');
const { WINDOW_DEFINITIONS } = require('./window-config');
const { exportPreviewPdf } = require('./pdf-export');
const { createExternalFilePayload, findMarkdownFileArg } = require('./external-file');

let serverHandle = null;
const windows = {
    editor: null,
    admin: null
};
let isQuitting = false;
let pendingExternalFilePath = findMarkdownFileArg(process.argv);
const hasSingleInstanceLock = app.requestSingleInstanceLock();

function registerIpcHandlers() {
    ipcMain.handle('writing:export-pdf', async (event, payload) => {
        const sourceWindow = BrowserWindow.fromWebContents(event.sender);
        return exportPreviewPdf(payload, sourceWindow);
    });

    ipcMain.handle('writing:get-launch-file', async () => {
        if (!pendingExternalFilePath) {
            return null;
        }

        const filePath = pendingExternalFilePath;
        pendingExternalFilePath = '';
        return createExternalFilePayload(filePath);
    });
}

function createManagedWindow(windowKey, baseUrl) {
    const definition = WINDOW_DEFINITIONS[windowKey];
    if (!definition) {
        throw new Error(`Unknown window key: ${windowKey}`);
    }

    const existingWindow = windows[windowKey];
    if (existingWindow && !existingWindow.isDestroyed()) {
        existingWindow.focus();
        return existingWindow;
    }

    const nextWindow = new BrowserWindow(definition.options);

    nextWindow.once('ready-to-show', () => {
        nextWindow.show();
    });

    nextWindow.on('closed', () => {
        windows[windowKey] = null;
    });

    windows[windowKey] = nextWindow;
    nextWindow.loadURL(`${baseUrl}${definition.route}`);
    return nextWindow;
}

function showExternalFileError(error) {
    const message = error && error.message ? error.message : String(error);
    dialog.showErrorBox('打开 Markdown 文件失败', message);
}

function sendPendingExternalFileToEditor(editorWindow) {
    if (!pendingExternalFilePath || !editorWindow || editorWindow.isDestroyed()) {
        return;
    }

    const filePath = pendingExternalFilePath;
    pendingExternalFilePath = '';

    try {
        editorWindow.webContents.send('writing:external-file-opened', createExternalFilePayload(filePath));
    } catch (error) {
        showExternalFileError(error);
    }
}

function openExternalMarkdownFile(filePath) {
    if (!filePath) {
        return;
    }

    pendingExternalFilePath = filePath;

    if (!serverHandle) {
        return;
    }

    const editorWindow = createManagedWindow('editor', serverHandle.baseUrl);
    if (editorWindow.webContents.isLoadingMainFrame()) {
        editorWindow.webContents.once('did-finish-load', () => {
            sendPendingExternalFileToEditor(editorWindow);
        });
        return;
    }

    sendPendingExternalFileToEditor(editorWindow);
}

function setAppMenu() {
    const template = [
        {
            label: '窗口',
            submenu: [
                {
                    label: '编辑器',
                    click: () => {
                        if (!serverHandle) {
                            return;
                        }
                        createManagedWindow('editor', serverHandle.baseUrl);
                    }
                },
                {
                    label: '管理界面',
                    click: () => {
                        if (!serverHandle) {
                            return;
                        }
                        createManagedWindow('admin', serverHandle.baseUrl);
                    }
                },
                { type: 'separator' },
                { label: '刷新', role: 'reload' },
                { label: '开发者工具', role: 'toggleDevTools' }
            ]
        },
        {
            label: '应用',
            submenu: [
                { label: '退出', role: 'quit' }
            ]
        }
    ];

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
}

async function boot() {
    const staticDir = path.resolve(__dirname, '..');
    const dataDir = path.join(app.getPath('appData'), APP_DATA_FOLDER);

    serverHandle = await startServer({
        host: DEFAULT_SERVER_HOST,
        port: 0,
        staticDir,
        dataDir,
        openBrowser: false
    });

    setAppMenu();
    createManagedWindow('editor', serverHandle.baseUrl);
}

if (!hasSingleInstanceLock) {
    app.quit();
} else {
    app.whenReady().then(() => {
        registerIpcHandlers();
        boot().catch((err) => {
            const message = err && err.message ? err.message : String(err);
            dialog.showErrorBox('Writing 启动失败', message);
            app.quit();
        });
    });

    app.on('second-instance', (_event, argv) => {
        const filePath = findMarkdownFileArg(argv);
        if (filePath) {
            openExternalMarkdownFile(filePath);
            return;
        }

        if (serverHandle) {
            createManagedWindow('editor', serverHandle.baseUrl);
        }
    });
}

app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (findMarkdownFileArg([filePath])) {
        openExternalMarkdownFile(filePath);
    }
});

app.on('activate', () => {
    if (!serverHandle) {
        return;
    }

    if (BrowserWindow.getAllWindows().length === 0) {
        createManagedWindow('editor', serverHandle.baseUrl);
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('before-quit', (event) => {
    if (isQuitting || !serverHandle || !serverHandle.server) {
        return;
    }

    event.preventDefault();
    isQuitting = true;

    serverHandle.server.close(() => {
        app.quit();
    });
});

"use strict";

const fs = require("fs");
const path = require("path");
const childProcess = require("child_process");
const { app, BrowserWindow, ipcMain } = require("electron");
const { startServer } = require("../server/index");
const { exportPreviewPdf } = require("../electron/pdf-export");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const CACHE_ROOT = path.join(PROJECT_ROOT, ".cache");
const DEFAULT_DATA_DIR = path.join(CACHE_ROOT, "ui-click-smoke-data");
const DEFAULT_ARTIFACT_DIR = path.join(CACHE_ROOT, "ui-click-smoke-artifacts");
const DEFAULT_TIMEOUT_MS = 45000;
const UI_CLICK_PRELOAD = path.join(__dirname, "ui-click-preload.js");
const OFFSCREEN_WINDOW_POSITION = -32000;

function parseArgs(argv) {
    return {
        keepOutput: argv.includes("--keep-output"),
        dataDir: DEFAULT_DATA_DIR,
        artifactDir: DEFAULT_ARTIFACT_DIR,
        timeoutMs: DEFAULT_TIMEOUT_MS,
        showWindow: argv.includes("--show-window")
    };
}

function applyBackgroundWindowPlacement(windowOptions, showWindow) {
    if (showWindow) {
        return windowOptions;
    }

    return Object.assign({}, windowOptions, {
        show: true,
        skipTaskbar: true,
        x: OFFSCREEN_WINDOW_POSITION,
        y: OFFSCREEN_WINDOW_POSITION
    });
}

function assertInsideCache(targetPath) {
    const resolvedTarget = path.resolve(targetPath);
    const resolvedCache = path.resolve(CACHE_ROOT);
    if (resolvedTarget !== resolvedCache && !resolvedTarget.startsWith(`${resolvedCache}${path.sep}`)) {
        throw new Error(`Refusing to remove path outside project cache: ${resolvedTarget}`);
    }
}

function resetDir(dirPath) {
    assertInsideCache(dirPath);
    fs.rmSync(dirPath, { recursive: true, force: true });
}

function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function createPrintDialogWatchdog(log) {
    const command = "$p = Get-Process | Where-Object { $_.MainWindowTitle -like '*Electron*打印*' -or $_.MainWindowTitle -like '*Electron*Print*' }; if ($p) { $p | Select-Object Id,ProcessName,MainWindowTitle | ConvertTo-Json -Compress }";
    const timer = setInterval(() => {
        childProcess.execFile("powershell.exe", ["-NoProfile", "-Command", command], { windowsHide: true }, (error, stdout) => {
            const output = stdout && stdout.trim();
            if (!output) return;
            log("Unexpected system print dialog detected", { windows: output });
            app.exit(1);
        });
    }, 1000);
    return function stopPrintDialogWatchdog() {
        clearInterval(timer);
    };
}

function createLogger(logPath) {
    return function log(message, details) {
        const suffix = details === undefined ? "" : ` ${JSON.stringify(details)}`;
        const line = `[${new Date().toISOString()}] ${message}${suffix}`;
        console.log(line);
        fs.appendFileSync(logPath, `${line}\n`, "utf8");
    };
}

async function waitForJs(windowHandle, expression, timeoutMs, label) {
    const startedAt = Date.now();
    let lastError = "";
    while (Date.now() - startedAt < timeoutMs) {
        try {
            const result = await windowHandle.webContents.executeJavaScript(expression, true);
            if (result) return result;
        } catch (error) {
            lastError = error && error.message ? error.message : String(error);
        }
        await sleep(100);
    }
    throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError}` : ""}`);
}

async function waitForEditorReady(windowHandle, timeoutMs) {
    return waitForJs(windowHandle, `
        Boolean(window.editor && window.MathJax && document.querySelector("#wmd-input") && document.querySelector("#wmd-preview"))
    `, timeoutMs, "editor ready");
}

async function waitForAdminReady(windowHandle, timeoutMs) {
    return waitForJs(windowHandle, `
        Boolean(document.querySelector("#documentsBody") && document.querySelector("#folderList") && document.querySelector("#docSearch"))
    `, timeoutMs, "admin ready");
}

async function installDialogOverrides(windowHandle) {
    await windowHandle.webContents.executeJavaScript(`
        window.__uiClickAlerts = [];
        window.alert = function(message) {
            window.__uiClickAlerts.push(String(message));
        };
        window.confirm = function() {
            return true;
        };
        true;
    `, true);
}

async function waitForPdfBridgeReady(windowHandle, timeoutMs) {
    return waitForJs(windowHandle, `
        Boolean(window.WritingDesktop && typeof window.WritingDesktop.exportPdf === "function")
    `, timeoutMs, "PDF export bridge ready");
}

async function elementPoint(windowHandle, selector) {
    const encodedSelector = JSON.stringify(selector);
    return windowHandle.webContents.executeJavaScript(`
        (function() {
            var element = document.querySelector(${encodedSelector});
            if (!element) {
                throw new Error("Element not found: " + ${encodedSelector});
            }
            element.scrollIntoView({ block: "center", inline: "center" });
            var rect = element.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) {
                throw new Error("Element is not visible: " + ${encodedSelector});
            }
            if (element.disabled) {
                throw new Error("Element is disabled: " + ${encodedSelector});
            }
            return {
                x: Math.round(rect.left + rect.width / 2),
                y: Math.round(rect.top + rect.height / 2)
            };
        })();
    `, true);
}

async function clickSelector(windowHandle, selector) {
    const point = await elementPoint(windowHandle, selector);
    windowHandle.webContents.sendInputEvent({ type: "mouseMove", x: point.x, y: point.y });
    windowHandle.webContents.sendInputEvent({ type: "mouseDown", x: point.x, y: point.y, button: "left", clickCount: 1 });
    windowHandle.webContents.sendInputEvent({ type: "mouseUp", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await sleep(120);
}

async function rightClickSelector(windowHandle, selector) {
    const point = await elementPoint(windowHandle, selector);
    windowHandle.webContents.sendInputEvent({ type: "mouseMove", x: point.x, y: point.y });
    windowHandle.webContents.sendInputEvent({ type: "mouseDown", x: point.x, y: point.y, button: "right", clickCount: 1 });
    windowHandle.webContents.sendInputEvent({ type: "mouseUp", x: point.x, y: point.y, button: "right", clickCount: 1 });
    await sleep(120);
}

async function setInputValue(windowHandle, selector, value) {
    const encodedSelector = JSON.stringify(selector);
    const encodedValue = JSON.stringify(value);
    await clickSelector(windowHandle, selector);
    await windowHandle.webContents.executeJavaScript(`
        (function() {
            var element = document.querySelector(${encodedSelector});
            if (!element) {
                throw new Error("Input not found: " + ${encodedSelector});
            }
            element.value = ${encodedValue};
            element.dispatchEvent(new Event("input", { bubbles: true }));
            element.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
        })();
    `, true);
    await sleep(80);
}

async function setEditorContent(windowHandle, content) {
    const encodedContent = JSON.stringify(content);
    await clickSelector(windowHandle, "#wmd-input");
    await windowHandle.webContents.executeJavaScript(`
        (function() {
            var textarea = document.querySelector("#wmd-input");
            textarea.value = ${encodedContent};
            localStorage.setItem("writing", ${encodedContent});
            textarea.dispatchEvent(new Event("input", { bubbles: true }));
            if (window.editor && typeof window.editor.refreshPreview === "function") {
                window.editor.refreshPreview();
            }
            return true;
        })();
    `, true);
}

async function waitForPreviewMath(windowHandle, timeoutMs) {
    return waitForJs(windowHandle, `
        (function() {
            var preview = document.querySelector("#wmd-preview");
            if (!preview || preview.innerHTML.length < 100) return false;
            var mathNodes = preview.querySelectorAll(".MathJax, .MathJax_Display, mjx-container, .mjx-noError, .MathJax_Error").length;
            return mathNodes > 0 ? { htmlLength: preview.innerHTML.length, mathNodeCount: mathNodes } : false;
        })();
    `, timeoutMs, "preview math render");
}

async function clickPreviewTextAndReadSelection(windowHandle, textNeedle) {
    const encodedNeedle = JSON.stringify(textNeedle);
    const point = await windowHandle.webContents.executeJavaScript(`
        (function() {
            var preview = document.querySelector("#wmd-preview");
            if (!preview) {
                throw new Error("Preview element not found");
            }
            var target = null;
            var rect = null;
            var walker = document.createTreeWalker(preview, NodeFilter.SHOW_TEXT, {
                acceptNode: function(node) {
                    return (node.nodeValue || "").indexOf(${encodedNeedle}) !== -1
                        ? NodeFilter.FILTER_ACCEPT
                        : NodeFilter.FILTER_REJECT;
                }
            });
            var textNode = walker.nextNode();
            if (textNode) {
                target = textNode.parentElement && textNode.parentElement.closest("p, h1, h2, h3, h4, h5, h6, li, blockquote, td, th");
                if (target) {
                    target.scrollIntoView({ block: "center", inline: "nearest" });
                    var start = textNode.nodeValue.indexOf(${encodedNeedle});
                    var range = document.createRange();
                    range.setStart(textNode, start);
                    range.setEnd(textNode, start + ${encodedNeedle}.length);
                    rect = Array.from(range.getClientRects()).find(function(item) {
                        return item.width > 0 && item.height > 0;
                    }) || range.getBoundingClientRect();
                    range.detach();
                }
            }
            if (!target || !rect || rect.width <= 0 || rect.height <= 0) {
                var blocks = Array.from(preview.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, blockquote, td, th"));
                target = blocks.find(function(block) {
                    return (block.innerText || block.textContent || "").indexOf(${encodedNeedle}) !== -1;
                });
                if (target) {
                    target.scrollIntoView({ block: "center", inline: "nearest" });
                    rect = target.getBoundingClientRect();
                }
            }
            if (!target) {
                throw new Error("Preview text not found: " + ${encodedNeedle});
            }
            if (rect.width <= 0 || rect.height <= 0) {
                throw new Error("Preview text target is not visible: " + ${encodedNeedle});
            }
            return {
                x: Math.round(rect.left + Math.max(1, rect.width / 2)),
                y: Math.round(rect.top + rect.height / 2),
                text: target.innerText || target.textContent || ""
            };
        })();
    `, true);

    windowHandle.webContents.sendInputEvent({ type: "mouseMove", x: point.x, y: point.y });
    windowHandle.webContents.sendInputEvent({ type: "mouseDown", x: point.x, y: point.y, button: "left", clickCount: 1 });
    windowHandle.webContents.sendInputEvent({ type: "mouseUp", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await sleep(180);

    return windowHandle.webContents.executeJavaScript(`
        (function() {
            var textarea = document.querySelector("#wmd-input");
            if (!textarea) {
                throw new Error("Editor textarea not found");
            }
            return {
                selectionStart: textarea.selectionStart,
                selectionEnd: textarea.selectionEnd,
                selectedText: textarea.value.slice(textarea.selectionStart, textarea.selectionEnd),
                scrollTop: textarea.scrollTop
            };
        })();
    `, true);
}

async function waitForOpenedUrl(openedUrls, predicate, timeoutMs, label) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
        const match = openedUrls.find(predicate);
        if (match) return match;
        await sleep(100);
    }
    throw new Error(`Timed out waiting for opened URL: ${label}`);
}

async function waitForFile(filePath, timeoutMs) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
        if (fs.existsSync(filePath) && fs.statSync(filePath).size > 1000) {
            return fs.statSync(filePath);
        }
        await sleep(100);
    }
    throw new Error(`Timed out waiting for file: ${filePath}`);
}

async function captureArtifacts(windowHandle, artifactDir, log) {
    ensureDir(artifactDir);
    const screenshotPath = path.join(artifactDir, "ui-click-final.png");
    const metaPath = path.join(artifactDir, "ui-click-meta.json");
    const image = await windowHandle.capturePage();
    fs.writeFileSync(screenshotPath, image.toPNG());
    fs.writeFileSync(metaPath, JSON.stringify({
        generatedAt: new Date().toISOString(),
        url: windowHandle.webContents.getURL(),
        screenshotPath
    }, null, 2), "utf8");
    log("UI click artifacts captured", { screenshotPath, metaPath });
}

async function closeServer(serverHandle) {
    if (!serverHandle || !serverHandle.server) return;
    await new Promise((resolve) => serverHandle.server.close(resolve));
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    resetDir(options.dataDir);
    resetDir(options.artifactDir);
    ensureDir(options.artifactDir);
    const log = createLogger(path.join(options.artifactDir, "ui-click-smoke.log"));
    const stopPrintDialogWatchdog = createPrintDialogWatchdog(log);

    let serverHandle = null;
    let windowHandle = null;
    let passed = false;
    let pendingPdfPath = "";
    const openedUrls = [];

    ipcMain.handle("ui-click:export-pdf", async (event, payload) => {
        if (!pendingPdfPath) {
            throw new Error("PDF automation output path is not set");
        }
        const sourceWindow = BrowserWindow.fromWebContents(event.sender);
        const nextPayload = Object.assign({}, payload, { automationOutputPath: payload.automationOutputPath || pendingPdfPath });
        return exportPreviewPdf(nextPayload, sourceWindow);
    });

    await app.whenReady();
    app.commandLine.appendSwitch("disable-http-cache");

    try {
        serverHandle = await startServer({
            host: "127.0.0.1",
            port: 0,
            staticDir: PROJECT_ROOT,
            dataDir: options.dataDir,
            openBrowser: false
        });

        log("UI click smoke server started", { baseUrl: serverHandle.baseUrl });

        const windowOptions = applyBackgroundWindowPlacement({
            width: 1440,
            height: 980,
            minWidth: 960,
            minHeight: 720,
            show: true,
            skipTaskbar: !options.showWindow,
            backgroundColor: "#ffffff",
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                preload: UI_CLICK_PRELOAD,
                backgroundThrottling: false,
                partition: "ui-click-smoke"
            },
            paintWhenInitiallyHidden: true
        }, options.showWindow);

        if (!options.showWindow) {
            log("Running UI click smoke window offscreen so real clicks render without covering the desktop.");
        }

        windowHandle = new BrowserWindow(windowOptions);

        windowHandle.webContents.setWindowOpenHandler(({ url }) => {
            openedUrls.push(url);
            log("Window open intercepted", { url });
            return { action: "deny" };
        });
        windowHandle.webContents.on("console-message", (_event, level, message) => {
            log("Renderer console", { level, message });
        });

        const docName = "ui-click-smoke.md";
        const folderName = `ui-folder-${Date.now()}`;
        const editorContent = [
            "# UI Click Smoke",
            "",
            "This file is saved through real UI controls.",
            "",
            "\\[",
            "a^2+b^2=c^2",
            "\\]",
            "",
            "21. 证明略。",
            "22.(1)a=1,b=2.(2) $ f=x^{T}Cx\\xlongequal{x=Qy}6y_{3}^{2} $, 其中 $ Q=\\left(\\begin{array}{ccc}\\frac{1}{\\sqrt{2}}&\\frac{1}{\\sqrt{3}}&\\frac{1}{\\sqrt{6}}\\\\-\\frac{1}{\\sqrt{2}}&\\frac{1}{\\sqrt{3}}&\\frac{1}{\\sqrt{6}}\\\\0&-\\frac{1}{\\sqrt{3}}&\\frac{2}{\\sqrt{6}}\\end{array}\\right) $"
        ].join("\n");

        await windowHandle.loadURL(`${serverHandle.baseUrl}/?uiClickSmoke=${Date.now()}`);
        await waitForEditorReady(windowHandle, options.timeoutMs);
        await installDialogOverrides(windowHandle);
        await waitForPdfBridgeReady(windowHandle, options.timeoutMs);
        log("Editor loaded");

        await clickSelector(windowHandle, "#helpicon");
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#help")).display !== "none"`, options.timeoutMs, "help panel visible");
        await clickSelector(windowHandle, "#closeicon");
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#help")).display === "none"`, options.timeoutMs, "help panel hidden");
        log("Help panel click path passed");

        await clickSelector(windowHandle, "#themeicon");
        await waitForJs(windowHandle, `document.body.classList.contains("dark-mode")`, options.timeoutMs, "editor dark mode enabled");
        await clickSelector(windowHandle, "#themeicon");
        await waitForJs(windowHandle, `!document.body.classList.contains("dark-mode")`, options.timeoutMs, "editor dark mode disabled");
        log("Editor theme click path passed");

        await setEditorContent(windowHandle, editorContent);
        const previewStats = await waitForPreviewMath(windowHandle, options.timeoutMs);
        log("Editor content rendered", previewStats);

        const previewSyncSelection = await clickPreviewTextAndReadSelection(windowHandle, "22.(1)");
        if (!previewSyncSelection.selectedText.includes("22.(1)a=1,b=2")) {
            throw new Error(`Preview click did not select the expected source line: ${JSON.stringify(previewSyncSelection)}`);
        }
        if (!previewSyncSelection.selectedText.includes("\\xlongequal{x=Qy}")) {
            throw new Error(`Preview click selected the wrong math source line: ${JSON.stringify(previewSyncSelection)}`);
        }
        log("Preview-to-editor source-line click path passed", previewSyncSelection);

        await clickSelector(windowHandle, "#saveicon");
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#saveModal")).display !== "none"`, options.timeoutMs, "save modal open");
        await waitForJs(windowHandle, `document.querySelector("#saveCurrent").disabled === true`, options.timeoutMs, "save current disabled for unnamed document");
        await setInputValue(windowHandle, "#docName", docName);
        await clickSelector(windowHandle, "#saveAs");
        await waitForJs(windowHandle, `window.currentDocName === ${JSON.stringify(docName)}`, options.timeoutMs, "document saved through save-as");
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#saveModal")).display === "none"`, options.timeoutMs, "save-as modal closed");
        log("Save-as click path passed", { docName });

        const pdfPath = path.join(options.artifactDir, "ui-click-export.pdf");
        pendingPdfPath = pdfPath;
        log("PDF export click start", { pdfPath });
        await clickSelector(windowHandle, "#pdficon");
        const pdfStats = await waitForFile(pdfPath, options.timeoutMs);
        log("PDF export click path passed", { pdfPath, bytes: pdfStats.size });

        openedUrls.length = 0;
        await clickSelector(windowHandle, "#adminicon");
        const adminUrl = await waitForOpenedUrl(openedUrls, (url) => url.includes("/admin.html"), options.timeoutMs, "admin page");
        await windowHandle.loadURL(adminUrl);
        await waitForAdminReady(windowHandle, options.timeoutMs);
        await installDialogOverrides(windowHandle);
        await waitForJs(windowHandle, `document.querySelector("#documentsBody").textContent.includes(${JSON.stringify(docName)})`, options.timeoutMs, "saved document visible in admin");
        log("Admin page opened from editor icon");

        await clickSelector(windowHandle, "#toggleDarkMode");
        await waitForJs(windowHandle, `document.body.classList.contains("dark-mode")`, options.timeoutMs, "admin dark mode enabled");
        await clickSelector(windowHandle, "#toggleDarkMode");
        await waitForJs(windowHandle, `!document.body.classList.contains("dark-mode")`, options.timeoutMs, "admin dark mode disabled");
        log("Admin theme click path passed");

        await setInputValue(windowHandle, "#docSearch", "ui-click");
        await waitForJs(windowHandle, `document.querySelector("#documentsBody").textContent.includes(${JSON.stringify(docName)})`, options.timeoutMs, "admin search keeps document visible");
        log("Admin search input path passed");

        await rightClickSelector(windowHandle, ".folder-panel");
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#folderContextMenu")).display !== "none"`, options.timeoutMs, "folder context menu visible");
        await clickSelector(windowHandle, `#folderContextMenu button[data-action="create-folder"]`);
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#nameDialogOverlay")).display !== "none"`, options.timeoutMs, "create folder dialog visible");
        await setInputValue(windowHandle, "#nameDialogInput", folderName);
        await clickSelector(windowHandle, "#nameDialogConfirm");
        await waitForJs(windowHandle, `Array.from(document.querySelectorAll("#folderList li")).some(function(item) { return decodeURIComponent(item.getAttribute("data-folder")) === ${JSON.stringify(folderName)}; })`, options.timeoutMs, "created folder visible");
        log("Folder create context-menu path passed", { folderName });

        const encodedDocName = encodeURIComponent(docName);
        const encodedFolderName = encodeURIComponent(folderName);
        await clickSelector(windowHandle, `#folderList li[data-folder="${encodeURIComponent("")}"]`);
        await waitForJs(windowHandle, `document.querySelector("#documentsBody").textContent.includes(${JSON.stringify(docName)})`, options.timeoutMs, "root document visible before copy");
        await clickSelector(windowHandle, `.doc-select[data-name="${encodedDocName}"]`);
        await waitForJs(windowHandle, `document.querySelector("#selectionStatus").textContent.includes("1")`, options.timeoutMs, "document selected");
        await clickSelector(windowHandle, "#copySelectedBtn");
        await waitForJs(windowHandle, `document.querySelector("#clipboardStatus").textContent.includes("复制")`, options.timeoutMs, "copy clipboard set");
        await clickSelector(windowHandle, `#folderList li[data-folder="${encodedFolderName}"]`);
        await waitForJs(windowHandle, `Array.from(document.querySelectorAll("#folderList li.active")).some(function(item) { return decodeURIComponent(item.getAttribute("data-folder")) === ${JSON.stringify(folderName)}; })`, options.timeoutMs, "created folder selected");
        await clickSelector(windowHandle, "#pasteBtn");
        await waitForJs(windowHandle, `document.querySelector("#documentsBody").textContent.includes("副本")`, options.timeoutMs, "copied document visible in target folder");
        log("Admin select/copy/paste click path passed");

        openedUrls.length = 0;
        await clickSelector(windowHandle, `#folderList li[data-folder="${encodeURIComponent("")}"]`);
        await waitForJs(windowHandle, `document.querySelector("#documentsBody").textContent.includes(${JSON.stringify(docName)})`, options.timeoutMs, "root folder document visible");
        await clickSelector(windowHandle, `button[data-action="open"][data-name="${encodedDocName}"]`);
        const editorUrl = await waitForOpenedUrl(openedUrls, (url) => url.includes(`doc=${encodedDocName}`), options.timeoutMs, "open document editor URL");
        await windowHandle.loadURL(editorUrl);
        await waitForEditorReady(windowHandle, options.timeoutMs);
        await installDialogOverrides(windowHandle);
        await waitForJs(windowHandle, `document.querySelector("#wmd-input").value.includes("UI Click Smoke")`, options.timeoutMs, "document content loaded in editor");
        log("Admin open-document click path passed");

        await setEditorContent(windowHandle, `${editorContent}\n\nSaved again through current-save.`);
        await clickSelector(windowHandle, "#saveicon");
        await waitForJs(windowHandle, `document.querySelector("#saveCurrent").disabled === false`, options.timeoutMs, "save current enabled");
        await clickSelector(windowHandle, "#saveCurrent");
        await waitForJs(windowHandle, `window.currentDocName === ${JSON.stringify(docName)}`, options.timeoutMs, "current document saved");
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#saveModal")).display === "none"`, options.timeoutMs, "save-current modal closed");
        log("Save-current click path passed");

        await windowHandle.loadURL(`${serverHandle.baseUrl}/admin.html?cleanup=${Date.now()}`);
        await waitForAdminReady(windowHandle, options.timeoutMs);
        await installDialogOverrides(windowHandle);
        await clickSelector(windowHandle, `button[data-action="delete"][data-name="${encodedDocName}"]`);
        await waitForJs(windowHandle, `!document.querySelector("#documentsBody").textContent.includes(${JSON.stringify(docName)})`, options.timeoutMs, "root document deleted");
        await clickSelector(windowHandle, `#folderList li[data-folder="${encodedFolderName}"]`);
        await rightClickSelector(windowHandle, `#folderList li[data-folder="${encodedFolderName}"]`);
        await waitForJs(windowHandle, `getComputedStyle(document.querySelector("#folderContextMenu")).display !== "none"`, options.timeoutMs, "folder delete context menu visible");
        await clickSelector(windowHandle, `#folderContextMenu button[data-action="delete-folder"]`);
        await waitForJs(windowHandle, `!Array.from(document.querySelectorAll("#folderList li")).some(function(item) { return decodeURIComponent(item.getAttribute("data-folder")) === ${JSON.stringify(folderName)}; })`, options.timeoutMs, "created folder deleted");
        log("Admin delete document/folder click paths passed");

        await captureArtifacts(windowHandle, options.artifactDir, log);
        passed = true;
        log("UI click smoke test passed");
    } finally {
        stopPrintDialogWatchdog();
        if (windowHandle && !windowHandle.isDestroyed()) {
            windowHandle.close();
        }
        await closeServer(serverHandle);
        ipcMain.removeHandler("ui-click:export-pdf");
        if (passed && !options.keepOutput) {
            resetDir(options.dataDir);
            resetDir(options.artifactDir);
        }
        app.exit(passed ? 0 : 1);
    }
}

main().catch((error) => {
    console.error(error && error.stack ? error.stack : String(error));
    app.exit(1);
});

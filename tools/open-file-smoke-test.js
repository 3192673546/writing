"use strict";

const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, ipcMain } = require("electron");
const { startServer } = require("../server/index");
const { createExternalFilePayload } = require("../electron/external-file");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const CACHE_ROOT = path.join(PROJECT_ROOT, ".cache");
const DEFAULT_OUTPUT_DIR = path.join(CACHE_ROOT, "open-file-smoke-test");
const DEFAULT_TIMEOUT_MS = 45000;
const OFFSCREEN_WINDOW_POSITION = -32000;
const PRELOAD_SCRIPT = path.join(PROJECT_ROOT, "electron", "preload.js");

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
    fs.mkdirSync(dirPath, { recursive: true });
}

function removeDir(dirPath) {
    assertInsideCache(dirPath);
    fs.rmSync(dirPath, { recursive: true, force: true });
}

function createLogger(logPath) {
    return function log(message, details) {
        const suffix = details === undefined ? "" : ` ${JSON.stringify(details)}`;
        const line = `[${new Date().toISOString()}] ${message}${suffix}`;
        console.log(line);
        fs.appendFileSync(logPath, `${line}\n`, "utf8");
    };
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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

async function closeServer(serverHandle) {
    if (!serverHandle || !serverHandle.server) return;
    await new Promise((resolve) => serverHandle.server.close(resolve));
}

async function main() {
    resetDir(DEFAULT_OUTPUT_DIR);

    const log = createLogger(path.join(DEFAULT_OUTPUT_DIR, "open-file-smoke-test.log"));
    const dataDir = path.join(DEFAULT_OUTPUT_DIR, "data");
    const samplePath = path.join(DEFAULT_OUTPUT_DIR, "external-open-sample.md");
    const sampleContent = [
        "# External Open Sample",
        "",
        "This content was loaded from a Markdown file path.",
        "",
        "\\[",
        "x^2+1",
        "\\]",
        "",
        "Inline code `$x$` should stay code."
    ].join("\n");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(samplePath, sampleContent, "utf8");

    let serverHandle = null;
    let windowHandle = null;
    let passed = false;

    ipcMain.handle("writing:get-launch-file", async () => createExternalFilePayload(samplePath));
    ipcMain.handle("writing:export-pdf", async () => ({ canceled: true }));

    await app.whenReady();
    app.commandLine.appendSwitch("disable-http-cache");

    try {
        serverHandle = await startServer({
            host: "127.0.0.1",
            port: 0,
            staticDir: PROJECT_ROOT,
            dataDir,
            openBrowser: false
        });
        log("Open-file smoke server started", { baseUrl: serverHandle.baseUrl });

        windowHandle = new BrowserWindow({
            width: 1440,
            height: 980,
            minWidth: 960,
            minHeight: 720,
            show: true,
            skipTaskbar: true,
            x: OFFSCREEN_WINDOW_POSITION,
            y: OFFSCREEN_WINDOW_POSITION,
            backgroundColor: "#ffffff",
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                preload: PRELOAD_SCRIPT,
                backgroundThrottling: false,
                partition: "open-file-smoke"
            }
        });

        windowHandle.webContents.on("console-message", (_event, level, message) => {
            log("Renderer console", { level, message });
        });

        await windowHandle.loadURL(`${serverHandle.baseUrl}/?openFileSmoke=${Date.now()}`);
        await waitForJs(windowHandle, `
            Boolean(window.editor && window.MathJax && document.querySelector("#wmd-input") && document.querySelector("#wmd-preview"))
        `, DEFAULT_TIMEOUT_MS, "editor ready");

        const result = await waitForJs(windowHandle, `
            (function() {
                var input = document.querySelector("#wmd-input");
                var preview = document.querySelector("#wmd-preview");
                if (!input || !preview) return false;
                if (input.value.indexOf("This content was loaded from a Markdown file path.") === -1) return false;
                var mathScriptCount = preview.querySelectorAll('script[type^="math/tex"]').length;
                var mathNodeCount = preview.querySelectorAll(".MathJax, .MathJax_Display, mjx-container").length;
                var codeText = preview.querySelector("code") ? preview.querySelector("code").textContent : "";
                if (mathScriptCount < 1 || mathNodeCount < 1 || codeText !== "$x$") return false;
                return {
                    inputLength: input.value.length,
                    mathScriptCount: mathScriptCount,
                    mathNodeCount: mathNodeCount,
                    currentDocName: window.currentDocName || null,
                    currentExternalFileName: window.currentExternalFileName || null,
                    codeText: codeText
                };
            })();
        `, DEFAULT_TIMEOUT_MS, "external Markdown file content loaded and rendered");

        if (result.currentDocName !== null) {
            throw new Error(`External file should not be treated as a saved server document: ${JSON.stringify(result)}`);
        }
        if (result.currentExternalFileName !== path.basename(samplePath)) {
            throw new Error(`External file name was not preserved: ${JSON.stringify(result)}`);
        }

        log("Open-file smoke test passed", result);
        passed = true;
    } finally {
        if (windowHandle && !windowHandle.isDestroyed()) {
            windowHandle.close();
        }
        await closeServer(serverHandle);
        if (passed) {
            removeDir(DEFAULT_OUTPUT_DIR);
        }
    }
}

main()
    .then(() => app.quit())
    .catch((error) => {
        console.error(error);
        app.exit(1);
    });

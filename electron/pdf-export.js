"use strict";

const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, dialog } = require("electron");

function safePdfFileName(name) {
    const base = String(name || "Writing 文档")
        .replace(/\.md$/i, "")
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
        .trim();
    return `${base || "Writing 文档"}.pdf`;
}

function normalizeExportHtml(html) {
    const value = typeof html === "string" ? html : "";
    if (!value.trim()) {
        throw new Error("没有可导出的预览内容");
    }
    return value;
}

function resolveAutomationPdfPath(filePath) {
    if (!filePath) {
        return "";
    }

    const resolved = path.resolve(String(filePath));
    const cacheRoot = path.resolve(path.join(__dirname, "..", ".cache"));
    if (resolved !== cacheRoot && !resolved.startsWith(`${cacheRoot}${path.sep}`)) {
        throw new Error("测试 PDF 输出路径必须位于项目 .cache 目录内");
    }
    return resolved;
}

function waitForPdfFonts(pdfWindow) {
    const fontReady = pdfWindow.webContents.executeJavaScript(`
        new Promise((resolve) => {
            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(resolve).catch(resolve);
                return;
            }
            resolve();
        });
    `, true);

    const timeout = new Promise((resolve) => {
        setTimeout(resolve, 2500);
    });

    return Promise.race([fontReady, timeout]);
}

async function exportPreviewPdf(payload, sourceWindow) {
    const html = normalizeExportHtml(payload && payload.html);
    const defaultFileName = safePdfFileName(payload && payload.defaultFileName);
    const automationPdfPath = resolveAutomationPdfPath(payload && payload.automationOutputPath);
    const defaultPath = path.join(app.getPath("documents"), defaultFileName);
    const owner = sourceWindow && !sourceWindow.isDestroyed() ? sourceWindow : undefined;
    let targetFilePath = automationPdfPath;

    if (!targetFilePath) {
        const saveResult = await dialog.showSaveDialog(owner, {
            title: "导出 PDF",
            defaultPath,
            filters: [
                { name: "PDF 文件", extensions: ["pdf"] }
            ]
        });

        if (saveResult.canceled || !saveResult.filePath) {
            return { canceled: true };
        }
        targetFilePath = saveResult.filePath;
    }

    const pdfWindow = new BrowserWindow({
        show: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            backgroundThrottling: false
        }
    });

    try {
        await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        await waitForPdfFonts(pdfWindow);

        const pdfData = await pdfWindow.webContents.printToPDF({
            printBackground: true,
            preferCSSPageSize: true,
            margins: {
                marginType: "none"
            }
        });

        fs.mkdirSync(path.dirname(targetFilePath), { recursive: true });
        fs.writeFileSync(targetFilePath, pdfData);
        return {
            canceled: false,
            filePath: targetFilePath
        };
    } finally {
        if (!pdfWindow.isDestroyed()) {
            pdfWindow.close();
        }
    }
}

module.exports = {
    exportPreviewPdf,
    resolveAutomationPdfPath,
    safePdfFileName
};
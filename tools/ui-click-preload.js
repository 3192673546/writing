"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("WritingDesktop", {
    exportPdf(payload) {
        return ipcRenderer.invoke("ui-click:export-pdf", payload);
    }
});
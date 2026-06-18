"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("WritingDesktop", {
    exportPdf(payload) {
        return ipcRenderer.invoke("writing:export-pdf", payload);
    },
    getLaunchFile() {
        return ipcRenderer.invoke("writing:get-launch-file");
    },
    onExternalFileOpened(callback) {
        if (typeof callback !== "function") {
            return function noop() {};
        }

        const listener = (_event, payload) => {
            callback(payload);
        };
        ipcRenderer.on("writing:external-file-opened", listener);

        return function removeExternalFileListener() {
            ipcRenderer.removeListener("writing:external-file-opened", listener);
        };
    }
});

"use strict";

const path = require("path");

const PRELOAD_SCRIPT = path.join(__dirname, "preload.js");

const WINDOW_DEFINITIONS = Object.freeze({
    editor: {
        route: "/",
        options: {
            width: 1360,
            height: 900,
            minWidth: 980,
            minHeight: 700,
            show: false,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                preload: PRELOAD_SCRIPT
            }
        }
    },
    admin: {
        route: "/admin.html",
        options: {
            width: 1260,
            height: 860,
            minWidth: 980,
            minHeight: 700,
            show: false,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                preload: PRELOAD_SCRIPT
            }
        }
    }
});

module.exports = {
    WINDOW_DEFINITIONS
};

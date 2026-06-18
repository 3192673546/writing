"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const APP_DATA_FOLDER = "WritingDesktop";
const DEFAULT_SERVER_HOST = "127.0.0.1";
const DEFAULT_SERVER_PORT = 8001;
const DEFAULT_LISTEN_HOST = "0.0.0.0";
const ROOT_FOLDER = "";
const ROOT_FOLDER_DISK = "__ROOT__";
const UNTITLED_FOLDER = "未命名";
const UNTITLED_DOC = "未命名.md";
const IMAGES_DIR = "images";
const LEGACY_META_NAME = "documents-meta.json";
const JSON_BODY_LIMIT = process.env.WRITING_JSON_LIMIT || "10mb";

function resolveDataRoot(customDataDir) {
    if (customDataDir) return customDataDir;
    if (process.env.WRITING_DATA_DIR) return process.env.WRITING_DATA_DIR;
    if (!process.pkg) return __dirname;
    const appDataBase = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    return path.join(appDataBase, APP_DATA_FOLDER);
}

function resolveStaticRoot(customStaticDir) {
    if (customStaticDir) return customStaticDir;
    if (process.env.WRITING_STATIC_DIR) return process.env.WRITING_STATIC_DIR;
    return path.resolve(__dirname, "..");
}

function ensureDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

module.exports = {
    APP_DATA_FOLDER,
    DEFAULT_SERVER_HOST,
    DEFAULT_SERVER_PORT,
    DEFAULT_LISTEN_HOST,
    ROOT_FOLDER,
    ROOT_FOLDER_DISK,
    UNTITLED_FOLDER,
    UNTITLED_DOC,
    IMAGES_DIR,
    LEGACY_META_NAME,
    JSON_BODY_LIMIT,
    resolveDataRoot,
    resolveStaticRoot,
    ensureDirectory
};

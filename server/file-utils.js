"use strict";

const path = require("path");
const { ROOT_FOLDER, ROOT_FOLDER_DISK } = require("./app-config");

function normalizeDocumentName(name) {
    if (typeof name !== "string") return "";
    const trimmed = name.trim();
    if (!trimmed) return "";
    const safe = path.basename(trimmed);
    if (safe !== trimmed || !safe.endsWith(".md") || safe === ".md" || safe.length > 180) return "";
    if (/[\u0000-\u001f]/.test(safe)) return "";
    return safe;
}

function normalizeFolderName(name) {
    if (name === undefined || name === null) return ROOT_FOLDER;
    const trimmed = String(name).trim();
    if (!trimmed) return ROOT_FOLDER;
    if (trimmed.length > 64 || trimmed === "." || trimmed === ".." || trimmed === ROOT_FOLDER_DISK) return null;
    if (/[\\/]/.test(trimmed) || /[\u0000-\u001f]/.test(trimmed)) return null;
    return trimmed;
}

function normalizeImageFilename(name) {
    if (typeof name !== "string") return "";
    const trimmed = name.trim();
    if (!trimmed) return "";
    const safe = path.basename(trimmed);
    if (safe !== trimmed || safe.length > 180 || /[\u0000-\u001f]/.test(safe)) return "";
    return safe;
}

function normalizeDocDirName(name) {
    if (typeof name !== "string") return "";
    const trimmed = name.trim();
    if (!trimmed) return "";
    const safe = path.basename(trimmed);
    if (safe !== trimmed || safe === "." || safe === ".." || safe.length > 180) return "";
    if (/[\u0000-\u001f]/.test(safe)) return "";
    return safe;
}

function normalizeDocumentNames(names) {
    if (!Array.isArray(names)) return [];
    const seen = new Set();
    const result = [];
    names.forEach((name) => {
        const safeName = normalizeDocumentName(name);
        if (safeName && !seen.has(safeName)) {
            seen.add(safeName);
            result.push(safeName);
        }
    });
    return result;
}

function documentBaseName(docName) {
    return docName.slice(0, -3);
}

function buildCopyName(sourceName, existingNames) {
    const base = sourceName.slice(0, -3);
    const suffix = " - 副本";
    let candidate = `${base}${suffix}.md`;
    let index = 2;
    while (existingNames.has(candidate)) {
        candidate = `${base}${suffix}${index}.md`;
        index += 1;
    }
    return candidate;
}

function isAllowedImage(fileName) {
    const lower = fileName.toLowerCase();
    return (
        lower.endsWith(".jpg")
        || lower.endsWith(".jpeg")
        || lower.endsWith(".png")
        || lower.endsWith(".gif")
        || lower.endsWith(".webp")
        || lower.endsWith(".bmp")
    );
}

module.exports = {
    buildCopyName,
    documentBaseName,
    isAllowedImage,
    normalizeDocDirName,
    normalizeDocumentName,
    normalizeDocumentNames,
    normalizeFolderName,
    normalizeImageFilename
};

"use strict";

const fs = require("fs");
const path = require("path");
const { fileURLToPath, pathToFileURL } = require("url");

const MARKDOWN_EXTENSIONS = new Set([".md", ".markdown", ".mdown"]);
const IMAGE_REF_PATTERN = /<img\b[^>]*\bsrc=(["'])(.*?)\1[^>]*>|!\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/gi;

function normalizePotentialFileArg(value) {
    if (!value || typeof value !== "string") {
        return "";
    }

    let candidate = value.trim();
    if (!candidate || candidate.startsWith("-")) {
        return "";
    }

    if (
        (candidate.startsWith('"') && candidate.endsWith('"'))
        || (candidate.startsWith("'") && candidate.endsWith("'"))
    ) {
        candidate = candidate.slice(1, -1);
    }

    if (/^file:\/\//i.test(candidate)) {
        try {
            candidate = fileURLToPath(candidate);
        } catch (_error) {
            return "";
        }
    }

    return candidate;
}

function hasMarkdownExtension(filePath) {
    return MARKDOWN_EXTENSIONS.has(path.extname(filePath || "").toLowerCase());
}

function isRelativeAssetRef(value) {
    const ref = String(value || "").trim();
    return !!ref
        && !/^[a-z][a-z0-9+.-]*:/i.test(ref)
        && !ref.startsWith("/")
        && !ref.startsWith("#");
}

function extractRelativeImageRefs(content) {
    const refs = [];
    String(content || "").replace(IMAGE_REF_PATTERN, (match, _quote, htmlSrc, markdownSrc) => {
        const ref = htmlSrc || markdownSrc || "";
        if (isRelativeAssetRef(ref)) {
            refs.push(ref);
        }
        return match;
    });
    return refs;
}

function fileUrlForDirectory(dirPath) {
    const resolvedDir = path.resolve(dirPath || ".");
    const withSeparator = resolvedDir.endsWith(path.sep) ? resolvedDir : resolvedDir + path.sep;
    return pathToFileURL(withSeparator).href;
}

function countExistingAssetRefs(baseDir, refs) {
    return refs.reduce((count, ref) => {
        try {
            const candidate = path.resolve(baseDir, ref);
            return fs.existsSync(candidate) && fs.statSync(candidate).isFile() ? count + 1 : count;
        } catch (_error) {
            return count;
        }
    }, 0);
}

function buildExternalAssetBaseUrls(filePath, content) {
    const resolvedPath = path.resolve(filePath || "");
    const fileDir = path.dirname(resolvedPath);
    const candidateDirs = Array.from(new Set([
        fileDir,
        path.dirname(fileDir)
    ]));
    const refs = extractRelativeImageRefs(content);

    return candidateDirs
        .map((dir, index) => ({
            dir,
            index,
            existingRefCount: countExistingAssetRefs(dir, refs)
        }))
        .filter((item) => item.index === 0 || item.existingRefCount > 0)
        .sort((a, b) => {
            if (b.existingRefCount !== a.existingRefCount) {
                return b.existingRefCount - a.existingRefCount;
            }
            return a.index - b.index;
        })
        .map((item) => fileUrlForDirectory(item.dir));
}

function findMarkdownFileArg(argv) {
    const args = Array.isArray(argv) ? argv : [];

    for (const arg of args) {
        const candidate = normalizePotentialFileArg(arg);
        if (!candidate || !hasMarkdownExtension(candidate)) {
            continue;
        }
        return path.resolve(candidate);
    }

    return "";
}

function createExternalFilePayload(filePath) {
    const resolvedPath = path.resolve(filePath || "");
    if (!hasMarkdownExtension(resolvedPath)) {
        throw new Error(`不支持的文件类型: ${resolvedPath}`);
    }

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
        throw new Error(`路径不是文件: ${resolvedPath}`);
    }

    const content = fs.readFileSync(resolvedPath, "utf8");

    return {
        filePath: resolvedPath,
        name: path.basename(resolvedPath),
        content,
        assetBaseUrls: buildExternalAssetBaseUrls(resolvedPath, content),
        size: stat.size
    };
}

module.exports = {
    buildExternalAssetBaseUrls,
    createExternalFilePayload,
    extractRelativeImageRefs,
    findMarkdownFileArg,
    hasMarkdownExtension,
    normalizePotentialFileArg
};

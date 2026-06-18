"use strict";

const fs = require("fs");
const path = require("path");
const { app, BrowserWindow } = require("electron");
const { startServer } = require("../server/index");
const { buildExternalAssetBaseUrls } = require("../electron/external-file");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DEFAULT_OUTPUT_DIR = path.join(PROJECT_ROOT, ".cache", "preview-harness");
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_WIDTH = 1440;
const DEFAULT_HEIGHT = 980;
const OFFSCREEN_WINDOW_POSITION = -32000;
const FRONTEND_WATCH_FILES = [
    "index.html",
    "Markdown.Converter.js",
    "Markdown.Editor.js",
    "Markdown.Extra.js",
    "Markdown.Sanitizer.js",
    "mathjax-editing_writing.js",
    "writing-editor-app.js",
    "writing-preview-buffer.js",
    "writing-math-rendering.js",
    "writing-document-api.js"
];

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

function parseArgs(argv) {
    const options = {
        inputFile: "",
        outputDir: DEFAULT_OUTPUT_DIR,
        screenshotName: "preview.png",
        htmlName: "preview.html",
        metaName: "preview-meta.json",
        logName: "preview-harness.log",
        watch: false,
        showWindow: true,
        timeoutMs: DEFAULT_TIMEOUT_MS,
        width: DEFAULT_WIDTH,
        height: DEFAULT_HEIGHT
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        const nextValue = i + 1 < argv.length ? argv[i + 1] : "";

        if (arg === "--watch") {
            options.watch = true;
        }
        else if (arg === "--headless") {
            options.showWindow = false;
        }
        else if ((arg === "--file" || arg === "--input") && nextValue) {
            options.inputFile = path.resolve(process.cwd(), nextValue);
            i += 1;
        }
        else if (arg.startsWith("--file=") || arg.startsWith("--input=")) {
            const fileValue = arg.split("=").slice(1).join("=");
            options.inputFile = path.resolve(process.cwd(), fileValue);
        }
        else if (arg === "--output-dir" && nextValue) {
            options.outputDir = path.resolve(process.cwd(), nextValue);
            i += 1;
        }
        else if (arg.startsWith("--output-dir=")) {
            const dirValue = arg.split("=").slice(1).join("=");
            options.outputDir = path.resolve(process.cwd(), dirValue);
        }
        else if (arg === "--timeout" && nextValue) {
            options.timeoutMs = Number(nextValue) || DEFAULT_TIMEOUT_MS;
            i += 1;
        }
        else if (arg.startsWith("--timeout=")) {
            const timeoutValue = Number(arg.split("=").slice(1).join("="));
            if (timeoutValue > 0) options.timeoutMs = timeoutValue;
        }
        else if (arg === "--width" && nextValue) {
            options.width = Number(nextValue) || DEFAULT_WIDTH;
            i += 1;
        }
        else if (arg.startsWith("--width=")) {
            const widthValue = Number(arg.split("=").slice(1).join("="));
            if (widthValue > 0) options.width = widthValue;
        }
        else if (arg === "--height" && nextValue) {
            options.height = Number(nextValue) || DEFAULT_HEIGHT;
            i += 1;
        }
        else if (arg.startsWith("--height=")) {
            const heightValue = Number(arg.split("=").slice(1).join("="));
            if (heightValue > 0) options.height = heightValue;
        }
    }

    return options;
}

function ensureDirectory(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

function createLogger(logPath) {
    return function log(message) {
        const line = `[${new Date().toISOString()}] ${message}`;
        console.log(line);
        fs.appendFileSync(logPath, `${line}\n`, "utf8");
    };
}

function buildWatchFiles(inputFile) {
    const files = [inputFile];
    FRONTEND_WATCH_FILES.forEach((relativePath) => {
        files.push(path.join(PROJECT_ROOT, relativePath));
    });
    return Array.from(new Set(files));
}

function readInputFile(filePath) {
    if (!fs.existsSync(filePath)) {
        throw new Error(`Input file not found: ${filePath}`);
    }
    return fs.readFileSync(filePath, "utf8");
}

function contentExpectsMath(content) {
    const value = content || "";
    return /\\\[|\\\(|\$\$?/.test(value)
        || /(^|\n)\s*(?:>\s*)?\[\s*\r?\n[\s\S]*?\r?\n\s*(?:>\s*)?\]\s*(\r?\n|$)/.test(value)
        || /\([^\)\n]*\\[a-zA-Z][^\)\n]*\)/.test(value)
        || /\([^\)\n]*[=^_][^\)\n]*\)/.test(value);
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForPageReady(windowHandle, timeoutMs) {
    await windowHandle.webContents.executeJavaScript(`
        new Promise((resolve, reject) => {
            const start = Date.now();
            (function checkReady() {
                if (window.editor && window.MathJax && document.getElementById("wmd-input") && document.getElementById("wmd-preview")) {
                    resolve(true);
                    return;
                }
                if (Date.now() - start > ${timeoutMs}) {
                    reject(new Error("Editor boot timeout"));
                    return;
                }
                setTimeout(checkReady, 50);
            })();
        });
    `, true);
}

async function primeStoredInput(windowHandle, content) {
    const encodedContent = JSON.stringify(content);
    await windowHandle.webContents.executeJavaScript(`
        localStorage.setItem("latex", "1");
        localStorage.setItem("darkmode", "0");
        localStorage.setItem("writing", ${encodedContent});
        true;
    `, true);
}

async function pushContentToPreview(windowHandle, content, timeoutMs, assetBaseUrls) {
    const expectsMath = contentExpectsMath(content);
    const encodedContent = JSON.stringify(content);
    const encodedTimeout = Number(timeoutMs) || DEFAULT_TIMEOUT_MS;
    const encodedExpectsMath = expectsMath ? "true" : "false";
    const encodedAssetBaseUrls = JSON.stringify(Array.isArray(assetBaseUrls) ? assetBaseUrls : []);

    return windowHandle.webContents.executeJavaScript(`
        (async function () {
            const sourceContent = ${encodedContent};
            const assetBaseUrls = ${encodedAssetBaseUrls};
            if (
                window.WritingEditorRuntime
                && typeof window.WritingEditorRuntime.setExternalAssetBaseUrls === "function"
            ) {
                window.WritingEditorRuntime.setExternalAssetBaseUrls(assetBaseUrls);
            }

            function normalizeCoverageText(value) {
                return String(value || "")
                    .replace(/\\u00a0/g, " ")
                    .replace(/[\\s\\r\\n]+/g, " ")
                    .trim();
            }

            function stripQuotePrefix(line) {
                return String(line || "").replace(/^\\s*(?:>\\s*)+/, "");
            }

            function isFenceLine(line) {
                return /^\\s*(?:\`\`\`|~~~)/.test(String(line || ""));
            }

            function getVisibleTextWithoutCode(preview) {
                if (!preview) {
                    return "";
                }
                const clone = preview.cloneNode(true);
                Array.from(clone.querySelectorAll("pre, code, script, style, .tex2jax_ignore, .MathJax_Preview")).forEach(function (node) {
                    node.remove();
                });
                return clone.innerText || "";
            }

            function stripInlineMarkdown(line) {
                return normalizeCoverageText(stripQuotePrefix(line)
                    .replace(/<img\\b[^>]*\\balt=(["'])(.*?)\\1[^>]*>/gi, "$2")
                    .replace(/<[^>]+>/g, " ")
                    .replace(/\\\\([.])/g, "$1")
                    .replace(/^#{1,6}\\s*/, "")
                    .replace(/^\\s*[-*+]\\s+/, "")
                    .replace(/^\\s*\\d+[.)]\\s+/, "")
                    .replace(/!\\[([^\\]]*)\\]\\([^)]*\\)/g, "$1")
                    .replace(/\\[([^\\]]+)\\]\\([^)]*\\)/g, "$1")
                    .replace(/\\\`([^\\\`]+)\\\`/g, "$1")
                    .replace(/\\*\\*([^*]+)\\*\\*/g, "$1")
                    .replace(/\\*([^*]+)\\*/g, "$1")
                    .replace(/\\\\\\[[\\s\\S]*?\\\\\\]/g, " ")
                    .replace(/\\\\\\([^\\n]*?\\\\\\)/g, " ")
                    .replace(/\\$\\$[\\s\\S]*?\\$\\$/g, " ")
                    .replace(/\\$[^\\n$]+\\$/g, " ")
                    .replace(/\\([^\\)\\n]*(?:\\\\[a-zA-Z]+|[=^_])[^\\)\\n]*\\)/g, " "));
            }

            function shouldCheckTextLine(line) {
                if (!line || line.length < 8) {
                    return false;
                }
                if (!/[A-Za-z\\u4e00-\\u9fff]/.test(line)) {
                    return false;
                }
                if (/\\\\[a-zA-Z]+/.test(line)) {
                    return false;
                }
                return true;
            }

            function lineContainsInlineMath(line) {
                const value = stripQuotePrefix(line);
                return /\\\\\\([^\\n]*?\\\\\\)/.test(value)
                    || /\\$[^\\n$]+\\$/.test(value)
                    || /\\([^\\)\\n]*(?:\\\\[a-zA-Z]+|[=^_])[^\\)\\n]*\\)/.test(value);
            }

            function buildRequiredTextSnippets(markdown) {
                const snippets = [];
                const seen = {};
                const lines = String(markdown || "").split("\\n");
                let inCodeFence = false;
                let mathCloseToken = "";

                lines.forEach(function (line) {
                    const trimmed = line.trim();
                    const unquoted = stripQuotePrefix(line).trim();

                    if (isFenceLine(trimmed)) {
                        inCodeFence = !inCodeFence;
                        return;
                    }
                    if (inCodeFence) {
                        return;
                    }
                    if (mathCloseToken) {
                        if (unquoted === mathCloseToken || trimmed === mathCloseToken) {
                            mathCloseToken = "";
                        }
                        return;
                    }
                    if (unquoted === "\\\\[") {
                        mathCloseToken = "\\\\]";
                        return;
                    }
                    if (unquoted === "$$") {
                        mathCloseToken = "$$";
                        return;
                    }
                    if (unquoted === "[") {
                        mathCloseToken = "]";
                        return;
                    }

                    if (lineContainsInlineMath(line)) {
                        return;
                    }

                    const snippet = stripInlineMarkdown(line);
                    if (!shouldCheckTextLine(snippet)) {
                        return;
                    }
                    const normalized = normalizeCoverageText(snippet);
                    if (!seen[normalized]) {
                        seen[normalized] = true;
                        snippets.push(normalized);
                    }
                });

                return snippets;
            }

            function estimateExpectedMathSegments(markdown) {
                if (
                    window.WritingMathRendering
                    && typeof window.WritingMathRendering.normalizeMathInput === "function"
                    && typeof window.WritingMathRendering.protectMathSegments === "function"
                ) {
                    const normalized = window.WritingMathRendering.normalizeMathInput(String(markdown || ""));
                    return window.WritingMathRendering.protectMathSegments(normalized).mathBlocks.length;
                }

                let text = String(markdown || "").replace(/^\\s*(?:\`\`\`|~~~)[\\s\\S]*?^\\s*(?:\`\`\`|~~~)/gm, "");
                let count = 0;
                const patterns = [
                    /\\\\\\[[\\s\\S]*?\\\\\\]/g,
                    /\\$\\$[\\s\\S]*?\\$\\$/g,
                    /\\\\\\([^\\n]*?\\\\\\)/g,
                    /\\$[^\\n$]+\\$/g,
                    /\\([^\\)\\n]*(?:\\\\[a-zA-Z]+|[=^_])[^\\)\\n]*\\)/g
                ];

                patterns.forEach(function (pattern) {
                    const matches = text.match(pattern);
                    if (matches) {
                        count += matches.length;
                        text = text.replace(pattern, " ");
                    }
                });

                const lines = text.split("\\n");
                let inLooseBlock = false;
                let looseBody = [];
                lines.forEach(function (line) {
                    const unquoted = stripQuotePrefix(line).trim();
                    if (!inLooseBlock && unquoted === "[") {
                        inLooseBlock = true;
                        looseBody = [];
                        return;
                    }
                    if (inLooseBlock && unquoted === "]") {
                        if (/\\\\[a-zA-Z]+|[=^_]|[+\\-*/]/.test(looseBody.join("\\n"))) {
                            count += 1;
                        }
                        inLooseBlock = false;
                        looseBody = [];
                        return;
                    }
                    if (inLooseBlock) {
                        looseBody.push(unquoted);
                    }
                });

                return count;
            }

            function extractSourceImageRefs(markdown) {
                const refs = [];
                String(markdown || "").replace(/<img\\b[^>]*\\bsrc=(["'])(.*?)\\1[^>]*>/gi, function(match, quote, src) {
                    refs.push(src);
                    return match;
                });
                String(markdown || "").replace(/!\\[[^\\]]*\\]\\(([^)\\s]+)(?:\\s+["'][^"']*["'])?\\)/g, function(match, src) {
                    refs.push(src);
                    return match;
                });
                return refs;
            }

            function collectRawTexContexts(visibleText, rawTexPattern) {
                const contexts = [];
                const seen = {};
                String(visibleText || "").split(/\\r?\\n/).forEach(function(line) {
                    const normalized = normalizeCoverageText(line);
                    rawTexPattern.lastIndex = 0;
                    if (!normalized || !rawTexPattern.test(normalized) || seen[normalized]) {
                        return;
                    }
                    seen[normalized] = true;
                    contexts.push(normalized.slice(0, 240));
                });
                return contexts;
            }

            function collectImageDiagnostics(preview) {
                const images = preview ? Array.from(preview.querySelectorAll("img")) : [];
                const broken = images.filter(function(img) {
                    return !img.complete || img.naturalWidth === 0;
                });
                return {
                    renderedImageCount: images.length,
                    brokenImageCount: broken.length,
                    brokenImageSamples: broken.slice(0, 10).map(function(img) {
                        return img.getAttribute("src") || "";
                    })
                };
            }

            function collectPreviewQuality(preview) {
                const html = preview ? preview.innerHTML || "" : "";
                const visibleText = preview ? preview.innerText || "" : "";
                const visibleTextWithoutCode = getVisibleTextWithoutCode(preview);
                const normalizedVisibleText = normalizeCoverageText(visibleText);
                const requiredTextSnippets = buildRequiredTextSnippets(sourceContent);
                const missingTextSnippets = requiredTextSnippets.filter(function (snippet) {
                    return normalizedVisibleText.indexOf(snippet) === -1;
                });
                const rawTexPattern = /\\\\(?:frac|lim|sum|int|sqrt|sin|cos|tan|theta|mathbf|mu|nabla|cdot|neq|to|boxed|left|right|arctan|ln|pi|alpha|beta|begin|end|xlongequal)\\b/g;
                const rawTexMatches = visibleTextWithoutCode.match(rawTexPattern) || [];
                const rawTexCommandContexts = collectRawTexContexts(visibleTextWithoutCode, rawTexPattern);
                const sourceImageRefs = extractSourceImageRefs(sourceContent);
                const imageDiagnostics = collectImageDiagnostics(preview);
                const looseDelimiterLeaks = visibleTextWithoutCode.split(/\\r?\\n/).filter(function (line) {
                    return /^\\s*(?:\\[|\\]|\\$\\$|={3,})\\s*$/.test(line);
                });
                const mathRedTextNodes = preview ? Array.from(preview.querySelectorAll(".MathJax span, .MathJax_Display span, .MathJax nobr span")).filter(function (element) {
                    const text = normalizeCoverageText(element.textContent || "");
                    if (!text) {
                        return false;
                    }
                    const color = window.getComputedStyle(element).color || "";
                    const match = color.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                    if (!match) {
                        return false;
                    }
                    const red = Number(match[1]);
                    const green = Number(match[2]);
                    const blue = Number(match[3]);
                    return red >= 150 && green <= 100 && blue <= 100;
                }) : [];
                const mathRedTextSamples = mathRedTextNodes.map(function (element) {
                    return normalizeCoverageText(element.textContent || "").slice(0, 80);
                }).filter(Boolean);

                return {
                    requiredTextSnippetCount: requiredTextSnippets.length,
                    missingTextSnippetCount: missingTextSnippets.length,
                    missingTextSnippets: missingTextSnippets.slice(0, 20),
                    expectedMathSegmentCount: estimateExpectedMathSegments(sourceContent),
                    mathScriptCount: preview ? preview.querySelectorAll('script[type^="math/tex"]').length : 0,
                    mathErrorCount: preview ? preview.querySelectorAll(".MathJax_Error, .mjx-noError, .merror, .MJXp-merror, .mjx-merror, [data-mjx-error]").length : 0,
                    unresolvedPlaceholderCount: (html.match(/%%(?:MATHBLOCK|FONTSPAN)\\d+%%|\\{\\{IMG:[^}]+\\}\\}/g) || []).length,
                    rawTexCommandCount: rawTexMatches.length,
                    rawTexCommands: rawTexMatches.slice(0, 20),
                    rawTexCommandContexts: rawTexCommandContexts.slice(0, 20),
                    looseDelimiterLeakCount: looseDelimiterLeaks.length,
                    looseDelimiterLeaks: looseDelimiterLeaks.slice(0, 20),
                    sourceImageRefCount: sourceImageRefs.length,
                    sourceImageRefs: sourceImageRefs.slice(0, 20),
                    renderedImageCount: imageDiagnostics.renderedImageCount,
                    brokenImageCount: imageDiagnostics.brokenImageCount,
                    brokenImageSamples: imageDiagnostics.brokenImageSamples,
                    mathRedTextCount: mathRedTextSamples.length,
                    mathRedTextSamples: mathRedTextSamples.slice(0, 20)
                };
            }

            function collectStats(preview) {
                const quality = collectPreviewQuality(preview);
                return {
                    htmlLength: preview ? preview.innerHTML.length : 0,
                    textLength: preview ? (preview.innerText || "").length : 0,
                    mathNodeCount: preview ? preview.querySelectorAll(".MathJax, .MathJax_Display, mjx-container, .mjx-noError, .MathJax_Error").length : 0,
                    mathScriptCount: quality.mathScriptCount,
                    imageCount: preview ? preview.querySelectorAll("img").length : 0,
                    blockCount: preview ? preview.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, table").length : 0,
                    quality: quality
                };
            }

            function waitForRender() {
                return new Promise((resolve, reject) => {
                    const preview = document.getElementById("wmd-preview");
                    const stage = document.getElementById("wmd-preview-stage");
                    if (!preview) {
                        reject(new Error("Preview element missing"));
                        return;
                    }

                    const targets = [preview];
                    if (stage) {
                        targets.push(stage);
                    }

                    let settled = false;
                    let typesetSeen = false;
                    let readySince = 0;
                    const startedAt = Date.now();
                    const stableRenderMs = 500;
                    const timeoutId = setTimeout(function () {
                        finish("timeout", collectStats(preview));
                    }, ${encodedTimeout});

                    function cleanup() {
                        clearTimeout(timeoutId);
                        targets.forEach(function (target) {
                            target.removeEventListener("writing:mathjax-typeset", onTypeset);
                        });
                    }

                    function isReady(stats) {
                        if (!${encodedExpectsMath}) {
                            return stats.htmlLength > 0;
                        }
                        return stats.htmlLength > 0 && stats.mathNodeCount > 0;
                    }

                    function resolveAfterPaint(reason, stats) {
                        requestAnimationFrame(function () {
                            requestAnimationFrame(function () {
                                const latestStats = collectStats(preview);
                                if (reason !== "timeout" && !isReady(latestStats)) {
                                    settled = false;
                                    readySince = 0;
                                    setTimeout(poll, 120);
                                    return;
                                }
                                resolve({
                                    reason: reason,
                                    elapsedMs: Date.now() - startedAt,
                                    stats: reason === "timeout" ? stats : latestStats,
                                    previewHtml: preview.innerHTML
                                });
                            });
                        });
                    }

                    function finish(reason, stats) {
                        if (settled) {
                            return;
                        }
                        settled = true;
                        cleanup();
                        resolveAfterPaint(reason, stats);
                    }

                    function onTypeset() {
                        typesetSeen = true;
                    }

                    targets.forEach(function (target) {
                        target.addEventListener("writing:mathjax-typeset", onTypeset, { once: true });
                    });

                    const poll = function poll() {
                        if (settled) {
                            return;
                        }

                        const stats = collectStats(preview);
                        if (isReady(stats)) {
                            if (!readySince) {
                                readySince = Date.now();
                            }
                            if (Date.now() - readySince >= stableRenderMs) {
                                const readyReason = ${encodedExpectsMath}
                                    ? (typesetSeen ? "math-ready-after-typeset" : "math-ready")
                                    : "html-ready";
                                finish(readyReason, stats);
                                return;
                            }
                        } else {
                            readySince = 0;
                        }

                        if (Date.now() - startedAt > ${encodedTimeout}) {
                            finish("timeout", stats);
                            return;
                        }

                        setTimeout(poll, 120);
                    };

                    setTimeout(poll, 120);
                });
            }

            const textarea = document.getElementById("wmd-input");
            if (!textarea) {
                throw new Error("Input element missing");
            }

            textarea.value = "";
            localStorage.setItem("writing", "");
            textarea.dispatchEvent(new Event("input", { bubbles: true }));
            if (window.editor && typeof window.editor.refreshPreview === "function") {
                window.editor.refreshPreview();
            }

            textarea.value = ${encodedContent};
            localStorage.setItem("writing", ${encodedContent});
            textarea.dispatchEvent(new Event("input", { bubbles: true }));

            if (window.editor && typeof window.editor.refreshPreview === "function") {
                window.editor.refreshPreview();
            }

            return waitForRender();
        })();
    `, true);
}

function assertRenderSucceeded(renderInfo, sourceContent) {
    const stats = renderInfo && renderInfo.stats ? renderInfo.stats : {};
    const quality = stats.quality || {};

    if (!renderInfo || renderInfo.reason === "timeout") {
        throw new Error(`Preview render timed out: ${JSON.stringify(stats)}`);
    }

    if (!stats.htmlLength) {
        throw new Error(`Preview render produced empty HTML: ${JSON.stringify(stats)}`);
    }

    if (contentExpectsMath(sourceContent) && !stats.mathNodeCount) {
        throw new Error(`Preview render did not produce MathJax nodes: ${JSON.stringify(stats)}`);
    }

    if (quality.mathErrorCount) {
        throw new Error(`Preview contains MathJax error nodes: ${JSON.stringify(quality)}`);
    }

    if (quality.mathRedTextCount) {
        throw new Error(`Preview contains red MathJax text, likely a local formula parse error: ${JSON.stringify(quality)}`);
    }

    if (quality.unresolvedPlaceholderCount) {
        throw new Error(`Preview contains unresolved placeholders: ${JSON.stringify(quality)}`);
    }

    if (quality.brokenImageCount) {
        throw new Error(`Preview contains broken images: ${JSON.stringify(quality)}`);
    }

    if (quality.rawTexCommandCount) {
        throw new Error(`Preview still shows raw TeX commands: ${JSON.stringify(quality)}`);
    }

    if (quality.looseDelimiterLeakCount) {
        throw new Error(`Preview still shows loose math delimiters: ${JSON.stringify(quality)}`);
    }

    if (quality.missingTextSnippetCount) {
        throw new Error(`Preview is missing source text snippets: ${JSON.stringify(quality)}`);
    }

    if (
        contentExpectsMath(sourceContent)
        && quality.expectedMathSegmentCount
        && quality.mathScriptCount < quality.expectedMathSegmentCount
    ) {
        throw new Error(`Preview rendered fewer math segments than expected: ${JSON.stringify(quality)}`);
    }
}

function createExternalRequestGuard(windowHandle, allowedBaseUrl, log) {
    const allowedOrigin = new URL(allowedBaseUrl).origin;
    const allowedProtocols = new Set([
        "about:",
        "blob:",
        "chrome:",
        "chrome-extension:",
        "data:",
        "devtools:",
        "file:"
    ]);
    const blockedRequests = [];

    windowHandle.webContents.session.webRequest.onBeforeRequest((details, callback) => {
        let shouldBlock = false;

        try {
            const parsedUrl = new URL(details.url);
            if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
                shouldBlock = parsedUrl.origin !== allowedOrigin;
            } else {
                shouldBlock = !allowedProtocols.has(parsedUrl.protocol);
            }
        } catch (error) {
            shouldBlock = true;
        }

        if (shouldBlock) {
            blockedRequests.push({
                url: details.url,
                resourceType: details.resourceType
            });
            log(`Blocked external request: ${details.url}`);
            callback({ cancel: true });
            return;
        }

        callback({ cancel: false });
    });

    return {
        assertNoBlockedRequests() {
            if (blockedRequests.length) {
                throw new Error(`Preview requested external resources: ${JSON.stringify(blockedRequests, null, 2)}`);
            }
        }
    };
}

async function capturePreviewScrollTiles(windowHandle, outputDir, log) {
    const scrollTileDir = path.join(outputDir, "preview-scroll-tiles");
    fs.rmSync(scrollTileDir, { recursive: true, force: true });
    ensureDirectory(scrollTileDir);

    const initialMetrics = await windowHandle.webContents.executeJavaScript(`
        (function() {
            const preview = document.getElementById("wmd-preview");
            if (!preview) {
                return null;
            }
            const rect = preview.getBoundingClientRect();
            return {
                originalScrollTop: preview.scrollTop,
                scrollHeight: preview.scrollHeight,
                clientHeight: preview.clientHeight,
                rect: {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height
                }
            };
        })();
    `, true);

    if (!initialMetrics || !initialMetrics.clientHeight || !initialMetrics.rect.width) {
        log("Preview scroll tiles skipped because preview metrics were unavailable.");
        return {
            tileDir: scrollTileDir,
            tilePaths: [],
            skipped: true
        };
    }

    const overlap = 80;
    const step = Math.max(1, initialMetrics.clientHeight - overlap);
    const maxScrollTop = Math.max(0, initialMetrics.scrollHeight - initialMetrics.clientHeight);
    const positions = [];
    for (let y = 0; y < maxScrollTop; y += step) {
        positions.push(y);
    }
    if (!positions.length || positions[positions.length - 1] !== maxScrollTop) {
        positions.push(maxScrollTop);
    }

    const tilePaths = [];
    for (let index = 0; index < positions.length; index += 1) {
        const scrollTop = positions[index];
        const metrics = await windowHandle.webContents.executeJavaScript(`
            (function() {
                const preview = document.getElementById("wmd-preview");
                preview.scrollTop = ${JSON.stringify(scrollTop)};
                const rect = preview.getBoundingClientRect();
                return {
                    scrollTop: preview.scrollTop,
                    rect: {
                        left: rect.left,
                        top: rect.top,
                        width: rect.width,
                        height: rect.height
                    }
                };
            })();
        `, true);
        await sleep(80);

        const clip = {
            x: Math.max(0, Math.floor(metrics.rect.left)),
            y: Math.max(0, Math.floor(metrics.rect.top)),
            width: Math.max(1, Math.ceil(metrics.rect.width)),
            height: Math.max(1, Math.ceil(metrics.rect.height))
        };
        const image = await windowHandle.capturePage(clip);
        const tileName = `preview-scroll-tile-${String(index + 1).padStart(3, "0")}.png`;
        const tilePath = path.join(scrollTileDir, tileName);
        fs.writeFileSync(tilePath, image.toPNG());
        tilePaths.push({
            path: tilePath,
            scrollTop: metrics.scrollTop,
            width: clip.width,
            height: clip.height
        });
    }

    await windowHandle.webContents.executeJavaScript(`
        (function() {
            const preview = document.getElementById("wmd-preview");
            if (preview) {
                preview.scrollTop = ${JSON.stringify(initialMetrics.originalScrollTop || 0)};
            }
            return true;
        })();
    `, true);

    log(`Preview scroll tiles updated: ${scrollTileDir} (${tilePaths.length} files)`);
    return {
        tileDir: scrollTileDir,
        tilePaths,
        skipped: false,
        overlap,
        step,
        scrollHeight: initialMetrics.scrollHeight,
        clientHeight: initialMetrics.clientHeight
    };
}

async function captureArtifacts(windowHandle, outputDir, renderInfo, inputFile, sourceContent, log) {
    ensureDirectory(outputDir);

    const screenshotPath = path.join(outputDir, "preview.png");
    const fullPreviewScreenshotPath = path.join(outputDir, "preview-full.png");
    const tileDir = path.join(outputDir, "preview-tiles");
    const htmlPath = path.join(outputDir, "preview.html");
    const metaPath = path.join(outputDir, "preview-meta.json");
    const copiedInputPath = path.join(outputDir, "last-input.md");

    const image = await windowHandle.capturePage();
    fs.writeFileSync(screenshotPath, image.toPNG());
    const scrollPreviewArtifact = await capturePreviewScrollTiles(windowHandle, outputDir, log);

    const fullPreviewArtifact = await windowHandle.webContents.executeJavaScript(`
        (async function() {
            const preview = document.getElementById("wmd-preview");
            if (!preview || !window.html2canvas) {
                return null;
            }

            const originalHeight = preview.style.height;
            const originalMinHeight = preview.style.minHeight;
            const originalMaxHeight = preview.style.maxHeight;
            const originalOverflow = preview.style.overflow;
            const originalWidth = preview.style.width;
            const originalMaxWidth = preview.style.maxWidth;
            const originalFloat = preview.style.float;
            const originalScrollTop = preview.scrollTop;

            preview.style.height = "auto";
            preview.style.minHeight = "0";
            preview.style.maxHeight = "none";
            preview.style.overflow = "visible";
            preview.style.width = preview.getBoundingClientRect().width + "px";
            preview.style.maxWidth = preview.style.width;
            preview.style.float = "none";
            preview.scrollTop = 0;

            try {
                const scale = 2;
                const canvas = await window.html2canvas(preview, {
                    backgroundColor: "#ffffff",
                    scale: scale,
                    useCORS: true,
                    allowTaint: true,
                    logging: false,
                    imageTimeout: 0,
                    windowWidth: preview.scrollWidth,
                    windowHeight: preview.scrollHeight
                });
                const previewRect = preview.getBoundingClientRect();
                const contentBottomCss = Array.from(preview.children).reduce(function(max, child) {
                    const rect = child.getBoundingClientRect();
                    return Math.max(max, rect.bottom - previewRect.top);
                }, 0);
                const cropHeight = Math.max(1, Math.min(canvas.height, Math.ceil((contentBottomCss + 32) * scale)));
                let outputCanvas = canvas;
                if (cropHeight < canvas.height) {
                    outputCanvas = document.createElement("canvas");
                    outputCanvas.width = canvas.width;
                    outputCanvas.height = cropHeight;
                    outputCanvas.getContext("2d").drawImage(canvas, 0, 0, canvas.width, cropHeight, 0, 0, canvas.width, cropHeight);
                }
                const tileHeight = 1200;
                const tileOverlap = 80;
                const tiles = [];
                let tileIndex = 0;
                for (let y = 0; y < outputCanvas.height; y += tileHeight - tileOverlap) {
                    const height = Math.min(tileHeight, outputCanvas.height - y);
                    const tileCanvas = document.createElement("canvas");
                    tileCanvas.width = outputCanvas.width;
                    tileCanvas.height = height;
                    const context = tileCanvas.getContext("2d");
                    context.drawImage(outputCanvas, 0, y, outputCanvas.width, height, 0, 0, outputCanvas.width, height);
                    tiles.push({
                        index: tileIndex,
                        y: y,
                        width: outputCanvas.width,
                        height: height,
                        dataUrl: tileCanvas.toDataURL("image/png")
                    });
                    tileIndex += 1;
                    if (height <= 0 || y + height >= outputCanvas.height) {
                        break;
                    }
                }
                return {
                    width: outputCanvas.width,
                    height: outputCanvas.height,
                    scale: scale,
                    tileHeight: tileHeight,
                    tileOverlap: tileOverlap,
                    fullDataUrl: outputCanvas.toDataURL("image/png"),
                    tiles: tiles
                };
            } finally {
                preview.style.height = originalHeight;
                preview.style.minHeight = originalMinHeight;
                preview.style.maxHeight = originalMaxHeight;
                preview.style.overflow = originalOverflow;
                preview.style.width = originalWidth;
                preview.style.maxWidth = originalMaxWidth;
                preview.style.float = originalFloat;
                preview.scrollTop = originalScrollTop;
            }
        })();
    `, true);

    function decodePngDataUrl(dataUrl) {
        const prefix = "data:image/png;base64,";
        const value = String(dataUrl || "");
        if (!value.startsWith(prefix)) {
            return null;
        }
        return Buffer.from(value.slice(prefix.length), "base64");
    }

    const tilePaths = [];
    let wroteFullPreviewScreenshot = false;
    if (fullPreviewArtifact && fullPreviewArtifact.fullDataUrl) {
        const fullPreviewBuffer = decodePngDataUrl(fullPreviewArtifact.fullDataUrl);
        if (fullPreviewBuffer) {
            fs.writeFileSync(fullPreviewScreenshotPath, fullPreviewBuffer);
            wroteFullPreviewScreenshot = true;
        } else {
            fs.rmSync(fullPreviewScreenshotPath, { force: true });
            log("Full preview screenshot skipped because Chromium returned a non-PNG data URL; tile screenshots are still saved.");
        }

        fs.rmSync(tileDir, { recursive: true, force: true });
        ensureDirectory(tileDir);
        (fullPreviewArtifact.tiles || []).forEach((tile) => {
            const tileName = `preview-tile-${String(tile.index + 1).padStart(2, "0")}.png`;
            const tilePath = path.join(tileDir, tileName);
            const tileBuffer = decodePngDataUrl(tile.dataUrl);
            if (!tileBuffer) {
                return;
            }
            fs.writeFileSync(tilePath, tileBuffer);
            tilePaths.push({
                path: tilePath,
                y: tile.y,
                width: tile.width,
                height: tile.height
            });
        });
    }

    fs.writeFileSync(htmlPath, renderInfo.previewHtml || "", "utf8");
    fs.writeFileSync(copiedInputPath, sourceContent, "utf8");
    fs.writeFileSync(metaPath, JSON.stringify({
        generatedAt: new Date().toISOString(),
        inputFile,
        screenshotPath,
        fullPreviewScreenshotPath: wroteFullPreviewScreenshot ? fullPreviewScreenshotPath : "",
        fullPreview: fullPreviewArtifact ? {
            width: fullPreviewArtifact.width,
            height: fullPreviewArtifact.height,
            scale: fullPreviewArtifact.scale,
            tileHeight: fullPreviewArtifact.tileHeight,
            tileOverlap: fullPreviewArtifact.tileOverlap,
            tilePaths
        } : null,
        scrollPreview: scrollPreviewArtifact,
        htmlPath,
        copiedInputPath,
        renderInfo
    }, null, 2), "utf8");

    log(`Artifacts updated: ${screenshotPath}`);
    if (fullPreviewArtifact) {
        if (wroteFullPreviewScreenshot) {
            log(`Full preview screenshot updated: ${fullPreviewScreenshotPath}`);
        }
        log(`Full preview tiles updated: ${tileDir} (${tilePaths.length} files)`);
    }
    log(`Render stats: ${JSON.stringify(renderInfo.stats)}`);

    return {
        screenshotPath,
        fullPreviewScreenshotPath: wroteFullPreviewScreenshot ? fullPreviewScreenshotPath : "",
        tilePaths,
        scrollTilePaths: scrollPreviewArtifact.tilePaths || [],
        htmlPath,
        metaPath,
        copiedInputPath
    };
}

async function closeServer(serverHandle) {
    if (!serverHandle || !serverHandle.server) {
        return;
    }

    await new Promise((resolve) => {
        serverHandle.server.close(() => resolve());
    });
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (!options.inputFile) {
        throw new Error("Missing required argument: --file <markdown-path>");
    }
    ensureDirectory(options.outputDir);
    const logPath = path.join(options.outputDir, options.logName);
    const log = createLogger(logPath);
    const watchFiles = buildWatchFiles(options.inputFile);

    let serverHandle = null;
    let previewWindow = null;
    let isClosing = false;
    let serverClosed = false;
    let renderInFlight = false;
    let renderQueued = false;
    let externalRequestGuard = null;
    const fileWatchers = [];

    async function shutdownServer() {
        if (serverClosed) {
            return;
        }
        serverClosed = true;
        await closeServer(serverHandle);
    }

    async function renderPreview(triggerLabel) {
        if (renderInFlight) {
            renderQueued = true;
            log(`Render already running, queued another pass (${triggerLabel})`);
            return;
        }

        renderInFlight = true;
        renderQueued = false;

        try {
            const sourceContent = readInputFile(options.inputFile);
            const assetBaseUrls = buildExternalAssetBaseUrls(options.inputFile, sourceContent);
            log(`Render start (${triggerLabel}) from ${options.inputFile}`);

            await previewWindow.loadURL(`${serverHandle.baseUrl}/?previewHarness=bootstrap-${Date.now()}`);
            await waitForPageReady(previewWindow, options.timeoutMs);
            await primeStoredInput(previewWindow, "");
            await previewWindow.loadURL(`${serverHandle.baseUrl}/?previewHarness=render-${Date.now()}`);
            await waitForPageReady(previewWindow, options.timeoutMs);
            const renderInfo = await pushContentToPreview(previewWindow, sourceContent, options.timeoutMs, assetBaseUrls);
            await sleep(250);
            await captureArtifacts(previewWindow, options.outputDir, renderInfo, options.inputFile, sourceContent, log);
            assertRenderSucceeded(renderInfo, sourceContent);
            externalRequestGuard.assertNoBlockedRequests();
            log(`Render done (${triggerLabel}) with reason=${renderInfo.reason}, elapsed=${renderInfo.elapsedMs}ms`);
        }
        catch (error) {
            log(`Render failed (${triggerLabel}): ${error && error.stack ? error.stack : String(error)}`);
            throw error;
        }
        finally {
            renderInFlight = false;
            if (renderQueued && !isClosing) {
                renderQueued = false;
                setTimeout(() => {
                    renderPreview("queued-change").catch((error) => {
                        log(`Queued render failed: ${error && error.stack ? error.stack : String(error)}`);
                    });
                }, 150);
            }
        }
    }

    function stopWatching() {
        while (fileWatchers.length) {
            const watcherInfo = fileWatchers.pop();
            fs.unwatchFile(watcherInfo.filePath, watcherInfo.listener);
        }
    }

    function startWatching() {
        if (!options.watch) {
            return;
        }

        watchFiles.forEach((filePath) => {
            const listener = (curr, prev) => {
                if (isClosing) {
                    return;
                }
                if (curr.mtimeMs === prev.mtimeMs && curr.size === prev.size) {
                    return;
                }
                log(`Detected file change: ${filePath}`);
                renderPreview(`watch:${path.basename(filePath)}`).catch((error) => {
                    log(`Watch render failed: ${error && error.stack ? error.stack : String(error)}`);
                });
            };

            fs.watchFile(filePath, { interval: 400 }, listener);
            fileWatchers.push({ filePath, listener });
            log(`Watching: ${filePath}`);
        });
    }

    function markClosing() {
        if (isClosing) {
            return;
        }
        isClosing = true;
        stopWatching();
    }

    app.on("window-all-closed", (event) => {
        if (!isClosing) {
            event.preventDefault();
        }
    });

    app.on("before-quit", () => {
        markClosing();
    });

    await app.whenReady();
    app.commandLine.appendSwitch("disable-http-cache");

    serverHandle = await startServer({
        host: "127.0.0.1",
        port: 0,
        staticDir: PROJECT_ROOT,
        dataDir: path.join(PROJECT_ROOT, ".cache", "preview-harness-data"),
        openBrowser: false
    });

    log(`Preview harness server started at ${serverHandle.baseUrl}`);

    const windowOptions = applyBackgroundWindowPlacement({
        width: options.width,
        height: options.height,
        minWidth: 960,
        minHeight: 720,
        show: true,
        skipTaskbar: !options.showWindow,
        backgroundColor: "#ffffff",
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            backgroundThrottling: false,
            partition: "preview-harness"
        },
        paintWhenInitiallyHidden: true
    }, options.showWindow);

    if (!options.showWindow) {
        log("Running preview harness window offscreen so Chromium still paints without covering the desktop.");
    }

    previewWindow = new BrowserWindow(windowOptions);

    previewWindow.webContents.on("console-message", (_event, level, message) => {
        log(`Renderer console [${level}]: ${message}`);
    });

    previewWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedUrl) => {
        log(`Renderer load failed (${errorCode}) for ${validatedUrl}: ${errorDescription}`);
    });

    externalRequestGuard = createExternalRequestGuard(previewWindow, serverHandle.baseUrl, log);

    previewWindow.on("closed", async () => {
        markClosing();
        await shutdownServer();
        app.quit();
    });

    await renderPreview("initial");

    if (options.watch) {
        startWatching();
        log("Watch mode active. Leave the window open while editing.");
    }
    else {
        log("Single-run mode complete. Closing application.");
        markClosing();
        if (previewWindow && !previewWindow.isDestroyed()) {
            previewWindow.close();
        }
        else {
            await shutdownServer();
            app.quit();
        }
    }
}

main().catch((error) => {
    const message = error && error.stack ? error.stack : String(error);
    console.error(message);
    app.exit(1);
});


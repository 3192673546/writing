"use strict";

const fs = require("fs");
const path = require("path");
const { startServer } = require("../server/index");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const CACHE_ROOT = path.join(PROJECT_ROOT, ".cache");
const DEFAULT_DATA_DIR = path.join(CACHE_ROOT, "api-smoke-test");

function parseArgs(argv) {
    return {
        keepOutput: argv.includes("--keep-output"),
        dataDir: DEFAULT_DATA_DIR
    };
}

function assertInsideCache(targetPath) {
    const resolvedTarget = path.resolve(targetPath);
    const resolvedCache = path.resolve(CACHE_ROOT);
    if (resolvedTarget !== resolvedCache && !resolvedTarget.startsWith(`${resolvedCache}${path.sep}`)) {
        throw new Error(`Refusing to remove path outside project cache: ${resolvedTarget}`);
    }
}

function resetDataDir(dataDir) {
    assertInsideCache(dataDir);
    fs.rmSync(dataDir, { recursive: true, force: true });
}

async function requestJson(baseUrl, route, options = {}) {
    const response = await fetch(`${baseUrl}${route}`, options);
    const text = await response.text();
    let body = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch (err) {
        body = text;
    }
    if (!response.ok) {
        throw new Error(`${route} failed with ${response.status}: ${text}`);
    }
    return { response, body };
}

function requireSuccess(label, body) {
    if (!body || body.success !== true) {
        throw new Error(`${label} did not return success=true: ${JSON.stringify(body)}`);
    }
}

async function runApiSmokeTest(baseUrl) {
    const timestamp = Date.now();
    const folderA = `assistant-smoke-a-${timestamp}`;
    const folderB = `assistant-smoke-b-${timestamp}`;
    const docName = "sample.md";
    const renamedDocName = "sample-renamed.md";
    const docContent = "# API Smoke\n\nInline math: \\(a+b\\).";

    const health = await requestJson(baseUrl, "/api/health");
    if (health.body.status !== "ok") {
        throw new Error("Health endpoint did not return ok.");
    }

    requireSuccess("folder create A", (await requestJson(baseUrl, "/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: folderA })
    })).body);

    requireSuccess("folder create B", (await requestJson(baseUrl, "/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: folderB })
    })).body);

    requireSuccess("document save", (await requestJson(baseUrl, "/api/documents/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: docName, folder: folderA, content: docContent })
    })).body);

    const loaded = await requestJson(baseUrl, `/api/documents/${encodeURIComponent(docName)}`);
    requireSuccess("document load", loaded.body);
    if (loaded.body.content !== docContent || loaded.body.folder !== folderA) {
        throw new Error("Loaded document mismatch.");
    }

    const listed = await requestJson(baseUrl, "/api/documents/list");
    requireSuccess("documents list", listed.body);
    if (!listed.body.documents.some((item) => item.name === docName && item.folder === folderA)) {
        throw new Error("Document list did not include saved document.");
    }

    const folders = await requestJson(baseUrl, "/api/folders/list");
    requireSuccess("folders list", folders.body);
    if (!folders.body.folders.includes(folderA) || !folders.body.folders.includes(folderB)) {
        throw new Error("Folder list did not include created folders.");
    }

    const png = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
        "base64"
    );
    const form = new FormData();
    form.append("docName", docName);
    form.append("folder", folderA);
    form.append("image", new Blob([png], { type: "image/png" }), "pixel.png");

    const upload = await requestJson(baseUrl, "/api/upload", { method: "POST", body: form });
    requireSuccess("image upload", upload.body);
    if (!upload.body.url || !upload.body.filename) {
        throw new Error("Upload response missing image URL or filename.");
    }

    const imageResponse = await fetch(`${baseUrl}${upload.body.url}`);
    if (!imageResponse.ok) {
        throw new Error(`Uploaded image was not readable: ${imageResponse.status}`);
    }

    requireSuccess("document rename", (await requestJson(baseUrl, "/api/documents/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldName: docName, newName: renamedDocName })
    })).body);

    requireSuccess("document move", (await requestJson(baseUrl, "/api/documents/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ names: [renamedDocName], folder: folderB })
    })).body);

    const moved = await requestJson(baseUrl, `/api/documents/${encodeURIComponent(renamedDocName)}`);
    requireSuccess("moved document load", moved.body);
    if (moved.body.folder !== folderB) {
        throw new Error("Moved document folder mismatch.");
    }

    const copy = await requestJson(baseUrl, "/api/documents/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ names: [renamedDocName], folder: folderA })
    });
    requireSuccess("document copy", copy.body);
    if (!copy.body.created || !copy.body.created.some((name) => name.includes("副本"))) {
        throw new Error(`Copy endpoint did not create a readable copy name: ${JSON.stringify(copy.body)}`);
    }

    requireSuccess("document delete", (await requestJson(baseUrl, `/api/documents/${encodeURIComponent(renamedDocName)}`, {
        method: "DELETE"
    })).body);

    requireSuccess("folder delete A", (await requestJson(baseUrl, `/api/folders/${encodeURIComponent(folderA)}`, {
        method: "DELETE"
    })).body);

    requireSuccess("folder delete B", (await requestJson(baseUrl, `/api/folders/${encodeURIComponent(folderB)}`, {
        method: "DELETE"
    })).body);

    return {
        tested: ["health", "folders", "documents", "upload", "image read", "rename", "move", "copy", "delete"],
        folderA,
        folderB
    };
}

async function closeServer(serverHandle) {
    if (!serverHandle || !serverHandle.server) return;
    await new Promise((resolve) => serverHandle.server.close(resolve));
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    resetDataDir(options.dataDir);

    let serverHandle = null;
    let passed = false;
    try {
        serverHandle = await startServer({
            host: "127.0.0.1",
            port: 0,
            staticDir: PROJECT_ROOT,
            dataDir: options.dataDir,
            openBrowser: false
        });

        const result = await runApiSmokeTest(serverHandle.baseUrl);
        passed = true;
        console.log(JSON.stringify({
            ok: true,
            baseUrl: serverHandle.baseUrl,
            dataDir: options.dataDir,
            result
        }, null, 2));
    } finally {
        await closeServer(serverHandle);
        if (passed && !options.keepOutput) {
            resetDataDir(options.dataDir);
        }
    }
}

main().catch((error) => {
    console.error(error && error.stack ? error.stack : String(error));
    process.exitCode = 1;
});

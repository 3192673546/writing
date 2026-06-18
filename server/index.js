const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const {
    DEFAULT_LISTEN_HOST,
    IMAGES_DIR,
    LEGACY_META_NAME,
    ROOT_FOLDER,
    ROOT_FOLDER_DISK,
    UNTITLED_DOC,
    UNTITLED_FOLDER,
    ensureDirectory,
    resolveDataRoot,
    resolveStaticRoot
} = require('./app-config');
const {
    buildCopyName,
    documentBaseName,
    isAllowedImage,
    normalizeDocDirName,
    normalizeDocumentName,
    normalizeDocumentNames,
    normalizeFolderName,
    normalizeImageFilename
} = require('./file-utils');

function openInBrowser(url) {
    const safeUrl = url.replace(/"/g, '\\"');
    const command = process.platform === 'win32'
        ? `start "" "${safeUrl}"`
        : process.platform === 'darwin'
            ? `open "${safeUrl}"`
            : `xdg-open "${safeUrl}"`;
    exec(command, { shell: true }, (err) => {
        if (err) console.error('Failed to open browser automatically:', err.message);
    });
}

function openInFileManager(targetPath, callback) {
    const safePath = targetPath.replace(/"/g, '\\"');
    const command = process.platform === 'win32'
        ? `start "" "${safePath}"`
        : process.platform === 'darwin'
            ? `open "${safePath}"`
            : `xdg-open "${safePath}"`;
    exec(command, { shell: true }, callback);
}

function createApp(options = {}) {
    const dataRoot = resolveDataRoot(options.dataDir);
    const candidateStaticRoot = resolveStaticRoot(options.staticDir);
    const staticRoot = fs.existsSync(path.join(candidateStaticRoot, 'index.html')) ? candidateStaticRoot : null;

    const documentsDir = path.join(dataRoot, 'documents');
    const uploadsDir = path.join(dataRoot, 'uploads'); // legacy global uploads fallback
    const configDir = path.join(dataRoot, 'config');
    const legacyMetaPath = path.join(configDir, LEGACY_META_NAME);
    [dataRoot, documentsDir, uploadsDir, configDir].forEach(ensureDirectory);

    function folderToDisk(folder) {
        return folder === ROOT_FOLDER ? ROOT_FOLDER_DISK : folder;
    }

    function folderFromDisk(disk) {
        if (disk === ROOT_FOLDER_DISK) return ROOT_FOLDER;
        return normalizeFolderName(disk);
    }

    function encodeFolderKey(folder) {
        return folderToDisk(folder);
    }

    function decodeFolderKey(folderKey) {
        return folderFromDisk(folderKey);
    }

    function folderPath(folder) {
        return path.join(documentsDir, folderToDisk(folder));
    }

    function docDirPath(folder, docName) {
        return path.join(folderPath(folder), documentBaseName(docName));
    }

    function imagesDirPath(folder, docName) {
        return path.join(docDirPath(folder, docName), IMAGES_DIR);
    }

    function imageUrl(folder, docName, filename) {
        return `/uploads/${encodeURIComponent(encodeFolderKey(folder))}/${encodeURIComponent(documentBaseName(docName))}/${encodeURIComponent(filename)}`;
    }

    function folderExists(folder) {
        const p = folderPath(folder);
        return fs.existsSync(p) && fs.statSync(p).isDirectory();
    }

    function ensureFolder(folder) {
        ensureDirectory(folderPath(folder));
    }

    function sortFolders(folders) {
        return folders.slice().sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
    }

    function listFolders() {
        ensureFolder(ROOT_FOLDER);
        const entries = fs.readdirSync(documentsDir, { withFileTypes: true });
        const folders = entries
            .filter((e) => e.isDirectory() && e.name !== ROOT_FOLDER_DISK)
            .map((e) => normalizeFolderName(e.name))
            .filter((name) => name);
        return sortFolders(folders);
    }

    function findMainDocFile(currentDocDirPath, currentDocDirName) {
        const files = fs.readdirSync(currentDocDirPath).filter((file) => {
            const safe = normalizeDocumentName(file);
            if (!safe) return false;
            const fp = path.join(currentDocDirPath, safe);
            try {
                return fs.statSync(fp).isFile();
            } catch (err) {
                return false;
            }
        });
        if (!files.length) return '';
        const expected = `${currentDocDirName}.md`;
        if (files.includes(expected)) return expected;
        files.sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
        return files[0];
    }

    function pruneOtherMarkdown(currentDocDirPath, keepFile) {
        fs.readdirSync(currentDocDirPath).forEach((file) => {
            if (file === keepFile || !file.endsWith('.md')) return;
            const safe = normalizeDocumentName(file);
            if (!safe) return;
            const fp = path.join(currentDocDirPath, safe);
            try {
                if (fs.statSync(fp).isFile()) fs.unlinkSync(fp);
            } catch (err) {
                // ignore
            }
        });
    }

    function copyDocumentDirectory(sourceDir, targetDir) {
        if (fs.existsSync(targetDir)) {
            throw new Error('Target document folder already exists');
        }

        function copyEntries(currentSource, currentTarget) {
            ensureDirectory(currentTarget);
            fs.readdirSync(currentSource, { withFileTypes: true }).forEach((entry) => {
                const sourcePath = path.join(currentSource, entry.name);
                const targetPath = path.join(currentTarget, entry.name);
                if (entry.isDirectory()) {
                    copyEntries(sourcePath, targetPath);
                    return;
                }
                if (entry.isFile()) {
                    fs.copyFileSync(sourcePath, targetPath);
                    return;
                }
                throw new Error(`Unsupported document entry type: ${sourcePath}`);
            });
        }

        copyEntries(sourceDir, targetDir);
    }

    function scanDocs() {
        const folders = [ROOT_FOLDER].concat(listFolders());
        const docs = [];
        folders.forEach((folder) => {
            const fPath = folderPath(folder);
            if (!fs.existsSync(fPath)) return;
            const entries = fs.readdirSync(fPath, { withFileTypes: true }).filter((e) => e.isDirectory());
            entries.forEach((entry) => {
                const dName = normalizeDocDirName(entry.name);
                if (!dName || dName === IMAGES_DIR) return;
                const dPath = path.join(fPath, dName);
                const mainFile = findMainDocFile(dPath, dName);
                if (!mainFile) return;
                const safeDocName = normalizeDocumentName(mainFile);
                if (!safeDocName) return;
                const fp = path.join(dPath, safeDocName);
                try {
                    const st = fs.statSync(fp);
                    docs.push({
                        name: safeDocName,
                        folder,
                        size: st.size,
                        modified: st.mtime,
                        filePath: fp,
                        dirPath: dPath,
                        imagesPath: path.join(dPath, IMAGES_DIR)
                    });
                } catch (err) {
                    // ignore
                }
            });
        });
        docs.sort((a, b) => b.modified - a.modified);
        return docs;
    }

    function docIndex() {
        const scanned = scanDocs();
        const byName = new Map();
        scanned.forEach((doc) => {
            if (!byName.has(doc.name)) byName.set(doc.name, doc);
        });
        return {
            documents: Array.from(byName.values()).sort((a, b) => b.modified - a.modified),
            byName
        };
    }

    function listImages(imagesPath) {
        if (!fs.existsSync(imagesPath)) return [];
        return fs.readdirSync(imagesPath)
            .filter((name) => {
                const safe = normalizeImageFilename(name);
                if (!safe || !isAllowedImage(safe)) return false;
                const fp = path.join(imagesPath, safe);
                try {
                    return fs.statSync(fp).isFile();
                } catch (err) {
                    return false;
                }
            })
            .map((name) => {
                const st = fs.statSync(path.join(imagesPath, name));
                return { filename: name, size: st.size, modified: st.mtime };
            })
            .sort((a, b) => b.modified - a.modified);
    }

    function pickImageExt(file) {
        const byExt = path.extname(file.originalname || '').toLowerCase();
        if (['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'].includes(byExt)) return byExt;
        const byMime = {
            'image/jpeg': '.jpg',
            'image/png': '.png',
            'image/gif': '.gif',
            'image/webp': '.webp',
            'image/bmp': '.bmp'
        };
        return byMime[file.mimetype] || '.png';
    }

    function nextImageName(imagesPath, ext) {
        const existing = new Set(fs.existsSync(imagesPath) ? fs.readdirSync(imagesPath).map((n) => n.toLowerCase()) : []);
        let i = 1;
        let candidate = `image${i}${ext}`;
        while (existing.has(candidate.toLowerCase())) {
            i += 1;
            candidate = `image${i}${ext}`;
        }
        return candidate;
    }

    function legacyFolderMap() {
        if (!fs.existsSync(legacyMetaPath)) return {};
        try {
            const raw = fs.readFileSync(legacyMetaPath, 'utf8').trim();
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            const map = {};
            Object.entries(parsed && parsed.docFolders ? parsed.docFolders : {}).forEach(([name, folder]) => {
                const safeName = normalizeDocumentName(name);
                const safeFolder = normalizeFolderName(folder);
                if (safeName && safeFolder !== null) map[safeName] = safeFolder;
            });
            return map;
        } catch (err) {
            return {};
        }
    }

    function migrateLegacyDocs() {
        ensureFolder(ROOT_FOLDER);
        const oldFiles = fs.readdirSync(documentsDir).filter((file) => {
            const safe = normalizeDocumentName(file);
            if (!safe) return false;
            const fp = path.join(documentsDir, safe);
            try {
                return fs.statSync(fp).isFile();
            } catch (err) {
                return false;
            }
        });
        if (!oldFiles.length) return;

        const map = legacyFolderMap();
        const existing = new Set(scanDocs().map((d) => d.name));
        oldFiles.forEach((name) => {
            const targetFolder = map[name] === undefined ? ROOT_FOLDER : map[name];
            if (targetFolder !== ROOT_FOLDER && !folderExists(targetFolder)) ensureFolder(targetFolder);

            let targetName = name;
            if (existing.has(targetName)) {
                targetName = buildCopyName(targetName, existing);
            }

            const source = path.join(documentsDir, name);
            const targetDir = docDirPath(targetFolder, targetName);
            ensureDirectory(targetDir);
            const target = path.join(targetDir, targetName);
            fs.renameSync(source, target);
            pruneOtherMarkdown(targetDir, targetName);
            existing.add(targetName);
        });
    }

    migrateLegacyDocs();

    const app = express();
    app.use(express.json());
    app.use(cors());

    const upload = multer({
        storage: multer.memoryStorage(),
        fileFilter: (req, file, cb) => {
            const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp'];
            cb(allowedTypes.includes(file.mimetype) ? null : new Error('Only image files are allowed'), allowedTypes.includes(file.mimetype));
        },
        limits: { fileSize: 10 * 1024 * 1024 }
    });

    app.post('/api/upload', upload.single('image'), (req, res) => {
        if (!req.file) return res.status(400).json({ error: 'No image file provided' });
        const safeDoc = normalizeDocumentName((req.body && req.body.docName) || UNTITLED_DOC);
        if (!safeDoc) return res.status(400).json({ error: 'Invalid document name' });
        const hasFolderField = Object.prototype.hasOwnProperty.call(req.body || {}, 'folder');
        const normalizedFolder = normalizeFolderName(req.body ? req.body.folder : undefined);
        if (normalizedFolder === null) return res.status(400).json({ error: 'Invalid folder name' });

        try {
            const index = docIndex();
            const existingDoc = index.byName.get(safeDoc);
            let targetFolder = hasFolderField ? normalizedFolder : ROOT_FOLDER;
            if (existingDoc) targetFolder = existingDoc.folder;
            if (!hasFolderField && safeDoc === UNTITLED_DOC) targetFolder = UNTITLED_FOLDER;
            if (!folderExists(targetFolder)) {
                if (targetFolder === UNTITLED_FOLDER) ensureFolder(targetFolder);
                else return res.status(400).json({ error: 'Folder not found' });
            }

            const dPath = docDirPath(targetFolder, safeDoc);
            const imgPath = imagesDirPath(targetFolder, safeDoc);
            ensureDirectory(dPath);
            ensureDirectory(imgPath);
            const ext = pickImageExt(req.file);
            const filename = nextImageName(imgPath, ext);
            fs.writeFileSync(path.join(imgPath, filename), req.file.buffer);

            return res.json({
                success: true,
                url: imageUrl(targetFolder, safeDoc, filename),
                filename,
                docName: safeDoc,
                folder: targetFolder
            });
        } catch (err) {
            console.error('Error saving uploaded image:', err);
            return res.status(500).json({ error: 'Failed to save image' });
        }
    });

    app.get('/uploads/:folderKey/:docKey/:filename', (req, res) => {
        const folder = decodeFolderKey(req.params.folderKey);
        const docKey = normalizeDocDirName(req.params.docKey);
        const filename = normalizeImageFilename(req.params.filename);
        if (folder === null || !docKey || !filename) return res.status(400).json({ error: 'Invalid image path' });
        const p = path.join(folderPath(folder), docKey, IMAGES_DIR, filename);
        try {
            if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return res.status(404).json({ error: 'Image not found' });
            return res.sendFile(p);
        } catch (err) {
            console.error('Error reading image:', err);
            return res.status(500).json({ error: 'Failed to read image' });
        }
    });

    app.use('/uploads', express.static(uploadsDir));

    app.get('/external-assets', (req, res) => {
        try {
            const rawPath = String((req.query && req.query.path) || '');
            if (!rawPath) return res.status(400).json({ error: 'Missing external asset path' });

            const resolvedPath = path.resolve(rawPath);
            if (!isAllowedImage(path.basename(resolvedPath))) {
                return res.status(400).json({ error: 'Unsupported external asset type' });
            }
            if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
                return res.status(404).json({ error: 'External asset not found' });
            }

            return res.sendFile(resolvedPath);
        } catch (err) {
            console.error('Error reading external asset:', err);
            return res.status(500).json({ error: 'Failed to read external asset' });
        }
    });

    app.get('/api/health', (req, res) => {
        res.json({ status: 'ok' });
    });

    app.get('/api/folders/list', (req, res) => {
        try {
            const folders = listFolders();
            const counts = { [ROOT_FOLDER]: 0 };
            folders.forEach((f) => { counts[f] = 0; });
            docIndex().documents.forEach((doc) => {
                const folder = doc.folder || ROOT_FOLDER;
                if (!Object.prototype.hasOwnProperty.call(counts, folder)) counts[folder] = 0;
                counts[folder] += 1;
            });
            return res.json({ success: true, folders, counts });
        } catch (err) {
            console.error('Error listing folders:', err);
            return res.status(500).json({ error: 'Failed to list folders' });
        }
    });

    app.post('/api/folders', (req, res) => {
        const folder = normalizeFolderName(req.body && req.body.name);
        if (!folder) return res.status(400).json({ error: 'Invalid folder name' });
        try {
            if (folderExists(folder)) return res.status(409).json({ error: 'Folder already exists' });
            ensureFolder(folder);
            return res.json({ success: true, folder });
        } catch (err) {
            console.error('Error creating folder:', err);
            return res.status(500).json({ error: 'Failed to create folder' });
        }
    });

    app.post('/api/folders/rename', (req, res) => {
        const oldFolder = normalizeFolderName(req.body && req.body.oldName);
        const newFolder = normalizeFolderName(req.body && req.body.newName);
        if (!oldFolder || !newFolder) return res.status(400).json({ error: 'Invalid folder name' });
        try {
            const oldPath = folderPath(oldFolder);
            const newPath = folderPath(newFolder);
            if (!fs.existsSync(oldPath) || !fs.statSync(oldPath).isDirectory()) return res.status(404).json({ error: 'Folder not found' });
            if (oldFolder === newFolder) return res.json({ success: true, oldFolder, newFolder, updatedDocuments: 0 });
            if (fs.existsSync(newPath)) return res.status(409).json({ error: 'Target folder already exists' });
            const updatedDocuments = docIndex().documents.filter((d) => d.folder === oldFolder).length;
            fs.renameSync(oldPath, newPath);
            return res.json({ success: true, oldFolder, newFolder, updatedDocuments });
        } catch (err) {
            console.error('Error renaming folder:', err);
            return res.status(500).json({ error: 'Failed to rename folder' });
        }
    });

    app.delete('/api/folders/:name', (req, res) => {
        const folder = normalizeFolderName(req.params.name);
        if (!folder) return res.status(400).json({ error: 'Invalid folder name' });
        try {
            const p = folderPath(folder);
            if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) return res.status(404).json({ error: 'Folder not found' });
            const deletedDocuments = docIndex().documents.filter((d) => d.folder === folder).map((d) => d.name);
            fs.rmSync(p, { recursive: true, force: true });
            return res.json({ success: true, deletedCount: deletedDocuments.length, deletedDocuments });
        } catch (err) {
            console.error('Error deleting folder:', err);
            return res.status(500).json({ error: 'Failed to delete folder' });
        }
    });

    app.post('/api/documents/save', (req, res) => {
        const { name, content } = req.body || {};
        if (!name || content === undefined) return res.status(400).json({ error: 'Document name and content required' });
        const safeName = normalizeDocumentName(name);
        if (!safeName) return res.status(400).json({ error: 'Document name must end with .md' });
        const sourceDocName = normalizeDocumentName(req.body && req.body.sourceDocName);
        const sourceFolder = normalizeFolderName(req.body ? req.body.sourceFolder : undefined);
        if (req.body && req.body.sourceFolder !== undefined && sourceFolder === null) {
            return res.status(400).json({ error: 'Invalid source folder name' });
        }
        const hasFolderField = Object.prototype.hasOwnProperty.call(req.body || {}, 'folder');
        const normalizedFolder = normalizeFolderName(req.body ? req.body.folder : undefined);
        if (normalizedFolder === null) return res.status(400).json({ error: 'Invalid folder name' });

        try {
            const index = docIndex();
            const existingDoc = index.byName.get(safeName);
            let targetFolder = ROOT_FOLDER;
            if (existingDoc) targetFolder = hasFolderField ? normalizedFolder : existingDoc.folder;
            else if (hasFolderField) targetFolder = normalizedFolder;
            else if (safeName === UNTITLED_DOC) targetFolder = UNTITLED_FOLDER;

            if (!folderExists(targetFolder)) {
                if (targetFolder === UNTITLED_FOLDER) ensureFolder(targetFolder);
                else return res.status(400).json({ error: 'Folder not found' });
            }

            let targetDir = docDirPath(targetFolder, safeName);
            if (existingDoc) {
                targetDir = existingDoc.dirPath;
                if (existingDoc.folder !== targetFolder) {
                    const moveTarget = docDirPath(targetFolder, safeName);
                    if (path.resolve(moveTarget) !== path.resolve(existingDoc.dirPath)) {
                        if (fs.existsSync(moveTarget)) return res.status(409).json({ error: 'Target document folder already exists' });
                        fs.renameSync(existingDoc.dirPath, moveTarget);
                        targetDir = moveTarget;
                    }
                }
            } else {
                if (
                    sourceDocName
                    && sourceFolder !== null
                    && !(sourceDocName === safeName && sourceFolder === targetFolder)
                ) {
                    const sourceDir = docDirPath(sourceFolder, sourceDocName);
                    if (
                        path.resolve(sourceDir) !== path.resolve(targetDir)
                        && fs.existsSync(sourceDir)
                        && !fs.existsSync(targetDir)
                    ) {
                        ensureFolder(targetFolder);
                        fs.renameSync(sourceDir, targetDir);
                    }
                }
                ensureDirectory(targetDir);
            }

            ensureDirectory(path.join(targetDir, IMAGES_DIR));
            fs.writeFileSync(path.join(targetDir, safeName), String(content), 'utf8');
            pruneOtherMarkdown(targetDir, safeName);
            return res.json({ success: true, name: safeName, folder: targetFolder });
        } catch (err) {
            console.error('Error saving document:', err);
            return res.status(500).json({ error: 'Failed to save document' });
        }
    });

    app.post('/api/documents/rename', (req, res) => {
        const oldName = normalizeDocumentName(req.body && req.body.oldName);
        const newName = normalizeDocumentName(req.body && req.body.newName);
        if (!oldName || !newName) return res.status(400).json({ error: 'Invalid document name' });
        try {
            const index = docIndex();
            const oldDoc = index.byName.get(oldName);
            if (!oldDoc) return res.status(404).json({ error: 'Document not found' });
            if (oldName === newName) return res.json({ success: true, oldName, newName, folder: oldDoc.folder });
            if (index.byName.has(newName)) return res.status(409).json({ error: 'Target document name already exists' });

            const targetDir = docDirPath(oldDoc.folder, newName);
            if (path.resolve(targetDir) !== path.resolve(oldDoc.dirPath) && fs.existsSync(targetDir)) {
                return res.status(409).json({ error: 'Target document folder already exists' });
            }

            fs.renameSync(oldDoc.dirPath, targetDir);
            const oldFile = path.join(targetDir, oldName);
            const newFile = path.join(targetDir, newName);
            if (fs.existsSync(oldFile)) fs.renameSync(oldFile, newFile);
            else if (!fs.existsSync(newFile)) fs.writeFileSync(newFile, '', 'utf8');
            pruneOtherMarkdown(targetDir, newName);
            return res.json({ success: true, oldName, newName, folder: oldDoc.folder });
        } catch (err) {
            console.error('Error renaming document:', err);
            return res.status(500).json({ error: 'Failed to rename document' });
        }
    });

    app.post('/api/documents/move', (req, res) => {
        const names = normalizeDocumentNames(req.body && req.body.names);
        if (!names.length) return res.status(400).json({ error: 'No valid document names provided' });
        const folder = normalizeFolderName(req.body ? req.body.folder : undefined);
        if (folder === null) return res.status(400).json({ error: 'Invalid folder name' });
        try {
            if (!folderExists(folder)) return res.status(400).json({ error: 'Folder not found' });
            const index = docIndex();
            const missing = names.filter((n) => !index.byName.has(n));
            if (missing.length) return res.status(404).json({ error: `Documents not found: ${missing.join(', ')}` });

            const conflicts = names.filter((name) => {
                const doc = index.byName.get(name);
                const target = docDirPath(folder, name);
                return path.resolve(target) !== path.resolve(doc.dirPath) && fs.existsSync(target);
            });
            if (conflicts.length) return res.status(409).json({ error: `Target already has document folder: ${conflicts.join(', ')}` });

            names.forEach((name) => {
                const doc = index.byName.get(name);
                if (doc.folder === folder) return;
                fs.renameSync(doc.dirPath, docDirPath(folder, name));
            });
            return res.json({ success: true, moved: names, folder });
        } catch (err) {
            console.error('Error moving documents:', err);
            return res.status(500).json({ error: 'Failed to move documents' });
        }
    });

    app.post('/api/documents/copy', (req, res) => {
        const names = normalizeDocumentNames(req.body && req.body.names);
        if (!names.length) return res.status(400).json({ error: 'No valid document names provided' });
        const folder = normalizeFolderName(req.body ? req.body.folder : undefined);
        if (folder === null) return res.status(400).json({ error: 'Invalid folder name' });
        try {
            if (!folderExists(folder)) return res.status(400).json({ error: 'Folder not found' });
            const index = docIndex();
            const missing = names.filter((n) => !index.byName.has(n));
            if (missing.length) return res.status(404).json({ error: `Documents not found: ${missing.join(', ')}` });

            const existingNames = new Set(index.documents.map((d) => d.name));
            const created = [];
            names.forEach((name) => {
                const source = index.byName.get(name);
                let copyName = buildCopyName(name, existingNames);
                let target = docDirPath(folder, copyName);
                while (fs.existsSync(target)) {
                    existingNames.add(copyName);
                    copyName = buildCopyName(name, existingNames);
                    target = docDirPath(folder, copyName);
                }
                copyDocumentDirectory(source.dirPath, target);
                const sourceFile = path.join(target, source.name);
                const copyFile = path.join(target, copyName);
                const copiedMainFile = fs.existsSync(sourceFile)
                    ? source.name
                    : findMainDocFile(target, documentBaseName(source.name));
                if (copiedMainFile && copiedMainFile !== copyName) {
                    fs.renameSync(path.join(target, copiedMainFile), copyFile);
                } else if (!copiedMainFile && !fs.existsSync(copyFile)) {
                    fs.writeFileSync(copyFile, '', 'utf8');
                }
                pruneOtherMarkdown(target, copyName);
                existingNames.add(copyName);
                created.push(copyName);
            });
            return res.json({ success: true, created, folder });
        } catch (err) {
            console.error('Error copying documents:', err);
            return res.status(500).json({ error: 'Failed to copy documents' });
        }
    });

    app.get('/api/documents/list', (req, res) => {
        try {
            const documents = docIndex().documents.map((doc) => ({
                name: doc.name,
                folder: doc.folder,
                size: doc.size,
                modified: doc.modified
            }));
            return res.json({ success: true, documents });
        } catch (err) {
            console.error('Error listing documents:', err);
            return res.status(500).json({ error: 'Failed to list documents' });
        }
    });

    app.get('/api/documents/:name', (req, res) => {
        const safeName = normalizeDocumentName(req.params.name);
        if (!safeName) return res.status(400).json({ error: 'Invalid document name' });
        try {
            const doc = docIndex().byName.get(safeName);
            if (!doc) return res.status(404).json({ error: 'Document not found' });
            const content = fs.readFileSync(doc.filePath, 'utf8');
            return res.json({ success: true, name: doc.name, folder: doc.folder, content });
        } catch (err) {
            console.error('Error reading document:', err);
            return res.status(500).json({ error: 'Failed to read document' });
        }
    });

    app.delete('/api/documents/:name', (req, res) => {
        const safeName = normalizeDocumentName(req.params.name);
        if (!safeName) return res.status(400).json({ error: 'Invalid document name' });
        try {
            const doc = docIndex().byName.get(safeName);
            if (!doc) return res.status(404).json({ error: 'Document not found' });
            fs.rmSync(doc.dirPath, { recursive: true, force: true });
            return res.json({ success: true });
        } catch (err) {
            console.error('Error deleting document:', err);
            return res.status(500).json({ error: 'Failed to delete document' });
        }
    });

    app.get('/api/images/list', (req, res) => {
        try {
            const folderMap = new Map();
            const flat = [];
            const docs = docIndex().documents;
            docs.forEach((doc) => {
                const images = listImages(doc.imagesPath).map((img) => {
                    const item = {
                        filename: img.filename,
                        size: img.size,
                        modified: img.modified,
                        url: imageUrl(doc.folder, doc.name, img.filename),
                        folder: doc.folder,
                        docName: doc.name
                    };
                    flat.push(item);
                    return item;
                });
                const key = doc.folder || ROOT_FOLDER;
                if (!folderMap.has(key)) {
                    folderMap.set(key, { folder: key, documentCount: 0, imageCount: 0, documents: [] });
                }
                const node = folderMap.get(key);
                node.documentCount += 1;
                node.imageCount += images.length;
                node.documents.push({ name: doc.name, imageCount: images.length, images });
            });

            listFolders().forEach((f) => {
                if (!folderMap.has(f)) folderMap.set(f, { folder: f, documentCount: 0, imageCount: 0, documents: [] });
            });
            if (!folderMap.has(ROOT_FOLDER)) {
                folderMap.set(ROOT_FOLDER, { folder: ROOT_FOLDER, documentCount: 0, imageCount: 0, documents: [] });
            }

            const folders = Array.from(folderMap.values()).map((node) => ({
                folder: node.folder,
                documentCount: node.documentCount,
                imageCount: node.imageCount,
                documents: node.documents.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
            })).sort((a, b) => {
                if (a.folder === ROOT_FOLDER) return -1;
                if (b.folder === ROOT_FOLDER) return 1;
                return a.folder.localeCompare(b.folder, 'zh-Hans-CN');
            });

            return res.json({ success: true, folders, images: flat.sort((a, b) => b.modified - a.modified) });
        } catch (err) {
            console.error('Error listing images:', err);
            return res.status(500).json({ error: 'Failed to list images' });
        }
    });

    app.delete('/api/images', (req, res) => {
        const folder = normalizeFolderName(req.body && req.body.folder);
        const docName = normalizeDocumentName(req.body && req.body.docName);
        const filename = normalizeImageFilename(req.body && req.body.filename);
        if (folder === null || !docName || !filename) return res.status(400).json({ error: 'Invalid image delete request' });
        try {
            const p = path.join(imagesDirPath(folder, docName), filename);
            if (!fs.existsSync(p)) return res.status(404).json({ error: 'Image not found' });
            fs.unlinkSync(p);
            return res.json({ success: true });
        } catch (err) {
            console.error('Error deleting image:', err);
            return res.status(500).json({ error: 'Failed to delete image' });
        }
    });

    app.delete('/api/images/:filename', (req, res) => {
        const safeFilename = normalizeImageFilename(req.params.filename);
        if (!safeFilename) return res.status(400).json({ error: 'Invalid image name' });
        try {
            const p = path.join(uploadsDir, safeFilename);
            if (!fs.existsSync(p)) return res.status(404).json({ error: 'Image not found' });
            fs.unlinkSync(p);
            return res.json({ success: true });
        } catch (err) {
            console.error('Error deleting legacy image:', err);
            return res.status(500).json({ error: 'Failed to delete image' });
        }
    });

    app.post('/api/images/open-folder', (req, res) => {
        const folder = normalizeFolderName(req.body && req.body.folder);
        const docName = normalizeDocumentName(req.body && req.body.docName);
        if (folder === null || !docName) return res.status(400).json({ error: 'Invalid image folder request' });
        try {
            const doc = docIndex().byName.get(docName);
            if (!doc) return res.status(404).json({ error: 'Document not found' });
            if (doc.folder !== folder) return res.status(400).json({ error: 'Folder and document mismatch' });
            const p = imagesDirPath(folder, docName);
            ensureDirectory(p);
            openInFileManager(p, (err) => {
                if (err) return res.status(500).json({ error: 'Failed to open image folder' });
                return res.json({ success: true, path: p });
            });
        } catch (err) {
            console.error('Error opening image folder:', err);
            return res.status(500).json({ error: 'Failed to open image folder' });
        }
    });

    if (staticRoot) {
        app.use(express.static(staticRoot));
        app.get('/', (req, res) => {
            res.sendFile(path.join(staticRoot, 'index.html'));
        });
    }

    app.use((err, req, res, next) => {
        console.error(err);
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File too large. Max size is 10MB' });
        }
        return res.status(500).json({ error: err.message || 'Internal server error' });
    });

    return {
        app,
        dataRoot,
        uploadsDir,
        documentsDir,
        configDir,
        staticRoot
    };
}

function startServer(options = {}) {
    const host = options.host || process.env.WRITING_HOST || DEFAULT_LISTEN_HOST;
    const requestedPort = Object.prototype.hasOwnProperty.call(options, 'port')
        ? options.port
        : process.env.WRITING_PORT;
    const port = Number(requestedPort !== undefined ? requestedPort : 3000);
    const shouldOpenBrowser = options.openBrowser === true || process.env.WRITING_OPEN_BROWSER === '1';

    const {
        app,
        dataRoot,
        uploadsDir,
        documentsDir,
        configDir,
        staticRoot
    } = createApp(options);

    return new Promise((resolve, reject) => {
        const server = app.listen(port, host, () => {
            const address = server.address();
            const actualPort = typeof address === 'object' && address ? address.port : port;
            const localHost = host === '0.0.0.0' ? '127.0.0.1' : host;
            const baseUrl = `http://${localHost}:${actualPort}`;

            console.log(`Writing server running at ${baseUrl}`);
            console.log(`Data directory: ${dataRoot}`);
            console.log(`Documents directory: ${documentsDir}`);
            console.log(`Uploads directory: ${uploadsDir}`);
            console.log(`Config directory: ${configDir}`);
            if (staticRoot) {
                console.log(`Static directory: ${staticRoot}`);
            }

            if (shouldOpenBrowser) {
                openInBrowser(`${baseUrl}/`);
            }

            resolve({
                server,
                host,
                port: actualPort,
                baseUrl,
                dataRoot,
                uploadsDir,
                documentsDir,
                configDir,
                staticRoot
            });
        });

        server.on('error', reject);
    });
}

if (require.main === module) {
    const openBrowserArg = process.argv.includes('--open') || process.argv.includes('-o');
    startServer({ openBrowser: openBrowserArg }).catch((err) => {
        console.error('Failed to start server:', err);
        process.exit(1);
    });
}

module.exports = {
    createApp,
    startServer
};

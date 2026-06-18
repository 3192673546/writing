        const ROOT_FOLDER = '';
        const ROOT_FOLDER_LABEL = '根目录';

        let allDocuments = [];
        let imageFolders = [];
        let folders = [];
        let folderCounts = {};
        let selectedFolder = ROOT_FOLDER;
        let selectedDocNames = new Set();
        let clipboardState = null;
        let imageViewLevel = 'folders';
        let selectedImageFolder = ROOT_FOLDER;
        let selectedImageDocName = '';
        const folderPanel = document.querySelector('.folder-panel');
        const folderContextMenu = document.getElementById('folderContextMenu');
        const nameDialogOverlay = document.getElementById('nameDialogOverlay');
        const nameDialogTitle = document.getElementById('nameDialogTitle');
        const nameDialogInput = document.getElementById('nameDialogInput');
        const nameDialogCancel = document.getElementById('nameDialogCancel');
        const nameDialogConfirm = document.getElementById('nameDialogConfirm');
        let nameDialogResolver = null;

        const editorBaseUrl = window.location.origin;
        document.getElementById('backToEditor').href = editorBaseUrl + '/';

        document.getElementById('logoutBtn').addEventListener('click', function() {
            location.reload();
        });

        const toggleDarkModeBtn = document.getElementById('toggleDarkMode');
        function updateDarkModeButtonText() {
            toggleDarkModeBtn.textContent = document.body.classList.contains('dark-mode')
                ? '切换亮色模式'
                : '切换暗黑模式';
        }
        toggleDarkModeBtn.addEventListener('click', function() {
            document.body.classList.toggle('dark-mode');
            localStorage.setItem('darkMode', document.body.classList.contains('dark-mode'));
            updateDarkModeButtonText();
        });
        if (localStorage.getItem('darkMode') === 'true') {
            document.body.classList.add('dark-mode');
        }
        updateDarkModeButtonText();

        function folderLabel(folder) {
            return folder || ROOT_FOLDER_LABEL;
        }

        function formatSize(bytes) {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
        }

        function formatDate(dateStr) {
            const date = new Date(dateStr);
            return date.toLocaleString('zh-CN');
        }

        function escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text == null ? '' : String(text);
            return div.innerHTML;
        }

        function decodeDataValue(value) {
            if (value == null) {
                return '';
            }
            try {
                return decodeURIComponent(value);
            } catch (err) {
                return value;
            }
        }

        function logDebug(event, detail) {
            // 交付版默认关闭界面调试日志，保留调用位以简化代码路径。
            void event;
            void detail;
        }

        function getImageFolderNode(folder) {
            const key = folder || ROOT_FOLDER;
            return imageFolders.find((item) => (item.folder || ROOT_FOLDER) === key) || null;
        }

        function getImageDocNode(folder, docName) {
            const folderNode = getImageFolderNode(folder);
            if (!folderNode) {
                return null;
            }
            return (folderNode.documents || []).find((doc) => doc.name === docName) || null;
        }

        function getFilteredDocuments() {
            const query = document.getElementById('docSearch').value.trim().toLowerCase();
            return allDocuments.filter((doc) => {
                const docFolder = doc.folder || ROOT_FOLDER;
                if (docFolder !== selectedFolder) {
                    return false;
                }
                return !query || doc.name.toLowerCase().includes(query);
            });
        }

        function refreshSelectAllState() {
            const filtered = getFilteredDocuments();
            const selectedCountInView = filtered.filter((doc) => selectedDocNames.has(doc.name)).length;
            const selectAll = document.getElementById('selectAllDocs');
            selectAll.checked = filtered.length > 0 && selectedCountInView === filtered.length;
            selectAll.indeterminate = selectedCountInView > 0 && selectedCountInView < filtered.length;
        }

        function updateSelectionStatus() {
            document.getElementById('selectionStatus').textContent = '已选 ' + selectedDocNames.size + ' 个文档';
        }

        function updateClipboardStatus() {
            const status = document.getElementById('clipboardStatus');
            if (!clipboardState || !clipboardState.names.length) {
                status.textContent = '剪贴板: 空';
                return;
            }
            const modeText = clipboardState.mode === 'cut' ? '剪切' : '复制';
            status.textContent = '剪贴板: ' + modeText + ' ' + clipboardState.names.length + ' 个文档';
        }

        function renderFolderList() {
            const folderList = document.getElementById('folderList');
            const items = [ROOT_FOLDER].concat(folders);

            folderList.innerHTML = items.map((folder) => {
                const isActive = folder === selectedFolder;
                const count = folderCounts[folder] || 0;
                return (
                    '<li data-folder="' + encodeURIComponent(folder) + '" class="' + (isActive ? 'active' : '') + '">' +
                        '<span class="name">' + escapeHtml(folderLabel(folder)) + '</span>' +
                        '<span class="count">' + count + '</span>' +
                    '</li>'
                );
            }).join('');
        }

        function renderDocuments(documents) {
            const tbody = document.getElementById('documentsBody');
            if (documents.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" class="empty-state">当前文件夹暂无文档</td></tr>';
                refreshSelectAllState();
                return;
            }

            tbody.innerHTML = documents.map((doc) => {
                const encodedName = encodeURIComponent(doc.name);
                return (
                    '<tr>' +
                        '<td><input type="checkbox" class="doc-select" data-name="' + encodedName + '"' +
                            (selectedDocNames.has(doc.name) ? ' checked' : '') + '></td>' +
                        '<td class="doc-name">' + escapeHtml(doc.name) + '</td>' +
                        '<td class="doc-folder">' + escapeHtml(folderLabel(doc.folder || ROOT_FOLDER)) + '</td>' +
                        '<td>' + formatSize(doc.size) + '</td>' +
                        '<td>' + formatDate(doc.modified) + '</td>' +
                        '<td class="doc-actions">' +
                            '<button class="btn-open" data-action="open" data-name="' + encodedName + '">打开</button>' +
                            '<button class="btn-rename" data-action="rename" data-name="' + encodedName + '">重命名</button>' +
                            '<button class="btn-delete" data-action="delete" data-name="' + encodedName + '">删除</button>' +
                        '</td>' +
                    '</tr>'
                );
            }).join('');

            refreshSelectAllState();
        }

        function renderDocumentSection() {
            renderFolderList();
            renderDocuments(getFilteredDocuments());
            updateSelectionStatus();
            updateClipboardStatus();
        }

        function pruneSelectionAndClipboard() {
            const existingNames = new Set(allDocuments.map((doc) => doc.name));

            selectedDocNames.forEach((name) => {
                if (!existingNames.has(name)) {
                    selectedDocNames.delete(name);
                }
            });

            if (clipboardState && clipboardState.names) {
                clipboardState.names = clipboardState.names.filter((name) => existingNames.has(name));
                if (clipboardState.names.length === 0) {
                    clipboardState = null;
                }
            }
        }

        function loadFolders() {
            return fetch('/api/folders/list')
                .then((res) => res.json())
                .then((data) => {
                    if (!data.success) {
                        throw new Error(data.error || '加载文件夹失败');
                    }
                    folders = Array.isArray(data.folders) ? data.folders : [];
                    folderCounts = data.counts && typeof data.counts === 'object' ? data.counts : {};
                    if (selectedFolder !== ROOT_FOLDER && folders.indexOf(selectedFolder) === -1) {
                        selectedFolder = ROOT_FOLDER;
                    }
                });
        }

        function loadDocuments() {
            return fetch('/api/documents/list')
                .then((res) => res.json())
                .then((data) => {
                    if (!data.success) {
                        throw new Error(data.error || '加载文档失败');
                    }
                    allDocuments = Array.isArray(data.documents) ? data.documents : [];
                    pruneSelectionAndClipboard();
                });
        }

        function refreshDocumentsAndFolders() {
            return Promise.all([loadFolders(), loadDocuments(), loadImages()])
                .then(() => {
                    renderDocumentSection();
                })
                .catch((err) => {
                    alert('加载文档管理数据失败: ' + err.message);
                });
        }

        function closeNameDialog(value) {
            nameDialogOverlay.style.display = 'none';
            const resolver = nameDialogResolver;
            nameDialogResolver = null;
            if (resolver) {
                resolver(value);
            }
        }

        function openNameDialog(title, initialValue) {
            return new Promise((resolve) => {
                nameDialogResolver = resolve;
                nameDialogTitle.textContent = title;
                nameDialogInput.value = initialValue || '';
                nameDialogOverlay.style.display = 'flex';
                setTimeout(() => {
                    nameDialogInput.focus();
                    nameDialogInput.select();
                }, 0);
            });
        }

        function createFolder() {
            logDebug('create-folder-dialog-open', { selectedFolder });
            openNameDialog('新建文件夹', '')
                .then((folderName) => {
                    if (folderName === null) {
                        logDebug('create-folder-cancel', {});
                        return null;
                    }
                    const trimmed = folderName.trim();
                    if (!trimmed) {
                        logDebug('create-folder-invalid-empty', {});
                        alert('文件夹名称不能为空');
                        return null;
                    }
                    logDebug('create-folder-submit', { name: trimmed });

                    return fetch('/api/folders', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name: trimmed })
                    })
                        .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                        .then((result) => {
                            if (!result.ok || !result.data.success) {
                                const serverError = result && result.data ? String(result.data.error || '') : '';
                                if (/already exists/i.test(serverError)) {
                                    throw new Error('文件夹已存在，请换个名字');
                                }
                                throw new Error(serverError || '创建失败');
                            }
                            logDebug('create-folder-success', { folder: result.data.folder });
                            selectedFolder = result.data.folder;
                            return refreshDocumentsAndFolders();
                        });
                })
                .catch((err) => {
                    logDebug('create-folder-failed', { error: err.message });
                    alert('创建文件夹失败: ' + err.message);
                });
        }

        function deleteCurrentFolder() {
            if (selectedFolder === ROOT_FOLDER) {
                alert('根目录不能删除');
                return;
            }
            const confirmText = '确定删除文件夹 "' + selectedFolder + '" 吗？\n该文件夹内所有文档会被一并删除。';
            logDebug('delete-folder-confirm', { folder: selectedFolder });
            if (!confirm(confirmText)) {
                logDebug('delete-folder-cancel', { folder: selectedFolder });
                return;
            }
            logDebug('delete-folder-submit', { folder: selectedFolder });

            fetch('/api/folders/' + encodeURIComponent(selectedFolder), {
                method: 'DELETE'
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then((result) => {
                    if (!result.ok || !result.data.success) {
                        throw new Error(result.data.error || '删除失败');
                    }
                    logDebug('delete-folder-success', {
                        folder: selectedFolder,
                        deletedCount: result.data.deletedCount || 0
                    });
                    selectedFolder = ROOT_FOLDER;
                    selectedDocNames.clear();
                    clipboardState = null;
                    return refreshDocumentsAndFolders();
                })
                .catch((err) => {
                    logDebug('delete-folder-failed', { error: err.message });
                    alert('删除文件夹失败: ' + err.message);
                });
        }

        function renameCurrentFolder() {
            if (selectedFolder === ROOT_FOLDER) {
                alert('根目录不能重命名');
                return;
            }

            logDebug('rename-folder-dialog-open', { selectedFolder });
            openNameDialog('重命名文件夹', selectedFolder)
                .then((newNameInput) => {
                    if (newNameInput === null) {
                        logDebug('rename-folder-cancel', { selectedFolder });
                        return null;
                    }

                    const newName = newNameInput.trim();
                    if (!newName) {
                        logDebug('rename-folder-invalid-empty', { selectedFolder });
                        alert('文件夹名称不能为空');
                        return null;
                    }
                    logDebug('rename-folder-submit', { oldFolder: selectedFolder, newName });

                    return fetch('/api/folders/rename', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            oldName: selectedFolder,
                            newName
                        })
                    })
                        .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                        .then((result) => {
                            if (!result.ok || !result.data.success) {
                                throw new Error(result.data.error || '重命名失败');
                            }
                            logDebug('rename-folder-success', {
                                oldFolder: selectedFolder,
                                newFolder: result.data.newFolder || newName
                            });
                            selectedFolder = result.data.newFolder || newName;
                            return refreshDocumentsAndFolders();
                        });
                })
                .catch((err) => {
                    logDebug('rename-folder-failed', { error: err.message });
                    alert('重命名文件夹失败: ' + err.message);
                });
        }

        function openDocument(name) {
            const editorUrl = editorBaseUrl + '/?doc=' + encodeURIComponent(name);
            window.open(editorUrl, '_blank');
        }

        function deleteDocument(name) {
            if (!confirm('确定要删除文档 "' + name + '" 吗？')) {
                return;
            }

            fetch('/api/documents/' + encodeURIComponent(name), {
                method: 'DELETE'
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then((result) => {
                    if (!result.ok || !result.data.success) {
                        throw new Error(result.data.error || '删除失败');
                    }
                    return refreshDocumentsAndFolders();
                })
                .catch((err) => {
                    alert('删除文档失败: ' + err.message);
                });
        }

        function replaceNameInStates(oldName, newName) {
            if (selectedDocNames.has(oldName)) {
                selectedDocNames.delete(oldName);
                selectedDocNames.add(newName);
            }

            if (clipboardState && Array.isArray(clipboardState.names)) {
                clipboardState.names = clipboardState.names.map((name) => (name === oldName ? newName : name));
            }
        }

        function renameDocument(name) {
            const newNameInput = prompt('请输入新的文档名称（.md）:', name);
            if (newNameInput === null) {
                return;
            }

            let newName = newNameInput.trim();
            if (!newName) {
                alert('文档名称不能为空');
                return;
            }
            if (!newName.toLowerCase().endsWith('.md')) {
                newName += '.md';
            }

            fetch('/api/documents/rename', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    oldName: name,
                    newName
                })
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then((result) => {
                    if (!result.ok || !result.data.success) {
                        throw new Error(result.data.error || '重命名失败');
                    }

                    const targetName = result.data.newName || newName;
                    replaceNameInStates(name, targetName);
                    return refreshDocumentsAndFolders();
                })
                .catch((err) => {
                    alert('重命名文档失败: ' + err.message);
                });
        }

        function setClipboard(mode) {
            const names = Array.from(selectedDocNames);
            if (names.length === 0) {
                alert('请先勾选要操作的文档');
                return;
            }
            clipboardState = { mode, names };
            updateClipboardStatus();
        }

        function pasteClipboard() {
            if (!clipboardState || !clipboardState.names.length) {
                alert('剪贴板为空，请先复制或剪切文档');
                return;
            }

            if (clipboardState.mode === 'cut') {
                const docsByName = {};
                allDocuments.forEach((doc) => {
                    docsByName[doc.name] = doc;
                });
                const hasCrossFolderMove = clipboardState.names.some((name) => {
                    const doc = docsByName[name];
                    return doc && (doc.folder || ROOT_FOLDER) !== selectedFolder;
                });
                if (!hasCrossFolderMove) {
                    alert('剪切的文档已经在当前文件夹');
                    return;
                }
            }

            const endpoint = clipboardState.mode === 'cut' ? '/api/documents/move' : '/api/documents/copy';
            fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    names: clipboardState.names,
                    folder: selectedFolder
                })
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then((result) => {
                    if (!result.ok || !result.data.success) {
                        throw new Error(result.data.error || '粘贴失败');
                    }
                    if (clipboardState.mode === 'cut') {
                        clipboardState = null;
                    }
                    selectedDocNames.clear();
                    return refreshDocumentsAndFolders();
                })
                .catch((err) => {
                    alert('粘贴失败: ' + err.message);
                });
        }

        function clearSelection() {
            selectedDocNames.clear();
            renderDocumentSection();
        }

        function closeFolderContextMenu() {
            folderContextMenu.style.display = 'none';
            folderContextMenu.innerHTML = '';
        }

        function resolveFolderItemFromEvent(e) {
            const folderList = document.getElementById('folderList');
            const direct = e.target && e.target.closest ? e.target.closest('#folderList li[data-folder]') : null;
            if (direct) {
                return direct;
            }

            if (typeof document.elementFromPoint === 'function') {
                const hit = document.elementFromPoint(e.clientX, e.clientY);
                if (hit && hit.closest) {
                    const fallback = hit.closest('#folderList li[data-folder]');
                    if (fallback) {
                        return fallback;
                    }
                }
            }

            // Electron 中有时 target 会落在外层容器，兜底用坐标命中整行文件夹项。
            if (folderList && typeof e.clientX === 'number' && typeof e.clientY === 'number') {
                const items = Array.from(folderList.querySelectorAll('li[data-folder]'));
                for (let i = 0; i < items.length; i += 1) {
                    const rect = items[i].getBoundingClientRect();
                    if (
                        e.clientX >= rect.left &&
                        e.clientX <= rect.right &&
                        e.clientY >= rect.top &&
                        e.clientY <= rect.bottom
                    ) {
                        return items[i];
                    }
                }
            }
            return null;
        }

        function showMenuForFolder(folder, clientX, clientY) {
            selectedFolder = folder;
            renderDocumentSection();

            if (selectedFolder === ROOT_FOLDER) {
                showFolderContextMenu([
                    { action: 'create-folder', label: '新建文件夹' },
                    { action: 'refresh-folders', label: '刷新' }
                ], clientX, clientY);
                return;
            }

            showFolderContextMenu([
                { action: 'rename-folder', label: '重命名文件夹' },
                { action: 'delete-folder', label: '删除文件夹' }
            ], clientX, clientY);
        }

        function openFolderMenuByEvent(e, sourceTag) {
            const source = sourceTag || 'unknown';
            const item = resolveFolderItemFromEvent(e);
            const eventX = typeof e.clientX === 'number' ? e.clientX : 0;
            const eventY = typeof e.clientY === 'number' ? e.clientY : 0;
            if (item) {
                const folder = decodeURIComponent(item.getAttribute('data-folder'));
                logDebug('folder-item-contextmenu', {
                    targetFolder: folder,
                    source,
                    x: eventX,
                    y: eventY
                });
                showMenuForFolder(folder, eventX, eventY);
                return;
            }

            logDebug('folder-blank-contextmenu', {
                source,
                x: eventX,
                y: eventY
            });

            showFolderContextMenu([
                { action: 'create-folder', label: '新建文件夹' },
                { action: 'refresh-folders', label: '刷新' }
            ], eventX, eventY);
        }

        function showFolderContextMenu(items, clientX, clientY) {
            if (!items.length) {
                return;
            }
            logDebug('folder-menu-show', {
                selectedFolder,
                actions: items.map((item) => item.action)
            });

            folderContextMenu.innerHTML = items.map((item) => (
                '<button type="button" class="menu-item' + (item.disabled === true ? ' disabled' : '') + '"' +
                ' data-action="' + escapeHtml(item.action) + '"' +
                ' data-disabled="' + (item.disabled === true ? '1' : '0') + '">' +
                escapeHtml(item.label) +
                '</button>'
            )).join('');

            folderContextMenu.style.display = 'block';
            folderContextMenu.style.left = clientX + 'px';
            folderContextMenu.style.top = clientY + 'px';

            const rect = folderContextMenu.getBoundingClientRect();
            let left = clientX;
            let top = clientY;

            if (left + rect.width > window.innerWidth - 8) {
                left = window.innerWidth - rect.width - 8;
            }
            if (top + rect.height > window.innerHeight - 8) {
                top = window.innerHeight - rect.height - 8;
            }

            folderContextMenu.style.left = Math.max(8, left) + 'px';
            folderContextMenu.style.top = Math.max(8, top) + 'px';
        }

        function runFolderContextMenuAction(action) {
            logDebug('folder-menu-action', { action, selectedFolder });
            closeFolderContextMenu();

            if (action === 'create-folder') {
                createFolder();
            } else if (action === 'refresh-folders') {
                refreshDocumentsAndFolders();
            } else if (action === 'rename-folder') {
                renameCurrentFolder();
            } else if (action === 'delete-folder') {
                deleteCurrentFolder();
            }
        }

        document.getElementById('folderList').addEventListener('click', function(e) {
            const item = resolveFolderItemFromEvent(e);
            if (!item) {
                return;
            }
            selectedFolder = decodeURIComponent(item.getAttribute('data-folder'));
            renderDocumentSection();
            closeFolderContextMenu();
        });

        folderPanel.addEventListener('contextmenu', function(e) {
            const target = e.target;
            const insideMenu = target && target.closest && target.closest('#folderContextMenu');
            if (insideMenu) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            openFolderMenuByEvent(e, 'folder-panel');
        });

        folderContextMenu.addEventListener('contextmenu', function(e) {
            e.preventDefault();
            e.stopPropagation();
        });

        folderContextMenu.addEventListener('pointerdown', function(e) {
            const button = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
            if (button) {
                e.preventDefault();
                e.stopPropagation();
                if (button.getAttribute('data-disabled') === '1') {
                    return;
                }
                logDebug('folder-menu-trigger', {
                    action: button.getAttribute('data-action'),
                    button: e.button
                });
                runFolderContextMenuAction(button.getAttribute('data-action'));
                return;
            }
            e.stopPropagation();
        });

        folderContextMenu.addEventListener('click', function(e) {
            if (e.target && e.target.closest && e.target.closest('button[data-action]')) {
                e.preventDefault();
            }
            e.stopPropagation();
        });

        document.addEventListener('click', function(e) {
            if (e.button !== 0) {
                return;
            }
            const target = e.target;
            const insideMenu = target && target.closest && target.closest('#folderContextMenu');
            if (!insideMenu) {
                closeFolderContextMenu();
            }
        });

        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                closeFolderContextMenu();
            }
        });

        document.addEventListener('scroll', function() {
            closeFolderContextMenu();
        }, true);

        window.addEventListener('resize', function() {
            closeFolderContextMenu();
        });

        nameDialogCancel.addEventListener('click', function() {
            closeNameDialog(null);
        });

        nameDialogConfirm.addEventListener('click', function() {
            closeNameDialog(nameDialogInput.value);
        });

        nameDialogOverlay.addEventListener('click', function(e) {
            if (e.target === nameDialogOverlay) {
                closeNameDialog(null);
            }
        });

        nameDialogInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                closeNameDialog(nameDialogInput.value);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeNameDialog(null);
            }
        });

        logDebug('admin-page-init', { selectedFolder: ROOT_FOLDER });

        document.getElementById('docSearch').addEventListener('input', function() {
            renderDocuments(getFilteredDocuments());
        });

        document.getElementById('selectAllDocs').addEventListener('change', function(e) {
            const checked = e.target.checked;
            const filtered = getFilteredDocuments();
            filtered.forEach((doc) => {
                if (checked) {
                    selectedDocNames.add(doc.name);
                } else {
                    selectedDocNames.delete(doc.name);
                }
            });
            renderDocuments(filtered);
            updateSelectionStatus();
        });

        document.getElementById('documentsBody').addEventListener('change', function(e) {
            if (!e.target.classList.contains('doc-select')) {
                return;
            }
            const name = decodeURIComponent(e.target.getAttribute('data-name'));
            if (e.target.checked) {
                selectedDocNames.add(name);
            } else {
                selectedDocNames.delete(name);
            }
            refreshSelectAllState();
            updateSelectionStatus();
        });

        document.getElementById('documentsBody').addEventListener('click', function(e) {
            const button = e.target.closest('button[data-action]');
            if (!button) {
                return;
            }
            const action = button.getAttribute('data-action');
            const name = decodeURIComponent(button.getAttribute('data-name'));

            if (action === 'open') {
                openDocument(name);
            } else if (action === 'rename') {
                renameDocument(name);
            } else if (action === 'delete') {
                deleteDocument(name);
            }
        });

        document.getElementById('copySelectedBtn').addEventListener('click', function() { setClipboard('copy'); });
        document.getElementById('cutSelectedBtn').addEventListener('click', function() { setClipboard('cut'); });
        document.getElementById('pasteBtn').addEventListener('click', pasteClipboard);
        document.getElementById('clearSelectionBtn').addEventListener('click', clearSelection);

        document.addEventListener('keydown', function(e) {
            const isInput = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
            if (isInput || !(e.ctrlKey || e.metaKey)) {
                return;
            }
            const key = e.key.toLowerCase();
            if (key === 'c') {
                setClipboard('copy');
                e.preventDefault();
            } else if (key === 'x') {
                setClipboard('cut');
                e.preventDefault();
            } else if (key === 'v') {
                pasteClipboard();
                e.preventDefault();
            }
        });

        function updateImageToolbar() {
            const backBtn = document.getElementById('imageBackBtn');
            const openBtn = document.getElementById('openImageFolderBtn');
            const title = document.getElementById('imageViewTitle');

            if (imageViewLevel === 'folders') {
                backBtn.style.display = 'none';
                openBtn.style.display = 'none';
                title.textContent = '图片文件夹';
                return;
            }

            if (imageViewLevel === 'documents') {
                backBtn.style.display = 'inline-block';
                openBtn.style.display = 'none';
                title.textContent = '文件夹：' + folderLabel(selectedImageFolder);
                return;
            }

            backBtn.style.display = 'inline-block';
            openBtn.style.display = 'inline-block';
            title.textContent = '文档：' + selectedImageDocName;
        }

        function renderFolderLevel(query) {
            const grid = document.getElementById('imagesGrid');
            const normalizedQuery = query.toLowerCase();
            const filtered = imageFolders.filter((folderNode) => {
                const label = folderLabel(folderNode.folder || ROOT_FOLDER);
                return !normalizedQuery || label.toLowerCase().includes(normalizedQuery);
            });

            if (!filtered.length) {
                grid.innerHTML = '<div class="empty-state">暂无文件夹</div>';
                return;
            }

            grid.innerHTML = filtered.map((folderNode) => (
                '<div class="image-folder-card" data-image-folder="' + encodeURIComponent(folderNode.folder || ROOT_FOLDER) + '">' +
                    '<div class="title">' + escapeHtml(folderLabel(folderNode.folder || ROOT_FOLDER)) + '</div>' +
                    '<div class="meta">文档 ' + (folderNode.documentCount || 0) + ' 个，图片 ' + (folderNode.imageCount || 0) + ' 张</div>' +
                '</div>'
            )).join('');
        }

        function renderDocumentLevel(folderNode, query) {
            const grid = document.getElementById('imagesGrid');
            if (!folderNode) {
                grid.innerHTML = '<div class="empty-state">文件夹不存在</div>';
                return;
            }

            const normalizedQuery = query.toLowerCase();
            const docs = (folderNode.documents || []).filter((doc) => {
                return !normalizedQuery || doc.name.toLowerCase().includes(normalizedQuery);
            });

            if (!docs.length) {
                grid.innerHTML = '<div class="empty-state">当前文件夹暂无文档</div>';
                return;
            }

            grid.innerHTML = docs.map((doc) => (
                '<div class="image-doc-card" data-image-doc="' + encodeURIComponent(doc.name) + '">' +
                    '<div class="title">' + escapeHtml(doc.name) + '</div>' +
                    '<div class="meta">图片 ' + (doc.imageCount || 0) + ' 张</div>' +
                '</div>'
            )).join('');
        }

        function renderImageLevel(docNode, query) {
            const grid = document.getElementById('imagesGrid');
            if (!docNode) {
                grid.innerHTML = '<div class="empty-state">文档不存在</div>';
                return;
            }

            const normalizedQuery = query.toLowerCase();
            const images = (docNode.images || []).filter((img) => {
                return !normalizedQuery || img.filename.toLowerCase().includes(normalizedQuery);
            });

            if (!images.length) {
                grid.innerHTML = '<div class="empty-state">当前文档暂无图片</div>';
                return;
            }

            grid.innerHTML = images.map((img) => (
                '<div class="image-card">' +
                    '<img src="' + img.url + '" alt="' + escapeHtml(img.filename) + '" data-url="' + img.url + '">' +
                    '<div class="info">' +
                        '<div class="filename">' + escapeHtml(img.filename) + '</div>' +
                        '<div class="size">' + formatSize(img.size) + '</div>' +
                        '<button data-action="delete-image" data-folder="' + encodeURIComponent(selectedImageFolder || ROOT_FOLDER) + '" data-doc="' + encodeURIComponent(selectedImageDocName) + '" data-filename="' + encodeURIComponent(img.filename) + '">删除</button>' +
                    '</div>' +
                '</div>'
            )).join('');
        }

        function renderImageView() {
            const query = document.getElementById('imageSearch').value.trim();
            updateImageToolbar();

            if (imageViewLevel === 'folders') {
                renderFolderLevel(query);
                return;
            }

            const folderNode = getImageFolderNode(selectedImageFolder);
            if (imageViewLevel === 'documents') {
                renderDocumentLevel(folderNode, query);
                return;
            }

            const docNode = getImageDocNode(selectedImageFolder, selectedImageDocName);
            renderImageLevel(docNode, query);
        }

        function normalizeImageViewState() {
            if (imageViewLevel === 'folders') {
                return;
            }

            const folderNode = getImageFolderNode(selectedImageFolder);
            if (!folderNode) {
                imageViewLevel = 'folders';
                selectedImageFolder = ROOT_FOLDER;
                selectedImageDocName = '';
                return;
            }

            if (imageViewLevel === 'images') {
                const docNode = getImageDocNode(selectedImageFolder, selectedImageDocName);
                if (!docNode) {
                    imageViewLevel = 'documents';
                    selectedImageDocName = '';
                }
            }
        }

        function loadImages() {
            return fetch('/api/images/list')
                .then((res) => res.json())
                .then((data) => {
                    if (!data.success) {
                        throw new Error(data.error || '加载图片失败');
                    }
                    imageFolders = Array.isArray(data.folders) ? data.folders : [];
                    normalizeImageViewState();
                    renderImageView();
                })
                .catch((err) => {
                    alert('加载图片失败: ' + err.message);
                });
        }

        document.getElementById('imageSearch').addEventListener('input', function() {
            renderImageView();
        });

        document.getElementById('imageBackBtn').addEventListener('click', function() {
            if (imageViewLevel === 'images') {
                imageViewLevel = 'documents';
                selectedImageDocName = '';
            } else if (imageViewLevel === 'documents') {
                imageViewLevel = 'folders';
                selectedImageFolder = ROOT_FOLDER;
                selectedImageDocName = '';
            }
            renderImageView();
        });

        document.getElementById('openImageFolderBtn').addEventListener('click', function() {
            if (imageViewLevel !== 'images' || !selectedImageDocName) {
                return;
            }

            fetch('/api/images/open-folder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    folder: selectedImageFolder,
                    docName: selectedImageDocName
                })
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then((result) => {
                    if (!result.ok || !result.data.success) {
                        throw new Error(result.data.error || '打开失败');
                    }
                })
                .catch((err) => {
                    alert('打开图片文件夹失败: ' + err.message);
                });
        });

        document.getElementById('imagesGrid').addEventListener('click', function(e) {
            const folderCard = e.target.closest('[data-image-folder]');
            if (folderCard && imageViewLevel === 'folders') {
                selectedImageFolder = decodeDataValue(folderCard.getAttribute('data-image-folder'));
                selectedImageDocName = '';
                imageViewLevel = 'documents';
                renderImageView();
                return;
            }

            const docCard = e.target.closest('[data-image-doc]');
            if (docCard && imageViewLevel === 'documents') {
                selectedImageDocName = decodeDataValue(docCard.getAttribute('data-image-doc'));
                imageViewLevel = 'images';
                renderImageView();
                return;
            }

            const image = e.target.closest('img[data-url]');
            if (image) {
                document.getElementById('modalImage').src = image.getAttribute('data-url');
                document.getElementById('imageModal').style.display = 'flex';
                return;
            }

            const button = e.target.closest('button[data-action="delete-image"]');
            if (!button) {
                return;
            }

            const filename = decodeDataValue(button.getAttribute('data-filename'));
            const folder = decodeDataValue(button.getAttribute('data-folder'));
            const docName = decodeDataValue(button.getAttribute('data-doc'));
            if (!confirm('确定要删除图片 "' + filename + '" 吗？')) {
                return;
            }

            fetch('/api/images', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    folder,
                    docName,
                    filename
                })
            })
                .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
                .then((result) => {
                    if (!result.ok || !result.data.success) {
                        throw new Error(result.data.error || '删除失败');
                    }
                    loadImages();
                })
                .catch((err) => {
                    alert('删除图片失败: ' + err.message);
                });
        });

        document.querySelector('#imageModal .close').addEventListener('click', function() {
            document.getElementById('imageModal').style.display = 'none';
        });

        document.getElementById('imageModal').addEventListener('click', function(e) {
            if (e.target === this) {
                this.style.display = 'none';
            }
        });

        refreshDocumentsAndFolders();
    

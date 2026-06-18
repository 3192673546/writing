(function(root) {
    'use strict';

    function readJson(response) {
        return response.json();
    }

    function listFolders() {
        return fetch('/api/folders/list')
            .then(readJson)
            .then(function(data) {
                if (!data.success) {
                    throw new Error(data.error || '加载文件夹失败');
                }
                return Array.isArray(data.folders) ? data.folders : [];
            });
    }

    function loadDocument(docName) {
        return fetch('/api/documents/' + encodeURIComponent(docName))
            .then(readJson);
    }

    function saveDocument(payload) {
        return fetch('/api/documents/save', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        })
        .then(readJson)
        .then(function(data) {
            if (!data.success) {
                throw new Error(data.error || '未知错误');
            }
            return data;
        });
    }

    function documentExists(docName) {
        return fetch('/api/documents/' + encodeURIComponent(docName))
            .then(function(response) {
                if (response.status === 404) {
                    return false;
                }
                if (!response.ok) {
                    throw new Error('检查文件是否存在失败');
                }
                return true;
            });
    }

    function uploadImage(file, context) {
        var formData = new FormData();
        formData.append('image', file);
        formData.append('docName', context.docName);
        formData.append('folder', context.folder);

        return fetch('/api/upload', {
            method: 'POST',
            body: formData
        })
        .then(function(response) {
            if (!response.ok) {
                throw new Error('Upload failed');
            }
            return response.json();
        })
        .then(function(data) {
            if (data.success && data.url && data.filename) {
                return data;
            }
            throw new Error(data.error || 'Upload failed');
        });
    }

    root.WritingDocumentApi = {
        documentExists: documentExists,
        listFolders: listFolders,
        loadDocument: loadDocument,
        saveDocument: saveDocument,
        uploadImage: uploadImage
    };
})(window);

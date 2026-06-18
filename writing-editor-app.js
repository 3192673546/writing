var ROOT_FOLDER_KEY = '__ROOT__';
var UNTITLED_DOC_NAME = '未命名.md';
var UNTITLED_FOLDER_NAME = '未命名';
var appBaseUrl = window.location.origin;
var currentDocName = null;
var currentDocFolder = '';
var currentExternalFileName = null;
var currentExternalAssetBaseUrls = [];
var cachedFolders = [];
var PREVIEW_BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, td, th, img';
var previewSyncFrame = 0;
var previewSyncMirror = null;

function normalizeDocNameInput(name) {
    var value = (name || '').trim();
    if (!value) {
        return '';
    }
    if (!value.toLowerCase().endsWith('.md')) {
        value += '.md';
    }
    return value;
}

function getUploadDocContext() {
    if (currentDocName) {
        return {
            docName: normalizeDocNameInput(currentDocName),
            folder: (currentDocFolder || '').trim()
        };
    }
    return {
        docName: UNTITLED_DOC_NAME,
        folder: UNTITLED_FOLDER_NAME
    };
}

function toFolderKey(folder) {
    var value = (folder || '').trim();
    return value ? value : ROOT_FOLDER_KEY;
}

function currentImageBaseUrl() {
    var context = getUploadDocContext();
    var docName = normalizeDocNameInput(context.docName);
    var docBase = docName.replace(/\.md$/i, '');
    return '/uploads/' + encodeURIComponent(toFolderKey(context.folder)) + '/' + encodeURIComponent(docBase) + '/';
}

function resolveImageTokenUrl(token) {
    var safeToken = (token || '').trim();
    if (!safeToken) {
        return '';
    }
    if (/^https?:\/\//i.test(safeToken) || safeToken.indexOf('/uploads/') === 0) {
        return safeToken;
    }
    return currentImageBaseUrl() + encodeURIComponent(safeToken);
}

function normalizeExternalAssetBaseUrls(urls) {
    if (!Array.isArray(urls)) {
        return [];
    }
    return urls
        .map(function(url) {
            return String(url || '').trim();
        })
        .filter(function(url) {
            return /^file:\/\//i.test(url);
        });
}

function isAbsolutePreviewAssetUrl(value) {
    return /^[a-z][a-z0-9+.-]*:/i.test(value) || String(value || '').indexOf('/') === 0;
}

function localPathFromFileUrl(fileUrl) {
    try {
        var parsed = new URL(fileUrl);
        if (parsed.protocol !== 'file:') {
            return '';
        }
        var pathname = decodeURIComponent(parsed.pathname || '');
        if (/^\/[a-zA-Z]:\//.test(pathname)) {
            pathname = pathname.substring(1);
        }
        return pathname.replace(/\//g, '\\');
    } catch (err) {
        console.warn('外部 file URL 解析失败:', fileUrl, err);
        return '';
    }
}

function externalAssetRequestUrl(fileUrl) {
    var localPath = localPathFromFileUrl(fileUrl);
    return localPath ? '/external-assets?path=' + encodeURIComponent(localPath) : fileUrl;
}

function resolvePreviewAssetUrl(value) {
    var assetUrl = String(value || '').trim();
    if (!assetUrl) {
        return assetUrl;
    }
    if (/^file:\/\//i.test(assetUrl)) {
        return externalAssetRequestUrl(assetUrl);
    }
    if (isAbsolutePreviewAssetUrl(assetUrl) || !currentExternalAssetBaseUrls.length) {
        return assetUrl;
    }

    try {
        return externalAssetRequestUrl(new URL(assetUrl, currentExternalAssetBaseUrls[0]).href);
    } catch (err) {
        console.warn('外部资源路径解析失败:', assetUrl, err);
        return assetUrl;
    }
}

function setExternalAssetBaseUrls(urls) {
    currentExternalAssetBaseUrls = normalizeExternalAssetBaseUrls(urls);
}

// 上传图片到服务器
function uploadImage(file, callback) {
    WritingDocumentApi.uploadImage(file, getUploadDocContext())
        .then(function(data) {
            callback(null, data);
        })
        .catch(function(err) {
            callback(err);
        });
}
togglemathjax = function(enabled) {
    if (enabled) {
        if (!latexenabledonce)
        {
            MathJax.Hub.Config(
{"HTML-CSS": { preferredFont: "TeX", availableFonts: ["STIX","TeX"], linebreaks: { automatic: true }, EqnChunk: (MathJax.Hub.Browser.isMobile ? 10 : 50) },
 tex2jax: { inlineMath: [ ["$", "$"], ["\\(", "\\)"] ], displayMath: [ ["$$","$$"], ["\\[", "\\]"] ], processEscapes: true, ignoreClass: "tex2jax_ignore|dno" },
 TeX: {  noUndefined: { attributes: { mathcolor: "red", mathbackground: "#FFEEEE", mathsize: "90%" } }, Macros: { href: "{}" } },
 messageStyle: "none", skipStartupTypeset: true });
            mjpd1.mathjaxEditing.prepareWmdForMathJax(editor, '', [["$", "$"]]);
            latexenabledonce = true;
            if (editor.refreshPreview !== undefined)
                editor.refreshPreview();
        }
        else {
            MathJax.Hub.queue.pending = 0;
            MathJax.Hub.Queue(["Typeset", MathJax.Hub, "wmd-preview"]);
        }
    }
    else {
        MathJax.Hub.queue.pending = 1; 
        if (editor.refreshPreview !== undefined)
            editor.refreshPreview();
        else {
           MathJax.Hub.Config({ skipStartupTypeset: true });
        }
    }
}

toggledarkmode = function(enabled){
    $('body').toggleClass('dark-mode',enabled);
}

function escapeHtmlText(text) {
    return $('<div>').text(text || '').html();
}

function renderSaveFolderOptions(selectedFolder) {
    var folderValue = selectedFolder || '';
    var folderSet = {};
    var folderHtml = '<option value="">根目录</option>';

    cachedFolders.forEach(function(folder) {
        if (!folder || folderSet[folder]) {
            return;
        }
        folderSet[folder] = true;
        folderHtml += '<option value="' + escapeHtmlText(folder) + '">' + escapeHtmlText(folder) + '</option>';
    });

    $('#docFolder').html(folderHtml);
    $('#docFolder').val(folderValue);
    if ($('#docFolder').val() !== folderValue) {
        $('#docFolder').val('');
    }
}

function loadSaveFolders(selectedFolder) {
    return WritingDocumentApi.listFolders()
        .then(function(folders) {
            cachedFolders = folders;
            renderSaveFolderOptions(selectedFolder);
        })
        .catch(function(err) {
            cachedFolders = [];
            renderSaveFolderOptions('');
            $('#saveMessage').text('加载文件夹失败，已回退到根目录: ' + err.message).css('color', '#b35b00');
        });
}
syncThemeIcon = function() {
    var $themeIcon = $('#themeicon');
    if (!$themeIcon.length) {
        return;
    }

    if (darkmodeenabled) {
        $themeIcon.text('☀');
        $themeIcon.attr('title', '切换到亮色主题（Ctrl+Shift+D）');
    } else {
        $themeIcon.text('🌙');
        $themeIcon.attr('title', '切换到暗色主题（Ctrl+Shift+D）');
    }
}

setDarkMode = function(enabled) {
    darkmodeenabled = !!enabled;
    try {
        localStorage.setItem("darkmode", darkmodeenabled ? "1" : "0");
    } catch (e) {}
    toggledarkmode(darkmodeenabled);
    syncThemeIcon();
}

toggleDarkMode = function() {
    setDarkMode(!darkmodeenabled);
}

function getCurrentExportFileName() {
    var baseName = currentDocName || currentExternalFileName || 'Writing 文档';
    return baseName.replace(/\.md$/i, '') + '.pdf';
}

function makePreviewLinksAbsolute(container) {
    var linkedNodes = container.querySelectorAll('img, a');
    Array.prototype.forEach.call(linkedNodes, function(node) {
        var attr = node.tagName === 'A' ? 'href' : 'src';
        var value = node.getAttribute(attr);
        if (!value || value.indexOf('data:') === 0 || value.indexOf('mailto:') === 0) {
            return;
        }
        try {
            node.setAttribute(attr, new URL(value, window.location.href).href);
        } catch (e) {}
    });
}

function buildPdfExportHtml() {
    var preview = document.getElementById('wmd-preview');
    if (!preview || !preview.innerHTML.trim()) {
        throw new Error('右侧预览区为空，无法导出 PDF');
    }

    var clone = preview.cloneNode(true);
    makePreviewLinksAbsolute(clone);
    clone.removeAttribute('id');
    clone.className = 'pdf-preview';

    return [
        '<!doctype html>',
        '<html>',
        '<head>',
        '<meta charset="utf-8">',
        '<title>' + escapeHtmlText(getCurrentExportFileName()) + '</title>',
        '<style>',
        '@page { size: A4; margin: 18mm 16mm; }',
        '@font-face { font-family: CMU; src: url("' + window.location.origin + '/cmunrm.otf"); }',
        'body { margin: 0; background: #fff; color: #111; font-family: CMU, "Times New Roman", SimSun, serif; font-size: 15px; line-height: 1.45; }',
        '.pdf-preview { max-width: 760px; margin: 0 auto; }',
        '.pdf-preview p { margin-bottom: 1em; line-height: 1.35; }',
        '.pdf-preview h1 { font-size: 1.45em; margin: 0 0 .6em; }',
        '.pdf-preview h2 { font-size: 1.25em; margin: 1.2em 0 .6em; }',
        '.pdf-preview h3 { font-size: 1.08em; margin: 1em 0 .5em; }',
        '.pdf-preview li { margin-left: 20px; }',
        '.pdf-preview pre, .pdf-preview code { font-family: Consolas, Menlo, monospace; }',
        '.pdf-preview pre { background: #f5f5f5; padding: 8px; overflow: visible; white-space: pre-wrap; }',
        '.pdf-preview blockquote { background: #defcff; padding: 10px; border-left: 2px solid #0ae2f5; }',
        '.pdf-preview img { max-width: 100%; height: auto; }',
        '.pdf-preview table { border-collapse: collapse; width: 100%; }',
        '.pdf-preview th, .pdf-preview td { border: 1px solid #ddd; padding: 6px 10px; }',
        '.pagebreak { break-after: page; page-break-after: always; border: none !important; }',
        '</style>',
        '</head>',
        '<body>',
        clone.outerHTML,
        '</body>',
        '</html>'
    ].join('');
}

function exportPdf() {
    var restoreDarkMode = darkmodeenabled;
    toggledarkmode(false);

    setTimeout(function() {
        var payload;
        try {
            payload = {
                html: buildPdfExportHtml(),
                defaultFileName: getCurrentExportFileName()
            };
            if (window.__writingPdfExportPath) {
                payload.automationOutputPath = window.__writingPdfExportPath;
            }
        } catch (err) {
            toggledarkmode(restoreDarkMode);
            alert('导出 PDF 失败: ' + err.message);
            return;
        }

        if (window.WritingDesktop && typeof window.WritingDesktop.exportPdf === 'function') {
            window.WritingDesktop.exportPdf(payload)
                .then(function(result) {
                    if (result && result.canceled) {
                        return;
                    }
                    alert('PDF 已导出: ' + result.filePath);
                })
                .catch(function(err) {
                    alert('导出 PDF 失败: ' + (err && err.message ? err.message : String(err)));
                })
                .finally(function() {
                    toggledarkmode(restoreDarkMode);
                });
            return;
        }

        if (window.__writingPdfExportPath || /[?&]uiClickSmoke=/.test(window.location.search)) {
            toggledarkmode(restoreDarkMode);
            alert('导出 PDF 失败: 当前环境缺少桌面 PDF 导出接口');
            return;
        }
        printPreviewOnly(restoreDarkMode);
    }, 80);
}

function printPreviewOnly(restoreDarkMode) {
    var shouldRestoreDarkMode = typeof restoreDarkMode === 'boolean' ? restoreDarkMode : darkmodeenabled;
    toggledarkmode(false);
    setTimeout(function() {
        try {
            window.print();
        } finally {
            toggledarkmode(shouldRestoreDarkMode);
        }
    }, 80);
}

// 导出预览区为长图
exportAsImage = function() {
    var preview = document.getElementById('wmd-preview');

    // 保存当前滚动位置和样式
    var originalScrollTop = preview.scrollTop;
    var originalHeight = preview.style.height;
    var originalOverflow = preview.style.overflow;
    var originalMaxHeight = preview.style.maxHeight;
    var originalWidth = preview.style.width;
    var originalMaxWidth = preview.style.maxWidth;
    var originalPadding = preview.style.padding;
    var originalFloat = preview.style.float;

    // 临时展开预览区以显示全部内容，并限制宽度为700px
    preview.style.height = 'auto';
    preview.style.maxHeight = 'none';
    preview.style.overflow = 'visible';
    preview.style.width = '700px';
    preview.style.maxWidth = '700px';
    preview.style.padding = '20px';
    preview.style.float = 'none';
    preview.scrollTop = 0;

    // 等待所有图片加载完成
    var images = preview.getElementsByTagName('img');
    var loadPromises = [];

    for (var i = 0; i < images.length; i++) {
        var img = images[i];
        if (!img.complete) {
            loadPromises.push(new Promise(function(resolve) {
                img.onload = resolve;
                img.onerror = resolve;
            }));
        }
    }

    Promise.all(loadPromises).then(function() {
        // 短暂延迟确保渲染完成
        setTimeout(function() {
            html2canvas(preview, {
                backgroundColor: '#ffffff',
                scale: 2,
                useCORS: true,
                allowTaint: true,
                logging: false,
                imageTimeout: 0,
                onclone: function(clonedDoc) {
                    var clonedPreview = clonedDoc.getElementById('wmd-preview');
                    clonedPreview.style.height = 'auto';
                    clonedPreview.style.maxHeight = 'none';
                    clonedPreview.style.overflow = 'visible';
                    clonedPreview.style.width = '700px';
                    clonedPreview.style.maxWidth = '700px';
                    clonedPreview.style.padding = '20px';
                }
            }).then(function(canvas) {
                // 恢复原始样式
                preview.style.height = originalHeight;
                preview.style.maxHeight = originalMaxHeight;
                preview.style.overflow = originalOverflow;
                preview.style.width = originalWidth;
                preview.style.maxWidth = originalMaxWidth;
                preview.style.padding = originalPadding;
                preview.style.float = originalFloat;
                preview.scrollTop = originalScrollTop;

                // 下载图片
                var link = document.createElement('a');
                link.download = 'export_' + new Date().getTime() + '.png';
                link.href = canvas.toDataURL('image/png');
                link.click();
            }).catch(function(err) {
                preview.style.height = originalHeight;
                preview.style.maxHeight = originalMaxHeight;
                preview.style.overflow = originalOverflow;
                preview.style.width = originalWidth;
                preview.style.maxWidth = originalMaxWidth;
                preview.style.padding = originalPadding;
                preview.style.float = originalFloat;
                preview.scrollTop = originalScrollTop;
                alert('导出失败: ' + err.message);
            });
        }, 100);
    });
}

function refreshPreviewIfReady() {
    if (editor && typeof editor.refreshPreview === 'function') {
        editor.refreshPreview();
    }
}

function setEditorMarkdownContent(content, context) {
    var nextContext = context || {};
    currentDocName = nextContext.docName || null;
    currentDocFolder = nextContext.folder || '';
    currentExternalFileName = nextContext.externalFileName || null;
    setExternalAssetBaseUrls(nextContext.assetBaseUrls || []);
    $('#wmd-input').val(content || '');
    localStorage.setItem("writing", content || '');
    $('#wmd-input').trigger('input');
    refreshPreviewIfReady();
}

function applyExternalMarkdownFile(filePayload) {
    if (!filePayload || typeof filePayload.content !== 'string') {
        return;
    }

    setEditorMarkdownContent(filePayload.content, {
        externalFileName: filePayload.name || '外部文档.md',
        assetBaseUrls: filePayload.assetBaseUrls || []
    });
    console.info('已从外部 Markdown 文件加载内容:', filePayload.name || filePayload.filePath || '');
}

function installExternalOpenFileBridge() {
    if (!window.WritingDesktop) {
        return;
    }

    if (typeof window.WritingDesktop.onExternalFileOpened === 'function') {
        window.WritingDesktop.onExternalFileOpened(applyExternalMarkdownFile);
    }

    if (typeof window.WritingDesktop.getLaunchFile === 'function') {
        window.WritingDesktop.getLaunchFile()
            .then(applyExternalMarkdownFile)
            .catch(function(err) {
                console.error('加载外部 Markdown 文件失败:', err);
            });
    }
}

if (localStorage.getItem("writing") !== null) {
    $('#wmd-input').val(localStorage.getItem("writing"));
}

// 从 URL 参数加载文档
(function() {
    var urlParams = new URLSearchParams(window.location.search);
    var docName = urlParams.get('doc');

    if (docName) {
        // 从 API 加载文档
        WritingDocumentApi.loadDocument(docName)
        .then(function(data) {
            if (data.success && data.content !== undefined) {
                setEditorMarkdownContent(data.content, {
                    docName: data.name || docName,
                    folder: data.folder || ''
                });
                // 保留 URL 参数，刷新后仍可识别当前文档
            } else {
                console.error('Failed to load document:', data.error);
            }
        })
        .catch(function(err) {
            console.error('Error loading document:', err);
        });
    }
})();
    
openFile = function(e) {         
  readFile(e.target.files[0]);
}

readFile = function(file){ // https://stackoverflow.com/a/26298948/1422096
  if (!file) {
    return;
  }
  var reader = new FileReader();
  reader.onload = function(e) {
    var contents = e.target.result;
    setEditorMarkdownContent(contents, {
        externalFileName: file.name || null
    });
  };
  reader.readAsText(file);
}

document.getElementById('openFileInput').addEventListener('change', openFile, false);

$('body').on('drag dragstart dragend dragover dragenter dragleave drop', function(e) {
    e.preventDefault();
    e.stopPropagation();
  })
  .on('drop', function(e) {
    readFile(e.originalEvent.dataTransfer.files[0]);
});

$('#wmd-input').on('input', function() {
    localStorage.setItem("writing", $('#wmd-input').val());
});

$('#wmd-input').focus();

$('#helpicon').click(function() {
    $('#help').show();
});

$('#closeicon, #wmd-input, #wmd-preview').click(function() {
    $('#help').hide();
});

// Navigate to admin page
$("#adminicon").click(function() {
    window.open(appBaseUrl + '/admin.html', '_blank');
});

$('#themeicon').click(function() {
    toggleDarkMode();
});

$('#pdficon').click(function() {
    exportPdf();
});

// Save to server functionality
function normalizeDocName(name) {
    var normalizedName = (name || '').trim();
    if (!normalizedName) {
        return '';
    }
    if (!normalizedName.endsWith('.md')) {
        normalizedName += '.md';
    }
    return normalizedName;
}

function updateSaveModalState(preferSaveAs) {
    var hasCurrentDoc = !!currentDocName;
    $('#saveModalTitle').text(hasCurrentDoc
        ? ('保存文档（当前：' + currentDocName + '）')
        : (currentExternalFileName ? ('保存文档（外部文件：' + currentExternalFileName + '）') : '保存文档（未命名）'));

    $('#saveCurrent').prop('disabled', !hasCurrentDoc);
    $('#saveCurrent').attr('title', hasCurrentDoc ? ('保存到 ' + currentDocName) : '当前文档未命名，请使用另存为');

    if (hasCurrentDoc && !preferSaveAs) {
        $('#docName').val(currentDocName);
    } else if (hasCurrentDoc && !$('#docName').val().trim()) {
        $('#docName').val(currentDocName);
    } else if (!hasCurrentDoc && currentExternalFileName && !$('#docName').val().trim()) {
        $('#docName').val(currentExternalFileName);
    }

    renderSaveFolderOptions(currentDocFolder);
}

function openSaveModal(preferSaveAs) {
    $('#saveMessage').text('');
    updateSaveModalState(!!preferSaveAs);
    loadSaveFolders(currentDocFolder);
    $('#saveModal').show();
    $('#saveOverlay').show();

    if (preferSaveAs || !currentDocName) {
        $('#docName').focus().select();
    } else {
        $('#saveCurrent').focus();
    }
}

function closeSaveModal() {
    $('#saveModal').hide();
    $('#saveOverlay').hide();
    $('#saveMessage').text('');
}

function setSaveButtonsDisabled(disabled) {
    $('#cancelSave').prop('disabled', disabled);
    $('#saveCurrent').prop('disabled', disabled || !currentDocName);
    $('#saveAs').prop('disabled', disabled);
    $('#docFolder').prop('disabled', disabled);
}

function saveDocumentToServer(targetName, successMessage) {
    var content = $('#wmd-input').val();
    var targetFolder = ($('#docFolder').val() || '').trim();
    var sourceContext = getUploadDocContext();

    $('#saveMessage').text('保存中...').css('color', '#666');
    setSaveButtonsDisabled(true);

    return WritingDocumentApi.saveDocument({
        name: targetName,
        folder: targetFolder,
        sourceDocName: sourceContext.docName,
        sourceFolder: sourceContext.folder,
        content: content
    })
    .then(function(data) {
        currentDocName = targetName;
        currentDocFolder = data.folder || targetFolder || '';
        updateSaveModalState(false);
        $('#docName').val(targetName);
        $('#docFolder').val(currentDocFolder);
        $('#saveMessage').text(successMessage + '（' + (currentDocFolder || '根目录') + '）').css('color', 'green');

        setTimeout(function() {
            closeSaveModal();
        }, 1200);
    })
    .catch(function(err) {
        $('#saveMessage').text('保存失败: ' + err.message).css('color', 'red');
    })
    .finally(function() {
        setSaveButtonsDisabled(false);
    });
}

function checkDocumentExists(docName) {
    return WritingDocumentApi.documentExists(docName);
}
function handleSaveCurrent() {
    if (!currentDocName) {
        $('#saveMessage').text('当前文档未命名，请使用另存为').css('color', 'red');
        $('#docName').focus();
        return;
    }

    saveDocumentToServer(currentDocName, '已保存到: ' + currentDocName);
}

function handleSaveAs() {
    var docName = normalizeDocName($('#docName').val());

    if (!docName) {
        $('#saveMessage').text('请输入文档名称').css('color', 'red');
        return;
    }

    $('#docName').val(docName);

    if (docName === currentDocName) {
        saveDocumentToServer(docName, '已保存到: ' + docName);
        return;
    }

    checkDocumentExists(docName)
        .then(function(exists) {
            if (exists) {
                var shouldOverwrite = confirm('文件 \"' + docName + '\" 已存在，是否覆盖？');
                if (!shouldOverwrite) {
                    return;
                }
            }

            saveDocumentToServer(docName, '已另存为: ' + docName);
        })
        .catch(function(err) {
            $('#saveMessage').text('检查文件失败: ' + err.message).css('color', 'red');
        });
}

$('#saveicon').click(function() {
    openSaveModal(false);
});

$('#cancelSave, #saveOverlay').click(function() {
    closeSaveModal();
});

$('#saveCurrent').click(function() {
    handleSaveCurrent();
});

$('#saveAs').click(function() {
    handleSaveAs();
});

// 按 Enter 键触发另存为
$('#docName').keypress(function(e) {
    if (e.which === 13) {
        $('#saveAs').click();
    }
});

$(document).on('keydown', function(e) {
    if (e.keyCode == 80 && (e.ctrlKey || e.metaKey) && !e.shiftKey) {    // CTRL + P 
        if (mode != 1) {
            mode = 1;
            $('#wmd-input').hide();
            $('#wmd-preview').show();
            $('body').removeClass('fixedheight');
            $('html').removeClass('fixedheight');
        }
        e.preventDefault();
        printPreviewOnly(darkmodeenabled);
        return false;
    }
    else if (e.keyCode == 83 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + S        openSaveModal(true);
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 83 && (e.ctrlKey || e.metaKey)) {    // CTRL + S
        openSaveModal(false);
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 80 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + P
        exportPdf();
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 68 && (e.ctrlKey || e.metaKey) && !e.shiftKey) {    // CTRL + D
        mode += 1; if (mode == 3) mode = 0;
        if (mode == 1) {
            $('#wmd-input').hide();
            $('#wmd-preview').show();
            $('body').removeClass('fixedheight');
            $('html').removeClass('fixedheight');
        }
        else if (mode == 2) {
            $('#wmd-preview').hide();            
            $('#wmd-input').show().css('float', 'none').css('width', '100%').focus();
            $('body').addClass('fixedheight');
            $('html').addClass('fixedheight');
        }
        else {
            $('#wmd-input').show().css('float', 'left').css('width', '50%').focus();
            $('#wmd-preview').show();
        }
        e.preventDefault();
        return false;
    }        
    else if (e.keyCode == 72 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + H
        $('#help').show();
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 68 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + D
      toggleDarkMode();
      e.preventDefault();
      return false;
    }    
    else if (e.keyCode == 82 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + R
        $('html').toggleClass('texroman');
        e.preventDefault();
        return false;
    }    
    else if (e.keyCode == 76 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + L 
        latexenabled = !latexenabled;
        localStorage.setItem("latex", latexenabled ? "1" : "0");
        togglemathjax(latexenabled);
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 79 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + O
        $('#openFileInput').click();
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 69 && (e.ctrlKey || e.metaKey) && e.shiftKey) {    // CTRL + SHIFT + E - 导出长图
        exportAsImage();
        e.preventDefault();
        return false;
    }
    else if (e.keyCode == 27)  { // ESC
        $('#help').hide();
    }
});

var mode = 0;
var latexenabledonce = false;
var latexenabled = localStorage.getItem("latex") !== "0";
var darkmodeenabled = localStorage.getItem("darkmode") == "1";
var converter = Markdown.getSanitizingConverter();
WritingMathRendering.configureConverter(converter, {
    resolveImageTokenUrl: resolveImageTokenUrl,
    resolveAssetUrl: resolvePreviewAssetUrl
});

Markdown.Extra.init(converter);
WritingPreviewBuffer.installPreviewBufferController();
var editor = new Markdown.Editor(converter, '');
var mjpd1 = new mjpd();
togglemathjax(latexenabled);
setDarkMode(darkmodeenabled);
editor.run();
installExternalOpenFileBridge();

window.WritingEditorRuntime = {
    setExternalAssetBaseUrls: setExternalAssetBaseUrls
};

// 使用捕获阶段拦截 CTRL+B，在 Pagedown 之前处理
document.getElementById('wmd-input').addEventListener('keydown', function(e) {
    if (e.keyCode == 66 && (e.ctrlKey || e.metaKey) && !e.shiftKey) {    // CTRL + B
        var textarea = this;
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;

        if (start !== end) {
            var text = textarea.value;
            var selected = text.substring(start, end);
            var before2 = start >= 2 ? text.substring(start - 2, start) : '';
            var after2 = text.substring(end, end + 2);

            // 情况1：选中内容本身包含 ** 开头和结尾
            if (selected.length >= 4 && selected.startsWith('**') && selected.endsWith('**')) {
                var unwrapped = selected.substring(2, selected.length - 2);
                textarea.value = text.substring(0, start) + unwrapped + text.substring(end);
                textarea.selectionStart = start;
                textarea.selectionEnd = start + unwrapped.length;
            }
            // 情况2：选中内容前后都有 **
            else if (before2 === '**' && after2 === '**') {
                textarea.value = text.substring(0, start - 2) + selected + text.substring(end + 2);
                textarea.selectionStart = start - 2;
                textarea.selectionEnd = end - 2;
            }
            // 情况3：只有前面有 **，移除前面的
            else if (before2 === '**') {
                textarea.value = text.substring(0, start - 2) + selected + text.substring(end);
                textarea.selectionStart = start - 2;
                textarea.selectionEnd = end - 2;
            }
            // 情况4：只有后面有 **，移除后面的
            else if (after2 === '**') {
                textarea.value = text.substring(0, start) + selected + text.substring(end + 2);
                textarea.selectionStart = start;
                textarea.selectionEnd = end;
            }
            // 情况5：没有加粗，添加 **
            else {
                textarea.value = text.substring(0, start) + '**' + selected + '**' + text.substring(end);
                textarea.selectionStart = start;
                textarea.selectionEnd = end + 4;
            }
            $('#wmd-input').trigger('input');
            editor.refreshPreview();
        }
        e.preventDefault();
        e.stopPropagation();
        return false;
    }
    // CTRL + SHIFT + > - 多级放大字体
    if (e.keyCode == 190 && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        var textarea = this;
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        if (start !== end) {
            var text = textarea.value;
            var selected = text.substring(start, end);

            // 字体大小级别：1.2em → 1.5em → 2em → 移除
            var sizes = ['1.2em', '1.5em', '2em'];
            var wrapped;
            var newStart = start;
            var newEnd;

            // 检查是否已经有 font-size 包裹
            var match = selected.match(/^<span style="font-size:([\d.]+em)">([\s\S]*)<\/span>$/);
            if (match) {
                var currentSize = match[1];
                var innerText = match[2];
                var currentIndex = sizes.indexOf(currentSize);

                if (currentIndex >= 0 && currentIndex < sizes.length - 1) {
                    // 升级到下一级
                    wrapped = '<span style="font-size:' + sizes[currentIndex + 1] + '">' + innerText + '</span>';
                } else {
                    // 已经是最大级别，移除包裹
                    wrapped = innerText;
                }
            } else {
                // 没有包裹，添加第一级
                wrapped = '<span style="font-size:' + sizes[0] + '">' + selected + '</span>';
            }

            textarea.value = text.substring(0, start) + wrapped + text.substring(end);
            textarea.selectionStart = start;
            textarea.selectionEnd = start + wrapped.length;
            $('#wmd-input').trigger('input');
            editor.refreshPreview();
        }
        e.preventDefault();
        e.stopPropagation();
        return false;
    }
    // CTRL + SHIFT + < - 缩小字体
    if (e.keyCode == 188 && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        var textarea = this;
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        if (start !== end) {
            var text = textarea.value;
            var selected = text.substring(start, end);

            // 字体大小级别：2em → 1.5em → 1.2em → 移除
            var sizes = ['1.2em', '1.5em', '2em'];
            var wrapped;

            var match = selected.match(/^<span style="font-size:([\d.]+em)">([\s\S]*)<\/span>$/);
            if (match) {
                var currentSize = match[1];
                var innerText = match[2];
                var currentIndex = sizes.indexOf(currentSize);

                if (currentIndex > 0) {
                    // 降级到上一级
                    wrapped = '<span style="font-size:' + sizes[currentIndex - 1] + '">' + innerText + '</span>';
                } else {
                    // 已经是最小级别，移除包裹
                    wrapped = innerText;
                }
            } else {
                // 没有包裹，不做任何事
                wrapped = selected;
            }

            textarea.value = text.substring(0, start) + wrapped + text.substring(end);
            textarea.selectionStart = start;
            textarea.selectionEnd = start + wrapped.length;
            $('#wmd-input').trigger('input');
            editor.refreshPreview();
        }
        e.preventDefault();
        e.stopPropagation();
        return false;
    }
    // CTRL + SHIFT + J - 合并选中行（移除空行）
    if (e.keyCode == 74 && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        var textarea = this;
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        if (start !== end) {
            var text = textarea.value;
            var selected = text.substring(start, end);
            var merged = selected.replace(/\n\s*\n/g, '\n');
            textarea.value = text.substring(0, start) + merged + text.substring(end);
            textarea.selectionStart = start;
            textarea.selectionEnd = start + merged.length;
            $('#wmd-input').trigger('input');
            editor.refreshPreview();
        }
        e.preventDefault();
        e.stopPropagation();
        return false;
    }
    // CTRL + SHIFT + K - 扩展选中行（每次增加一行空行）
    if (e.keyCode == 75 && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        var textarea = this;
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        if (start !== end) {
            var text = textarea.value;
            var selected = text.substring(start, end);
            // 在每个"内容行之间的间隔"处增加一个换行
            // 匹配：换行符后面紧跟着非换行字符的位置，插入一个额外换行
            var expanded = selected.replace(/\n(?=[^\n])/g, '\n\n');
            textarea.value = text.substring(0, start) + expanded + text.substring(end);
            textarea.selectionStart = start;
            textarea.selectionEnd = start + expanded.length;
            $('#wmd-input').trigger('input');
            editor.refreshPreview();
        }
        e.preventDefault();
        e.stopPropagation();
        return false;
    }
}, true);  // true = 使用捕获阶段

// 监听粘贴事件，处理图片粘贴
$('#wmd-input').on('paste', function(e) {
    var items = (e.originalEvent.clipboardData || window.clipboardData).items;
    for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
            var file = items[i].getAsFile();
            // 上传图片到当前文档目录
            uploadImage(file, function(err, result) {
                if (err) {
                    console.error('图片上传失败:', err);
                    alert('图片上传失败，请重试');
                    return;
                }

                if (result && result.docName) {
                    currentDocName = result.docName;
                }
                if (result && typeof result.folder === 'string') {
                    currentDocFolder = result.folder;
                }

                var imageToken = result && result.filename ? result.filename : '';
                if (!imageToken) {
                    alert('图片上传成功，但返回的文件名无效');
                    return;
                }

                var textarea = $('#wmd-input')[0];
                var start = textarea.selectionStart;
                var end = textarea.selectionEnd;
                var text = textarea.value;
                var imgTag = '{{IMG:' + imageToken + '}}';
                textarea.value = text.substring(0, start) + imgTag + text.substring(end);
                textarea.selectionStart = textarea.selectionEnd = start + imgTag.length;

                $('#wmd-input').trigger('input');
                editor.refreshPreview();
            });
            e.preventDefault();
            break;
        }
    }
});

function buildLineStartIndices(text) {
    var lineStarts = [0];
    for (var i = 0; i < text.length; i++) {
        if (text.charAt(i) === '\n') {
            lineStarts.push(i + 1);
        }
    }
    return lineStarts;
}

function getLineIndexByPos(lineStarts, pos) {
    var left = 0;
    var right = lineStarts.length - 1;
    var result = 0;

    while (left <= right) {
        var mid = Math.floor((left + right) / 2);
        if (lineStarts[mid] <= pos) {
            result = mid;
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }

    return result;
}

function collectMatchPositions(sourceText, key, keyRank, maxMatches) {
    var matches = [];
    if (!key || key.length < 1) {
        return matches;
    }

    var startAt = 0;
    while (startAt < sourceText.length && matches.length < maxMatches) {
        var idx = sourceText.indexOf(key, startAt);
        if (idx === -1) {
            break;
        }

        matches.push({
            pos: idx,
            len: key.length,
            keyRank: keyRank
        });
        startAt = idx + key.length;
    }

    return matches;
}

function resolveTextNodeFromPoint(node, offset) {
    if (!node) return null;

    if (node.nodeType === Node.TEXT_NODE) {
        return {
            node: node,
            offset: Math.max(0, Math.min(offset, (node.textContent || '').length))
        };
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
        return null;
    }

    var child = null;
    if (node.childNodes && node.childNodes.length > 0) {
        if (offset >= 0 && offset < node.childNodes.length) {
            child = node.childNodes[offset];
        } else if (offset > 0) {
            child = node.childNodes[offset - 1];
        } else {
            child = node.childNodes[0];
        }
    }

    if (child) {
        var walker = document.createTreeWalker(child, NodeFilter.SHOW_TEXT, null);
        var textInChild = walker.nextNode();
        if (textInChild) {
            return { node: textInChild, offset: 0 };
        }
        if (child.nodeType === Node.TEXT_NODE) {
            return { node: child, offset: 0 };
        }
    }

    var fallbackWalker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
    var fallbackText = fallbackWalker.nextNode();
    if (fallbackText) {
        return { node: fallbackText, offset: 0 };
    }

    return null;
}

function getCaretInfoFromPoint(clientX, clientY) {
    if (document.caretPositionFromPoint) {
        var pos = document.caretPositionFromPoint(clientX, clientY);
        if (pos) {
            return resolveTextNodeFromPoint(pos.offsetNode, pos.offset);
        }
    }

    if (document.caretRangeFromPoint) {
        var range = document.caretRangeFromPoint(clientX, clientY);
        if (range) {
            return resolveTextNodeFromPoint(range.startContainer, range.startOffset);
        }
    }

    return null;
}

function getTextCharRect(textNode, index) {
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return null;

    var text = textNode.textContent || '';
    var len = text.length;
    if (!len) return null;

    var i = Math.max(0, Math.min(index, len - 1));
    var range = document.createRange();
    range.setStart(textNode, i);
    range.setEnd(textNode, Math.min(i + 1, len));
    var rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;
    return rect;
}

function getVisualLineStartTextFromClick(e) {
    var caretInfo = getCaretInfoFromPoint(e.clientX, e.clientY);
    if (!caretInfo || !caretInfo.node) return '';

    var textNode = caretInfo.node;
    var text = textNode.textContent || '';
    if (!text) return '';

    var len = text.length;
    var idx = Math.max(0, Math.min(caretInfo.offset, len));
    if (idx >= len) idx = len - 1;

    if (idx > 0 && /\s/.test(text.charAt(idx))) {
        idx -= 1;
    }

    var rect = getTextCharRect(textNode, idx);
    if (!rect && idx > 0) {
        idx -= 1;
        rect = getTextCharRect(textNode, idx);
    }
    if (!rect) return '';

    var lineTop = rect.top;
    var tolerance = 1.5;
    var lineStart = idx;

    for (var i = idx - 1; i >= 0; i--) {
        var r = getTextCharRect(textNode, i);
        if (!r) continue;
        if (Math.abs(r.top - lineTop) <= tolerance) {
            lineStart = i;
        } else {
            break;
        }
    }

    while (lineStart < len && /\s/.test(text.charAt(lineStart))) {
        lineStart++;
    }
    if (lineStart >= len) return '';

    var snippet = text.substring(lineStart, Math.min(len, lineStart + 40));
    return snippet.replace(/\s+/g, ' ').trim();
}

function normalizeForMatch(text) {
    if (!text) return '';
    var value = text;
    if (
        window.WritingMathRendering
        && typeof window.WritingMathRendering.normalizeTextForSearch === 'function'
    ) {
        value = window.WritingMathRendering.normalizeTextForSearch(value);
    }
    return String(value || '').replace(/\s+/g, ' ').trim();
}

function buildSearchKeys(seed) {
    var normalized = normalizeForMatch(seed);
    if (!normalized) return [];

    var keys = [];
    function pushKey(value) {
        if (!value) return;
        if (keys.indexOf(value) !== -1) return;
        keys.push(value);
    }

    pushKey(normalized);
    if (normalized.length > 24) pushKey(normalized.substring(0, 24));
    if (normalized.length > 16) pushKey(normalized.substring(0, 16));
    if (normalized.length > 10) pushKey(normalized.substring(0, 10));
    if (normalized.length > 6) pushKey(normalized.substring(0, 6));
    if (normalized.length > 4) pushKey(normalized.substring(0, 4));
    if (normalized.length > 3) pushKey(normalized.substring(0, 3));

    return keys;
}

function appendUniqueKeys(targetKeys, moreKeys) {
    for (var i = 0; i < moreKeys.length; i++) {
        if (targetKeys.indexOf(moreKeys[i]) === -1) {
            targetKeys.push(moreKeys[i]);
        }
    }
}

function getBlockClickContext(targetBlock, e) {
    var empty = { center: '', leftTail: '', rightHead: '' };
    if (!targetBlock) return empty;

    var caretInfo = getCaretInfoFromPoint(e.clientX, e.clientY);
    if (!caretInfo || !caretInfo.node || !targetBlock.contains(caretInfo.node)) {
        return empty;
    }

    var walker = document.createTreeWalker(targetBlock, NodeFilter.SHOW_TEXT, null);
    var fullText = '';
    var globalOffset = -1;
    var n;
    while ((n = walker.nextNode())) {
        var t = n.textContent || '';
        if (!t) continue;

        if (n === caretInfo.node) {
            var off = Math.max(0, Math.min(caretInfo.offset, t.length));
            globalOffset = fullText.length + off;
        }
        fullText += t;
    }

    if (!fullText) return empty;
    if (globalOffset < 0) {
        globalOffset = Math.floor(fullText.length / 2);
    }

    var centerStart = Math.max(0, globalOffset - 24);
    var centerEnd = Math.min(fullText.length, globalOffset + 24);
    var leftStart = Math.max(0, globalOffset - 20);
    var rightEnd = Math.min(fullText.length, globalOffset + 20);

    return {
        center: normalizeForMatch(fullText.substring(centerStart, centerEnd)),
        leftTail: normalizeForMatch(fullText.substring(leftStart, globalOffset)),
        rightHead: normalizeForMatch(fullText.substring(globalOffset, rightEnd))
    };
}

function findBestMatchingLineIndex(sourceLines, keys, estimatedLine, currentLine, blockAnchor) {
    if (!keys || keys.length === 0) return -1;

    var normalizedLines = new Array(sourceLines.length);
    for (var i = 0; i < sourceLines.length; i++) {
        normalizedLines[i] = normalizeForMatch(sourceLines[i]);
    }

    var best = null;
    for (var lineIndex = 0; lineIndex < normalizedLines.length; lineIndex++) {
        var lineText = normalizedLines[lineIndex];
        if (!lineText) continue;

        var hitCount = 0;
        var bestKeyRank = 99999;
        for (var keyRank = 0; keyRank < keys.length; keyRank++) {
            var key = keys[keyRank];
            if (!key || key.length < 3) continue;
            if (lineText.indexOf(key) !== -1) {
                hitCount++;
                if (keyRank < bestKeyRank) {
                    bestKeyRank = keyRank;
                }
            }
        }

        if (hitCount === 0) continue;

        var lineDistance = Math.abs(lineIndex - estimatedLine);
        var currentDistance = Math.abs(lineIndex - currentLine);
        var anchorHit = !!(blockAnchor && lineText.indexOf(blockAnchor) !== -1);

        var candidate = {
            lineIndex: lineIndex,
            hitCount: hitCount,
            anchorHit: anchorHit ? 1 : 0,
            lineDistance: lineDistance,
            currentDistance: currentDistance,
            bestKeyRank: bestKeyRank
        };

        if (!best) {
            best = candidate;
            continue;
        }

        if (candidate.hitCount > best.hitCount) {
            best = candidate;
            continue;
        }
        if (candidate.hitCount < best.hitCount) {
            continue;
        }

        if (candidate.anchorHit > best.anchorHit) {
            best = candidate;
            continue;
        }
        if (candidate.anchorHit < best.anchorHit) {
            continue;
        }

        if (candidate.lineDistance < best.lineDistance) {
            best = candidate;
            continue;
        }
        if (candidate.lineDistance > best.lineDistance) {
            continue;
        }

        if (candidate.currentDistance < best.currentDistance) {
            best = candidate;
            continue;
        }
        if (candidate.currentDistance > best.currentDistance) {
            continue;
        }

        if (candidate.bestKeyRank < best.bestKeyRank) {
            best = candidate;
        }
    }

    return best ? best.lineIndex : -1;
}

function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function getPreviewSyncMirror() {
    if (!previewSyncMirror) {
        previewSyncMirror = document.createElement('div');
        previewSyncMirror.id = 'preview-sync-mirror';
        previewSyncMirror.style.cssText = 'position:absolute;top:-99999px;left:-99999px;visibility:hidden;white-space:pre-wrap;word-wrap:break-word;overflow-wrap:break-word;';
        document.body.appendChild(previewSyncMirror);
    }
    return previewSyncMirror;
}

function measureTextareaCaret(textarea, text, pos) {
    if (!textarea) return null;

    var mirror = getPreviewSyncMirror();
    var style = window.getComputedStyle(textarea);
    var marker = document.createElement('span');
    var safePos = clampNumber(pos || 0, 0, text.length);

    mirror.style.width = textarea.clientWidth + 'px';
    mirror.style.fontFamily = style.fontFamily;
    mirror.style.fontSize = style.fontSize;
    mirror.style.fontWeight = style.fontWeight;
    mirror.style.fontStyle = style.fontStyle;
    mirror.style.lineHeight = style.lineHeight;
    mirror.style.letterSpacing = style.letterSpacing;
    mirror.style.textTransform = style.textTransform;
    mirror.style.padding = style.padding;
    mirror.style.border = style.border;
    mirror.style.boxSizing = style.boxSizing;
    mirror.style.tabSize = style.tabSize || '8';

    mirror.textContent = '';
    mirror.appendChild(document.createTextNode(text.substring(0, safePos)));
    marker.textContent = '\u200b';
    mirror.appendChild(marker);

    var contentTop = marker.offsetTop;
    var viewportTop = contentTop - textarea.scrollTop;
    return {
        contentTop: contentTop,
        viewportTop: viewportTop,
        ratio: textarea.clientHeight > 0 ? clampNumber(viewportTop / textarea.clientHeight, 0, 1) : 0
    };
}

function stripMarkdownForSearch(line) {
    var text = line || '';
    if (!text) return '';

    var imageMatch = text.match(/\{\{IMG:[^}]+\}\}/);
    if (imageMatch) {
        return imageMatch[0];
    }

    text = text
        .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/_([^_]+)_/g, '$1')
        .replace(/\$+/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/^\s{0,3}(?:[#>\-\*\+]+|\d+\.)\s*/g, '')
        .replace(/\\pagebreak/g, ' ');

    return normalizeForMatch(text);
}

function findNearestSearchSeed(sourceLines, startIndex, step) {
    var index = startIndex;
    while (index >= 0 && index < sourceLines.length) {
        var seed = stripMarkdownForSearch(sourceLines[index]);
        if (seed) {
            return seed;
        }
        index += step;
    }
    return '';
}

function buildEditorPreviewContext(sourceLines, currentLine) {
    var rawLine = sourceLines[currentLine] || '';
    var currentSeed = stripMarkdownForSearch(rawLine);
    var previousSeed = findNearestSearchSeed(sourceLines, currentLine - 1, -1);
    var nextSeed = findNearestSearchSeed(sourceLines, currentLine + 1, 1);
    var keys = [];
    var imageMatch = rawLine.match(/\{\{IMG:[^}]+\}\}/);
    var imageToken = imageMatch ? imageMatch[0] : '';

    if (imageToken) {
        appendUniqueKeys(keys, [imageToken]);
    }

    appendUniqueKeys(keys, buildSearchKeys(currentSeed));

    var rawNormalized = normalizeForMatch(rawLine);
    if (rawNormalized && rawNormalized !== currentSeed) {
        appendUniqueKeys(keys, buildSearchKeys(rawNormalized));
    }

    appendUniqueKeys(keys, buildSearchKeys(previousSeed));
    appendUniqueKeys(keys, buildSearchKeys(nextSeed));

    return {
        currentLine: currentLine,
        keys: keys,
        primarySeed: currentSeed || previousSeed || nextSeed || '',
        imageToken: imageToken
    };
}

function getPreviewBlockSearchData(block) {
    if (!block) {
        return { text: '', anchor: '', isImage: false };
    }

    if (block.tagName === 'IMG') {
        var encodedToken = block.getAttribute('data-img-token') || '';
        var decodedToken = encodedToken;
        if (encodedToken) {
            try {
                decodedToken = decodeURIComponent(encodedToken);
            } catch (decodeErr) {
                decodedToken = encodedToken;
            }
        }
        var imageText = decodedToken ? '{{IMG:' + decodedToken + '}}' : normalizeForMatch(block.getAttribute('alt') || '');
        return {
            text: imageText,
            anchor: imageText.substring(0, 12),
            isImage: true
        };
    }

    var blockText = normalizeForMatch(block.textContent || '');
    return {
        text: blockText,
        anchor: blockText.substring(0, 12),
        isImage: false
    };
}

function findBestPreviewBlock(preview, context, totalLines) {
    if (!preview || !context || !context.keys.length) {
        return null;
    }

    var blocks = preview.querySelectorAll(PREVIEW_BLOCK_SELECTOR);
    var previewRect = preview.getBoundingClientRect();
    var scrollHeight = Math.max(1, preview.scrollHeight);
    var best = null;

    for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        var searchData = getPreviewBlockSearchData(block);
        if (!searchData.text) {
            continue;
        }

        var hitCount = 0;
        var bestKeyRank = 99999;
        for (var keyRank = 0; keyRank < context.keys.length; keyRank++) {
            var key = context.keys[keyRank];
            if (!key) continue;
            if (key.indexOf('{{IMG:') !== 0 && key.length < 3) continue;
            if (searchData.text.indexOf(key) !== -1) {
                hitCount++;
                if (keyRank < bestKeyRank) {
                    bestKeyRank = keyRank;
                }
            }
        }

        if (hitCount === 0) {
            continue;
        }

        var rect = block.getBoundingClientRect();
        var anchorOffset = preview.scrollTop + (rect.top - previewRect.top) + Math.min(rect.height / 2, 32);
        var estimatedLine = Math.floor((anchorOffset / scrollHeight) * Math.max(1, totalLines));
        var exactImage = context.imageToken && searchData.text === context.imageToken ? 1 : 0;
        var anchorHit = context.primarySeed && searchData.text.indexOf(context.primarySeed.substring(0, Math.min(12, context.primarySeed.length))) !== -1 ? 1 : 0;

        var candidate = {
            block: block,
            anchorOffset: anchorOffset,
            exactImage: exactImage,
            hitCount: hitCount,
            bestKeyRank: bestKeyRank,
            anchorHit: anchorHit,
            estimatedLineDistance: Math.abs(estimatedLine - context.currentLine)
        };

        if (!best) {
            best = candidate;
            continue;
        }

        if (candidate.exactImage > best.exactImage) {
            best = candidate;
            continue;
        }
        if (candidate.exactImage < best.exactImage) {
            continue;
        }

        if (candidate.hitCount > best.hitCount) {
            best = candidate;
            continue;
        }
        if (candidate.hitCount < best.hitCount) {
            continue;
        }

        if (candidate.bestKeyRank < best.bestKeyRank) {
            best = candidate;
            continue;
        }
        if (candidate.bestKeyRank > best.bestKeyRank) {
            continue;
        }

        if (candidate.anchorHit > best.anchorHit) {
            best = candidate;
            continue;
        }
        if (candidate.anchorHit < best.anchorHit) {
            continue;
        }

        if (candidate.estimatedLineDistance < best.estimatedLineDistance) {
            best = candidate;
        }
    }

    return best;
}

function syncPreviewToEditor() {
    var textarea = document.getElementById('wmd-input');
    var preview = document.getElementById('wmd-preview');
    if (!textarea || !preview) return;
    if (preview.clientHeight < 10 || textarea.clientHeight < 10) return;
    if (preview.offsetParent === null) return;

    var sourceText = textarea.value || '';
    var safePos = clampNumber(textarea.selectionStart || 0, 0, sourceText.length);
    var lineStarts = buildLineStartIndices(sourceText);
    var sourceLines = sourceText.split('\n');
    var currentLine = getLineIndexByPos(lineStarts, safePos);
    var caretMetrics = measureTextareaCaret(textarea, sourceText, safePos);
    var relativeRatio = caretMetrics ? clampNumber(caretMetrics.ratio, 0.05, 0.95) : 0.2;
    var context = buildEditorPreviewContext(sourceLines, currentLine);
    var matchedBlock = findBestPreviewBlock(preview, context, sourceLines.length);
    var maxScrollTop = Math.max(0, preview.scrollHeight - preview.clientHeight);
    var targetOffset = 0;

    if (matchedBlock) {
        targetOffset = matchedBlock.anchorOffset;
    } else if (sourceLines.length > 1) {
        targetOffset = (currentLine / Math.max(1, sourceLines.length - 1)) * maxScrollTop;
    }

    var desiredScrollTop = clampNumber(targetOffset - relativeRatio * preview.clientHeight, 0, maxScrollTop);
    if (Math.abs(preview.scrollTop - desiredScrollTop) < 6) {
        return;
    }

    preview.scrollTop = desiredScrollTop;
}

function schedulePreviewSync() {
    if (previewSyncFrame) {
        cancelAnimationFrame(previewSyncFrame);
    }
    previewSyncFrame = requestAnimationFrame(function() {
        previewSyncFrame = 0;
        syncPreviewToEditor();
    });
}

function parseSourceLineIndex(value, totalLines) {
    var parsed = parseInt(value, 10);
    if (!isFinite(parsed) || parsed < 0) {
        return -1;
    }
    if (parsed >= totalLines) {
        return -1;
    }
    return parsed;
}

function getSourceLineFromElementData(element, totalLines) {
    var node = element;
    while (node && node.id !== 'wmd-preview') {
        if (node.getAttribute) {
            var sourceLine = parseSourceLineIndex(node.getAttribute('data-source-line'), totalLines);
            if (sourceLine >= 0) {
                return sourceLine;
            }
        }
        node = node.parentElement;
    }
    return -1;
}

function getSourceLineFromAnchors(targetBlock, e, totalLines) {
    if (!targetBlock || !targetBlock.querySelectorAll) {
        return -1;
    }

    var anchors = targetBlock.querySelectorAll('.writing-source-line-anchor[data-source-line]');
    var best = null;
    for (var i = 0; i < anchors.length; i++) {
        var anchor = anchors[i];
        var lineIndex = parseSourceLineIndex(anchor.getAttribute('data-source-line'), totalLines);
        if (lineIndex < 0) {
            continue;
        }

        var rect = anchor.getBoundingClientRect();
        var distance = Math.abs(rect.top - e.clientY);
        var isBeforeClick = rect.top <= e.clientY + 2 ? 1 : 0;
        var candidate = {
            lineIndex: lineIndex,
            distance: distance,
            isBeforeClick: isBeforeClick,
            top: rect.top
        };

        if (!best) {
            best = candidate;
            continue;
        }
        if (candidate.isBeforeClick > best.isBeforeClick) {
            best = candidate;
            continue;
        }
        if (candidate.isBeforeClick < best.isBeforeClick) {
            continue;
        }
        if (candidate.isBeforeClick && candidate.top > best.top) {
            best = candidate;
            continue;
        }
        if (!candidate.isBeforeClick && candidate.distance < best.distance) {
            best = candidate;
        }
    }

    return best ? best.lineIndex : -1;
}

function getDirectSourceLineFromPreviewClick(targetBlock, e, totalLines) {
    var directLine = getSourceLineFromElementData(e.target, totalLines);
    if (directLine >= 0) {
        return directLine;
    }

    directLine = getSourceLineFromElementData(targetBlock, totalLines);
    if (directLine >= 0) {
        return directLine;
    }

    return getSourceLineFromAnchors(targetBlock, e, totalLines);
}

function selectEditorSourceLine(textarea, sourceText, lineStarts, lineIndex, targetOffsetInView) {
    var safeLineIndex = clampNumber(lineIndex, 0, Math.max(0, lineStarts.length - 1));
    var lineStart = lineStarts[safeLineIndex] || 0;
    var lineEnd = safeLineIndex + 1 < lineStarts.length ? lineStarts[safeLineIndex + 1] - 1 : sourceText.length;
    if (lineEnd < lineStart) lineEnd = lineStart;
    if (lineEnd === lineStart && lineStart < sourceText.length) lineEnd = lineStart + 1;

    textarea.focus();
    textarea.selectionStart = lineStart;
    textarea.selectionEnd = lineEnd;

    var caretMetrics = measureTextareaCaret(textarea, sourceText, lineStart);
    if (caretMetrics) {
        var maxEditorScrollTop = Math.max(0, textarea.scrollHeight - textarea.clientHeight);
        var desiredScrollTop = clampNumber(caretMetrics.contentTop - targetOffsetInView, 0, maxEditorScrollTop);
        textarea.scrollTop = desiredScrollTop;
    }
}

var editorInputElement = document.getElementById('wmd-input');

if (editorInputElement) {
    editorInputElement.addEventListener('mouseup', function() {
        schedulePreviewSync();
    });
}

// 点击预览区域跳转到编辑器对应位置
$('#wmd-preview').on('click', function(e) {
    var target = e.target;

    // 找到最近的块级元素
    var blockElements = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'IMG'];
    while (target && target.id !== 'wmd-preview') {
        if (blockElements.indexOf(target.tagName) !== -1) {
            break;
        }
        target = target.parentElement;
    }

    if (!target || target.id === 'wmd-preview') return;

    var preview = document.getElementById('wmd-preview');
    var textarea = $('#wmd-input')[0];
    var sourceText = textarea.value || '';
    if (!sourceText) return;

    // 获取点击元素在预览内容中的绝对纵向位置，用于选择最接近的源文本行
    var previewRect = preview.getBoundingClientRect();
    var targetOffsetInView = clampNumber(e.clientY - previewRect.top, 0, preview.clientHeight);
    var targetOffsetInContent = preview.scrollTop + targetOffsetInView;

    var lineStarts = buildLineStartIndices(sourceText);
    var totalLines = lineStarts.length;
    var currentLine = getLineIndexByPos(lineStarts, textarea.selectionStart || 0);
    var directSourceLine = getDirectSourceLineFromPreviewClick(target, e, totalLines);
    if (directSourceLine >= 0) {
        selectEditorSourceLine(textarea, sourceText, lineStarts, directSourceLine, targetOffsetInView);
        return;
    }

    var estimatedLine = Math.floor((targetOffsetInContent / Math.max(1, preview.scrollHeight)) * totalLines);
    if (estimatedLine < 0) estimatedLine = 0;
    if (estimatedLine >= totalLines) estimatedLine = totalLines - 1;

    // 获取搜索文本（图片优先按 {{IMG:文件名}} 精确定位；文字优先按点击可视行首）
    var rawSearchText = target.textContent ? target.textContent : '';
    var blockSearchText = rawSearchText.replace(/\s+/g, ' ').trim();
    var visualLineStartText = '';
    var clickContext = { center: '', leftTail: '', rightHead: '' };
    if (target.tagName !== 'IMG') {
        visualLineStartText = getVisualLineStartTextFromClick(e);
        clickContext = getBlockClickContext(target, e);
    }

    var keys = [];
    if (target.tagName === 'IMG') {
        var encodedToken = target.getAttribute('data-img-token');
        if (encodedToken) {
            try {
                keys = ['{{IMG:' + decodeURIComponent(encodedToken) + '}}'];
            } catch (decodeErr) {
                keys = ['{{IMG:' + encodedToken + '}}'];
            }
        } else {
            var alt = target.getAttribute('alt') || '';
            var match = alt.match(/图片(\d+)/);
            if (match) {
                keys = ['{{IMG:' + match[1] + '}}'];
            }
        }
    } else {
        // 先使用点击到的可视行首文本，满足“点哪一行就跳哪一行首字符所在原行”的规则
        keys = buildSearchKeys(clickContext.center);
        appendUniqueKeys(keys, buildSearchKeys(visualLineStartText));
        appendUniqueKeys(keys, buildSearchKeys(clickContext.leftTail));
        appendUniqueKeys(keys, buildSearchKeys(clickContext.rightHead));
        // 再用块级文本作为兜底补充
        appendUniqueKeys(keys, buildSearchKeys(blockSearchText));
    }

    var sourceLines = sourceText.split('\n');
    var blockAnchor = normalizeForMatch(blockSearchText).substring(0, 12);
    var matchedLineIndex = findBestMatchingLineIndex(
        sourceLines,
        keys,
        estimatedLine,
        currentLine,
        blockAnchor
    );
    if (matchedLineIndex < 0) {
        matchedLineIndex = estimatedLine;
    }

    // 根据匹配到的“原行”进行整行选中（蓝色高亮）
    selectEditorSourceLine(textarea, sourceText, lineStarts, matchedLineIndex, targetOffsetInView);
});

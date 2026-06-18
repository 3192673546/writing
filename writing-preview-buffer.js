"use strict";

(function (global) {
    var previewBufferRevision = 0;

    function containsMathMarkup(text) {
        var value = text || "";
        return /\$\$?/.test(value) || /\\(?:begin\{|\\\[|\\\()/.test(value);
    }

    function ensurePreviewStage() {
        var stage = document.getElementById("wmd-preview-stage");
        if (stage) {
            return stage;
        }

        stage = document.createElement("div");
        stage.id = "wmd-preview-stage";
        stage.className = "column wmd-preview writing-preview-stage";
        stage.setAttribute("aria-hidden", "true");
        document.body.appendChild(stage);
        return stage;
    }

    function syncPreviewStageGeometry(visiblePreview, stagePreview) {
        if (!visiblePreview || !stagePreview) {
            return;
        }

        var rect = visiblePreview.getBoundingClientRect();
        var style = window.getComputedStyle(visiblePreview);

        stagePreview.style.width = rect.width + "px";
        stagePreview.style.padding = style.padding;
        stagePreview.style.border = style.border;
        stagePreview.style.boxSizing = style.boxSizing;
        stagePreview.style.fontFamily = style.fontFamily;
        stagePreview.style.fontSize = style.fontSize;
        stagePreview.style.fontWeight = style.fontWeight;
        stagePreview.style.fontStyle = style.fontStyle;
        stagePreview.style.lineHeight = style.lineHeight;
        stagePreview.style.letterSpacing = style.letterSpacing;
        stagePreview.style.minHeight = "0";
        stagePreview.style.maxHeight = "none";
        stagePreview.style.overflow = "visible";
    }

    function stageHasRenderedMath(stagePreview) {
        if (!stagePreview) {
            return false;
        }
        return !!stagePreview.querySelector(".MathJax, .MathJax_Display, mjx-container, .mjx-noError, .MathJax_Error");
    }

    function installPreviewBufferController() {
        var visiblePreview = document.getElementById("wmd-preview");
        if (!visiblePreview) {
            return;
        }

        var inputElement = document.getElementById("wmd-input");
        var stagePreview = ensurePreviewStage();
        var previewFreezeDelay = 180;
        var swapPollTimer = 0;
        var pendingMathPreviewTimer = 0;
        var previewFreezeTimer = 0;
        var activeTypesetListener = null;
        var isPreviewFrozen = false;
        var pendingPreviewRequest = null;

        function clearPendingStageWork() {
            if (swapPollTimer) {
                window.clearTimeout(swapPollTimer);
                swapPollTimer = 0;
            }

            if (pendingMathPreviewTimer) {
                window.clearTimeout(pendingMathPreviewTimer);
                pendingMathPreviewTimer = 0;
            }

            if (activeTypesetListener) {
                stagePreview.removeEventListener("writing:mathjax-typeset", activeTypesetListener);
                activeTypesetListener = null;
            }
        }

        function buildViewportState() {
            return {
                scrollTop: visiblePreview.scrollTop,
                scrollLeft: visiblePreview.scrollLeft
            };
        }

        function swapStageIntoVisible(preserveScrollTop, preserveScrollLeft) {
            var fragment = document.createDocumentFragment();

            while (stagePreview.firstChild) {
                fragment.appendChild(stagePreview.firstChild);
            }

            visiblePreview.replaceChildren(fragment);
            visiblePreview.scrollTop = preserveScrollTop;
            visiblePreview.scrollLeft = preserveScrollLeft;
            clearPendingStageWork();
        }

        function scheduleDeferredSwap(revision, preserveScrollTop, preserveScrollLeft, delay) {
            swapPollTimer = window.setTimeout(function () {
                if (revision !== previewBufferRevision) {
                    clearPendingStageWork();
                    return;
                }

                if (stageHasRenderedMath(stagePreview)) {
                    swapStageIntoVisible(preserveScrollTop, preserveScrollLeft);
                }
            }, delay);
        }

        function scheduleMathPreview(text, callback, revision, preserveScrollTop, preserveScrollLeft) {
            pendingMathPreviewTimer = window.setTimeout(function () {
                pendingMathPreviewTimer = 0;

                if (revision !== previewBufferRevision) {
                    clearPendingStageWork();
                    return;
                }

                syncPreviewStageGeometry(visiblePreview, stagePreview);
                stagePreview.innerHTML = text;

                activeTypesetListener = function () {
                    if (revision !== previewBufferRevision) {
                        clearPendingStageWork();
                        return;
                    }

                    window.requestAnimationFrame(function () {
                        window.requestAnimationFrame(function () {
                            if (revision !== previewBufferRevision) {
                                clearPendingStageWork();
                                return;
                            }
                            swapStageIntoVisible(preserveScrollTop, preserveScrollLeft);
                        });
                    });
                };

                stagePreview.addEventListener("writing:mathjax-typeset", activeTypesetListener);

                if (callback) {
                    callback(stagePreview);
                }

                scheduleDeferredSwap(revision, preserveScrollTop, preserveScrollLeft, 1200);
            }, 0);
        }

        function runPreviewRequest(request) {
            if (!request) {
                return;
            }

            previewBufferRevision += 1;
            var revision = previewBufferRevision;
            var viewportState = buildViewportState();
            var preserveScrollTop = viewportState.scrollTop;
            var preserveScrollLeft = viewportState.scrollLeft;
            var text = request.text;
            var callback = request.callback;

            if (!global.latexenabled || !containsMathMarkup(text)) {
                visiblePreview.innerHTML = text;
                visiblePreview.scrollTop = preserveScrollTop;
                visiblePreview.scrollLeft = preserveScrollLeft;
                if (callback) {
                    callback(visiblePreview);
                }
                return;
            }

            scheduleMathPreview(text, callback, revision, preserveScrollTop, preserveScrollLeft);
        }

        function flushPendingPreview() {
            if (previewFreezeTimer) {
                window.clearTimeout(previewFreezeTimer);
                previewFreezeTimer = 0;
            }

            isPreviewFrozen = false;
            if (!pendingPreviewRequest) {
                return;
            }

            var request = pendingPreviewRequest;
            pendingPreviewRequest = null;
            runPreviewRequest(request);
        }

        function freezePreviewDuringTyping() {
            clearPendingStageWork();
            isPreviewFrozen = true;
            if (previewFreezeTimer) {
                window.clearTimeout(previewFreezeTimer);
            }
            previewFreezeTimer = window.setTimeout(function () {
                previewFreezeTimer = 0;
                flushPendingPreview();
            }, previewFreezeDelay);
        }

        var controller = {
            setPreviewHtml: function (text, callback) {
                clearPendingStageWork();
                pendingPreviewRequest = {
                    text: text,
                    callback: callback
                };

                if (isPreviewFrozen) {
                    if (previewFreezeTimer) {
                        window.clearTimeout(previewFreezeTimer);
                    }
                    previewFreezeTimer = window.setTimeout(function () {
                        previewFreezeTimer = 0;
                        flushPendingPreview();
                    }, previewFreezeDelay);
                    return;
                }

                flushPendingPreview();
            }
        };

        visiblePreview._writingPreviewController = controller;
        window.addEventListener("resize", function () {
            syncPreviewStageGeometry(visiblePreview, stagePreview);
        });

        if (inputElement) {
            inputElement.addEventListener("input", function () {
                freezePreviewDuringTyping();
            });
        }
    }

    global.WritingPreviewBuffer = {
        containsMathMarkup: containsMathMarkup,
        installPreviewBufferController: installPreviewBufferController
    };
})(window);

(function(root) {
    'use strict';

    var SOURCE_LINE_MARKER_PREFIX = '%%WSL';
    var SOURCE_LINE_MARKER_SUFFIX = '%%';
    var RENDERING_COMPATIBILITY_RULES = [
        {
            id: 'unsupported-xlongequal',
            problem: 'MathJax v2 does not provide the amscd/extpfeil xlongequal command in the bundled offline setup.',
            solution: 'Rewrite \\xlongequal{...} to \\mathrel{\\overset{...}{=}} before MathJax receives the TeX.'
        },
        {
            id: 'source-line-anchors',
            problem: 'Rendered preview blocks can merge or transform Markdown lines, so text matching alone may jump to the wrong source paragraph.',
            solution: 'Inject invisible source-line anchors outside code and display-math blocks, then use them for preview-to-editor clicks.'
        },
        {
            id: 'ocr-dangling-inline-math',
            problem: 'OCR output can leave escaped inline math without the final brace or closing delimiter.',
            solution: 'Repair short dangling inline formulas only when the remaining text looks like math.'
        },
        {
            id: 'loose-display-delimiters',
            problem: 'Copied notes often use bare bracket display math that Markdown would render as normal text.',
            solution: 'Normalize safe loose display delimiters to MathJax display delimiters before Markdown conversion.'
        }
    ];

    function getCompatibilityRules() {
        return RENDERING_COMPATIBILITY_RULES.map(function(rule) {
            return {
                id: rule.id,
                problem: rule.problem,
                solution: rule.solution
            };
        });
    }

    function looksLikeMathText(value) {
        var text = (value || '').trim();
        var hasCjk;
        var hasTexCommand;
        var hasStrongMathMarker;
        if (!text) {
            return false;
        }
        if (/\{\{IMG:\d+\}\}/.test(text)) {
            return false;
        }
        if (/https?:|www\.|mailto:|\.com|\.cn|\.org|\.net/.test(text)) {
            return false;
        }

        hasCjk = /[\u4e00-\u9fff]/.test(text);
        hasTexCommand = /\\[a-zA-Z]+/.test(text);
        hasStrongMathMarker = /[=^_]/.test(text);
        if (hasCjk && !hasTexCommand && !hasStrongMathMarker) {
            return false;
        }

        return hasTexCommand || hasStrongMathMarker || /[+\-*/]/.test(text) || /[A-Za-z]\s*\(/.test(text) || /[A-Za-z]'/.test(text);
    }

    function findMatchingParen(line, startIndex) {
        var depth = 0;
        var i = startIndex;
        while (i < line.length) {
            var ch = line.charAt(i);
            if (ch === '\\') {
                i += 2;
                continue;
            }
            if (ch === '(') {
                depth += 1;
            } else if (ch === ')') {
                depth -= 1;
                if (depth === 0) {
                    return i;
                }
            }
            i += 1;
        }
        return -1;
    }

    function findEscapedInlineMathRange(line, startIndex) {
        if (line.charAt(startIndex) !== '\\' || line.charAt(startIndex + 1) !== '(') {
            return null;
        }

        var cursor = startIndex + 2;
        var braceDepth = 0;
        while (cursor < line.length - 1) {
            if (line.charAt(cursor) === '\\') {
                if (line.charAt(cursor + 1) === ')' && braceDepth === 0) {
                    return { start: startIndex, end: cursor + 2 };
                }
                cursor += 2;
                continue;
            }

            if (line.charAt(cursor) === '{') {
                braceDepth += 1;
            } else if (line.charAt(cursor) === '}' && braceDepth > 0) {
                braceDepth -= 1;
            }
            cursor += 1;
        }

        return null;
    }

    function findDollarInlineMathRange(line, startIndex) {
        if (line.charAt(startIndex) !== '$' || line.charAt(startIndex + 1) === '$') {
            return null;
        }
        if (startIndex > 0 && line.charAt(startIndex - 1) === '\\') {
            return null;
        }

        var cursor = startIndex + 1;
        while (cursor < line.length) {
            if (line.charAt(cursor) === '\\') {
                cursor += 2;
                continue;
            }
            if (line.charAt(cursor) === '$') {
                return { start: startIndex, end: cursor + 1 };
            }
            cursor += 1;
        }

        return null;
    }

    function findProtectedInlineMathRange(line, startIndex) {
        return findEscapedInlineMathRange(line, startIndex)
            || findDollarInlineMathRange(line, startIndex);
    }

    function getOpenTexBraceDepth(text) {
        var depth = 0;
        var i = 0;
        var value = String(text || '');

        while (i < value.length) {
            var ch = value.charAt(i);
            if (ch === '\\') {
                i += 2;
                continue;
            }
            if (ch === '{') {
                depth += 1;
            } else if (ch === '}') {
                if (depth === 0) {
                    return -1;
                }
                depth -= 1;
            }
            i += 1;
        }

        return depth;
    }

    function buildTexBraceClosers(count) {
        var output = '';
        for (var i = 0; i < count; i += 1) {
            output += '}';
        }
        return output;
    }

    function findBracedArgumentEnd(text, openBraceIndex) {
        var depth = 0;
        var i = openBraceIndex;
        var value = String(text || '');

        if (value.charAt(openBraceIndex) !== '{') {
            return -1;
        }

        while (i < value.length) {
            var ch = value.charAt(i);
            if (ch === '\\') {
                i += 2;
                continue;
            }
            if (ch === '{') {
                depth += 1;
            } else if (ch === '}') {
                depth -= 1;
                if (depth === 0) {
                    return i;
                }
            }
            i += 1;
        }

        return -1;
    }

    function replaceTexCommandWithOneBracedArg(text, commandName, buildReplacement) {
        var value = String(text || '');
        var command = '\\' + commandName;
        var output = '';
        var cursor = 0;

        while (cursor < value.length) {
            var commandIndex = value.indexOf(command, cursor);
            if (commandIndex === -1) {
                output += value.substring(cursor);
                break;
            }

            var afterCommand = commandIndex + command.length;
            if (/[a-zA-Z]/.test(value.charAt(afterCommand))) {
                output += value.substring(cursor, afterCommand);
                cursor = afterCommand;
                continue;
            }

            var argStart = afterCommand;
            while (/\s/.test(value.charAt(argStart))) {
                argStart += 1;
            }
            if (value.charAt(argStart) !== '{') {
                output += value.substring(cursor, afterCommand);
                cursor = afterCommand;
                continue;
            }

            var argEnd = findBracedArgumentEnd(value, argStart);
            if (argEnd === -1) {
                output += value.substring(cursor);
                break;
            }

            output += value.substring(cursor, commandIndex)
                + buildReplacement(value.substring(argStart + 1, argEnd));
            cursor = argEnd + 1;
        }

        return output;
    }

    function normalizeUnsupportedTexCommands(text) {
        return replaceTexCommandWithOneBracedArg(text, 'xlongequal', function(argument) {
            return '\\mathrel{\\overset{' + argument + '}{=}}';
        });
    }

    function shouldRepairDanglingEscapedInlineMath(inner) {
        var text = String(inner || '').trim();
        var openBraceDepth = getOpenTexBraceDepth(text);

        if (!text || text.length > 800) {
            return false;
        }
        if (openBraceDepth < 0 || openBraceDepth > 12) {
            return false;
        }
        if (/\{\{IMG:\d+\}\}/.test(text)) {
            return false;
        }
        if (/https?:|www\.|mailto:|\.com|\.cn|\.org|\.net/.test(text)) {
            return false;
        }

        return looksLikeMathText(text);
    }

    function repairDanglingEscapedInlineMath(text) {
        var value = String(text || '');
        var output = '';
        var cursor = 0;

        while (cursor < value.length) {
            var startIndex = value.indexOf('\\(', cursor);
            if (startIndex === -1) {
                output += value.substring(cursor);
                break;
            }

            var range = findEscapedInlineMathRange(value, startIndex);
            if (range) {
                output += value.substring(cursor, range.end);
                cursor = range.end;
                continue;
            }

            var inner = value.substring(startIndex + 2);
            if (!shouldRepairDanglingEscapedInlineMath(inner)) {
                output += value.substring(cursor);
                break;
            }

            output += value.substring(cursor, startIndex)
                + '\\('
                + inner
                + buildTexBraceClosers(getOpenTexBraceDepth(inner))
                + '\\)';
            cursor = value.length;
        }

        return output;
    }

    function getFenceMarker(line) {
        var match = String(line || '').trim().match(/^(`{3,}|~{3,})/);
        return match ? match[1].charAt(0) : '';
    }

    function transformTextOutsideInlineCode(text, transformText) {
        var value = String(text || '');
        var output = '';
        var plainStart = 0;
        var cursor = 0;

        while (cursor < value.length) {
            if (value.charAt(cursor) !== '`') {
                cursor += 1;
                continue;
            }

            var markerStart = cursor;
            var marker = '';
            while (cursor < value.length && value.charAt(cursor) === '`') {
                marker += '`';
                cursor += 1;
            }

            var closeIndex = value.indexOf(marker, cursor);
            if (closeIndex === -1) {
                continue;
            }

            if (markerStart > plainStart) {
                output += transformText(value.substring(plainStart, markerStart));
            }
            output += value.substring(markerStart, closeIndex + marker.length);
            cursor = closeIndex + marker.length;
            plainStart = cursor;
        }

        if (plainStart < value.length) {
            output += transformText(value.substring(plainStart));
        }

        return output;
    }

    function transformTextOutsideFencedCode(text, transformText) {
        var lines = String(text || '').split('\n');
        var output = [];
        var pendingTextLines = [];
        var inCodeFence = false;
        var fenceMarker = '';

        function flushPendingTextLines() {
            if (!pendingTextLines.length) {
                return;
            }
            output.push(transformText(pendingTextLines.join('\n')));
            pendingTextLines = [];
        }

        lines.forEach(function(line) {
            var marker = getFenceMarker(line);

            if (inCodeFence) {
                output.push(line);
                if (marker && marker === fenceMarker) {
                    inCodeFence = false;
                    fenceMarker = '';
                }
                return;
            }

            if (marker) {
                flushPendingTextLines();
                output.push(line);
                inCodeFence = true;
                fenceMarker = marker;
                return;
            }

            pendingTextLines.push(line);
        });

        flushPendingTextLines();
        return output.join('\n');
    }

    function normalizeTildeCodeFences(text) {
        var lines = String(text || '').split('\n');
        var inTildeFence = false;

        return lines.map(function(line) {
            var trimmed = line.trim();
            if (!/^~{3,}/.test(trimmed)) {
                return line;
            }

            inTildeFence = !inTildeFence;
            return line.replace(/~{3,}/, '```');
        }).join('\n');
    }

    function isEscapedAt(text, index) {
        var slashCount = 0;
        var cursor = index - 1;
        while (cursor >= 0 && text.charAt(cursor) === '\\') {
            slashCount += 1;
            cursor -= 1;
        }
        return slashCount % 2 === 1;
    }

    function isMarkdownLinkTargetOpenParen(line, openIndex) {
        var closeBracketIndex = openIndex - 1;
        var cursor = closeBracketIndex - 1;

        if (closeBracketIndex < 0 || line.charAt(closeBracketIndex) !== ']') {
            return false;
        }

        while (cursor >= 0) {
            if (line.charAt(cursor) === '[' && !isEscapedAt(line, cursor)) {
                return true;
            }
            cursor -= 1;
        }

        return false;
    }

    function normalizePlainParenMathLine(line) {
        var result = '';
        var i = 0;
        while (i < line.length) {
            var protectedRange = findProtectedInlineMathRange(line, i);
            if (protectedRange) {
                result += line.substring(protectedRange.start, protectedRange.end);
                i = protectedRange.end;
                continue;
            }

            var ch = line.charAt(i);
            if (ch !== '(' || (i > 0 && line.charAt(i - 1) === '\\')) {
                result += ch;
                i += 1;
                continue;
            }

            if (isMarkdownLinkTargetOpenParen(line, i)) {
                result += ch;
                i += 1;
                continue;
            }

            var endIndex = findMatchingParen(line, i);
            if (endIndex === -1) {
                result += ch;
                i += 1;
                continue;
            }

            var segment = line.substring(i, endIndex + 1);
            var inner = segment.substring(1, segment.length - 1);
            if (segment.length <= 220 && looksLikeMathText(inner)) {
                result += '\\(' + inner + '\\)';
            } else {
                result += segment;
            }
            i = endIndex + 1;
        }
        return result;
    }

    function parseLooseMathLine(line) {
        var value = String(line || '');
        var trimmed = value.trim();
        var quoteMatch = value.match(/^(\s*(?:>\s*)+)(.*)$/);
        if (quoteMatch) {
            return {
                quotePrefix: quoteMatch[1],
                content: quoteMatch[2].trim()
            };
        }
        return {
            quotePrefix: '',
            content: trimmed
        };
    }

    function stripQuotePrefix(line) {
        return parseLooseMathLine(line).content;
    }

    function findClosingMathLine(lines, startIndex, closeToken, quotePrefix) {
        for (var i = startIndex + 1; i < lines.length; i += 1) {
            var candidate = quotePrefix ? stripQuotePrefix(lines[i]) : lines[i].trim();
            if (candidate === closeToken || lines[i].trim() === closeToken) {
                return i;
            }
        }
        return -1;
    }

    function stripQuotePrefixes(lines) {
        return lines.map(function(line) {
            return stripQuotePrefix(line);
        });
    }

    function normalizeLooseMathBodyLines(lines) {
        var output = [];
        lines.forEach(function(line) {
            var trimmed = line.trim();
            if (!trimmed) {
                return;
            }

            if (/^={3,}$/.test(trimmed)) {
                output.push('=');
                return;
            }

            output.push(line);
        });
        return output;
    }

    function normalizeLooseMathDelimiters(text) {
        var lines = String(text || '').split('\n');
        var output = [];
        var inCodeFence = false;
        var fenceMarker = '';

        for (var i = 0; i < lines.length; i += 1) {
            var line = lines[i];
            var trimmed = line.trim();
            var currentFenceMarker = getFenceMarker(line);

            if (inCodeFence) {
                output.push(line);
                if (currentFenceMarker && currentFenceMarker === fenceMarker) {
                    inCodeFence = false;
                    fenceMarker = '';
                }
                continue;
            }

            if (currentFenceMarker) {
                output.push(line);
                inCodeFence = true;
                fenceMarker = currentFenceMarker;
                continue;
            }

            var looseLine = parseLooseMathLine(line);

            if (looseLine.content === '[') {
                var closeBracketIndex = findClosingMathLine(lines, i, ']', looseLine.quotePrefix);
                if (closeBracketIndex !== -1) {
                    var bodyLines = lines.slice(i + 1, closeBracketIndex);
                    var strippedBodyLines = looseLine.quotePrefix ? stripQuotePrefixes(bodyLines) : bodyLines;
                    var normalizedBodyLines = normalizeLooseMathBodyLines(strippedBodyLines);
                    if (looksLikeMathText(strippedBodyLines.join('\n'))) {
                        output.push(looseLine.quotePrefix + '\\[');
                        Array.prototype.push.apply(output, normalizedBodyLines);
                        output.push('\\]');
                        i = closeBracketIndex;
                        continue;
                    }
                }
            }

            if (looseLine.content === '\\[') {
                var closeEscapedIndex = findClosingMathLine(lines, i, '\\]', looseLine.quotePrefix);
                if (closeEscapedIndex !== -1) {
                    if (looseLine.quotePrefix) {
                        output.push(looseLine.quotePrefix + '\\[');
                        Array.prototype.push.apply(output, normalizeLooseMathBodyLines(stripQuotePrefixes(lines.slice(i + 1, closeEscapedIndex))));
                        output.push('\\]');
                    } else {
                        Array.prototype.push.apply(output, lines.slice(i, closeEscapedIndex + 1));
                    }
                    i = closeEscapedIndex;
                    continue;
                }
            }

            if (looseLine.content === '$$') {
                var closeDollarIndex = findClosingMathLine(lines, i, '$$', looseLine.quotePrefix);
                if (closeDollarIndex !== -1) {
                    if (looseLine.quotePrefix) {
                        output.push(looseLine.quotePrefix + '$$');
                        Array.prototype.push.apply(output, normalizeLooseMathBodyLines(stripQuotePrefixes(lines.slice(i + 1, closeDollarIndex))));
                        output.push('$$');
                    } else {
                        Array.prototype.push.apply(output, lines.slice(i, closeDollarIndex + 1));
                    }
                    i = closeDollarIndex;
                    continue;
                }
            }

            output.push(transformTextOutsideInlineCode(line, function(segment) {
                return normalizePlainParenMathLine(repairDanglingEscapedInlineMath(segment));
            }));
        }

        return output.join('\n');
    }

    function protectMathSegments(text) {
        var mathBlocks = [];
        var INLINE_MATH_MAX_LENGTH = 800;
        var BLOCK_MATH_MAX_LENGTH = 4000;

        function pushMath(segment) {
            var index = mathBlocks.length;
            mathBlocks.push(segment);
            return '%%MATHBLOCK' + index + '%%';
        }

        function looksLikeDollarMath(inner) {
            var value = String(inner || '');
            var trimmed = value.trim();

            if (!trimmed) {
                return false;
            }
            if (/^\d+(?:[.,]\d+)?$/.test(trimmed)) {
                return false;
            }
            if (/^\d/.test(trimmed) && /\s/.test(trimmed) && !/[\\=^_{}+\-*/()']/.test(trimmed)) {
                return false;
            }
            if (/\s/.test(trimmed) && !/[\\=^_{}+\-*/()]|[A-Za-z]\s*[=^_]/.test(trimmed)) {
                return false;
            }
            return /[A-Za-z\\=^_{}+\-*/()[\]]/.test(trimmed);
        }

        function protectPlainTextSegment(segment) {
            var text = String(segment || '');
            var protectedText = '';
            var i = 0;

            while (i < text.length) {
                var ch = text.charAt(i);

                if (ch === '\\' && i + 1 < text.length) {
                    var nextCh = text.charAt(i + 1);

                    if (nextCh === '$') {
                        protectedText += '\\$';
                        i += 2;
                        continue;
                    }

                if (nextCh === '[') {
                    var escapedBlockCursor = i + 2;
                    var escapedBlockEnd = -1;
                    var escapedSawParagraphBreak = false;

                    while (escapedBlockCursor < text.length - 1) {
                        if (text.charAt(escapedBlockCursor) === '\n' && text.charAt(escapedBlockCursor + 1) === '\n') {
                            escapedSawParagraphBreak = true;
                            break;
                        }
                        if (text.charAt(escapedBlockCursor) === '\\' && text.charAt(escapedBlockCursor + 1) === ']') {
                            escapedBlockEnd = escapedBlockCursor;
                            break;
                        }
                        escapedBlockCursor += 1;
                    }

                    if (escapedBlockEnd !== -1 && !escapedSawParagraphBreak) {
                        var escapedBlockSegment = text.substring(i, escapedBlockEnd + 2);
                        var escapedBlockInner = escapedBlockSegment.substring(2, escapedBlockSegment.length - 2);
                        var escapedBlockTooLong = escapedBlockSegment.length > BLOCK_MATH_MAX_LENGTH;
                        var escapedBlockContainsImagePlaceholder = /\{\{IMG:\d+\}\}/.test(escapedBlockInner);
                        if (!escapedBlockTooLong && !escapedBlockContainsImagePlaceholder) {
                            protectedText += pushMath(escapedBlockSegment);
                            i = escapedBlockEnd + 2;
                            continue;
                        }
                    }
                }

                if (nextCh === '(') {
                    var escapedLineEnd = text.indexOf('\n', i + 2);
                    if (escapedLineEnd === -1) {
                        escapedLineEnd = text.length;
                    }

                    var escapedInlineCursor = i + 2;
                    var escapedInlineEnd = -1;
                    var escapedBraceDepth = 0;

                    while (escapedInlineCursor < escapedLineEnd - 1) {
                        if (text.charAt(escapedInlineCursor) === '\\') {
                            if (text.charAt(escapedInlineCursor + 1) === ')' && escapedBraceDepth === 0) {
                                escapedInlineEnd = escapedInlineCursor;
                                break;
                            }
                            escapedInlineCursor += 2;
                            continue;
                        }

                        if (text.charAt(escapedInlineCursor) === '{') {
                            escapedBraceDepth += 1;
                            escapedInlineCursor += 1;
                            continue;
                        }

                        if (text.charAt(escapedInlineCursor) === '}' && escapedBraceDepth > 0) {
                            escapedBraceDepth -= 1;
                            escapedInlineCursor += 1;
                            continue;
                        }

                        escapedInlineCursor += 1;
                    }

                    if (escapedInlineEnd !== -1 && escapedInlineEnd > i + 2) {
                        var escapedInlineSegment = text.substring(i, escapedInlineEnd + 2);
                        var escapedInlineInner = escapedInlineSegment.substring(2, escapedInlineSegment.length - 2);
                        var escapedInlineTooLong = escapedInlineSegment.length > INLINE_MATH_MAX_LENGTH;
                        var escapedInlineContainsImagePlaceholder = /\{\{IMG:\d+\}\}/.test(escapedInlineInner);
                        if (!escapedInlineTooLong && !escapedInlineContainsImagePlaceholder) {
                            protectedText += pushMath(escapedInlineSegment);
                            i = escapedInlineEnd + 2;
                            continue;
                        }
                    }
                }
            }

            if (ch !== '$') {
                protectedText += ch;
                i += 1;
                continue;
            }

            if (text.charAt(i + 1) === '$') {
                var blockCursor = i + 2;
                var blockEnd = -1;
                var sawParagraphBreak = false;
                while (blockCursor < text.length - 1) {
                    if (text.charAt(blockCursor) === '\\' && text.charAt(blockCursor + 1) === '$') {
                        blockCursor += 2;
                        continue;
                    }
                    if (text.charAt(blockCursor) === '\n' && text.charAt(blockCursor + 1) === '\n') {
                        sawParagraphBreak = true;
                        break;
                    }
                    if (text.charAt(blockCursor) === '$' && text.charAt(blockCursor + 1) === '$') {
                        blockEnd = blockCursor;
                        break;
                    }
                    blockCursor += 1;
                }

                if (blockEnd !== -1 && !sawParagraphBreak) {
                    var blockSegment = text.substring(i, blockEnd + 2);
                    var blockInner = blockSegment.substring(2, blockSegment.length - 2);
                    var blockTooLong = blockSegment.length > BLOCK_MATH_MAX_LENGTH;
                    var blockContainsImagePlaceholder = /\{\{IMG:\d+\}\}/.test(blockInner);
                    if (!blockTooLong && !blockContainsImagePlaceholder) {
                        protectedText += pushMath(blockSegment);
                        i = blockEnd + 2;
                        continue;
                    }
                }

                protectedText += '\\$\\$';
                i += 2;
                continue;
            }

            var lineEnd = text.indexOf('\n', i + 1);
            if (lineEnd === -1) {
                lineEnd = text.length;
            }

            var inlineCursor = i + 1;
            var inlineEnd = -1;
            var braceDepth = 0;
            while (inlineCursor < lineEnd) {
                if (text.charAt(inlineCursor) === '\\' && inlineCursor + 1 < lineEnd && text.charAt(inlineCursor + 1) === '$') {
                    inlineCursor += 2;
                    continue;
                }
                if (text.charAt(inlineCursor) === '\\') {
                    inlineCursor += 2;
                    continue;
                }

                if (text.charAt(inlineCursor) === '{') {
                    braceDepth += 1;
                    inlineCursor += 1;
                    continue;
                }

                if (text.charAt(inlineCursor) === '}' && braceDepth > 0) {
                    braceDepth -= 1;
                    inlineCursor += 1;
                    continue;
                }

                if (text.charAt(inlineCursor) === '$' && braceDepth === 0 && text.charAt(inlineCursor + 1) !== '$') {
                    inlineEnd = inlineCursor;
                    break;
                }
                inlineCursor += 1;
            }

            if (inlineEnd !== -1 && inlineEnd > i + 1) {
                var inlineSegment = text.substring(i, inlineEnd + 1);
                var inlineInner = inlineSegment.substring(1, inlineSegment.length - 1);
                var inlineTooLong = inlineSegment.length > INLINE_MATH_MAX_LENGTH;
                var inlineContainsImagePlaceholder = /\{\{IMG:\d+\}\}/.test(inlineInner);
                if (!inlineTooLong && !inlineContainsImagePlaceholder && looksLikeDollarMath(inlineInner)) {
                    protectedText += pushMath(inlineSegment);
                    i = inlineEnd + 1;
                    continue;
                }
            }

            protectedText += '\\$';
            i += 1;
        }

            return protectedText;
        }

        var protectedText = transformTextOutsideFencedCode(String(text || ''), function(nonFenceText) {
            return transformTextOutsideInlineCode(nonFenceText, protectPlainTextSegment);
        });

        return {
            text: protectedText,
            mathBlocks: mathBlocks
        };
    }

    function escapeMathSegmentForHtml(segment) {
        return String(segment || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function escapeHtmlAttribute(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function rewriteImageSources(html, resolveAssetUrl, sourceLineBySrc) {
        return String(html || '').replace(/<img\b([^>]*?)\bsrc="([^"]*)"([^>]*)>/gi, function(match, beforeSrc, src, afterSrc) {
            var resolvedSrc = typeof resolveAssetUrl === 'function' ? resolveAssetUrl(src) : src;
            var sourceLine = sourceLineBySrc && sourceLineBySrc[src];
            var attrs = '';

            if (sourceLine !== undefined) {
                attrs += ' data-source-line="' + escapeHtmlAttribute(String(sourceLine)) + '"';
                attrs += ' data-source-src="' + escapeHtmlAttribute(src) + '"';
            }

            return '<img' + beforeSrc + 'src="' + escapeHtmlAttribute(resolvedSrc || src) + '"' + attrs + afterSrc + '>';
        });
    }

    function escapePlainUnderscoreRuns(text) {
        return transformTextOutsideFencedCode(text, function(value) {
            return transformTextOutsideInlineCode(value, function(segment) {
                return segment.replace(/_{3,}/g, function(match) {
                    return match.replace(/_/g, '\\_');
                });
            });
        });
    }

    function repairOcrSplitDollarSymbols(text) {
        return String(text || '').split('\n').map(function(line) {
            var repaired = line.replace(/([+\-*/=<>])\s+\$\s+(\\(?:pi|theta|alpha|beta|gamma|lambda|mu))\s+\$([A-Za-z])/g, function(_match, operator, command, variable) {
                return operator + ' ' + command + ' ' + variable;
            });
            if (repaired === line) {
                return line;
            }
            return repaired.replace(/([<>]=?|=)\s+\$\s+([A-Za-z])/g, function(_match, operator, variable) {
                return operator + ' ' + variable;
            });
        }).join('\n');
    }

    function applyTextOutsideCode(text, transformText) {
        return transformTextOutsideFencedCode(text, function(value) {
            return transformTextOutsideInlineCode(value, transformText);
        });
    }

    function normalizeMathInput(text) {
        var normalized = applyTextOutsideCode(
            repairOcrSplitDollarSymbols(normalizeTildeCodeFences(text)),
            normalizeUnsupportedTexCommands
        )
            .replace(/\\\s+\$\s+/g, function() {
                return '\\\\ ';
            });

        return normalizeLooseMathDelimiters(normalized)
            .replace(/\$\$\s*\$\$/g, '$$$$\n$$$$')
            .replace(/\\textbf\{\$([^$]*?)\$\}/g, '\\textbf{$1}')
            .replace(/\\mathbf\{\$([^$]*?)\$\}/g, '\\mathbf{$1}');
    }

    function getSourceLineMarker(lineIndex) {
        return SOURCE_LINE_MARKER_PREFIX + lineIndex + SOURCE_LINE_MARKER_SUFFIX;
    }

    function sourceLineAnchorHtml(lineIndex) {
        return '<span class="writing-source-line-anchor" data-source-line="'
            + escapeHtmlAttribute(String(lineIndex))
            + '" aria-hidden="true" style="display:inline-block;width:0;height:1em;overflow:hidden;vertical-align:baseline;"></span>';
    }

    function shouldSkipSourceLineMarker(line, inCodeFence, mathCloseToken) {
        var trimmed = String(line || '').trim();

        if (!trimmed || inCodeFence || mathCloseToken) {
            return true;
        }
        if (/^\s*</.test(line)) {
            return true;
        }
        return false;
    }

    function insertSourceLineMarker(line, lineIndex) {
        var marker = getSourceLineMarker(lineIndex);
        var headingMatch = line.match(/^(\s{0,3}#{1,6}\s+)(.*)$/);
        var quoteMatch = line.match(/^(\s*(?:>\s*)+)(.*)$/);
        var unorderedMatch = line.match(/^(\s*[-*+]\s+)(.*)$/);
        var orderedMatch = line.match(/^(\s*\d+[.)]\s+)(.*)$/);

        if (headingMatch) {
            return headingMatch[1] + marker + headingMatch[2];
        }
        if (quoteMatch) {
            return quoteMatch[1] + marker + quoteMatch[2];
        }
        if (unorderedMatch) {
            return unorderedMatch[1] + marker + unorderedMatch[2];
        }
        if (orderedMatch) {
            return orderedMatch[1] + marker + orderedMatch[2];
        }
        return marker + line;
    }

    function injectSourceLineMarkers(text) {
        var lines = String(text || '').split('\n');
        var output = [];
        var inCodeFence = false;
        var fenceMarker = '';
        var mathCloseToken = '';

        lines.forEach(function(line, index) {
            var trimmed = line.trim();
            var currentFenceMarker = getFenceMarker(line);
            var lineToPush = line;

            if (inCodeFence) {
                output.push(line);
                if (currentFenceMarker && currentFenceMarker === fenceMarker) {
                    inCodeFence = false;
                    fenceMarker = '';
                }
                return;
            }

            if (currentFenceMarker) {
                output.push(line);
                inCodeFence = true;
                fenceMarker = currentFenceMarker;
                return;
            }

            if (mathCloseToken) {
                output.push(line);
                if (trimmed === mathCloseToken) {
                    mathCloseToken = '';
                }
                return;
            }

            if (trimmed === '\\[') {
                mathCloseToken = '\\]';
                output.push(line);
                return;
            }
            if (trimmed === '$$') {
                mathCloseToken = '$$';
                output.push(line);
                return;
            }

            if (!shouldSkipSourceLineMarker(line, inCodeFence, mathCloseToken)) {
                lineToPush = insertSourceLineMarker(line, index);
            }

            output.push(lineToPush);
        });

        return output.join('\n');
    }

    function restoreSourceLineMarkers(html) {
        return String(html || '').replace(/%%WSL(\d+)%%/g, function(_match, lineIndex) {
            return sourceLineAnchorHtml(lineIndex);
        });
    }

    function buildSourceLineMetadata(text) {
        var imageLineBySrc = {};
        var imageTokenLineByToken = {};
        String(text || '').split('\n').forEach(function(line, lineIndex) {
            String(line || '').replace(/<img\b[^>]*\bsrc=(["'])(.*?)\1[^>]*>/gi, function(match, _quote, src) {
                imageLineBySrc[src] = lineIndex;
                return match;
            });
            String(line || '').replace(/!\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g, function(match, src) {
                imageLineBySrc[src] = lineIndex;
                return match;
            });
            String(line || '').replace(/\{\{IMG:([^}]+)\}\}/g, function(match, tokenRaw) {
                imageTokenLineByToken[(tokenRaw || '').trim()] = lineIndex;
                return match;
            });
        });

        return {
            imageLineBySrc: imageLineBySrc,
            imageTokenLineByToken: imageTokenLineByToken
        };
    }

    function normalizeTextForSearch(text) {
        var value = String(text || '').replace(/\u200b/g, ' ');
        var trimmed = value.trim();

        if (/^\{\{IMG:[^}]+\}\}$/.test(trimmed)) {
            return trimmed;
        }

        return normalizeUnsupportedTexCommands(value)
            .replace(/<img\b[^>]*\bsrc=(["'])(.*?)\1[^>]*>/gi, ' $2 ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, ' $1 $2 ')
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, ' $1 ')
            .replace(/`([^`]+)`/g, ' $1 ')
            .replace(/\*\*([^*]+)\*\*/g, ' $1 ')
            .replace(/\*([^*]+)\*/g, ' $1 ')
            .replace(/__([^_]+)__/g, ' $1 ')
            .replace(/_([^_]+)_/g, ' $1 ')
            .replace(/\\(?:mathrel|overset|xlongequal|frac|sqrt|left|right|begin|end|array|matrix|pmatrix|bmatrix|cases|qquad|quad|mathrm|mathbf|textbf|leqslant|geqslant|leq|geq|neq|to|infty|sin|cos|tan|ln|lim|sum|int|cdot|nabla|mu|theta|alpha|beta|gamma|lambda|pi)\b/g, ' ')
            .replace(/\\[,;! ]/g, ' ')
            .replace(/[{}$\\_^&|]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function configureConverter(converter, options) {
        var resolveImageTokenUrl = options && typeof options.resolveImageTokenUrl === 'function'
            ? options.resolveImageTokenUrl
            : function(token) { return token; };
        var resolveAssetUrl = options && typeof options.resolveAssetUrl === 'function'
            ? options.resolveAssetUrl
            : null;
        var originalConvert = converter.makeHtml.bind(converter);

        converter.makeHtml = function(text) {
            var sourceLineMetadata = buildSourceLineMetadata(text);
            text = normalizeMathInput(text);
            text = injectSourceLineMarkers(text);
            var protectedMath = protectMathSegments(text);
            text = protectedMath.text;
            var mathBlocks = protectedMath.mathBlocks;
            text = escapePlainUnderscoreRuns(text);

            var fontSpans = [];
            text = text.replace(/<span style="font-size:([\d.]+em)">([\s\S]*?)<\/span>/g, function(match) {
                var index = fontSpans.length;
                fontSpans.push(match);
                return '%%FONTSPAN' + index + '%%';
            });

            var html = restoreSourceLineMarkers(
                rewriteImageSources(originalConvert(text), resolveAssetUrl, sourceLineMetadata.imageLineBySrc)
            );

            html = html.replace(/%%FONTSPAN(\d+)%%/g, function(match, index) {
                return fontSpans[parseInt(index, 10)];
            });

            html = html.replace(/%%MATHBLOCK(\d+)%%/g, function(match, index) {
                return escapeMathSegmentForHtml(mathBlocks[parseInt(index, 10)]);
            });

            html = html.replace(/\{\{IMG:([^}]+)\}\}/g, function(match, tokenRaw) {
                var token = (tokenRaw || '').trim();
                if (!token) {
                    return match;
                }
                var src = resolveImageTokenUrl(token);
                var sourceLine = sourceLineMetadata.imageTokenLineByToken[token];
                var sourceLineAttribute = sourceLine !== undefined
                    ? ' data-source-line="' + escapeHtmlAttribute(String(sourceLine)) + '"'
                    : '';
                return '<img src="' + src + '" alt="图片" data-img-token="' + encodeURIComponent(token) + '"' + sourceLineAttribute + ' style="max-width:100%;">';
            });

            return html;
        };

        return converter;
    }

    root.WritingMathRendering = {
        configureConverter: configureConverter,
        getCompatibilityRules: getCompatibilityRules,
        normalizeLooseMathDelimiters: normalizeLooseMathDelimiters,
        normalizeMathInput: normalizeMathInput,
        normalizeTextForSearch: normalizeTextForSearch,
        protectMathSegments: protectMathSegments,
        repairDanglingEscapedInlineMath: repairDanglingEscapedInlineMath,
        restoreSourceLineMarkers: restoreSourceLineMarkers
    };
})(window);


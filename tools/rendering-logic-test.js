"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const RENDERING_SCRIPT = path.join(PROJECT_ROOT, "writing-math-rendering.js");
const SANITIZER_SCRIPT = path.join(PROJECT_ROOT, "Markdown.Sanitizer.js");
const { buildExternalAssetBaseUrls } = require("../electron/external-file");

function loadRenderingModule() {
    const source = fs.readFileSync(RENDERING_SCRIPT, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox, { filename: RENDERING_SCRIPT });
    if (!sandbox.window.WritingMathRendering) {
        throw new Error("WritingMathRendering was not attached to the window object");
    }
    return sandbox.window.WritingMathRendering;
}

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function assertEqual(actual, expected, message) {
    if (actual !== expected) {
        throw new Error(`${message}\nExpected: ${JSON.stringify(expected)}\nActual:   ${JSON.stringify(actual)}`);
    }
}

function protect(rendering, input) {
    const normalized = rendering.normalizeMathInput(input);
    const protectedMath = rendering.protectMathSegments(normalized);
    return {
        normalized,
        text: protectedMath.text,
        mathBlocks: protectedMath.mathBlocks
    };
}

function convertWithFakeMarkdown(rendering, input) {
    const converter = {
        makeHtml(text) {
            return `<p>${text}</p>`;
        }
    };
    rendering.configureConverter(converter, {});
    return converter.makeHtml(input);
}

function createSanitizingConverter(rendering, options) {
    delete require.cache[require.resolve(SANITIZER_SCRIPT)];
    const Markdown = require(SANITIZER_SCRIPT);
    const converter = Markdown.getSanitizingConverter();
    rendering.configureConverter(converter, options || {});
    return converter;
}

function run() {
    const rendering = loadRenderingModule();
    const cases = [];

    cases.push(function looseBracketBlock() {
        const result = protect(rendering, "Equation:\n[\ny'+P(x)y=Q(x)\n]");
        assert(result.normalized.includes("\\[\ny'+P(x)y=Q(x)\n\\]"), "Loose bracket display math should normalize to escaped display delimiters");
        assertEqual(result.mathBlocks.length, 1, "Loose bracket display math should produce one math block");
    });

    cases.push(function blockquoteLooseMath() {
        const result = protect(rendering, "> [\n> a^2+b^2=c^2\n> ]");
        assertEqual(result.mathBlocks.length, 1, "Blockquote loose display math should produce one math block");
    });

    cases.push(function standardInlineParenthesesStayWhole() {
        const input = "\\( I = \\int_0^{\\pi/2}\\frac{e^x(1+\\sin x)}{1+\\cos x}\\,dx \\).";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 1, "Standard escaped inline math should stay one math block");
        assert(result.mathBlocks[0].includes("e^x(1+\\sin x)"), "Plain parentheses inside escaped inline math should not be converted again");
    });

    cases.push(function danglingEscapedInlineMathRepairsOcrUnderlineBlank() {
        const input = "(4) Compare: \\(\\int_{-2}^{-1} e^{-x^{3}} dx \\underline{\\qquad \\qquad \\qquad \\qquad";
        const expectedMath = "\\(\\int_{-2}^{-1} e^{-x^{3}} dx \\underline{\\qquad \\qquad \\qquad \\qquad}\\)";
        const result = protect(rendering, input);
        assertEqual(result.normalized, "(4) Compare: " + expectedMath, "Dangling OCR inline math should get the missing brace and closing delimiter");
        assertEqual(result.mathBlocks.length, 1, "Repaired dangling OCR inline math should become one math block");
        assertEqual(result.mathBlocks[0], expectedMath, "The repaired OCR underline blank should stay inside MathJax");
    });

    cases.push(function danglingEscapedInlineTextStaysText() {
        const input = "This is only text \\( not a formula";
        const result = protect(rendering, input);
        assertEqual(result.normalized, input, "Dangling escaped parentheses without math markers should stay unchanged");
        assertEqual(result.mathBlocks.length, 0, "Plain text after a dangling escaped parenthesis should not become math");
    });

    cases.push(function compatibilityRulesAreLoadedFromRenderingModule() {
        assert(typeof rendering.getCompatibilityRules === "function", "Rendering compatibility rule registry should be exported");
        const ruleIds = rendering.getCompatibilityRules().map((rule) => rule.id);
        assert(ruleIds.includes("unsupported-xlongequal"), "xlongequal fallback should be listed in the rendering rule registry");
        assert(ruleIds.includes("source-line-anchors"), "Preview source-line anchors should be listed in the rendering rule registry");
    });

    cases.push(function unsupportedXlongequalFallsBackToBundledMathJaxSyntax() {
        const input = "$ f=x^{T}Cx\\xlongequal{x=Qy}6y_{3}^{2} $";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 1, "The xlongequal formula should stay one math block");
        assert(!result.mathBlocks[0].includes("\\xlongequal"), "Unsupported xlongequal should not reach MathJax");
        assert(result.mathBlocks[0].includes("\\mathrel{\\overset{x=Qy}{=}}"), "xlongequal should become a MathJax-v2-compatible overset equality");
    });

    cases.push(function unsupportedXlongequalInsideInlineCodeStaysCode() {
        const input = "Keep `\\xlongequal{x=Qy}` as code, render $x\\xlongequal{x=Qy}y$.";
        const result = protect(rendering, input);
        assert(result.text.includes("`\\xlongequal{x=Qy}`"), "xlongequal inside inline code should remain code text");
        assertEqual(result.mathBlocks.length, 1, "Only the real math xlongequal should become one math block");
        assert(result.mathBlocks[0].includes("\\mathrel{\\overset{x=Qy}{=}}"), "xlongequal outside code should be normalized");
    });

    cases.push(function inlineCodeParenthesesStayCode() {
        const result = protect(rendering, "Keep `(x^2+1)` as code, but convert (x^2+1).");
        assertEqual(result.normalized, "Keep `(x^2+1)` as code, but convert \\(x^2+1\\).", "Plain parentheses inside inline code should not normalize");
        assertEqual(result.mathBlocks.length, 1, "Only the non-code parenthesized math should become a math block");
        assert(result.text.includes("`(x^2+1)`"), "Inline code content should remain visible as code text");
    });

    cases.push(function inlineCodeDollarMathStaysCode() {
        const result = protect(rendering, "Code `$x$` and math $x$.");
        assertEqual(result.mathBlocks.length, 1, "Only the non-code dollar math should become a math block");
        assert(result.text.includes("`$x$`"), "Dollar math inside inline code should remain code text");
    });

    cases.push(function spacedDollarMathFromOcrStaysMath() {
        const input = "OCR math $ y = \\ln(1 + ax) $ and $ \\lim_{x\\to0}\\frac{1}{x} $.";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 2, "Dollar math with harmless inner padding should become math blocks");
        assertEqual(result.mathBlocks[0], "$ y = \\ln(1 + ax) $", "Spaced inline dollar math should be preserved before Markdown conversion");
    });

    cases.push(function mathInequalityDoesNotBecomeHtmlTag() {
        const html = convertWithFakeMarkdown(rendering, "$ F(x)=\\begin{cases}x,&1<x\\leqslant2\\end{cases} $");
        assert(html.includes("&lt;x\\leqslant2"), "Less-than signs inside restored math should be HTML-escaped");
        assert(!html.includes("<x\\leqslant2"), "Math inequalities should not be restored as accidental HTML tags");
    });

    cases.push(function ocrSplitDollarAfterLineBreakSlashIsRejoined() {
        const input = "$ F(x)=\\begin{cases}a,&x\\leq0\\ $ x+1,&x>0\\end{cases} $";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 1, "OCR-split formula dollars after a line-break slash should be rejoined");
        assert(result.mathBlocks[0].includes("\\\\ x+1"), "The broken slash-dollar sequence should become a TeX line break");
    });

    cases.push(function ocrSplitDollarIsRepairedBeforeParenNormalization() {
        const input = "B. $ F(x)=\\begin{cases}\\ln\\left(\\sqrt{1+x^{2}}-x\\right)+1,&x\\leq0\\ $ x+1)\\cos x-\\sin x,&x>0\\end{cases} $";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 1, "The repaired OCR split should keep the whole cases expression as one math block");
        assert(!result.mathBlocks[0].includes("\\left\\("), "Parenthesis normalization should not corrupt \\left( inside repaired dollar math");
        assert(!result.mathBlocks[0].includes("\\right\\)"), "Parenthesis normalization should not corrupt \\right) inside repaired dollar math");
    });

    cases.push(function dollarIntervalWithPaddingStaysMath() {
        const result = protect(rendering, "Continuous on $ [0,1] $.");
        assertEqual(result.mathBlocks.length, 1, "Simple bracket intervals inside spaced dollar math should become math");
    });

    cases.push(function leadingNumberFunctionDerivativeStaysMath() {
        const result = protect(rendering, "(A) $ 2y f'(xy) $. (B) $ -2y f'(xy) $.");
        assertEqual(result.mathBlocks.length, 2, "Dollar math that starts with a coefficient and function derivative should stay math");
    });

    cases.push(function ocrSplitSymbolDollarFragmentsAreRejoined() {
        const input = "证明: 当 0 < a < b <  $ \\pi $ 时,  $ b\\sin b + 2\\cos b +  $ \\pi $b >  $ a\\sin a + 2\\cos a +  $ \\pi $a $.";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 2, "Standalone pi bound and repaired inequality should be the only math blocks");
        assert(result.mathBlocks[1].includes("\\pi b > a\\sin"), "OCR-split dollar symbols inside an inequality should be rejoined");
        assert(!result.text.includes("\\pi $b"), "The broken symbol-dollar-variable sequence should not leak");
    });

    cases.push(function plainBlankUnderscoresAreEscapedForMarkdown() {
        const html = convertWithFakeMarkdown(rendering, "(3) 积分中值定理的条件是___,结论是___.");
        assert(html.includes("条件是\\_\\_\\_"), "Plain blank underscores should be escaped before Markdown emphasis runs");
        assert(!html.includes("<strong><em>"), "Plain blank underscores should not become bold/emphasis HTML");
    });

    cases.push(function rawHtmlTableFromOcrSurvivesSanitizer() {
        const converter = createSanitizingConverter(rendering);
        const html = converter.makeHtml("<table border=1 style='margin: auto;'><tr><td style='text-align: center;'>单调增加区间</td><td></td></tr></table>");
        assert(html.includes("<table>"), "OCR raw HTML tables should keep a safe table wrapper");
        assert(html.includes("<td>单调增加区间</td>"), "OCR raw HTML table cells should keep their text");
        assert(!/style=|border=|onerror=/i.test(html), "Unsafe or presentation-only table attributes should be stripped");
    });

    cases.push(function relativeRawHtmlImageFromOcrSurvivesSanitizer() {
        const converter = createSanitizingConverter(rendering);
        const html = converter.makeHtml('<div style="text-align: center;"><img src="images/page_0011/IMG_PAGE_0011_001.jpg" alt="Image" width="37%" onerror="bad()" /></div>');
        assert(html.includes('<div style="text-align: center;">'), "Centered OCR image wrappers should be preserved safely");
        assert(/<img\b/i.test(html), "Relative OCR image tags should be preserved");
        assert(/src="images\/page_0011\/IMG_PAGE_0011_001\.jpg"/.test(html), "Relative OCR image tags should keep a safe src attribute");
        assert(/width="37%"/.test(html), "Relative OCR image tags should keep a safe width attribute");
        assert(/alt="Image"/.test(html), "Relative OCR image tags should keep a safe alt attribute");
        assert(!/onerror|bad\(\)/i.test(html), "Image event handlers should be stripped");
    });

    cases.push(function relativeRawHtmlImageCanUseExternalAssetBase() {
        const converter = createSanitizingConverter(rendering, {
            resolveAssetUrl(src) {
                return src === "images/page_0011/IMG_PAGE_0011_001.jpg"
                    ? "file:///D:/sample/images/page_0011/IMG_PAGE_0011_001.jpg"
                    : src;
            }
        });
        const html = converter.makeHtml('<img src="images/page_0011/IMG_PAGE_0011_001.jpg" alt="Image" />');
        assert(html.includes('src="file:///D:/sample/images/page_0011/IMG_PAGE_0011_001.jpg"'), "Relative image src should be rewritable for external Markdown files");
    });

    cases.push(function sourceLineAnchorsAreInjectedForPreviewClicks() {
        const converter = createSanitizingConverter(rendering);
        const html = converter.makeHtml("First paragraph for sync.\n\nSecond paragraph for sync.");
        assert(html.includes('data-source-line="0"'), "First paragraph should carry its original source line");
        assert(html.includes('data-source-line="2"'), "Second paragraph should carry its original source line");
        assert(!html.includes("%%WSL"), "Source-line marker placeholders should not leak into final HTML");
    });

    cases.push(function sourceLineAnchorsKeepOriginalLinesAfterDisplayMath() {
        const converter = createSanitizingConverter(rendering);
        const source = [
            "# Sync",
            "",
            "\\[",
            "a^2+b^2=c^2",
            "\\]",
            "",
            "21. 证明略。",
            "22.(1)a=1,b=2.(2) $ f=x^{T}Cx\\xlongequal{x=Qy}6y_{3}^{2} $"
        ].join("\n");
        const html = converter.makeHtml(source);
        assert(html.includes('data-source-line="6"'), "The ordered-list line after display math should keep its original source line");
        assert(html.includes('data-source-line="7"'), "The xlongequal line after display math should keep its original source line");
    });

    cases.push(function rawHtmlImagesKeepSourceLineForPreviewClicks() {
        const converter = createSanitizingConverter(rendering);
        const html = converter.makeHtml('Before\n\n<img src="images/page_0011/IMG_PAGE_0011_001.jpg" alt="Image" />');
        assert(/<img\b[^>]*data-source-line="2"/.test(html), "Raw HTML image should carry its source line after conversion");
        assert(/<img\b[^>]*data-source-src="images\/page_0011\/IMG_PAGE_0011_001\.jpg"/.test(html), "Raw HTML image should keep its original source src for diagnostics");
    });

    cases.push(function markdownImagesKeepSourceLineForPreviewClicks() {
        const converter = createSanitizingConverter(rendering);
        const html = converter.makeHtml("Before\n\n![Plot](images/page_0012/plot.png)");
        assert(/<img\b[^>]*data-source-line="2"/.test(html), "Markdown image should carry its source line after conversion");
    });

    cases.push(function externalAssetBasePrefersExistingParentImageFolder() {
        const tempRoot = path.join(PROJECT_ROOT, ".cache", "rendering-logic-test-assets");
        const finalDir = path.join(tempRoot, "final");
        const imageDir = path.join(tempRoot, "images", "page_0001");
        const mdPath = path.join(finalDir, "result_raw.md");

        fs.rmSync(tempRoot, { recursive: true, force: true });
        fs.mkdirSync(finalDir, { recursive: true });
        fs.mkdirSync(imageDir, { recursive: true });
        fs.writeFileSync(path.join(imageDir, "sample.jpg"), "fake", "utf8");
        try {
            const bases = buildExternalAssetBaseUrls(mdPath, '<img src="images/page_0001/sample.jpg" alt="Image" />');
            assert(bases.length >= 1, "External asset bases should be built for files with relative images");
            assert(bases[0].replace(/\\/g, "/").includes("/rendering-logic-test-assets/"), "The preferred asset base should point at the temp document tree");
            assert(!bases[0].replace(/\\/g, "/").includes("/final/"), "When images are next to the final folder, the parent folder should be preferred");
        } finally {
            fs.rmSync(tempRoot, { recursive: true, force: true });
        }
    });

    cases.push(function tildeFenceStaysCode() {
        const input = "~~~\n\\frac{a}{b}\n(x^2+1)\n$x$\n~~~\nOutside (x^2+1).";
        const result = protect(rendering, input);
        assert(result.normalized.includes("```\n\\frac{a}{b}\n(x^2+1)\n$x$\n```"), "Tilde fenced code should normalize to backtick fences without changing code text");
        assertEqual(result.mathBlocks.length, 1, "Only math outside the tilde fence should become a math block");
        assert(result.text.includes("\\frac{a}{b}"), "Raw TeX inside code fences should remain code text");
    });

    cases.push(function backtickFenceStaysCode() {
        const input = "```\n\\[x^2\\]\n```\nOutside $x^2$.";
        const result = protect(rendering, input);
        assertEqual(result.mathBlocks.length, 1, "Only math outside the backtick fence should become a math block");
        assert(result.text.includes("\\[x^2\\]"), "Escaped display math inside code fences should remain code text");
    });

    cases.push(function currencyDoesNotBecomeMath() {
        const result = protect(rendering, "The price is $5 and the fee is $6 today.");
        assertEqual(result.mathBlocks.length, 0, "Currency-like dollar text should not become a math block");
        assert(result.text.includes("\\$5") && result.text.includes("\\$6"), "Currency dollars should be escaped for MathJax");
    });

    cases.push(function escapedDollarAndMathCanCoexist() {
        const result = protect(rendering, "The price is \\$5 and math $x$.");
        assertEqual(result.mathBlocks.length, 1, "Escaped currency and real dollar math should coexist");
        assertEqual(result.mathBlocks[0], "$x$", "The real dollar math segment should be protected");
    });

    cases.push(function urlsAndPlainFilenamesStayText() {
        const result = protect(rendering, "Open (https://example.com/a_b) and file (README.md).");
        assertEqual(result.mathBlocks.length, 0, "URLs and normal filenames in parentheses should not become math");
        assertEqual(result.normalized, "Open (https://example.com/a_b) and file (README.md).", "Non-math parenthesized text should remain unchanged");
    });

    cases.forEach((testCase) => testCase());

    console.log(JSON.stringify({
        ok: true,
        tested: cases.map((testCase) => testCase.name)
    }, null, 2));
}

run();

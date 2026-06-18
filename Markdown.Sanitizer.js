(function () {
    var output, Converter;
    if (typeof exports === "object" && typeof require === "function") { // we're in a CommonJS (e.g. Node.js) module
        output = exports;
        Converter = require("./Markdown.Converter").Converter;
    } else {
        output = window.Markdown;
        Converter = output.Converter;
    }
        
    output.getSanitizingConverter = function () {
        var converter = new Converter();
        converter.hooks.chain("postConversion", sanitizeHtml);
        converter.hooks.chain("postConversion", balanceTags);
        return converter;
    }

    function sanitizeHtml(html) {
        return html.replace(/<[^>]*>?/gi, sanitizeTag);
    }

    // (tags that can be opened/closed) | (tags that stand alone)
    var basic_tag_whitelist = /^(<\/?(b|blockquote|code|del|dd|dl|dt|em|h1|h2|h3|i|kbd|li|ol(?: start="\d+")?|p|pre|s|sup|sub|strong|strike|ul)>|<(br|hr)\s?\/?>)$/i;
    // <a href="url..." optional title>|</a>
    var a_white = /^(<a\shref="((https?|ftp):\/\/|\/)[-A-Za-z0-9+&@#\/%?=~_|!:,.;\(\)*[\]$]+"(\stitle="[^"<>]+")?\s?>|<\/a>)$/i;

    function escapeAttribute(value) {
        return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/"/g, "&quot;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function readAttribute(tag, name) {
        var pattern = new RegExp("\\s" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i");
        var match = String(tag || "").match(pattern);
        return match ? match[2] : "";
    }

    function isSafeUrl(value) {
        var url = String(value || "").trim();
        if (!url) {
            return false;
        }
        if (/[\x00-\x1f<>"`]/.test(url)) {
            return false;
        }
        return /^(https?:\/\/|file:\/\/|\/|\.{0,2}\/|[^:\/?#]+(?:[\/?#]|$))/i.test(url);
    }

    function sanitizeDimension(value) {
        var dimension = String(value || "").trim();
        return /^\d{1,4}%?$/.test(dimension) ? dimension : "";
    }

    function sanitizeImageTag(tag) {
        if (!/^<img\b/i.test(tag)) {
            return "";
        }

        var src = readAttribute(tag, "src");
        if (!isSafeUrl(src)) {
            return "";
        }

        var attrs = ['src="' + escapeAttribute(src) + '"'];
        var width = sanitizeDimension(readAttribute(tag, "width"));
        var height = sanitizeDimension(readAttribute(tag, "height"));
        var alt = readAttribute(tag, "alt");
        var title = readAttribute(tag, "title");

        if (width) attrs.push('width="' + escapeAttribute(width) + '"');
        if (height) attrs.push('height="' + escapeAttribute(height) + '"');
        if (alt) attrs.push('alt="' + escapeAttribute(alt) + '"');
        if (title) attrs.push('title="' + escapeAttribute(title) + '"');

        return "<img " + attrs.join(" ") + " />";
    }

    function sanitizeTableTag(tag) {
        var value = String(tag || "");
        var closeMatch = value.match(/^<\/\s*(table|thead|tbody|tr|td|th)\s*>$/i);
        if (closeMatch) {
            return "</" + closeMatch[1].toLowerCase() + ">";
        }

        var openMatch = value.match(/^<\s*(table|thead|tbody|tr|td|th)\b[^>]*>$/i);
        if (!openMatch) {
            return "";
        }

        return "<" + openMatch[1].toLowerCase() + ">";
    }

    function sanitizeDivTag(tag) {
        var value = String(tag || "");
        if (/^<\/\s*div\s*>$/i.test(value)) {
            return "</div>";
        }
        if (/^<\s*div\b[^>]*text-align\s*:\s*center[^>]*>$/i.test(value)) {
            return '<div style="text-align: center;">';
        }
        return "";
    }

    function sanitizeTag(tag) {
        var safeImage = sanitizeImageTag(tag);
        var safeTable = sanitizeTableTag(tag);
        var safeDiv = sanitizeDivTag(tag);

        if (safeImage) {
            return safeImage;
        }
        if (safeTable) {
            return safeTable;
        }
        if (safeDiv) {
            return safeDiv;
        }
        if (tag.match(basic_tag_whitelist) || tag.match(a_white))
            return tag;
        else
            return "";
    }

    /// <summary>
    /// attempt to balance HTML tags in the html string
    /// by removing any unmatched opening or closing tags
    /// IMPORTANT: we *assume* HTML has *already* been 
    /// sanitized and is safe/sane before balancing!
    /// 
    /// adapted from CODESNIPPET: A8591DBA-D1D3-11DE-947C-BA5556D89593
    /// </summary>
    function balanceTags(html) {

        if (html == "")
            return "";

        var re = /<\/?\w+[^>]*(\s|$|>)/g;
        // convert everything to lower case; this makes
        // our case insensitive comparisons easier
        var tags = html.toLowerCase().match(re);

        // no HTML tags present? nothing to do; exit now
        var tagcount = (tags || []).length;
        if (tagcount == 0)
            return html;

        var tagname, tag;
        var ignoredtags = "<p><img><br><li><hr>";
        var match;
        var tagpaired = [];
        var tagremove = [];
        var needsRemoval = false;

        // loop through matched tags in forward order
        for (var ctag = 0; ctag < tagcount; ctag++) {
            tagname = tags[ctag].replace(/<\/?(\w+).*/, "$1");
            // skip any already paired tags
            // and skip tags in our ignore list; assume they're self-closed
            if (tagpaired[ctag] || ignoredtags.search("<" + tagname + ">") > -1)
                continue;

            tag = tags[ctag];
            match = -1;

            if (!/^<\//.test(tag)) {
                // this is an opening tag
                // search forwards (next tags), look for closing tags
                for (var ntag = ctag + 1; ntag < tagcount; ntag++) {
                    if (!tagpaired[ntag] && tags[ntag] == "</" + tagname + ">") {
                        match = ntag;
                        break;
                    }
                }
            }

            if (match == -1)
                needsRemoval = tagremove[ctag] = true; // mark for removal
            else
                tagpaired[match] = true; // mark paired
        }

        if (!needsRemoval)
            return html;

        // delete all orphaned tags from the string

        var ctag = 0;
        html = html.replace(re, function (match) {
            var res = tagremove[ctag] ? "" : match;
            ctag++;
            return res;
        });
        return html;
    }
})();

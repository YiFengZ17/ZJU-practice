import createDOMPurify from "dompurify";
import katex from "katex";
import "katex/dist/katex.min.css";
import renderMath from "katex/contrib/auto-render";

const DOMPurify = createDOMPurify(window);

export const escapeText = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

DOMPurify.addHook("uponSanitizeAttribute", (_, a) => {
  if (a.attrName === "src") {
    if (/^assets\/[\w./-]+$/.test(a.attrValue) && !a.attrValue.includes("..")) {
      const base = (import.meta.env.BASE_URL || "./").replace(/\/?$/, "/");
      a.attrValue =
        a.attrValue.startsWith("assets/oop/") && import.meta.env.DEV
          ? "/private/" + a.attrValue
          : base + a.attrValue;
    } else if (!/^data:image\/(png|jpeg|gif|webp);base64,/.test(a.attrValue)) {
      a.keepAttr = false;
    }
  }
  if (a.attrName === "class" && !/^[\w -]+$/.test(a.attrValue))
    a.keepAttr = false;
});

export function rich(value) {
  return DOMPurify.sanitize(String(value ?? "").replaceAll("&amp;lt;", "&lt;"), {
    ALLOW_DATA_ATTR: false,
    ALLOWED_ATTR: ["class", "src", "alt", "rowspan", "colspan", "aria-hidden"],
    FORBID_TAGS: [
      "style",
      "form",
      "button",
      "textarea",
      "select",
      "svg",
      "video",
      "audio",
      "picture",
      "source",
      "iframe",
    ],
  }).replace(/<input[^>]*>/g, () => '<b class="gap">____</b>');
}

export function plainToHtml(stem, isFill = false) {
  let html = escapeText(stem || "");
  if (isFill) {
    html = html.replace(/\[(\d+)\]/g, '<b class="gap">[$1]</b>');
  }
  return html
    .split(/\n{2,}/)
    .map((p) => "<p>" + p.replace(/\n/g, "<br>") + "</p>")
    .join("");
}

const CPP_KEYWORDS = new Set([
  "alignas", "alignof", "and", "asm", "auto", "bool", "break", "case",
  "catch", "char", "class", "const", "constexpr", "const_cast", "continue",
  "decltype", "default", "delete", "do", "double", "dynamic_cast", "else",
  "enum", "explicit", "export", "extern", "false", "float", "for", "friend",
  "goto", "if", "inline", "int", "long", "mutable", "namespace", "new",
  "noexcept", "nullptr", "operator", "or", "override", "final", "private",
  "protected", "public", "register", "reinterpret_cast", "return", "short",
  "signed", "sizeof", "static", "static_assert", "static_cast", "struct",
  "switch", "template", "this", "throw", "true", "try", "typedef", "typeid",
  "typename", "union", "unsigned", "using", "virtual", "void", "volatile",
  "while", "NULL", "size_t", "string", "vector", "map", "set", "pair",
  "queue", "stack", "list", "deque", "ostream", "istream", "cout", "cin",
  "endl", "std",
]);

const TOKEN_RE =
  /(@@PTA_GAP_\d+@@)|(\/\/.*$|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(^\s*#\s*[a-zA-Z_]\w*(?:\s*&lt;[^&]*&gt;)?)|\b(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)\b|\b([A-Za-z_]\w*)\b/g;

export function highlightCppLine(rawLine, state) {
  let out = "";
  let line = rawLine;
  if (state.inBlockComment) {
    const end = line.indexOf("*/");
    if (end === -1) {
      return '<span class="tok-cm">' + escapeText(line) + "</span>";
    }
    const commentPart = line.slice(0, end + 2);
    out += '<span class="tok-cm">' + escapeText(commentPart) + "</span>";
    line = line.slice(end + 2);
    state.inBlockComment = false;
  }

  // Handle unclosed /* on this line
  let i = 0;
  let inStr = null;
  let blockStart = -1;
  while (i < line.length) {
    const ch = line[i];
    if (inStr) {
      if (ch === "\\") { i += 2; continue; }
      if (ch === inStr) inStr = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = ch; i++; continue; }
    if (ch === "/" && line[i + 1] === "/") break;
    if (ch === "/" && line[i + 1] === "*") {
      const close = line.indexOf("*/", i + 2);
      if (close === -1) {
        blockStart = i;
        break;
      }
      i = close + 2;
      continue;
    }
    i++;
  }

  let tailComment = "";
  if (blockStart !== -1) {
    tailComment = line.slice(blockStart);
    line = line.slice(0, blockStart);
    state.inBlockComment = true;
  }

  const escaped = escapeText(line);
  TOKEN_RE.lastIndex = 0;
  let last = 0;
  let m;
  while ((m = TOKEN_RE.exec(escaped)) !== null) {
    if (m.index > last) out += escaped.slice(last, m.index);
    const [full, gap, cm, str, pre, num, id] = m;
    if (gap) out += gap;
    else if (cm) out += '<span class="tok-cm">' + cm + "</span>";
    else if (str) out += '<span class="tok-str">' + str + "</span>";
    else if (pre) out += '<span class="tok-pre">' + pre + "</span>";
    else if (num) out += '<span class="tok-num">' + num + "</span>";
    else if (id && CPP_KEYWORDS.has(id))
      out += '<span class="tok-kw">' + id + "</span>";
    else out += full;
    last = m.index + full.length;
  }
  if (last < escaped.length) out += escaped.slice(last);
  if (tailComment)
    out += '<span class="tok-cm">' + escapeText(tailComment) + "</span>";
  return out;
}

export function buildCodeCardHtml(rawCode, lang = "", gapHtmlMap = null) {
  let clean = String(rawCode ?? "").replace(/\r\n/g, "\n");
  // Trim single leading/trailing blank line common in <pre><code>
  clean = clean.replace(/^\n/, "").replace(/\n$/, "");
  const lines = clean.split("\n");
  const useCpp = lang === "C++" || lang === "C";
  const state = { inBlockComment: false };
  const rows = lines
    .map((line, idx) => {
      let html = useCpp ? highlightCppLine(line, state) : escapeText(line);
      if (gapHtmlMap) {
        html = html.replace(/@@PTA_GAP_(\d+)@@/g, (_, id) => gapHtmlMap[id] || "");
      }
      return `<tr><td class="pta-ln">${idx + 1}</td><td class="pta-cl">${html || " "}</td></tr>`;
    })
    .join("");
  return `<div class="pta-code-card" data-raw="${escapeText(clean.replace(/@@PTA_GAP_\d+@@/g, "________"))}">
    <div class="pta-code-head">
      <span class="pta-code-lang">${lang ? `[ ${escapeText(lang)} ]` : "代码"}</span>
      <div class="pta-code-tools">
        <button type="button" data-code-act="copy">复制内容</button>
        <button type="button" data-code-act="wrap">格式</button>
        <button type="button" data-code-act="fullscreen">全屏</button>
        <button type="button" data-code-act="fold">收起</button>
      </div>
    </div>
    <div class="pta-code-body"><table class="pta-code-table"><tbody>${rows}</tbody></table></div>
  </div>`;
}

function detectLang(pre, fallback = "") {
  const code = pre.querySelector("code");
  const cls = (code?.className || pre.className || "").toLowerCase();
  if (/\b(?:language-)?py(?:thon)?\b/.test(cls)) return "Python";
  if (/\b(?:language-)?java\b/.test(cls)) return "Java";
  if (cls.includes("c++") || /\b(?:language-)?(?:cpp|cxx)\b/.test(cls))
    return "C++";
  if (/\b(?:language-)?c\b/.test(cls)) return "C";
  if (cls.includes("riscv") || cls.includes("risc-v")) return "RISC-V";
  if (cls.includes("mips")) return "MIPS";
  if (cls.includes("verilog")) return "Verilog";
  if (cls.includes("matlab")) return "MATLAB";
  if (/\b(?:language-)?(?:asm|assembly)\b/.test(cls)) return "Assembly";
  if (cls.includes("pseudo")) return "伪代码";
  return fallback;
}

export function makeBlankHtml(idx, q, qIndex, value, locked, detail) {
  const val = Array.isArray(value) ? (value[idx] ?? "") : "";
  const blankMeta = q.blanks?.[idx];
  const inferredScore =
    blankMeta?.score != null
      ? blankMeta.score
      : typeof q.score === "number" &&
          q.score > 0 &&
          Array.isArray(q.answer) &&
          q.answer.length > 0
        ? Math.round((q.score / q.answer.length) * 10) / 10
        : null;
  const scoreTag =
    inferredScore != null ? `${inferredScore}分` : `(${idx + 1})`;
  const ok = detail?.blankResults?.[idx];
  const stateCls =
    locked && ok === true
      ? " is-right"
      : locked && ok === false
        ? " is-wrong"
        : "";
  const minChars = Math.max(
    14,
    Math.min(48, Math.max(val.length + 3, Number(blankMeta?.length) || 18)),
  );
  const expected = Array.isArray(q.answer) ? q.answer[idx] : "";
  const expText = Array.isArray(expected) ? expected[0] : expected;
  const hint =
    locked && ok === false && expText && expText !== "?"
      ? `<span class="pta-blank-fix" title="参考答案">${escapeText(expText)}</span>`
      : "";
  return `<span class="pta-blank-wrap${stateCls}"><input type="text" class="pta-blank-input" data-q="${qIndex}" data-fill="${idx}" value="${escapeText(val)}" placeholder="填空 ${idx + 1}" aria-label="第${idx + 1}空" style="width:${minChars}ch" ${locked ? "readonly" : ""} autocomplete="off" spellcheck="false"><span class="pta-blank-tag">${escapeText(scoreTag)}</span></span>${hint}`;
}

export function enhanceStem(container, q, qIndex, value, locked, detail, defaultLang = "") {
  // First assign deterministic sequential index to every .gap in document order
  const allGaps = [...container.querySelectorAll(".gap")];
  allGaps.forEach((gap, idx) => {
    gap.setAttribute("data-gap-idx", String(idx));
  });

  // Upgrade every <pre> into a PTA framed line-numbered code card, preserving inline blanks!
  for (const pre of [...container.querySelectorAll("pre")]) {
    const lang = detectLang(pre, defaultLang);
    const gapHtmlMap = {};
    const clone = pre.cloneNode(true);
    clone.querySelectorAll(".gap").forEach((gap) => {
      const idx = Number(gap.getAttribute("data-gap-idx"));
      gapHtmlMap[idx] =
        q && q.type === "fill"
          ? makeBlankHtml(idx, q, qIndex, value, locked, detail)
          : `<b class="gap">[${idx + 1}]</b>`;
      gap.replaceWith(document.createTextNode(`@@PTA_GAP_${idx}@@`));
    });
    const rawCode = clone.textContent || "";
    const wrapper = document.createElement("div");
    wrapper.innerHTML = buildCodeCardHtml(rawCode, lang, gapHtmlMap);
    pre.replaceWith(wrapper.firstElementChild);
  }

  // Upgrade remaining non-code .gap elements (e.g. Output Line 1: <input>)
  container.querySelectorAll(".gap").forEach((gap) => {
    const idx = Number(gap.getAttribute("data-gap-idx"));
    if (q && q.type === "fill") {
      const tmp = document.createElement("span");
      tmp.innerHTML = makeBlankHtml(idx, q, qIndex, value, locked, detail);
      gap.replaceWith(...tmp.childNodes);
    } else {
      gap.textContent = "[" + (idx + 1) + "]";
    }
  });
}

export function cleanTitle(raw) {
  let s = String(raw ?? "").trim();
  if (!s) return "";
  // Strip raw markdown images & links
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  // Convert display $$...$$ into inline \(...\) so headers/tables never explode vertically
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, "\\($1\\)");
  // Strip any dangling unclosed $ or $$ from truncated PTA titles
  if ((s.match(/\$/g) || []).length % 2 === 1) {
    s = s.replace(/\$[^$]*$/, "").trim();
  }
  return s.replace(/\s+/g, " ").trim();
}

export function math(root, { inlineOnly = false } = {}) {
  root
    .querySelectorAll(".gap")
    .forEach((el, i) => (el.textContent = "[" + (i + 1) + "]"));
  // Imported KaTeX loses its positioning styles during sanitization. The bank
  // retains the TeX as a trailing MathML text node. Fresh KaTeX ends in
  // <semantics> instead, so a second pass leaves it and native MathML alone.
  for (const m of root.querySelectorAll(".katex > .katex-mathml > math")) {
    const source = m.lastChild;
    if (source?.nodeType !== Node.TEXT_NODE || !source.data.trim()) continue;
    const target = document.createElement("span");
    katex.render(source.data, target, { throwOnError: false, trust: false });
    m.closest(".katex").replaceWith(...target.childNodes);
  }
  renderMath(root, {
    throwOnError: false,
    ignoredClasses: ["katex", "pta-code-card", "pta-blank-wrap"],
    ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "option"],
    delimiters: [
      { left: "$$", right: "$$", display: !inlineOnly },
      { left: "\\[", right: "\\]", display: !inlineOnly },
      { left: "\\(", right: "\\)", display: false },
      { left: "$", right: "$", display: false },
    ],
  });
}

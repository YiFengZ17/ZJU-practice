import createDOMPurify from "dompurify";
const DOMPurify = createDOMPurify(window);
import "katex/dist/katex.min.css";
import renderMath from "katex/contrib/auto-render";
export const escapeText = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
DOMPurify.addHook("uponSanitizeAttribute", (_, a) => {
  if (a.attrName === "src") {
    if (/^assets\/[\w./-]+$/.test(a.attrValue) && !a.attrValue.includes(".."))
      a.attrValue = "/private/" + a.attrValue;
    else if (!/^data:image\/(png|jpeg|gif|webp);base64,/.test(a.attrValue))
      a.keepAttr = false;
  }
  if (a.attrName === "class" && !/^[\w -]+$/.test(a.attrValue))
    a.keepAttr = false;
});
export function rich(value) {
  return DOMPurify.sanitize(value.replaceAll("&amp;lt;", "&lt;"), {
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
export function math(root) {
  root
    .querySelectorAll(".gap")
    .forEach((el, i) => (el.textContent = "[" + (i + 1) + "]"));
  renderMath(root, {
    throwOnError: false,
    ignoredClasses: ["katex"],
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "\\[", right: "\\]", display: true },
      { left: "\\(", right: "\\)", display: false },
      { left: "$", right: "$", display: false },
    ],
  });
}

import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  await p.goto(process.env.BASE_URL || "http://127.0.0.1:5173");
  const report = await p.evaluate(async () => {
    const { rich, math, escapeText: esc, cleanTitle } = await import("/src/content.js");
    const sets = (
      await Promise.all(
        ["exams", "pintia"].map((f) =>
          fetch("/data/" + f + ".json").then((r) => r.json()),
        ),
      )
    ).flat();
    const oopCourses = await fetch("/data/courses.json").then((r) => r.json());
    const oopSets = oopCourses.flatMap((c) => c.sets);
    const paperCourses = await fetch("/data/papers.json").then((r) => {
      if (!r.ok) throw new Error("/data/papers.json " + r.status);
      return r.json();
    });
    const paperSets = paperCourses.flatMap((c) => c.sets);

    const report = {
      adsCount: 0,
      oopCount: 0,
      paperCount: 0,
      images: 0,
      issues: [],
      formulas: 0,
      imported: 0,
      errors: 0,
    };

    for (const q of sets.flatMap((s) => s.questions)) {
      const el = document.createElement("div");
      el.innerHTML = [q.stem_html, ...(q.options_html || [])]
        .map(rich)
        .join(" ");
      const imported = [...el.querySelectorAll(".katex-mathml > math")].map(
        m => m.lastChild?.textContent,
      );
      report.imported += imported.length;
      math(el);
      const rendered = new Set([...el.querySelectorAll('.katex annotation[encoding="application/x-tex"]')]
        .map(node => node.textContent));
      for (const tex of imported)
        if (!rendered.has(tex)) report.issues.push(["missing imported TeX", q.id, tex]);
      if (el.querySelector(".katex-html .vlist > span:not([style]) > .pstrut"))
        report.issues.push(["missing formula positioning", q.id]);
      report.adsCount++;
      report.formulas += el.querySelectorAll(".katex").length;
      report.errors += el.querySelectorAll(".katex-error").length;
      if (
        q.type === "fill" &&
        el.querySelectorAll(".gap").length !== q.answer.length
      )
        report.issues.push("ADS fill gap mismatch: " + q.id);
      for (const img of el.querySelectorAll("img")) {
        report.images++;
        try {
          await img.decode();
        } catch {
          report.issues.push([q.id, img.outerHTML.slice(0, 120)]);
        }
      }
    }

    for (const s of oopSets) {
      for (const q of s.questions) {
        const el = document.createElement("div");
        el.innerHTML = [q.html || "", ...(q.options || [])].map(rich).join(" ");
        math(el);
        report.oopCount++;
        report.formulas += el.querySelectorAll(".katex").length;
        const kErr = el.querySelectorAll(".katex-error").length;
        if (kErr) {
          report.errors += kErr;
          report.issues.push(`OOP katex error: ${s.id} ${q.label}`);
        }
        if (q.type === "fill") {
          const gaps = el.querySelectorAll(".gap").length;
          if (gaps !== q.answer.length)
            report.issues.push(
              `OOP fill gap mismatch: ${s.id} ${q.label} (${gaps} vs ${q.answer.length})`,
            );
        }
      }
    }

    for (const id of ["NA", "CO"]) {
      if (!paperCourses.some((c) => c.id === id))
        report.issues.push(`missing course in papers.json: ${id}`);
    }
    for (const c of paperCourses) {
      for (const s of c.sets) {
        for (const q of s.questions) {
          const stemEl = document.createElement("div");
          stemEl.innerHTML = rich(q.html || "");
          math(stemEl);
          const optEl = document.createElement("div");
          optEl.innerHTML = (q.options || [])
            .map((o) => `<div>${rich(o)}</div>`)
            .join("");
          math(optEl, { inlineOnly: true });
          const answerText = Array.isArray(q.answer)
            ? q.answer
                .map((a, k) => `[${k + 1}] ${Array.isArray(a) ? (q.inferred ? a[0] : a.join(" / ")) : a}`)
                .join("\n")
            : String(q.answer ?? "");
          const explainHtml = esc(q.explanation || "").replace(
            /`([^`\n]+)`/g,
            "<code>$1</code>",
          );
          const reviewEl = document.createElement("div");
          reviewEl.innerHTML =
            `<div class="review-ans">${esc(answerText)}</div>` +
            `<div class="review-explain">${explainHtml}</div>`;
          math(reviewEl);

          report.paperCount++;
          for (const [part, node] of [
            ["stem", stemEl],
            ["options", optEl],
            ["review", reviewEl],
          ]) {
            report.formulas += node.querySelectorAll(".katex").length;
            const kErr = node.querySelectorAll(".katex-error").length;
            if (kErr) {
              report.errors += kErr;
              report.issues.push(
                `${c.id} ${part} katex error: ${s.id} ${q.label || q.id}`,
              );
            }
          }
          if (q.type === "fill") {
            const gaps = stemEl.querySelectorAll(".gap").length;
            if (gaps !== q.answer.length)
              report.issues.push(
                `${c.id} fill gap mismatch: ${s.id} ${q.label || q.id} (${gaps} vs ${q.answer.length})`,
              );
          }
        }
      }
    }

    // Regression bb9b902: all public titles plus generated delimiter/markup combinations.
    const titles = [...sets, ...oopSets, ...paperSets].flatMap((s) =>
      s.questions.map((q) => q.title || ""),
    );
    const html = document.createElement("div");
    for (const tag of ["th","td","strong","h1"]) {
      for (const [l,r] of [["$$","$$"], ["$","$"], ["\\[","\\]"], ["\\(","\\)"]]) {
        for (const expr of ["x", "n^2", "\\frac{1}{n}", "a+b"]) {
          const node = document.createElement(tag);
          node.textContent = cleanTitle("![fig](a.png) [link](url) " + l + expr + r + " $unfinished");
          math(node, {inlineOnly:true});
          if (node.querySelectorAll(".katex").length !== 1 ||
              node.querySelector(".katex-display,.katex-error") ||
              !node.textContent.startsWith("link ") || node.textContent.includes("unfinished"))
            report.issues.push([tag,l,expr,node.textContent]);
        }
      }
    }
    for (const title of titles) {
      html.textContent = cleanTitle(title);
      math(html, {inlineOnly:true});
      if (html.querySelector(".katex-display,.katex-error")) report.issues.push(title);
    }
    html.textContent = "$$x$$";
    math(html);
    if (!html.querySelector(".katex-display")) report.issues.push("body display math lost");
    return report;
  });
  console.log(report);
  assert.deepEqual(report.issues, []);
  assert.equal(report.errors, 0);
} finally {
  await browser.close();
}

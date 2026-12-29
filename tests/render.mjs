import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  await p.goto("http://127.0.0.1:5173");
  const report = await p.evaluate(async () => {
    const { rich, math } = await import("/src/content.js");
    const sets = (
      await Promise.all(
        ["exams", "pintia"].map((f) =>
          fetch("/private/" + f + ".json").then((r) => r.json()),
        ),
      )
    ).flat();
    const report = { count: 0, images: 0, issues: [], formulas: 0, errors: 0 };
    for (const q of sets.flatMap((s) => s.questions)) {
      const el = document.createElement("div");
      el.innerHTML = [q.stem_html, ...(q.options_html || [])]
        .map(rich)
        .join(" ");
      math(el);
      if (el.querySelector(".katex-error"))
        report.err = el.querySelector(".katex-error").outerHTML;
      report.count++;
      report.formulas += el.querySelectorAll(".katex").length;
      report.errors += el.querySelectorAll(".katex-error").length;
      if (
        q.type === "fill" &&
        el.querySelectorAll(".gap").length !== q.answer.length
      )
        report.issues.push(q.id);
      for (const img of el.querySelectorAll("img")) {
        report.images++;
        try {
          await img.decode();
        } catch {
          report.issues.push([q.id, img.outerHTML.slice(0, 120)]);
        }
      }
    }

    return report;
  });
  console.log(report);
  assert.deepEqual(report.issues, []);
  assert.equal(report.errors, 0);
} finally {
  await browser.close();
}

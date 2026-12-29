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
          fetch("/data/" + f + ".json").then((r) => r.json()),
        ),
      )
    ).flat();
    const oopCourses = await fetch("/data/courses.json").then((r) => r.json());
    const oopSets = oopCourses.flatMap((c) => c.sets);

    const report = {
      adsCount: 0,
      oopCount: 0,
      images: 0,
      issues: [],
      formulas: 0,
      errors: 0,
    };

    for (const q of sets.flatMap((s) => s.questions)) {
      const el = document.createElement("div");
      el.innerHTML = [q.stem_html, ...(q.options_html || [])]
        .map(rich)
        .join(" ");
      math(el);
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

    return report;
  });
  console.log(report);
  assert.deepEqual(report.issues, []);
  assert.equal(report.errors, 0);
} finally {
  await browser.close();
}

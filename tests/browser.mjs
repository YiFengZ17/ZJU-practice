import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.goto(process.env.BASE_URL || "http://127.0.0.1:5173");

  const click = (a, v) =>
    p
      .locator(
        '[data-action="' + a + '"]' + (v ? '[data-value="' + v + '"]' : ""),
      )
      .first()
      .click();

  // 1. ADS Course — Home, Settings, Fullscreen, Batch Scroll, Inline Fill, Split Code Workspace
  await click("course", "ADS");
  const full = (await p.locator(".row").count()) >= 42;
  await click("open");
  await p.waitForSelector(".q-card");
  // Batch scroll: multiple questions displayed simultaneously on one page!
  if (full) {
    assert.ok((await p.locator(".q-card").count()) >= 2, "Expected batch scroll cards");
  }

  // Settings modal (font size)
  await click("settings");
  await p.selectOption("#size", "18");
  await click("apply");
  assert.equal(
    await p.locator(".q-card").first().evaluate((el) => getComputedStyle(el).fontSize),
    "18px",
  );

  // Fullscreen toggle + Escape
  await click("focus");
  assert.equal(await p.locator("nav").isVisible(), false);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("nav").isVisible(), true);

  // Legend modal
  await click("legend");
  await click("close");

  // Exam mode allows changing answers without revealing the verdict.
  const mode = p.locator('[data-action="toggle-mode"]');
  const checkOne = p.locator('[data-action="check-one"], [data-action="check-one-ws"]');
  assert.equal(await mode.innerText(), "整卷模拟");
  await p.locator(".q-card .option").first().click();
  assert.equal(await checkOne.count(), 0);
  assert.equal(await p.locator(".review").count(), 0);
  await click("toggle-mode");
  assert.equal(await mode.innerText(), "即时批改");

  // Instant grading on TF question
  await p.locator(".q-card .option").nth(1).click();
  await p.waitForSelector(".review");
  await click("save");
  await p.reload();
  await click("open");
  await p.waitForSelector(".chosen");
  assert.equal(await mode.innerText(), "即时批改");
  await click("records");
  await click("submission");
  await p.waitForSelector(".review");

  if (full) {
    // Switch to 单选题 & verify figures load
    await click("switch-cat", "单选题");
    await p.waitForSelector(".stem img");
    await p.waitForFunction(
      () => document.querySelector(".stem img").naturalWidth > 0,
    );

    // Switch to 程序填空题 & verify inline blanks INSIDE code block!
    await click("switch-cat", "程序填空题");
    await p.waitForSelector(".pta-code-card .pta-blank-input");
    assert.equal(await p.locator(".pta-code-card .pta-blank-input").count(), 7);
    await p.locator('.pta-blank-input[data-fill="0"]').fill("a");

    assert.ok(await checkOne.count());
    await click("toggle-mode");
    assert.equal(await checkOne.count(), 0);
    assert.equal(await p.locator(".pta-blank-input").first().inputValue(), "a");

    // Switch to 编程题 / 函数题 & verify Split-Pane Code Workspace!
    const wsBtn = p.locator('[data-action="switch-cat"]').filter({ hasText: /编程题|函数题|代码补全/ }).first();
    if (await wsBtn.count()) {
      await wsBtn.click();
      await p.waitForSelector(".pta-split #codeEditor");
      await click("ws-tab", "ref");
      assert.equal(await checkOne.count(), 0);
      await click("ws-tab", "desc");
      await p.locator("#codeEditor").fill("// test code");
      await click("toggle-layout");
      assert.ok(await p.locator(".pta-split.stacked").count());
      await click("toggle-layout");
    }
  }

  if (full) await click("toggle-mode");

  // 2. OOP Course — Extracted Text/Code + Inline Code Blanks + Mobile Layout
  await click("home");
  await p.setViewportSize({ width: 390, height: 800 });
  await click("course", "OOP");

  if (await p.locator('[data-value="oop-2025-final"]').count()) {
    await click("open", "oop-2025-final");
    await p.waitForSelector(".q-card");
    // Verify MC questions have extracted text, NOT screenshots in .stem!
    assert.equal(await p.locator(".stem img").count(), 0);
    await p.locator(".q-card").first().locator(".option").nth(1).click();
    await p.waitForSelector(".review");
    assert.match(await p.locator(".review").first().innerText(), /答案正确/);

    // Verify 程序填空题 has interactive inline blanks right inside C++ code card!
    await click("toggle"); // open mobile sidebar
    await click("switch-cat", "程序填空题");
    await p.waitForSelector(".pta-code-card .pta-blank-input");
    assert.ok(
      (await p.locator(".pta-code-card .pta-blank-input").count()) >= 10,
      "Expected inline blanks inside OOP C++ code block",
    );

    // Finish exam & check summary, records, grades
    p.on("dialog", (d) => d.accept());
    await click("finish");
    await p.waitForSelector(".summary-card");
    await click("records");
    await p.waitForSelector(".row");
    await click("grades");
    await click("open", "oop-2025-final");

    // Audit all 21 OOP sets via fetch
    const report = await p.evaluate(async () => {
      const sets = (await (await fetch("/data/courses.json")).json()).find(
        (c) => c.source === "oop-pdfs",
      ).sets;
      const qs = sets.flatMap((s) => s.questions);
      const screenshotStems = qs.filter(
        (q) => !q.html || q.html.includes("assets/oop/"),
      ).length;
      const fillQs = qs.filter((q) => q.type === "fill").length;
      return [
        sets.length,
        qs.length,
        screenshotStems,
        fillQs,
        qs.filter((q) => !q.ungraded).length,
      ];
    });
    console.log("OOP sets, qs, screenshotStems, fillQs, graded:", report);
    assert.equal(report[0], 21);
    assert.equal(report[1], 325);
    assert.equal(report[2], 0, "No OOP question should use screenshot-only stem");
    assert.ok(report[3] >= 140, "Expected >=140 interactive fill questions in OOP");
  } else {
    // Public fallback sample bank
    await click("open");
    await p.locator(".q-card .option").first().click();
    await click("switch-cat", "单选题");
    await p.locator(".q-card .option").nth(1).click();
    await click("switch-cat", "结果填空题");
    await p.locator(".pta-blank-input").fill("34");
    p.on("dialog", (d) => d.accept());
    await click("finish");
    await p.waitForSelector(".summary-card");
  }

  await click("restart");
  assert.equal(await p.locator(".chosen").count(), 0);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  // Exercise actual production title renderers, including the previously missed code pager.
  if (full) {
    await p.route("**/data/pintia.json", async route => {
      const sets = await (await route.fetch()).json();
      for (const q of sets.find(s => +s.no === 3).questions) {
        q.title = "![fig](a.png) [title](url) $$x^2$$ " + "\\[a+b\\]";
      }
      await route.fulfill({json:sets});
    });
    await p.setViewportSize({width:1280,height:860});
    await p.goto((process.env.BASE_URL || "http://127.0.0.1:5173") + "#ADS");
    await p.reload();
    // Imported KaTeX can report zero parse errors while placing an exponent below its base.
    await click("open", "final-2022-23");
    for (const width of [390, 1280]) {
      await p.setViewportSize({width, height:860});
      const raised = await p.locator("#q-0 .stem .katex").last().evaluate(async formula => {
        await document.fonts.ready;
        const leaves = [...formula.querySelectorAll(".katex-html .mord")];
        const rect = text => leaves.find(node => node.textContent === text).getBoundingClientRect();
        const base = rect("2"), exponent = rect("n");
        return exponent.bottom < base.bottom - base.height * 0.2 && exponent.left >= base.right - 1;
      });
      assert.ok(raised, "Ω(2^n) exponent misplaced at " + width + "px");
    }
    await click("home");
    await click("open","lecture-3");
    const inline = async selector => {
      const el = p.locator(selector).first();
      assert.equal(await el.locator(".katex").count(),2,selector);
      assert.equal(await el.locator(".katex-display,.katex-error").count(),0,selector);
      assert.ok(!(await el.innerText()).includes("a.png"));
    };
    await click("list");
    await inline("table.data tbody button");
    await click("jump");
    await click("switch-cat","程序填空题");
    await inline(".q-title");
    await click("switch-cat","编程题");
    await inline(".pager strong");
    await inline("#wsLeftScroll h1");
  }
  // Both new banks must be usable from public course links, without private PDFs.
  for (const [course, count, exam] of [
    ["NA", 3, "na-2024-final"],
    ["CO", 7, "co-2025-recall"],
  ]) {
    await p.goto((process.env.BASE_URL || "http://127.0.0.1:5173") + "#" + course);
    await p.waitForSelector('[data-action=open][data-value="' + exam + '"]');
    assert.equal(await p.locator(".row").count(), count);
    await click("open", exam);
    await p.waitForSelector(".paper-note");
    await p.locator(".option").first().click();
    await p.waitForSelector(".review");
    await click("switch-cat", "填空题");
    await p.locator(".pta-blank-input").first().fill("test");
    await click("finish");
    await p.waitForSelector(".summary-card");
    await click("jump");
    assert.equal(await p.locator(".katex-error").count(), 0);
    assert.equal(await p.locator(".inferred-tag").count() > 0, course === "NA");
  }
  assert.deepEqual(errors, []);
  console.log("browser ok, full ADS:", full);
} finally {
  await browser.close();
}

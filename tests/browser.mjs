import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.goto("http://127.0.0.1:5173");
  const click = (a, v) =>
    p
      .locator(
        '[data-action="' + a + '"]' + (v ? '[data-value="' + v + '"]' : ""),
      )
      .first()
      .click();
  await click("course", "ADS");
  const full = (await p.locator(".row").count()) >= 42;
  await click("open");
  await click("settings");
  await p.selectOption("#size", "18");
  await click("apply");
  assert.equal(
    await p.locator(".problem").evaluate((el) => getComputedStyle(el).fontSize),
    "18px",
  );
  await click("focus");
  assert.equal(await p.locator("nav").isVisible(), false);
  await p.keyboard.press("Escape");
  await click("legend");
  await click("close");
  await click("pick", "F");
  await click("save");
  await p.reload();
  await click("open");
  await p.waitForSelector(".chosen");
  await click("check");
  await p.waitForSelector(".review");
  await click("records");
  await click("submission");
  await p.waitForSelector(".review");
  if (full) {
    await click("group", "7");
    await click("jump", "7");
    await p.waitForSelector(".stem img");
    await p.waitForFunction(
      () => document.querySelector(".stem img").naturalWidth > 0,
    );
    await click("group", "14");
    await click("jump", "14");
    assert.equal(await p.locator(".stem [data-fill]").count(), 7);
    await p.locator('[data-fill="0"]').fill("a");
  }
  await click("home");
  await p.setViewportSize({ width: 390, height: 800 });
  await click("course", "OOP");
  if (await p.locator('[data-value="oop-lec4"]').count()) {
    await click("open", "oop-lec4");
    await p.fill("textarea", "test");
    assert.equal(await p.locator(".review img").count(), 0);
    await click("check");
    await p.locator(".review img").first().waitFor();
    await click("home");
    await click("open", "oop-2025-final");
    await click("pick", "B");
    await click("check");
    assert.match(await p.innerText(".review"), /答案正确/);
    p.on("dialog", (d) => d.accept());
    await click("finish");
    assert.match(await p.innerText("h1"), /1 \/ 10/);
    await click("jump", "0");
    await click("summary");
    await click("records");
    await p.waitForSelector(".row");
    await click("grades");
    await click("open", "oop-2025-final");
    const report = await p.evaluate(async () => {
      const sets = (await (await fetch("/private/courses.json")).json()).find(
        (c) => c.source === "oop-pdfs",
      ).sets;
      const qs = sets.flatMap((s) => s.questions);
      const paths = qs.flatMap((q) => [...q.images, ...q.refs]);
      for (let i = 0; i < paths.length; i += 12) {
        await Promise.all(
          paths.slice(i, i + 12).map(async (path) => {
            const img = new Image();
            img.src = "/private/" + path;
            await img.decode();
          }),
        );
      }
      return [
        sets.length,
        qs.length,
        paths.length,
        qs.filter((q) => !q.ungraded).length,
      ];
    });
    console.log("OOP sets, questions, images, graded", report);
    assert.deepEqual(report, [15, 231, 385, 67]);
  } else {
    await click("open");
    await click("pick", "T");
    await click("jump", "1");
    await click("pick", "B");
    await click("jump", "2");
    await click("pick", "D");
    await click("pick", "B");
    await click("jump", "3");
    await p.locator("[data-fill]").fill("34");
    await click("jump", "4");
    await p.fill("textarea", "test");
    p.on("dialog", (d) => d.accept());
    await click("finish");
    assert.match(await p.innerText("h1"), /4 \/ 4/);
  }
  await click("restart");
  assert.equal(await p.locator(".chosen").count(), 0);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log("browser ok, full ADS:", full);
} finally {
  await browser.close();
}

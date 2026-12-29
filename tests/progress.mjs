import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const url = process.env.BASE_URL || "http://127.0.0.1:5173";
  const errors = [];
  const key = "zju-practice:v2:ADS/lecture-3";
  const click = (p, action, value) =>
    p
      .locator(
        '[data-action="' + action + '"]' + (value == null ? "" : '[data-value="' + value + '"]'),
      )
      .first()
      .click();
  const page = async () => {
    const p = await context.newPage();
    p.setDefaultTimeout(4000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    await p.goto(url + "#ADS");
    await p.waitForSelector(".row");
    return p;
  };
  await context.addInitScript(() => {
    if (localStorage.getItem("zju-practice:v1")) return;
    localStorage.setItem("practice-settings", "{");
    localStorage.setItem(
      "zju-practice:v1",
      JSON.stringify({
        "ADS/lecture-3": {
          draft: { 11: "F" },
          checked: { 11: true },
          notes: { 11: "keep" },
          history: [],
          index: 11,
          elapsed: 123,
        },
      }),
    );
  });
  const a = await page(),
    b = await page();
  const snapshot = () => a.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  await click(a, "open", "lecture-3");
  assert.match(await a.locator("#q-10 .review").innerText(), /答案正确/);
  assert.equal((await snapshot()).notes[10], "keep");
  await click(a, "switch-cat", "编程题");
  await a.fill("#codeEditor", "abc");
  await click(a, "save");
  await b.reload();
  assert.equal((await snapshot()).draft[7], "abc");
  await click(b, "open", "lecture-3");
  await b.fill("#codeEditor", "xyz");
  await click(b, "save");
  await a.fill("#codeEditor", "stale");
  await click(a, "save");
  assert.equal((await snapshot()).draft[7], "xyz");
  await click(b, "finish");
  await click(b, "jump", 7);
  const editor = b.locator("#codeEditor");
  for (const key of ["Tab", "Backspace", "Delete", "x", "Enter"]) {
    await editor.press(key);
    assert.equal(await editor.inputValue(), "xyz");
  }
  assert.equal(await b.locator("[data-action=clear-editor]").count(), 0);
  await click(b, "summary");
  await click(b, "restart");
  assert.ok((await snapshot()).elapsed < 3);
  assert.deepEqual((await snapshot()).draft, {});
  assert.equal((await snapshot()).history.length, 1);
  assert.deepEqual(errors, []);
  console.log("migration, concurrent saves, read-only review, restart OK");
} finally {
  await browser.close();
}

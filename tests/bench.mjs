// Run after npm run build. Pass a different dist directory to compare revisions.
import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  build: { outDir: process.argv.slice(2).find((x) => !x.startsWith("--")) || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  if (process.argv.includes("--history")) {
    await page.addInitScript(() => {
      const records = {};
      for (let n = 4; n <= 13; n++) {
        records["ADS/lecture-" + n] = {
          draft: { 0: "x".repeat(10000) },
          notes: {},
          checked: {},
          history: [],
          index: 0,
        };
      }
      if (!localStorage.getItem("zju-practice:v1"))
        localStorage.setItem("zju-practice:v1", JSON.stringify(records));
    });
  }
  await page.goto(server.resolvedUrls.local[0] + "#ADS");
  await page.locator("[data-action=open][data-value=lecture-3]").click();
  await page.locator("[data-action=switch-cat][data-value=编程题]").first().click();
  const times = await page.evaluate(() => {
    const editor = document.querySelector("#codeEditor");
    const save = document.querySelector("[data-action=save]");
    // Include final synchronous save. Exclude automation, layout and physical keyboard latency.
    const samples = [];
    for (let i = 0; i < 11; i++) {
      editor.value = "int main() {\n";
      const start = performance.now();
      for (let j = 0; j < 500; j++) {
        editor.value += "x";
        editor.dispatchEvent(new InputEvent("input", { bubbles: true }));
      }
      save.click();
      samples.push(performance.now() - start);
    }
    return samples.slice(2);
  });
  await page.reload();
  await page.locator("[data-action=open][data-value=lecture-3]").click();
  assert.equal(await page.inputValue("#codeEditor"), "int main() {\n" + "x".repeat(500));
  console.log({ msPer500Edits: times, median: times.sort((a, b) => a - b)[4] });
} finally {
  await browser.close();
  await server.close();
}

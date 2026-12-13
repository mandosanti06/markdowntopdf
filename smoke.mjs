import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1487, height: 1058 },
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", console.error);
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(msg.text());
  });
  page.on("dialog", async (dialog) => {
    console.error(dialog.message());
    await dialog.dismiss();
  });
  await page.goto(process.env.SITE || "http://localhost:4173/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.locator("article h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (process.env.SCREEN) await page.screenshot({ path: process.env.SCREEN });
  const [pdf] = await Promise.all([
    page.waitForEvent("download"),
    button("Download PDF").click(),
  ]);
  assert.equal(pdf.suggestedFilename(), "welcome.pdf");
  assert.equal(
    (await readFile(await pdf.path())).subarray(0, 5).toString(),
    "%PDF-",
  );
  if (process.env.PDF) await pdf.saveAs(process.env.PDF);
  await button("Files").click();
  await button("New file").click();
  await page.locator(".cm-content").click();
  await page.keyboard.insertText("# Local persistence\n\n**Saved content**");
  await page.locator("article strong").waitFor();
  await page.locator(".saved").waitFor();
  await page.reload();
  await page.locator("article strong").waitFor();
  assert.equal(
    await page.locator("article h1").innerText(),
    "Local persistence",
  );
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await button("Preview").click();
    assert(await page.locator("article").isVisible());
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await button("Editor").click();
  }
  console.log("PDF, editing, persistence, mobile preview passed");
} finally {
  await browser.close();
}

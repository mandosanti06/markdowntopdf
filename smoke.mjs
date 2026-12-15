import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { testStorage } from "./storage.test.mjs";
import { testEditor } from "./editor.test.mjs";
import { testPdf } from "./pdf.test.mjs";

const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
});
const errors = [];
browser.on("context", (context) => {
  context.on("weberror", (event) => errors.push(event.error()));
  context.on("console", (msg) => {
    if (msg.type() !== "error") return;
    // Chromium reports this for our intentionally script-free preview iframe.
    if (
      msg.text() ===
      "Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed and the 'allow-scripts' permission is not set."
    )
      return;
    errors.push(new Error(msg.text()));
  });
  context.on("dialog", async (dialog) => {
    if (dialog.page()?.listenerCount("dialog")) return;
    errors.push(new Error("Unexpected dialog: " + dialog.message()));
    await dialog.dismiss();
  });
});

let server;
try {
  if (!process.env.SITE) {
    server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  }
  const site = process.env.SITE || server.resolvedUrls.local[0];
  const page = await browser.newPage({
    viewport: { width: 1487, height: 1058 },
  });
  page.setDefaultTimeout(12000);
  await page.goto(site);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.frameLocator("iframe").locator("article h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (process.env.SCREEN) await page.screenshot({ path: process.env.SCREEN });
  const workspace = page.getByRole("complementary", { name: "Workspace" });
  const codeHeading = workspace.getByRole("button", { name: "Code example" });
  await button("Zoom in").click();
  await button("Zoom in").click();
  await codeHeading.click();
  await workspace
    .locator('button[aria-current="location"]', { hasText: "Code example" })
    .waitFor();
  assert.equal(
    await page.locator(".cm-activeLine").innerText(),
    "## Code example",
  );
  assert(await page.locator(".scroll").evaluate((el) => el.scrollTop > 0));
  await button("120%").click();
  await button("Hide sidebar").click();
  assert(!(await workspace.isVisible()));
  await button("Show sidebar").click();
  await workspace.waitFor();
  const splitter = page.getByRole("separator", { name: "Editor width" });
  const width = () => page.locator(".editor").evaluate((el) => el.clientWidth);
  const original = await width();
  await splitter.press("ArrowRight");
  assert((await width()) > original);
  const grip = await splitter.boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x - 90, grip.y + grip.height / 2, { steps: 5 });
  await page.mouse.up();
  assert((await width()) < original);
  await splitter.dblclick();
  assert.equal(await width(), original);
  await button("Welcome to Markdown").click();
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
  await page.frameLocator("iframe").locator("article strong").waitFor();
  await page.locator(".saved").waitFor();
  await page.reload();
  await page.frameLocator("iframe").locator("article strong").waitFor();
  assert.equal(
    await page.frameLocator("iframe").locator("article h1").innerText(),
    "Local persistence",
  );
  const frame = page.frameLocator("iframe");
  await button("Styles").click();
  await page.getByRole("button", { name: /Journal/ }).click();
  const title = frame.locator("h1");
  assert.equal(
    await title.evaluate((el) => getComputedStyle(el).textAlign),
    "center",
  );
  const css = "h1 { color: rgb(172, 24, 95) } body { background: papayawhip }";
  await page.getByLabel("Custom CSS", { exact: true }).fill(css);
  await page.locator(".saved").waitFor();
  await page.reload();
  await title.waitFor();
  assert.equal(
    await title.evaluate((el) => getComputedStyle(el).color),
    "rgb(172, 24, 95)",
  );
  assert.notEqual(
    await page
      .locator("body")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(255, 239, 213)",
  );
  await page.evaluate(() => {
    const doc = document.querySelector("iframe").contentDocument;
    doc.defaultView.addEventListener(
      "beforeprint",
      () => doc.querySelector("h1").setAttribute("data-printed", "true"),
      { once: true },
    );
  });
  await button("Print / Save PDF").click();
  await frame.locator("[data-printed]").waitFor();
  await button("Dark mode").click();
  await button("Styles").click();
  if (process.env.SCREEN)
    await page.screenshot({ path: process.env.SCREEN + ".styles.png" });
  await button("Done").click();
  await button("Files").click();
  await page.getByRole("button", { name: "Duplicate untitled.md" }).click();
  await button("untitled (2).md").waitFor();
  await button("Find").click();
  await page.locator(".cm-search").waitFor();
  await page.keyboard.press("Escape");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await button("Document outline").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Local persistence" })
      .click();
    await page.locator(".cm-content:focus").waitFor();
    await button("Preview").click();
    await page.frameLocator("iframe").locator("article").waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await button("Editor").click();
    if (process.env.SCREEN)
      await page.screenshot({ path: process.env.SCREEN + width + ".png" });
  }
  await page.setViewportSize({ width: 1440, height: 930 });
  await button("Files").click();
  await button("New file").click();
  await page.locator(".cm-content").click();
  await page.keyboard.insertText(
    "# Notes\n\nInline $x^2$\n\n- [ ] Parent\n  - [x] Nested task\n\n\x60\x60\x60js\nconst a = 1;\n\x60\x60\x60\n",
  );
  for (const name of ["LaTeX equation", "Mermaid diagram"])
    await page.getByLabel("Insert block").selectOption({ label: name });
  await frame.locator(".katex-display").waitFor();
  await frame.locator("img.diagram").waitFor();
  await frame.locator("li li input").uncheck();
  await page.locator(".saved").waitFor();
  await page.reload();
  await frame.locator("img.diagram").waitFor();
  assert.equal(await frame.locator("li li input").isChecked(), false);
  assert.equal(await frame.locator(".katex").count(), 2);
  assert.equal(await frame.locator(".hljs-keyword").innerText(), "const");
  assert(
    await frame.locator("img.diagram").evaluate((el) => el.naturalWidth > 0),
  );
  if (process.env.SCREEN)
    await page.screenshot({ path: process.env.SCREEN + ".math.png" });
  await page.close();
  await testStorage(browser, site);
  await testEditor(browser, site);
  await testPdf(browser, site);
  if (errors.length) throw new AggregateError(errors, "Browser errors");
  console.log(
    "Passed browser flows, multi-tab persistence, editing, accessibility and PDF content checks",
  );
} finally {
  await Promise.all([browser.close(), server?.close()]);
}

import assert from "node:assert/strict";

export async function testStorage(browser, site) {
  const context = await browser.newContext();
  context.setDefaultTimeout(10000);
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  const saved = (page) => page.locator(".saved").waitFor();
  async function open(page, name) {
    await button(page, "Files").click();
    await button(page.getByRole("dialog"), name).click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await saved(page);
  }
  async function checkBackup(page, text) {
    await button(page, "Files").click();
    const link = page.getByRole("link", { name: "Download Markdown" });
    assert.equal(
      decodeURIComponent((await link.getAttribute("href")).split(",")[1]),
      text,
    );
    await button(page, "Close").click();
  }
  async function expectNotice(page, pattern) {
    const dialog = await page.waitForEvent("dialog");
    await dialog.accept();
    assert.match(dialog.message(), pattern);
  }
  async function replace(page, text) {
    await page.locator(".cm-content").focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
    await saved(page);
  }
  async function erase(page, stale = false) {
    await button(page, "Files").click();
    const messages = [];
    const accept = async (dialog) => {
      messages.push(dialog.message());
      await dialog.accept();
    };
    page.on("dialog", accept);
    await Promise.all([
      stale
        ? page.waitForEvent("dialog", {
            predicate: (d) => d.type() === "alert",
          })
        : page.locator("dialog").waitFor({ state: "hidden" }),
      button(page, "Delete untitled.md").click(),
    ]);
    page.off("dialog", accept);
    assert.match(messages[0], /Delete untitled.md/);
    if (stale) assert.match(messages[1], /changed in another tab/);
  }
  try {
    const first = await context.newPage();
    await first.goto(site);
    await open(first, "New file");
    await first.locator(".cm-content").click();
    await first.keyboard.type("original");
    await saved(first);
    await open(first, "welcome.md");

    const second = await context.newPage();
    await second.goto(site);
    await saved(second);
    await open(first, "untitled.md");
    await first.locator(".cm-content").focus();
    await first.keyboard.press("ControlOrMeta+a");
    await first.keyboard.type("new version");
    await saved(first);
    await checkBackup(first, "new version");
    await open(first, "welcome.md");
    await open(second, "untitled.md");
    await checkBackup(second, "new version");
    await first.reload();
    await saved(first);
    await checkBackup(first, "new version");

    // Both editors have the same starting revision. Keep both edits.
    await replace(first, "winner");
    await Promise.all([
      expectNotice(second, /saved as untitled .*recovered/),
      replace(second, "other draft"),
    ]);
    await second.reload();
    await saved(second);
    await checkBackup(second, "other draft");
    await open(second, "untitled.md");
    await checkBackup(second, "winner");

    // A stale delete must not erase a newer revision.
    await replace(first, "newest");
    await erase(second, true);
    await button(second, "Close").click();
    // Refreshing the current editor must not create a new competing edit.
    await open(second, "untitled.md");
    await checkBackup(second, "newest");
    await erase(first);
    await saved(first);
    await Promise.all([
      expectNotice(second, /saved as untitled .*recovered/),
      replace(second, "after deletion"),
    ]);
    await second.reload();
    await saved(second);
    await checkBackup(second, "after deletion");
    await button(second, "Files").click();
    assert.equal(
      await button(second.getByRole("dialog"), "untitled.md").count(),
      0,
    );
  } finally {
    await context.close();
  }
}

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function testEditor(browser, site) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const preview = page.frameLocator("iframe");
  async function create(text) {
    await button("Files").click();
    await button("New file").click();
    await page.locator(".cm-content").click();
    await page.keyboard.insertText(text);
    await page.locator(".saved").waitFor();
  }
  try {
    await page.goto(site);
    await create(
      "-\n  [ ] task - [ ] literal\n\n1.\n   [x] ordered\n\n- Parent\n  - [ ] child\n\n> -\n>   [ ] quoted",
    );
    const tasks = preview.getByRole("checkbox");
    for (const i of [0, 1, 2, 3]) await tasks.nth(i).click();
    await page.locator(".saved").waitFor();
    await button("Files").click();
    const [backup] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download Markdown" }).click(),
    ]);
    assert.equal(
      await readFile(await backup.path(), "utf8"),
      "-\n  [x] task - [ ] literal\n\n1.\n   [ ] ordered\n\n- Parent\n  - [x] child\n\n> -\n>   [x] quoted",
    );
    await page.reload();
    await tasks.first().waitFor();
    assert.deepEqual(
      await tasks.evaluateAll((boxes) => boxes.map((box) => box.checked)),
      [true, false, true, true],
    );
    await tasks.first().uncheck();
    await button("Undo").click();
    assert(await tasks.first().isChecked());

    for (const name of ["Files", "PDF settings", "Keyboard shortcuts"]) {
      await button(name).click();
      const dialog = page.getByRole("dialog", { name, exact: true });
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert(
        await button(name).evaluate((el) => el === document.activeElement),
      );
    }
    await page.setViewportSize({ width: 390, height: 820 });
    const nav = page.getByRole("navigation");
    for (const name of ["Editor", "Preview", "Editor"]) {
      await button(name).press("Enter");
      await nav.getByRole("button", { name, pressed: true }).waitFor();
      assert.equal(await nav.getByRole("button", { pressed: true }).count(), 1);
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await create("one $x$ two");
    const footer = page.locator("footer");
    assert.match(await footer.innerText(), /^3 words/);
    await create("word ".repeat(218) + "$x + y$\n\n$$\nx^2 + 2\n$$");
    assert.match(await footer.innerText(), /^220 words.*1 min read/s);
    await page.keyboard.insertText("\n\n```math\na = b\n```");
    await preview.locator(".katex").nth(2).waitFor();
    assert.match(await footer.innerText(), /^221 words.*2 min read/s);
  } finally {
    await page.close();
  }

  // Set the browser quota before first load so IndexedDB cannot seed a file.
  const constrained = await browser.newPage();
  try {
    const session = await constrained.context().newCDPSession(constrained);
    await session.send("Storage.overrideQuotaForOrigin", {
      origin: new URL(site).origin,
      quotaSize: 1,
    });
    await constrained.goto(site);
    for (const width of [1280, 390]) {
      await constrained.setViewportSize({ width, height: 820 });
      await constrained
        .getByRole("alert")
        .filter({ hasText: "Save failed" })
        .waitFor({ timeout: 10000 });
    }
  } finally {
    await constrained.close();
  }
}

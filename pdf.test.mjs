import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

function inspect(path) {
  const script = `
import json, sys, pymupdf
with pymupdf.open(sys.argv[1]) as doc:
    print(json.dumps([{
        "text": page.get_text(),
        "width": page.rect.width,
        "height": page.rect.height,
        "links": [link.get("uri") for link in page.get_links()],
        "images": [info["bbox"] for info in page.get_image_info()],
        "colors": {span["text"]: span["color"]
                   for block in page.get_text("dict")["blocks"]
                   for line in block.get("lines", [])
                   for span in line["spans"]},
    } for page in doc]))
`;
  return JSON.parse(execFileSync("python3", ["-c", script, path]));
}

export async function testPdf(browser, site) {
  const page = await browser.newPage();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const preview = page.frameLocator("iframe").locator("article");
  async function load(name, markdown) {
    await page.locator('input[accept^=".md"]').setInputFiles({
      name,
      mimeType: "text/markdown",
      buffer: Buffer.from(markdown),
    });
    await button(name).waitFor();
  }
  async function download() {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button("Download PDF").click(),
    ]);
    return inspect(await file.path());
  }
  try {
    await page.goto(site);
    await preview.locator("h1").waitFor();
    const [png, jpeg] = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 60;
      canvas.getContext("2d").fillRect(0, 0, 600, 60);
      return ["image/png", "image/jpeg"].map((type) => canvas.toDataURL(type));
    });
    await load(
      "pictures.md",
      [
        `# First ![Heading](${png}) Last`,
        "",
        "| Name | Image |",
        "| --- | --- |",
        `| Item | Before ![Cell](${jpeg}) After |`,
      ].join("\n"),
    );
    await preview.locator("img").nth(1).waitFor();
    const [pictures] = await download();
    assert.equal(pictures.images.length, 2);
    const [heading, cell] = pictures.images;
    assert(heading[3] < cell[1]);
    assert(cell[0] > pictures.width / 2 && cell[2] < pictures.width);
    assert.match(pictures.text, /First.*Last.*Before.*After/s);

    await load(
      "table.md",
      [
        "| Value | Result |",
        "| --- | --- |",
        `| ${"Z".repeat(140)} | [ENDVALUE](https://example.org/) |`,
      ].join("\n"),
    );
    for (const [paper, width, height] of [
      ["A4", 595, 842],
      ["Letter", 612, 792],
    ]) {
      if (paper === "Letter") {
        await button("PDF settings").click();
        await page.getByLabel("Paper size").selectOption(paper);
        await page.getByLabel("Margins (mm)").selectOption("25");
        await button("Done").click();
      }
      const [table] = await download();
      assert.equal(Math.round(table.width), width);
      assert.equal(Math.round(table.height), height);
      assert.equal(table.text.match(/Z/g)?.length, 140);
      assert.match(table.text, /ENDVALUE/);
      assert(table.links.includes("https://example.org/"));
    }

    await load(
      "literal.md",
      [
        "```",
        "✅",
        "Yes",
        "✅ Yesterday",
        "```",
        "",
        "`✅ Yes`",
        "",
        "✅ Yes",
      ].join("\n"),
    );
    const [literal] = await download();
    assert.equal(literal.text.trim(), "✅\nYes\n✅ Yesterday\n✅ Yes\n✅ Yes");

    await load("title.md", "# [Link](https://example.org/) and `Code`");
    for (const theme of [
      "Indigo",
      "Editorial",
      "Modern",
      "Minimal",
      "Journal",
      "Slate",
    ]) {
      await button("Styles").click();
      await page.getByRole("button", { name: new RegExp(theme) }).click();
      await button("Done").click();
      const [title] = await download();
      for (const tag of ["a", "code"]) {
        const [label, foreground, background] = await preview
          .locator("h1 " + tag)
          .evaluate((el) => {
            let parent = el;
            while (
              getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)"
            )
              parent = parent.parentElement;
            const rgb = (color) => color.match(/\d+/g).map(Number);
            return [
              el.textContent,
              rgb(getComputedStyle(el).color),
              rgb(getComputedStyle(parent).backgroundColor),
            ];
          });
        assert.equal(
          Object.entries(title.colors).find(([text]) =>
            text.includes(label),
          )?.[1],
          foreground.reduce((n, c) => n * 256 + c, 0),
          theme,
        );
        const [light, dark] = [foreground, background]
          .map(luminance)
          .sort((a, b) => b - a);
        assert((light + 0.05) / (dark + 0.05) >= 4.5, theme + " " + label);
      }
    }
  } finally {
    await page.close();
  }
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

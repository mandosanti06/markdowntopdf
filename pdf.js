import symbols from "@fontsource/noto-emoji/files/noto-emoji-2-400-normal.woff?url";
import { themes, headingScale } from "./themes";
import pdfMake from "pdfmake/build/pdfmake";
import { fontFiles } from "./fonts";
function family(...urls) {
  const [normal, bold, italics, bolditalics] = urls.map(
    (url) => new URL(url, location.href).href,
  );
  return { normal, bold, italics, bolditalics };
}

pdfMake.setUrlAccessPolicy((url) => new URL(url).origin === location.origin);
pdfMake.setUrlResourceCaching(true);
pdfMake.setFonts(
  Object.fromEntries(
    Object.entries({ ...fontFiles, Symbols: Array(4).fill(symbols) }).map(
      ([name, urls]) => [name, family(...urls)],
    ),
  ),
);
export async function downloadPdf(
  html,
  filename,
  { font, size, margin, paper, theme },
) {
  const style = themes[theme] ?? themes.Editorial;
  const scale = headingScale(style, font);
  const grid = {
    hLineColor: () => style.border,
    vLineColor: () => style.border,
    hLineWidth: () => 0.7,
    vLineWidth: () => (style.horizontalOnly ? 0 : 0.7),
    paddingLeft: () => 10,
    paddingRight: () => 10,
    paddingTop: () => 5,
    paddingBottom: () => 5,
  };

  function panel(stack, quote = false) {
    return {
      table: {
        widths: ["*"],
        body: [
          [
            {
              stack,
              fillColor: quote ? style.quote : style.code,
              italics: quote && style.italicQuote,
            },
          ],
        ],
      },
      layout: {
        ...grid,
        hLineWidth: () => 0,
        vLineWidth: (i) => (quote && i === 0 ? 4 : 0),
        vLineColor: () => style.stripe,
        paddingTop: () => 9,
        paddingBottom: () => 9,
      },
      margin: [0, 6, 0, 10],
    };
  }

  const inset = (margin * 72) / 25.4;
  const width = (paper === "Letter" ? 612 : 595.28) - 2 * inset;
  const rule = (color) => ({
    canvas: [
      { type: "line", x1: 0, x2: width, y1: 0, y2: 0, lineColor: color },
    ],
    margin: [0, 0, 0, 10],
  });

  // Keep the markup inert so external Markdown images never make network requests.
  const template = document.createElement("template");
  template.innerHTML = html;

  function inline(node, attrs = {}) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = attrs.preserveLeadingSpaces
        ? node.textContent
        : node.textContent.replace(/\n/g, " ");
      if (!text.includes("✅")) return [{ ...attrs, text }];
      return text
        .split(/(✅+)/)
        .filter(Boolean)
        .map((part) =>
          part.startsWith("✅")
            ? { ...attrs, text: part, font: "Symbols" }
            : { ...attrs, text: part },
        );
    }
    const run = { ...attrs };
    switch (node.tagName) {
      case "SPAN":
        if (node.classList.contains("hljs-keyword"))
          Object.assign(run, { color: style.accent, bold: true });
        if (node.classList.contains("hljs-string")) run.color = "#a5312a";
        if (node.classList.contains("hljs-comment")) run.color = "#64748b";
        break;
      case "STRONG":
        run.bold = true;
        break;
      case "EM":
        run.italics = true;
        break;
      case "S":
        run.decoration = "lineThrough";
        break;
      case "BR":
        return [{ text: "\n" }];
      case "INPUT":
        if (node.type !== "checkbox") return [];
        return [
          {
            ...run,
            text: node.checked ? "[x]" : "[ ]",
            font: "Mono",
            color: node.checked ? style.accent : "#63706c",
            noWrap: true,
          },
        ];
      case "CODE":
        if (!run.preserveLeadingSpaces)
          Object.assign(run, {
            font: "Mono",
            background: style.code,
            ...(style.banner && node.closest("h1") && { color: style.accent }),
            fontSize: size * 0.88,
            wordBreak: "break-all",
          });
        break;
      case "A": {
        const href = node.getAttribute("href");
        if (/^(https?:|mailto:)/i.test(href))
          Object.assign(run, {
            color:
              style.banner && node.closest("h1") ? style.title : style.accent,
            decoration: "underline",
            link: href,
          });
        break;
      }
      case "IMG": {
        const src = node.getAttribute("src");
        if (/^data:image\/(png|jpeg);base64,/i.test(src))
          return [{ image: src, fit: [width, 480] }];
        return [{ text: node.alt || "[image]", italics: true }];
      }
    }
    return Array.from(node.childNodes).flatMap((child) => inline(child, run));
  }

  // pdfmake renders images as blocks, never as entries in a text array.
  function richContent(el, maxWidth) {
    const runs = inline(el);
    if (!runs.some((run) => run.image)) return { text: runs };
    const stack = [];
    for (const run of runs) {
      if (run.image) {
        stack.push({ image: run.image, maxWidth, maxHeight: 480 });
      } else {
        if (!stack.at(-1)?.text) stack.push({ text: [] });
        stack.at(-1).text.push(run);
      }
    }
    return { stack };
  }

  function blocks(parent, depth = 0) {
    const result = [];
    let runs = [];
    function flush() {
      if (runs.length)
        result.push({
          text: runs,
          margin: [0, 0, 0, parent.tagName === "LI" ? 3 : 8],
        });
      runs = [];
    }
    for (const el of parent.childNodes) {
      if (
        el.nodeType === Node.TEXT_NODE &&
        !el.textContent.trim() &&
        !runs.length
      )
        continue;
      const tag = el.tagName;
      if (
        ["P", "UL", "OL", "BLOCKQUOTE", "PRE", "TABLE", "HR"].includes(tag) ||
        /^H[1-6]$/.test(tag)
      )
        flush();
      if (/^H[1-6]$/.test(tag)) {
        const level = Number(tag[1]);
        const title = level === 1;
        const heading = {
          ...richContent(el, title && style.banner ? width - 24 : width),
          fontSize: size * scale[level - 1],
          lineHeight: 0.98,
          bold: true,
          color: title ? style.title : style.accent,
          ...(title &&
            style.centered && { alignment: "center", italics: true }),
        };
        const margin = [0, result.length ? 8 : 0, 0, 6];
        if (title && style.banner) {
          result.push({
            table: {
              widths: ["*"],
              body: [
                [
                  {
                    ...heading,
                    fillColor: style.banner,
                    margin: [12, 9, 12, 9],
                  },
                ],
              ],
            },
            layout: "noBorders",
            margin,
          });
        } else result.push({ ...heading, margin });
        if (title && style.rule && parent === template.content)
          result.push(rule(style.rule));
      } else if (tag === "UL" || tag === "OL") {
        const items = Array.from(el.children, (li) => {
          const item = { stack: blocks(li, depth + 1) };
          // A loose task item wraps its checkbox in a paragraph. Descendant
          // checkboxes must not remove an ancestor's own bullet.
          if (
            tag === "UL" &&
            li.querySelector(
              ':scope > input[type="checkbox"], :scope > p:first-child > input[type="checkbox"]',
            )
          )
            item.listType = "none";
          return item;
        });
        result.push({
          ...(tag === "OL"
            ? { ol: items, start: el.start }
            : { ul: items, type: ["disc", "circle", "square"][depth % 3] }),
          margin: [0, 0, 0, depth ? 0 : 7],
        });
      } else if (tag === "BLOCKQUOTE") {
        result.push(panel(blocks(el, depth), true));
      } else if (tag === "PRE") {
        // Long unbroken tokens otherwise inflate the table cell's minimum
        // width and run past the edge of the PDF, especially inside lists.
        const code = inline(el, {
          preserveLeadingSpaces: true,
          wordBreak: "break-all",
        });
        if (code.length) code.at(-1).text = code.at(-1).text.replace(/\n$/, "");
        result.push(
          panel([
            { text: code, font: "Mono", fontSize: size * 0.88, italics: false },
          ]),
        );
      } else if (tag === "TABLE") {
        const columns = el.rows[0].cells.length;
        const cellWidth =
          (width - grid.vLineWidth() * (columns + 1)) / columns -
          grid.paddingLeft() -
          grid.paddingRight();
        const body = Array.from(el.rows, (row) =>
          Array.from(row.cells, (cell) => ({
            ...richContent(cell, Math.max(1, cellWidth)),
            wordBreak: "break-all",
            bold: cell.tagName === "TH",
            fillColor: cell.tagName === "TH" ? style.table : undefined,
            alignment: cell.style.textAlign || "left",
          })),
        );
        result.push({
          table: {
            headerRows: 1,
            widths: Array(columns).fill("*"),
            body,
          },
          layout: grid,
          margin: [0, 0, 0, 10],
        });
      } else if (tag === "HR") {
        result.push(rule(style.border));
      } else {
        for (const run of inline(el)) {
          if (run.image) {
            flush();
            result.push(run);
          } else runs.push(run);
        }
        if (tag === "P") flush();
      }
    }
    flush();
    if (parent.tagName === "BLOCKQUOTE" && result.at(-1)?.margin)
      result.at(-1).margin[3] = 0;
    return result;
  }

  const doc = {
    pageSize: paper.toUpperCase(),
    pageMargins: inset,
    info: { title: filename },
    defaultStyle: { font, fontSize: size, lineHeight: 1.16, color: "#191d20" },
    content: blocks(template.content),
  };
  await pdfMake
    .createPdf(doc)
    .download(filename.replace(/\.(md|markdown|txt|pdf)$/i, "") + ".pdf");
}

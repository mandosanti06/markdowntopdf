import pdfMake from "pdfmake/build/pdfmake";
import inter from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import interBold from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import interItalic from "@fontsource/inter/files/inter-latin-400-italic.woff?url";
import interBoldItalic from "@fontsource/inter/files/inter-latin-700-italic.woff?url";
import serif from "@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff?url";
import serifBold from "@fontsource/source-serif-4/files/source-serif-4-latin-700-normal.woff?url";
import serifItalic from "@fontsource/source-serif-4/files/source-serif-4-latin-400-italic.woff?url";
import serifBoldItalic from "@fontsource/source-serif-4/files/source-serif-4-latin-700-italic.woff?url";
import mono from "@fontsource/roboto-mono/files/roboto-mono-latin-400-normal.woff?url";
import monoBold from "@fontsource/roboto-mono/files/roboto-mono-latin-700-normal.woff?url";
import monoItalic from "@fontsource/roboto-mono/files/roboto-mono-latin-400-italic.woff?url";
import monoBoldItalic from "@fontsource/roboto-mono/files/roboto-mono-latin-700-italic.woff?url";

function family(...urls) {
  const [normal, bold, italics, bolditalics] = urls.map(
    (url) => new URL(url, location.href).href,
  );
  return { normal, bold, italics, bolditalics };
}

pdfMake.setUrlAccessPolicy((url) => new URL(url).origin === location.origin);
pdfMake.setUrlResourceCaching(true);
pdfMake.setFonts({
  Inter: family(inter, interBold, interItalic, interBoldItalic),
  Serif: family(serif, serifBold, serifItalic, serifBoldItalic),
  Mono: family(mono, monoBold, monoItalic, monoBoldItalic),
});

const blue = "#075cff";
const grid = {
  hLineColor: () => "#bcc6d6",
  vLineColor: () => "#bcc6d6",
  hLineWidth: () => 0.7,
  vLineWidth: () => 0.7,
  paddingLeft: () => 10,
  paddingRight: () => 10,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

function panel(stack, quote = false) {
  return {
    table: {
      widths: ["*"],
      body: [[{ stack, fillColor: quote ? "#e8f2ff" : "#eff3f8" }]],
    },
    layout: {
      ...grid,
      hLineWidth: () => 0,
      vLineWidth: (i) => (quote && i === 0 ? 4 : 0),
      vLineColor: () => blue,
      paddingTop: () => 9,
      paddingBottom: () => 9,
    },
    margin: [0, 6, 0, 10],
  };
}

export async function downloadPdf(
  html,
  filename,
  { font, size, margin, paper },
) {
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
      if (text.includes("✅"))
        return [
          {
            ...attrs,
            color: "#087544",
            text: text.replace(/✅\s*Yes/g, "Yes").replaceAll("✅", "[x]"),
          },
        ];
      return [{ ...attrs, text }];
    }
    const style = { ...attrs };
    switch (node.tagName) {
      case "SPAN":
        if (node.classList.contains("hljs-keyword")) style.color = blue;
        if (node.classList.contains("hljs-string")) style.color = "#c32c24";
        if (node.classList.contains("hljs-comment")) style.color = "#64748b";
        break;
      case "STRONG":
        style.bold = true;
        break;
      case "EM":
        style.italics = true;
        break;
      case "S":
        style.decoration = "lineThrough";
        break;
      case "BR":
        return [{ text: "\n" }];
      case "CODE":
        if (!style.preserveLeadingSpaces)
          Object.assign(style, { font: "Mono", background: "#eff3f8" });
        break;
      case "A": {
        const href = node.getAttribute("href");
        if (/^(https?:|mailto:)/i.test(href))
          Object.assign(style, {
            color: blue,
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
    return Array.from(node.childNodes).flatMap((child) => inline(child, style));
  }

  function blocks(parent) {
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
        result.push({
          text: inline(el),
          fontSize: size * [0, 2.1, 1.65, 1.35, 1.2, 1.1, 1][level],
          bold: true,
          color: level === 1 ? "#111111" : blue,
          margin: [0, result.length ? 8 : 0, 0, 6],
        });
        if (level === 1 && parent === template.content) result.push(rule(blue));
      } else if (tag === "UL" || tag === "OL") {
        const items = Array.from(el.children, (li) => ({ stack: blocks(li) }));
        result.push({
          [tag.toLowerCase()]: items,
          start: el.start || 1,
          margin: [0, 0, 0, 7],
        });
      } else if (tag === "BLOCKQUOTE") {
        result.push(panel(blocks(el), true));
      } else if (tag === "PRE") {
        const code = inline(el, { preserveLeadingSpaces: true });
        if (code.length) code.at(-1).text = code.at(-1).text.replace(/\n$/, "");
        result.push(
          panel([{ text: code, font: "Mono", fontSize: size * 0.92 }]),
        );
      } else if (tag === "TABLE") {
        const body = Array.from(el.rows, (row) =>
          Array.from(row.cells, (cell) => ({
            text: inline(cell),
            bold: cell.tagName === "TH",
            fillColor: cell.tagName === "TH" ? "#e9eef6" : undefined,
            alignment: cell.style.textAlign || "left",
          })),
        );
        result.push({
          table: {
            headerRows: 1,
            widths: Array(body[0].length).fill("*"),
            body,
          },
          layout: grid,
          margin: [0, 0, 0, 10],
        });
      } else if (tag === "HR") {
        result.push(rule("#bcc6d6"));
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
    return result;
  }

  const doc = {
    pageSize: paper.toUpperCase(),
    pageMargins: inset,
    info: { title: filename },
    defaultStyle: { font, fontSize: size, lineHeight: 1.16, color: "#14171d" },
    content: blocks(template.content),
  };
  await pdfMake
    .createPdf(doc)
    .download(filename.replace(/\.(md|markdown|txt|pdf)$/i, "") + ".pdf");
}

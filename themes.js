import { fontNames } from "./fonts";
// The browser stylesheet and the direct PDF renderer share one palette and type scale.
export const themes = {
  Editorial: {
    font: "Serif",
    accent: "#103c2b",
    title: "#0c3024",
    titleSize: 2.68,
    rule: "#397858",
    quote: "#ebfaf2",
    stripe: "#48be86",
    table: "#e6f0ea",
    border: "#cbd8d1",
    code: "#f4f6f5",
    italicQuote: true,
  },
  Modern: {
    font: "Inter",
    accent: "#0959f1",
    title: "#111827",
    titleSize: 2.1,
    rule: "#0959f1",
    quote: "#e8f2ff",
    stripe: "#0959f1",
    table: "#e9eef6",
    border: "#bcc6d6",
    code: "#eff3f8",
  },
  Minimal: {
    font: "Inter",
    accent: "#181818",
    title: "#101010",
    titleSize: 1.95,
    quote: "#ffffff",
    stripe: "#a3a3a3",
    table: "#ffffff",
    border: "#d6d6d6",
    code: "#f7f7f7",
    horizontalOnly: true,
  },
  Journal: {
    font: "Serif",
    accent: "#8b3447",
    title: "#702036",
    titleSize: 2.28,
    quote: "#fdf3ed",
    stripe: "#b65d52",
    table: "#f6e9df",
    border: "#e2ccc2",
    code: "#faf6f1",
    italicQuote: true,
    centered: true,
  },
  Slate: {
    font: "Mono",
    accent: "#284760",
    title: "#20384c",
    titleSize: 1.78,
    rule: "#89a6b8",
    quote: "#eef4f8",
    stripe: "#477694",
    table: "#dce8ef",
    border: "#b6c9d5",
    code: "#f0f4f7",
  },
  Indigo: {
    font: "Inter",
    accent: "#533bb4",
    title: "#ffffff",
    titleSize: 1.94,
    banner: "#4a339a",
    quote: "#f1eeff",
    stripe: "#8065d7",
    table: "#e8e3fe",
    border: "#cdc6ea",
    code: "#f5f4fc",
  },
};

const typefaces = {
  ...Object.fromEntries(
    Object.entries(fontNames).map(([key, name]) => [key, JSON.stringify(name)]),
  ),
  Inter: "Inter, sans-serif",
  Serif: '"Source Serif 4", Georgia, serif',
  Mono: '"Roboto Mono", monospace',
};

export function headingScale(style, font) {
  const mono = font === "Mono" || font === "IBM Plex Mono";
  return [
    mono ? 1.78 : Math.min(style.titleSize, font === "Inter" ? 2.1 : 2.68),
    mono ? 1.38 : font === "Serif" ? 1.73 : 1.55,
    1.3,
    1.16,
    1.08,
    1,
  ];
}

export function documentCSS({ theme, font, size, margin, paper }) {
  const style = themes[theme] ?? themes.Editorial;
  const scale = headingScale(style, font);
  // Keep inherited styles on body so custom article and element rules work naturally.
  return `
    @layer document-theme {
    * { box-sizing: border-box; }
    body {
      margin: 0; font: ${size}pt/1.45 ${typefaces[font]};
      color: #191d20; background: #fff; overflow-wrap: anywhere;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    article { padding: ${margin}mm; display: flow-root; }
    :where(article, blockquote) > :first-child { margin-top: 0; }
    :where(article, blockquote) > :last-child { margin-bottom: 0; }
    h1,h2,h3,h4,h5,h6 {
      color: ${style.accent}; font-weight: 700; line-height: 1.14;
      letter-spacing: -.025em; margin: .79em 0 .34em; break-after: avoid;
    }
    ${scale.map((ratio, i) => `h${i + 1} { font-size: ${ratio}em; }`).join("\n")}
    h1 {
      color: ${style.title};
      ${style.rule ? `border-bottom: 1pt solid ${style.rule}; padding-bottom: .2em;` : ""}
      ${style.centered ? "text-align: center; font-style: italic;" : ""}
      ${style.banner ? `background: ${style.banner}; padding: .43em .5em;` : ""}
    }
    p,ul,ol { margin: .65em 0; orphans: 2; widows: 2; }
    ul,ol { padding-left: 1.75em; }
    li { padding-left: .2em; }
    li + li { margin-top: .14em; }
    li ul,li ol { margin: .2em 0; }
    a { color: ${style.accent}; text-underline-offset: .13em; }
    ${style.banner ? `h1 a { color: ${style.title}; } h1 code { color: ${style.accent}; }` : ""}
    img { max-width: 100%; height: auto; max-height: 480pt; object-fit: contain; }
    blockquote {
      border-left: 4pt solid ${style.stripe}; background: ${style.quote};
      font-style: ${style.italicQuote ? "italic" : "normal"};
      border-radius: 3pt; margin: 1em 0; padding: .56em .9em;
    }
    hr { border: 0; border-top: 1pt solid ${style.border}; margin: 1.1em 0; }
    table { border-collapse: collapse; width: 100%; margin: .7em 0; }
    th,td {
      text-align: left; padding: .26em .8em;
      border: .7pt solid ${style.border};
      ${style.horizontalOnly ? "border-inline: none;" : ""}
    }
    th { background: ${style.table}; }
    .task-list-item {list-style:none}
    .task-list-checkbox {font:inherit;vertical-align:middle;margin-left:-1.35em; width:.9em; height:.9em; cursor:pointer; accent-color:${style.accent}}
    .diagram {display:block;margin:1em auto;max-width:100%;break-inside:avoid}
    .katex-display {overflow-x:auto;overflow-y:hidden;padding:.15em 0}
    tr,img { break-inside: avoid; }
    code,pre { font-family: ${typefaces.Mono}; background: ${style.code}; border-radius: 3pt; }
    code { font-size: .88em; padding: .08em .2em; }
    pre { padding: .8em 1em; white-space: pre-wrap; line-height: 1.35; }
    pre code { padding: 0; background: transparent; }
    .hljs-keyword { color: ${style.accent}; font-weight: 700; }
    .hljs-string { color: #a5312a; }
    .hljs-comment { color: #64748b; }
    }
    @page { size: ${paper}; margin: ${margin}mm; }
    @media print { article { padding: 0; } }
  `;
}

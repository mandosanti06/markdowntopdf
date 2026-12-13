import MarkdownIt from "markdown-it";
import hljs from "highlight.js/lib/common";
import math from "@vscode/markdown-it-katex";

const md = new MarkdownIt({
  highlight(code, lang) {
    return lang && hljs.getLanguage(lang)
      ? hljs.highlight(code, { language: lang }).value
      : "";
  },
});
const renderImage = md.renderer.rules.image;
md.renderer.rules.image = (tokens, i, ...rest) => {
  const t = tokens[i];
  if (/^data:image\/(png|jpeg);base64,/i.test(t.attrGet("src")))
    return renderImage(tokens, i, ...rest);
  return md.utils.escapeHtml(t.content || "[External image blocked]");
};

md.use(math.default ?? math, {
  trust: false,
  throwOnError: false,
  maxSize: 20,
  enableFencedBlocks: true,
});

const renderFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, i, ...rest) => {
  const token = tokens[i];
  if (/^mermaid(?:\s|$)/i.test(token.info.trim()))
    return `<pre class="mermaid">${md.utils.escapeHtml(token.content)}</pre>\n`;
  return renderFence(tokens, i, ...rest);
};

// Use the parser's source map so nested and loose lists keep their original
// line numbers. Strip the marker before it can be mistaken for a link.
md.core.ruler.before("inline", "tasks", (state) => {
  state.tokens = state.tokens.flatMap((token, index, tokens) => {
    if (
      token.type !== "inline" ||
      tokens[index - 1]?.type !== "paragraph_open" ||
      tokens[index - 2]?.type !== "list_item_open"
    )
      return token;
    const marker = token.content.match(/^\[([ xX])\](?=\s|$)/);
    if (!marker) return token;
    const task = new state.Token("task_checkbox", "input", 0);
    task.meta = { line: token.map[0], checked: marker[1] !== " " };
    tokens[index - 2].attrJoin("class", "task-list-item");
    token.content = token.content.slice(marker[0].length).trimStart();
    return [task, token];
  });
});

md.renderer.rules.task_checkbox = (tokens, i) => {
  const { line, checked } = tokens[i].meta;
  return `<input class="task-list-checkbox" type="checkbox" data-line="${line}" aria-label="Toggle task on line ${line + 1}"${checked ? " checked" : ""}> `;
};

export function renderMarkdown(text) {
  return md.render(text);
}

export function toggleTask(text, line) {
  const index = Number(line);
  if (!Number.isSafeInteger(index) || index < 0) return text;
  // Keep original line endings intact, including imported Windows documents.
  const parts = text.split(/(\r\n?|\n)/);
  if (index * 2 >= parts.length) return text;
  parts[index * 2] = parts[index * 2].replace(
    /((?:[-+*]|\d+[.)])[ \t]+\[)([ xX])(?=\](?:\s|$))/,
    (_, prefix, mark) => prefix + (mark === " " ? "x" : " "),
  );
  return parts.join("");
}

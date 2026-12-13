import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import { EditorState, StateField } from "@codemirror/state";
import {
  EditorView,
  Decoration,
  WidgetType,
  drawSelection,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  isolateHistory,
  undo,
  redo,
} from "@codemirror/commands";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { javascriptLanguage } from "@codemirror/lang-javascript";
import { tags } from "@lezer/highlight";

const theme = EditorView.theme({
  "&": {
    "--md-ink": "#293531",
    "--md-subtle": "#8b9692",
    "--md-accent": "#10725b",
    "--md-tint": "#e9f6f0",
    "--md-bg": "#fff",
    "--md-string": "#ac513a",
    height: "100%",
    color: "var(--md-ink)",
    background: "var(--md-bg)",
  },
  ".dark &": {
    "--md-ink": "#e0eae6",
    "--md-subtle": "#8fa49d",
    "--md-accent": "#80ddbd",
    "--md-tint": "#224238",
    "--md-bg": "#172320",
    "--md-string": "#f2b590",
    colorScheme: "dark",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: "15px",
    lineHeight: "1.72",
    overflow: "auto",
  },
  ".cm-content": { padding: "19px 0 50px", caretColor: "var(--md-accent)" },
  ".cm-cursor": { borderLeftColor: "var(--md-accent)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
    background: "#32aa8b44",
  },
  ".cm-line": { padding: "0 16px" },
  ".cm-gutters": {
    background: "var(--md-bg)",
    border: "none",
    color: "var(--md-subtle)",
    fontSize: "13px",
    lineHeight: "25.8px",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "42px",
    padding: "0 4px 0 8px",
  },
  ".cm-image-data": {
    background: "var(--md-tint)",
    color: "var(--md-accent)",
    borderRadius: "4px",
    padding: "1px 5px",
  },
  ".cm-panels.cm-panels-top": {
    background: "var(--md-bg)",
    color: "var(--md-ink)",
    borderBottom: "1px solid #91aa9f55",
  },
  ".cm-panel.cm-search": {
    padding: "9px 32px 9px 14px",
    font: "13px Inter,sans-serif",
  },
  ".cm-panel.cm-search label": {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    margin: "3px 6px",
    padding: "0",
    fontSize: "12px",
  },
  ".cm-panel.cm-search input[type=checkbox]": {
    width: "14px",
    minWidth: "0",
    margin: "0",
    padding: "0",
    accentColor: "#10725b",
  },
  ".cm-panel.cm-search .cm-textfield": {
    background: "var(--md-bg)",
    color: "var(--md-ink)",
    padding: "6px 9px",
    margin: "3px",
    width: "min(165px, 46vw)",
    border: "1px solid #91aa9f88",
    borderRadius: "6px",
    font: "inherit",
  },
  ".cm-panel.cm-search .cm-button": {
    background: "var(--md-tint)",
    color: "var(--md-accent)",
    border: "none",
    borderRadius: "5px",
    font: "inherit",
    display: "inline-block",
    padding: "6px 8px",
    margin: "2px",
    textTransform: "capitalize",
  },
  ".cm-panel.cm-search button[name=close]": {
    top: "8px",
    right: "8px",
    color: "inherit",
    fontSize: "20px",
    padding: "4px",
  },
  ".cm-searchMatch": { background: "#f4ba364d" },
  ".cm-searchMatch.cm-searchMatch-selected": { background: "#e0a6168c" },
  "@media (max-width: 640px)": {
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "34px", padding: "0 6px" },
    ".cm-line": { padding: "0 10px" },
  },
});

const colors = HighlightStyle.define([
  { tag: tags.quote, color: "var(--md-accent)" },
  {
    tag: tags.heading,
    color: "var(--md-accent)",
    fontWeight: "bold",
    fontSize: "1.1em",
  },
  { tag: tags.strong, fontWeight: "bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: [tags.link, tags.keyword], color: "var(--md-accent)" },
  { tag: tags.string, color: "var(--md-string)" },
  { tag: tags.comment, color: "var(--md-subtle)" },
]);

// Keep embedded image bytes in the Markdown while editing them as a single token.
class ImageLabel extends WidgetType {
  toDOM() {
    const label = document.createElement("span");
    label.className = "cm-image-data";
    label.textContent = "embedded image";
    return label;
  }
}

function imageRanges(state) {
  const ranges = [];
  const pattern = /data:image\/[\w.+-]+;base64,[a-zA-Z0-9+/=]+/g;
  for (const match of state.doc.toString().matchAll(pattern)) {
    ranges.push(
      Decoration.replace({ widget: new ImageLabel() }).range(
        match.index,
        match.index + match[0].length,
      ),
    );
  }
  return Decoration.set(ranges);
}

const embeddedImages = StateField.define({
  create: imageRanges,
  update: (ranges, tr) => (tr.docChanged ? imageRanges(tr.state) : ranges),
  provide: (field) => [
    EditorView.decorations.from(field),
    EditorView.atomicRanges.of((view) => view.state.field(field)),
  ],
});

const markers = { bold: "**", italic: "*", strike: "~~", code: "`" };
const heading = /^ {0,3}(#{1,6})(?:[ \t]+|$)/;
const prefixes = { paragraph: "", h1: "# ", h2: "## ", h3: "### " };

function currentBlock(state) {
  const line = state.doc.lineAt(state.selection.main.from);
  const level = line.text.match(heading)?.[1].length;
  return level && level <= 3 ? "h" + level : "paragraph";
}

function format(view, action, dataURL) {
  if (action === "find") return openSearchPanel(view);
  if (action === "undo" || action === "redo") {
    (action === "undo" ? undo : redo)(view);
    view.focus();
    return;
  }
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
  if (action === "insert") {
    const before = doc.sliceString(Math.max(0, from - 2), from);
    const gap =
      !from || before.endsWith("\n\n")
        ? ""
        : before.endsWith("\n")
          ? "\n"
          : "\n\n";
    const insert = gap + dataURL + "\n\n";
    view.dispatch({
      annotations: isolateHistory.of("full"),
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true,
    });
    view.focus();
    return;
  }
  if (action === "quote" || Object.hasOwn(prefixes, action)) {
    const lines = [];
    const last = doc.lineAt(to > from ? to - 1 : to).number;
    for (let n = doc.lineAt(from).number; n <= last; n++)
      lines.push(doc.line(n));
    const quote = /^ {0,3}>[ \t]?/;
    const unquote =
      action === "quote" && lines.every((line) => quote.test(line.text));
    const changes = lines.map((line) => {
      const previous =
        line.text.match(action === "quote" ? quote : heading)?.[0] || "";
      const insert =
        action === "quote" ? (unquote ? "" : "> ") : prefixes[action];
      return { from: line.from, to: line.from + previous.length, insert };
    });
    const edits = view.state.changes(changes);
    view.dispatch({
      annotations: isolateHistory.of("full"),
      changes: edits,
      selection: { anchor: edits.mapPos(from, 1), head: edits.mapPos(to, 1) },
      scrollIntoView: true,
    });
    view.focus();
    return;
  }
  const selected = doc.sliceString(from, to);
  let start = from,
    end = to,
    insert,
    anchor,
    head;
  if (action === "number" || action === "bullet") {
    start = doc.lineAt(from).from;
    end = doc.lineAt(to > from ? to - 1 : to).to;
    const lines = doc.sliceString(start, end).split("\n");
    const number = action === "number";
    const remove = lines.every((line) =>
      (number ? /^\d+\. / : /^[-*+] /).test(line),
    );
    insert = lines
      .map((line, i) => {
        const prefix = remove ? "" : number ? i + 1 + ". " : "- ";
        return prefix + line.replace(/^(?:\d+\.|[-*+]) /, "");
      })
      .join("\n");
    head = start + insert.length;
    anchor = from === to ? head : start;
  } else if (action === "link" || action === "image") {
    const image = action === "image";
    const label = selected || (image ? "Image" : "Link");
    insert =
      (image ? "!" : "") + "[" + label + "](" + (dataURL || "https://") + ")";
    anchor = start + (image ? 2 : label.length + 3);
    head = anchor + (image ? label.length : 8);
  } else {
    const marker = markers[action];
    if (!marker) return;
    const length = marker.length;
    if (
      from >= length &&
      doc.sliceString(from - length, from) === marker &&
      doc.sliceString(to, to + length) === marker
    ) {
      start -= length;
      end += length;
      insert = selected;
      anchor = start;
      head = anchor + insert.length;
    } else {
      const content = selected || (action === "code" ? "code" : "text");
      insert = marker + content + marker;
      anchor = start + length;
      head = anchor + content.length;
    }
  }
  view.dispatch({
    annotations: isolateHistory.of("full"),
    changes: { from: start, to: end, insert },
    selection: { anchor, head },
    scrollIntoView: true,
  });
  view.focus();
}

export default forwardRef(function Editor(
  { value, onChange, onBlockChange },
  ref,
) {
  const host = useRef(null);
  const editor = useRef(null);
  const change = useRef(onChange);
  change.current = onChange;
  const block = useRef(onBlockChange);
  block.current = onBlockChange;
  useImperativeHandle(
    ref,
    () => ({
      format: (action, dataURL) => format(editor.current, action, dataURL),
      focus: () => editor.current.focus(),
    }),
    [],
  );

  useLayoutEffect(() => {
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          theme,
          lineNumbers(),
          history(),
          search({ top: true }),
          drawSelection(),
          EditorView.lineWrapping,
          embeddedImages,
          syntaxHighlighting(colors),
          EditorView.contentAttributes.of({ "aria-label": "Markdown editor" }),
          markdown({
            base: markdownLanguage,
            codeLanguages: (info) =>
              /^(js|javascript)$/i.test(info) ? javascriptLanguage : null,
          }),
          keymap.of([
            ...["bold", "italic", "link"].map((action, i) => ({
              key: ["Mod-b", "Mod-i", "Mod-k"][i],
              run(view) {
                format(view, action);
                return true;
              },
            })),
            ...defaultKeymap,
            ...historyKeymap,
            ...searchKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) change.current(update.state.doc.toString());
            if (update.docChanged || update.selectionSet)
              block.current?.(currentBlock(update.state));
          }),
        ],
      }),
    });
    editor.current = view;
    block.current?.(currentBlock(view.state));
    return () => view.destroy();
  }, []);

  useLayoutEffect(() => {
    const view = editor.current;
    if (view.state.doc.toString() !== value) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={host}
      style={{ height: "100%", minHeight: 0, overflow: "hidden" }}
    />
  );
});

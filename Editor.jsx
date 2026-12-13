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
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { javascriptLanguage } from "@codemirror/lang-javascript";
import { tags } from "@lezer/highlight";

const theme = EditorView.theme({
  "&": { height: "100%", color: "#141820", background: "white" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: "16px",
    lineHeight: "1.65",
    overflow: "auto",
  },
  ".cm-content": { padding: "14px 0 50px", caretColor: "#005aff" },
  ".cm-line": { padding: "0 16px" },
  ".cm-gutters": {
    background: "#f7f8fa",
    border: "none",
    color: "#596477",
    fontSize: "14px",
    lineHeight: "26.4px",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "52px",
    padding: "0 14px 0 8px",
  },
  ".cm-image-data": {
    background: "#e1edff",
    color: "#135bc2",
    borderRadius: "4px",
    padding: "1px 5px",
  },
  "@media (min-width: 1400px)": {
    ".cm-scroller": {fontSize: "17.5px"},
    ".cm-gutters": {fontSize:"16px",lineHeight:"28.875px"},
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "62px" },
  },
  "@media (max-width: 640px)": {
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "34px", padding: "0 6px" },
    ".cm-line": { padding: "0 10px" },
  },
});

const colors = HighlightStyle.define([
  { tag: tags.quote, backgroundColor: "#e7f2ff" },
  {
    tag: tags.heading,
    color: "#005aff",
    fontWeight: "bold",
    fontSize: "1.1em",
  },
  { tag: tags.strong, fontWeight: "bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: [tags.link, tags.keyword], color: "#1646e5" },
  { tag: tags.string, color: "#c32c24" },
  { tag: tags.comment, color: "#64748b" },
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

function format(view, action, dataURL) {
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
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
    changes: { from: start, to: end, insert },
    selection: { anchor, head },
    scrollIntoView: true,
  });
  view.focus();
}

export default forwardRef(function Editor({ value, onChange }, ref) {
  const host = useRef(null);
  const editor = useRef(null);
  const change = useRef(onChange);
  change.current = onChange;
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
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) change.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    editor.current = view;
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

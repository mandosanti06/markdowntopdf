import React, { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  File,
  FolderOpen,
  Check,
  Settings,
  Download,
  ChevronDown,
  Pencil,
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Code,
  Link,
  Image,
  Eye,
  Minus,
  Plus,
  Maximize,
  Minimize,
  LockKeyhole,
  Trash2,
  X,
  Upload,
} from "lucide-react";
import MarkdownIt from "markdown-it";
import hljs from "highlight.js/lib/common";
import Editor from "./Editor";
import { save, remove, createFile, loadFiles } from "./storage";
import "./style.css";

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
const actions = {
  bold: Bold,
  italic: Italic,
  strike: Strikethrough,
  bullet: List,
  number: ListOrdered,
  code: Code,
  link: Link,
  image: Image,
};
const defaults = { font: "Inter", size: 12, margin: 14, paper: "A4" };
function Icon({ label, icon: Symbol, onClick, ...props }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} {...props}>
      <Symbol />
    </button>
  );
}
function App({ initial }) {
  const [files, setFiles] = useState(initial.files);
  const [id, select] = useState(
    initial.files.find((f) => f.id === initial.active)?.id || files[0].id,
  );
  const file = files.find((f) => f.id === id);
  const [status, report] = useState(initial.failed ? "Save failed" : "Saving…");
  const [settings, set] = useState(defaults);
  const [zoom, scale] = useState(100);
  const [expanded, expand] = useState(false);
  const [mobile, preview] = useState(false);
  const [busy, working] = useState(false);
  const [modal, show] = useState("");
  const dialog = useRef(),
    editor = useRef(),
    picker = useRef(),
    imagePicker = useRef(),
    scroll = useRef();
  const html = useMemo(() => md.render(file.text), [file.text]);
  useLayoutEffect(() => {
    let live = true;
    report("Saving…");
    save(file).then(
      () => live && report("Saved locally"),
      () => live && report("Save failed"),
    );
    return () => {
      live = false;
    };
  }, [file]);
  useEffect(() => {
    scroll.current.scrollTop = 0;
  }, [id]);
  useEffect(() => {
    if (modal) dialog.current.showModal();
    else dialog.current.close();
  }, [modal]);
  function update(changes) {
    setFiles((old) => old.map((f) => (f.id === id ? { ...f, ...changes } : f)));
  }
  function open(next) {
    select(next.id);
    show("");
    expand(false);
    preview(false);
  }
  function add(name, text) {
    let unique = name;
    for (let i = 2; files.some((f) => f.name === unique); i++)
      unique = name.replace(/(\.[^.]+)?$/, " (" + i + ")$1");
    const next = createFile(unique, text);
    setFiles((old) => [next, ...old]);
    open(next);
  }
  async function importFile(input) {
    if (!input) return;
    if (!/\.(md|markdown|txt)$/i.test(input.name))
      return alert("Choose a .md, .markdown or .txt file.");
    try {
      add(input.name, await input.text());
    } catch {
      alert("Could not read this file.");
    }
  }
  function insert(input) {
    if (!input) return;
    if (!["image/png", "image/jpeg"].includes(input.type))
      return alert("Choose a PNG or JPEG.");
    const reader = new FileReader();
    reader.onload = () => editor.current.format("image", reader.result);
    reader.readAsDataURL(input);
  }
  async function exportPDF() {
    working(true);
    try {
      const { downloadPdf } = await import("./pdf.js");
      await downloadPdf(html, file.name, settings);
    } catch (e) {
      console.error(e);
      alert("PDF export failed. Check your document and try again.");
    } finally {
      working(false);
    }
  }
  async function erase(f) {
    if (!confirm("Delete " + f.name + " from this browser?")) return;
    try {
      await remove(f.id);
    } catch {
      alert("Could not delete this file.");
      return;
    }
    const rest = files.filter((other) => other.id !== f.id);
    if (!rest.length) rest.push(createFile("untitled.md"));
    setFiles(rest);
    if (id === f.id) open(rest[0]);
  }
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDropCapture={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        e.stopPropagation();
        importFile(e.dataTransfer.files[0]);
      }}
    >
      <input
        hidden
        ref={picker}
        type="file"
        accept=".md,.markdown,.txt"
        onChange={(e) => {
          importFile(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={imagePicker}
        type="file"
        accept="image/png,image/jpeg"
        onChange={(e) => {
          insert(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <header>
        <span className="brand">
          <File fill="white" />
        </span>
        <strong>Markdown to PDF</strong>
        <i />
        <button onClick={() => show("Files")}>
          <FolderOpen />
          Files
          <ChevronDown size={16} />
        </button>
        <span
          className={"status " + (status === "Saved locally" ? "saved" : "")}
        >
          {status === "Saved locally" && <Check />}
          {status}
        </span>
        <i />
        <Icon
          label="PDF settings"
          icon={Settings}
          onClick={() => show("PDF settings")}
        />
        <button
          className="primary"
          disabled={busy || !file.text.trim()}
          onClick={exportPDF}
        >
          <Download />
          {busy ? (
            "Preparing…"
          ) : (
            <span>
              <span className="long">Download </span>PDF
            </span>
          )}
        </button>
      </header>
      <nav>
        {["Editor", "Preview"].map((label, i) => (
          <button
            key={label}
            className={mobile === !!i ? "active" : ""}
            onClick={() => preview(!!i)}
          >
            {label}
          </button>
        ))}
        <small>{status}</small>
      </nav>
      <main className={(expanded ? "wide " : "") + (mobile ? "mobile" : "")}>
        <section className="editor">
          <div className="bar">
            <button
              className="name"
              title="Rename file"
              onClick={() => show("Rename file")}
            >
              <File />
              <span>{file.name}</span>
              <Pencil size={16} />
            </button>
            <div className="tools">
              {Object.entries(actions).map(([a, icon]) => (
                <React.Fragment key={a}>
                  {(a === "bold" || a === "bullet") && <i />}
                  <Icon
                    label={a}
                    icon={icon}
                    onClick={() =>
                      a === "image"
                        ? imagePicker.current.click()
                        : editor.current.format(a)
                    }
                  />
                </React.Fragment>
              ))}
            </div>
          </div>
          <div className="editing">
            <Editor
              key={id}
              ref={editor}
              value={file.text}
              onChange={(text) => update({ text })}
            />
          </div>
        </section>
        <section className="preview">
          <div className="bar">
            <span className="title">
              <Eye />
              Preview
            </span>
            <select
              aria-label="Typeface"
              value={settings.font}
              onChange={(e) => set({ ...settings, font: e.target.value })}
            >
              {["Inter", "Serif", "Mono"].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <i />
            <Icon
              label="Zoom out"
              icon={Minus}
              disabled={zoom <= 50}
              onClick={() => scale(zoom - 10)}
            />
            <button onClick={() => scale(100)} title="Reset zoom">
              {zoom}%
            </button>
            <Icon
              label="Zoom in"
              icon={Plus}
              disabled={zoom >= 200}
              onClick={() => scale(zoom + 10)}
            />
            <i />
            <Icon
              className="expand"
              label={expanded ? "Exit full preview" : "Expand preview"}
              icon={expanded ? Minimize : Maximize}
              onClick={() => expand(!expanded)}
            />
          </div>
          <div className="scroll" ref={scroll}>
            <article
              style={{
                "--page": settings.paper === "A4" ? "210" : "216",
                "--zoom": zoom / 100,
                "--margin": settings.margin,
                "--pt": settings.size,
                fontFamily: {
                  Inter: "Inter",
                  Serif: "Source Serif 4",
                  Mono: "Roboto Mono",
                }[settings.font],
                aspectRatio: settings.paper === "A4" ? "210/297" : "216/279",
              }}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </div>
        </section>
      </main>
      <footer>
        Words: {file.text.match(/\S+/g)?.length || 0}
        <i />
        Characters: {file.text.length}
        <span title="Files are stored in this browser">
          <LockKeyhole />
          Private by default
        </span>
      </footer>
      <dialog ref={dialog} onCancel={() => show("")}>
        <div className="row">
          <b>{modal}</b>
          <Icon label="Close" icon={X} onClick={() => show("")} />
        </div>
        {modal === "Files" && (
          <>
            <div className="row">
              <button className="primary" onClick={() => add("untitled.md")}>
                <Plus />
                New file
              </button>
              <button onClick={() => picker.current.click()}>
                <Upload />
                Open file
              </button>
            </div>
            {files.map((f) => (
              <div
                key={f.id}
                className={"row " + (id === f.id ? "active" : "")}
              >
                <button className="name" onClick={() => open(f)}>
                  <File />
                  <span>{f.name}</span>
                </button>
                <Icon
                  label={"Delete " + f.name}
                  icon={Trash2}
                  onClick={() => erase(f)}
                />
              </div>
            ))}
            <a
              download={file.name}
              href={
                "data:text/plain;charset=utf-8," + encodeURIComponent(file.text)
              }
            >
              Download Markdown
            </a>
            <p>
              Files stay in this browser. Clearing site data removes them.
              Download a copy to keep a backup.
            </p>
          </>
        )}
        {modal === "Rename file" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              let name = e.target.filename.value.trim();
              if (!name) return;
              if (!/\.(md|markdown|txt)$/i.test(name)) name += ".md";
              if (files.some((f) => f.id !== id && f.name === name))
                return alert("Name already in use.");
              update({ name });
              show("");
            }}
          >
            <input
              aria-label="Filename"
              name="filename"
              defaultValue={file.name}
              required
              maxLength={180}
            />
            <button className="primary">Rename</button>
          </form>
        )}
        {modal === "PDF settings" && (
          <>
            {Object.entries({
              paper: ["Paper size", "A4", "Letter"],
              size: ["Font size (pt)", 10, 11, 12, 13, 14, 16],
              margin: ["Margins (mm)", 10, 14, 18, 20, 25],
            }).map(([key, [label, ...values]]) => (
              <label key={key}>
                {label}
                <select
                  value={settings[key]}
                  onChange={(e) =>
                    set({
                      ...settings,
                      [key]:
                        key === "paper"
                          ? e.target.value
                          : Number(e.target.value),
                    })
                  }
                >
                  {values.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            <div className="row">
              <button onClick={() => set(defaults)}>Reset defaults</button>
              <button className="primary" onClick={() => show("")}>
                Done
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
loadFiles().then((initial) =>
  createRoot(document.querySelector("#root")).render(<App initial={initial} />),
);

import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
} from "react";
import { createRoot } from "react-dom/client";
import {
  File,
  FolderOpen,
  PanelLeft,
  CodeXml,
  ListTree,
  Clock3,
  FileText,
  Check,
  SlidersHorizontal,
  Feather,
  Moon,
  Sun,
  Undo2,
  Redo2,
  Search,
  Copy,
  Quote,
  Keyboard,
  Palette,
  Printer,
  Files,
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
import { renderMarkdown, toggleTask } from "./renderMarkdown";
import { fontNames } from "./fonts";
import Editor from "./Editor";
import {
  save,
  remove,
  createFile,
  loadFiles,
  readFile,
  rememberSelection,
} from "./storage";
import "./style.css";
import { Sidebar, Outline, Splitter } from "./Workspace";
import Paper from "./Paper";
import { themes } from "./themes";

const examples = {
  Checklist: "- [ ] First task\n- [x] Completed task",
  "Nested list": "- Parent\n  - Child\n    - Detail",
  "Code block": '\x60\x60\x60js\nconsole.log("Hello!");\n\x60\x60\x60',
  "LaTeX equation": "$$\nE = mc^2\n$$",
  "Mermaid diagram":
    "\x60\x60\x60mermaid\nflowchart LR\n  A[Write] --> B[Preview] --> C[Export]\n\x60\x60\x60",
  Table: "| Name | Value |\n| --- | --- |\n| Item | 1 |",
};
const actions = {
  bold: Bold,
  italic: Italic,
  strike: Strikethrough,
  bullet: List,
  number: ListOrdered,
  quote: Quote,
  code: Code,
  link: Link,
  image: Image,
};
const defaults = {
  theme: "Editorial",
  css: "",
  font: "Serif",
  size: 16,
  margin: 14,
  paper: "A4",
};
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
  const status = file.saveStatus ?? "Saved locally";
  const writes = useRef(new Set());
  const settings = useMemo(
    () => ({ ...defaults, ...file.settings }),
    [file.settings],
  );
  const set = (settings) => update({ settings });
  const [block, changeBlock] = useState("paragraph");
  const [dark, toggle] = useState(() => {
    try {
      return localStorage.getItem("md-dark") === "true";
    } catch {
      return false;
    }
  });
  const [styling, styles] = useState(false);
  const [copied, copying] = useState(false);
  const [filter, filterFiles] = useState("");
  const paper = useRef(),
    timer = useRef();
  const [sidebar, setSidebar] = useState(true);
  const [line, setLine] = useState(1);
  const [split, resize] = useState(45);
  const { html, words, outline } = useMemo(
    () => renderMarkdown(file.text),
    [file.text],
  );
  const printMode =
    !!settings.css.trim() || /class="(?:katex|mermaid)/.test(html);
  function duplicate(f) {
    add(f.name, f.text, f.settings);
  }
  function editStyles(value) {
    expand(false);
    preview(false);
    styles(value);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(file.text);
      copying(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => copying(false), 1700);
    } catch {
      alert("Clipboard unavailable. Select the Markdown and copy it manually.");
    }
  }
  useEffect(() => {
    try {
      localStorage.setItem("md-dark", String(dark));
    } catch {}
  }, [dark]);
  useEffect(() => {
    if (modal !== "Files") filterFiles("");
    function keys(e) {
      if (modal || e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (expanded) expand(false);
        else if (styling) styles(false);
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === "o") {
        e.preventDefault();
        show("Files");
      }
      if (key === "s") {
        e.preventDefault();
        if (file.text.trim() && !busy) exportPDF();
      }
      if (key === "/") {
        e.preventDefault();
        show("Keyboard shortcuts");
      }
      if (key === "f" && !styling && !expanded && !mobile) {
        e.preventDefault();
        editor.current.format("find");
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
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
  useLayoutEffect(() => rememberSelection(id), [id]);
  useLayoutEffect(() => {
    // Keep one write per document in flight. Later edits stay dirty until saved.
    for (const draft of files) {
      if (draft.saveStatus !== "Saving…" || writes.current.has(draft.id))
        continue;
      writes.current.add(draft.id);
      save(draft).then(
        ({ stored, current }) => {
          writes.current.delete(draft.id);
          const recovered = stored.id !== draft.id;
          setFiles((old) =>
            old.flatMap((f) => {
              if (f.id !== draft.id) return f;
              // Edits made while saving must build on the just-committed revision.
              const next =
                f === draft
                  ? stored
                  : {
                      ...f,
                      id: stored.id,
                      name: recovered ? stored.name : f.name,
                      revision: stored.revision,
                    };
              return recovered && current ? [next, current] : next;
            }),
          );
          if (recovered) {
            select((active) => (active === draft.id ? stored.id : active));
            alert(
              "This file changed or was deleted in another tab. Your edits were saved as " +
                stored.name +
                ".",
            );
          }
        },
        () => {
          writes.current.delete(draft.id);
          setFiles((old) =>
            old.map((f) =>
              f === draft ? { ...f, saveStatus: "Save failed" } : f,
            ),
          );
        },
      );
    }
  }, [files]);
  useEffect(() => {
    scroll.current.scrollTop = 0;
  }, [id]);
  useEffect(() => {
    if (modal) dialog.current.showModal();
    else dialog.current.close();
  }, [modal]);
  function update(changes) {
    setFiles((old) =>
      old.map((f) => {
        // CodeMirror also reports text loaded when reopening the current file.
        if (f.id !== id || changes.text === f.text) return f;
        return { ...f, ...changes, saveStatus: "Saving…" };
      }),
    );
  }
  async function open(next) {
    if (!next.saveStatus) {
      try {
        const current = await readFile(next.id);
        if (!current) return alert("This file was deleted in another tab.");
        setFiles((old) => old.map((f) => (f === next ? current : f)));
      } catch {
        return alert("Could not open this file.");
      }
    }
    activate(next);
  }
  function activate(next) {
    select(next.id);
    styles(false);
    copying(false);
    changeBlock("paragraph");
    show("");
    expand(false);
    preview(false);
  }
  function add(name, text, settings) {
    let unique = name;
    for (let i = 2; files.some((f) => f.name === unique); i++)
      unique = name.replace(/(\.[^.]+)?$/, " (" + i + ")$1");
    const next = {
      ...createFile(unique, text),
      settings,
      saveStatus: "Saving…",
    };
    setFiles((old) => [next, ...old]);
    activate(next);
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
      if (printMode) {
        if (matchMedia("(max-width:960px)").matches) {
          preview(true);
          await new Promise(requestAnimationFrame);
        }
        await paper.current.print();
        return;
      }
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
    if (f.saveStatus === "Saving…")
      return alert("Wait for this file to finish saving.");
    if (!confirm("Delete " + f.name + " from this browser?")) return;
    try {
      const next = await remove(f);
      if (!next)
        return alert(
          "This file changed in another tab. Reopen it before deleting.",
        );
      setFiles((old) => {
        const rest = old.filter((other) => other.id !== f.id);
        if (!rest.some((other) => other.id === next.id)) return [next, ...rest];
        return rest.map((other) =>
          other.id === next.id &&
          !other.saveStatus &&
          other.revision < next.revision
            ? next
            : other,
        );
      });
      if (id === f.id) activate(next);
    } catch {
      alert("Could not delete this file.");
    }
  }
  const headings = (
    <Outline
      headings={outline}
      line={line}
      jump={(n, index) => {
        show("");
        editStyles(false);
        requestAnimationFrame(() => {
          editor.current?.goToLine(n);
          paper.current?.showHeading(index, scroll.current);
        });
      }}
    />
  );
  const routineSave = status === "Saved locally" || status === "Saving…";
  const saveLabel = (
    <span>
      {routineSave && status}
      <span role="alert">{!routineSave && status}</span>
    </span>
  );
  return (
    <div
      className={dark ? "app dark" : "app"}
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
          <Feather />
        </span>
        <strong>Markdown to PDF</strong>
        <i />
        <button
          aria-label="Files"
          className="filesMenu"
          onClick={() => show("Files")}
        >
          <FolderOpen />
          <span>Files</span>
          <ChevronDown size={16} />
        </button>
        <button
          className="name"
          title="Rename file"
          onClick={() => show("Rename file")}
        >
          <span>{file.name}</span>
          <Pencil size={14} />
        </button>
        <span
          className={"status " + (status === "Saved locally" ? "saved" : "")}
        >
          {status === "Saved locally" && <Check />}
          {saveLabel}
        </span>
        <i />
        <Icon
          label={dark ? "Light mode" : "Dark mode"}
          icon={dark ? Sun : Moon}
          onClick={() => toggle(!dark)}
        />
        <Icon
          label="PDF settings"
          icon={SlidersHorizontal}
          onClick={() => show("PDF settings")}
        />
        <button
          className="primary"
          title={
            printMode
              ? "Choose Save as PDF in the print dialog"
              : "Download PDF"
          }
          disabled={busy || !file.text.trim()}
          onClick={exportPDF}
        >
          {printMode ? <Printer /> : <Download />}
          {busy ? (
            "Preparing…"
          ) : (
            <span>
              <span className="long">
                {printMode ? "Print / Save " : "Download "}
              </span>
              PDF
            </span>
          )}
        </button>
      </header>
      <nav>
        {["Editor", "Preview"].map((label, i) => (
          <button
            key={label}
            aria-pressed={mobile === !!i}
            className={mobile === !!i ? "active" : ""}
            onClick={() => preview(!!i)}
          >
            {i === 0 && styling ? "Styles" : label}
          </button>
        ))}
        <small>{saveLabel}</small>
      </nav>
      <div className="workspace">
        {sidebar && !expanded && (
          <Sidebar
            files={files}
            id={id}
            open={open}
            create={() => add("untitled.md")}
            upload={() => picker.current.click()}
            shortcuts={() => show("Keyboard shortcuts")}
          >
            {headings}
          </Sidebar>
        )}
        <main
          style={{ "--split": split + "%" }}
          className={(expanded ? "wide " : "") + (mobile ? "mobile" : "")}
        >
          <section className="editor">
            {styling && (
              <div className="stylePanel">
                <div className="bar">
                  <Palette />
                  <b>Document styles</b>
                  <button className="done" onClick={() => editStyles(false)}>
                    Done <Check />
                  </button>
                </div>
                <div className="custom">
                  <div className="sectionTitle">Theme</div>
                  <div className="themes">
                    {Object.entries(themes).map(([name, t]) => (
                      <button
                        key={name}
                        aria-pressed={settings.theme === name}
                        onClick={() =>
                          set({ ...settings, theme: name, font: t.font })
                        }
                      >
                        <strong
                          style={{
                            color: t.accent,
                            fontFamily: {
                              Inter: "Inter",
                              Serif: "Source Serif 4",
                              Mono: "Roboto Mono",
                            }[t.font],
                          }}
                        >
                          Aa
                        </strong>
                        {name}
                      </button>
                    ))}
                  </div>
                  <div className="row">
                    <b>Custom CSS</b>
                    <button
                      onClick={() =>
                        set({
                          ...settings,
                          css:
                            settings.css +
                            "\nh1 { color: #934435; }\nblockquote { border-left: 4px solid #934435; background: #fff3ea; }\n",
                        })
                      }
                    >
                      Insert example
                    </button>
                    <button
                      disabled={!settings.css}
                      onClick={() => {
                        if (confirm("Clear custom CSS for this file?"))
                          set({ ...settings, css: "" });
                      }}
                    >
                      Clear
                    </button>
                  </div>
                  <textarea
                    aria-label="Custom CSS"
                    spellCheck={false}
                    placeholder={
                      "h1 { color: #934435; }\np { line-height: 1.7; }"
                    }
                    value={settings.css}
                    onChange={(e) => set({ ...settings, css: e.target.value })}
                  />
                  <p>
                    Styles apply to this file and save automatically. Use{" "}
                    <code>article</code> for the whole document. External
                    resources are blocked.
                  </p>
                  <p>
                    With custom CSS, choose <b>Save as PDF</b> in the print
                    dialog. Enable background graphics for colored fills.
                  </p>
                  <div className="row">
                    <button
                      onClick={() =>
                        document.getElementById("css-file").click()
                      }
                    >
                      <Upload />
                      Import CSS
                    </button>
                    <input
                      type="file"
                      hidden
                      id="css-file"
                      accept=".css"
                      onChange={async (e) => {
                        const input = e.target.files[0];
                        e.target.value = "";
                        if (
                          input &&
                          (!settings.css || confirm("Replace this file’s CSS?"))
                        )
                          set({ ...settings, css: await input.text() });
                      }}
                    />
                    {settings.css && (
                      <a
                        href={
                          "data:text/css;charset=utf-8," +
                          encodeURIComponent(settings.css)
                        }
                        download={file.name + ".css"}
                      >
                        Download CSS
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
            <div className="source" hidden={styling}>
              <div className="bar">
                <Icon
                  className="toggleSidebar"
                  label={sidebar ? "Hide sidebar" : "Show sidebar"}
                  icon={PanelLeft}
                  aria-expanded={sidebar}
                  onClick={() => setSidebar(!sidebar)}
                />
                <Icon
                  className="mobileOutline"
                  label="Document outline"
                  icon={ListTree}
                  onClick={() => show("Document outline")}
                />
                <span className="title">
                  <CodeXml />
                  Editor
                </span>
                {[
                  [Undo2, "Undo"],
                  [Redo2, "Redo"],
                  [Search, "Find"],
                ].map(([icon, label]) => (
                  <Icon
                    label={label}
                    key={label}
                    icon={icon}
                    onClick={() => editor.current.format(label.toLowerCase())}
                  />
                ))}
                <Icon
                  label={copied ? "Copied" : "Copy Markdown"}
                  icon={copied ? Check : Copy}
                  onClick={copy}
                />
              </div>
              <div className="tools">
                <div className="insert">
                  <Plus />
                  <select
                    aria-label="Insert block"
                    value=""
                    title="Insert block"
                    onChange={(e) =>
                      editor.current.format("insert", examples[e.target.value])
                    }
                  >
                    <option value="" disabled>
                      Insert block
                    </option>
                    {Object.keys(examples).map((label) => (
                      <option key={label}>{label}</option>
                    ))}
                  </select>
                </div>
                <select
                  aria-label="Block type"
                  value={block}
                  onChange={(e) => editor.current.format(e.target.value)}
                >
                  <option value="paragraph">Paragraph</option>
                  {[1, 2, 3].map((i) => (
                    <option key={i} value={"h" + i}>
                      Heading {i}
                    </option>
                  ))}
                </select>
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
              <div className="editing">
                <Editor
                  key={id}
                  ref={editor}
                  onBlockChange={changeBlock}
                  onLineChange={setLine}
                  value={file.text}
                  onChange={(text) => update({ text })}
                />
              </div>
            </div>
          </section>
          <Splitter value={split} resize={resize} />
          <section className="preview">
            <div className="bar">
              <span className="title">
                <Eye />
                Preview
              </span>
              <button
                className={"styler " + (styling ? "active" : "")}
                aria-label="Styles"
                title="Themes and custom CSS"
                onClick={() => editStyles(!styling)}
              >
                <Palette />
                <span>{settings.css.trim() ? "Custom" : settings.theme}</span>
              </button>
              <select
                aria-label="Typeface"
                value={settings.font}
                onChange={(e) => set({ ...settings, font: e.target.value })}
              >
                {Object.entries(fontNames).map(([f, name]) => (
                  <option key={f} value={f}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="zoom">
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
              </div>
              <Icon
                className="expand"
                label={expanded ? "Exit full preview" : "Expand preview"}
                icon={expanded ? Minimize : Maximize}
                onClick={() => expand(!expanded)}
              />
            </div>
            <div className="scroll" ref={scroll}>
              <Paper
                ref={paper}
                onTask={(line) => update({ text: toggleTask(file.text, line) })}
                html={html}
                name={file.name}
                settings={settings}
                zoom={zoom}
              />
            </div>
          </section>
        </main>
      </div>
      <footer>
        <FileText /> {words} words <i /> {file.text.length} characters <i />{" "}
        <Clock3 /> {Math.ceil(words / 220)} min read
        <span>
          <LockKeyhole />
          Private by default
        </span>
        <i />
        <button
          aria-label="Keyboard shortcuts"
          onClick={() => show("Keyboard shortcuts")}
        >
          <Keyboard /> <span>Keyboard shortcuts</span>
        </button>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="dialog-title"
        onCancel={() => show("")}
      >
        <div className="row">
          <b id="dialog-title">{modal}</b>
          <Icon label="Close" icon={X} onClick={() => show("")} />
        </div>
        {modal === "Document outline" && headings}
        {modal === "Keyboard shortcuts" &&
          Object.entries({
            Files: "O",
            "Export PDF": "S",
            "Find and replace": "F",
            Bold: "B",
            Italic: "I",
            Link: "K",
            Undo: "Z",
            Shortcuts: "/",
          }).map(([name, key]) => (
            <div className="row" key={key}>
              {name}
              <kbd>Ctrl / ⌘ + {key}</kbd>
            </div>
          ))}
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
            <input
              type="search"
              aria-label="Search files"
              placeholder="Search files…"
              value={filter}
              onChange={(e) => filterFiles(e.target.value)}
            />
            {files
              .filter((f) =>
                f.name.toLowerCase().includes(filter.toLowerCase()),
              )
              .map((f) => (
                <div
                  key={f.id}
                  className={"row " + (id === f.id ? "active" : "")}
                >
                  <button className="name" onClick={() => open(f)}>
                    <File />
                    <span>{f.name}</span>
                  </button>
                  <Icon
                    label={"Duplicate " + f.name}
                    icon={Files}
                    onClick={() => duplicate(f)}
                  />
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
            <button
              onClick={() => {
                show("");
                editStyles(true);
              }}
            >
              <Palette />
              Themes & custom CSS
            </button>
            {Object.entries({
              paper: ["Paper size", "A4", "Letter"],
              size: ["Font size (pt)", 10, 11, 12, 13, 14, 16, 18],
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
              <button
                onClick={() =>
                  set({
                    ...settings,
                    paper: defaults.paper,
                    size: defaults.size,
                    margin: defaults.margin,
                  })
                }
              >
                Reset page settings
              </button>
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

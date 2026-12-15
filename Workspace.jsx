import React from "react";
import {
  ChevronDown,
  FilePlus2,
  Upload,
  FileCode2,
  EllipsisVertical,
} from "lucide-react";

export function Outline({ headings, line, jump }) {
  const active = headings.findLast((h) => h.line <= line);
  if (!headings.length) return <p>Add a heading to navigate your document.</p>;
  return (
    <div className="outline">
      {headings.map((h, index) => (
        <button
          key={h.line}
          title={h.title}
          aria-current={h === active ? "location" : undefined}
          style={{ "--level": h.level - 1 }}
          onClick={() => jump(h.line, index)}
        >
          <span>{h.title}</span>
        </button>
      ))}
    </div>
  );
}

export function Sidebar({
  files,
  id,
  open,
  create,
  upload,
  children,
  shortcuts,
}) {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
  return (
    <aside aria-label="Workspace">
      <div className="library">
        <div className="sideTitle">
          Files
          <button
            aria-label="Create document"
            title="New file"
            onClick={create}
          >
            <FilePlus2 />
          </button>
          <button
            aria-label="Import document"
            title="Open file"
            onClick={upload}
          >
            <Upload />
          </button>
        </div>
        <div className="fileList">
          {files.map((f) => (
            <button
              key={f.id}
              aria-current={f.id === id ? "page" : undefined}
              aria-label={"Open " + f.name}
              title={f.name}
              onClick={() => open(f)}
            >
              <FileCode2 />
              <span>{f.name}</span>
            </button>
          ))}
        </div>
      </div>
      <details open>
        <summary className="sideTitle">
          Document outline <ChevronDown />
        </summary>
        {children}
      </details>
      <div className="hints">
        <button
          onClick={shortcuts}
          className="sideTitle"
          aria-label="Show all shortcuts"
        >
          Keyboard shortcuts
        </button>
        {Object.entries({
          S: "Export PDF",
          B: "Bold",
          I: "Italic",
          F: "Find",
          O: "Files",
        }).map(([key, label]) => (
          <div key={key}>
            <kbd>{mod}</kbd>
            <kbd>{key}</kbd>
            {label}
          </div>
        ))}
      </div>
    </aside>
  );
}

export function Splitter({ value, resize }) {
  const move = (n) => resize(Math.min(65, Math.max(35, Math.round(n))));
  return (
    <div
      className="splitter"
      role="separator"
      tabIndex={0}
      aria-label="Editor width"
      aria-orientation="vertical"
      aria-valuemin={35}
      aria-valuemax={65}
      aria-valuenow={value}
      title="Drag or use arrow keys to resize. Double-click to reset."
      onDoubleClick={() => resize(45)}
      onKeyDown={(e) => {
        const next = {
          ArrowLeft: value - 2,
          ArrowRight: value + 2,
          Home: 35,
          End: 65,
          Enter: 45,
        }[e.key];
        if (typeof next === "number") {
          e.preventDefault();
          move(next);
        }
      }}
      onPointerDown={(e) => {
        if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const { left, width } =
          e.currentTarget.parentElement.getBoundingClientRect();
        move((100 * (e.clientX - left)) / width);
      }}
    >
      <EllipsisVertical />
    </div>
  );
}

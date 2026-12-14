import { openDB } from "idb";
import welcome from "./welcome.md?raw";

export function createFile(name, text = "") {
  return { id: crypto.randomUUID(), name, text, revision: 0 };
}

let database;
export async function loadFiles() {
  const fallback = [
    { ...createFile("welcome.md", welcome.trim()), revision: 1 },
  ];
  try {
    database = await openDB("markdown-to-pdf", 1, {
      upgrade(db) {
        db.createObjectStore("files", { keyPath: "id" });
      },
    });
    const tx = database.transaction("files", "readwrite");
    const files = await tx.store.getAll();
    if (!files.length) await tx.store.add(fallback[0]);
    await tx.done;
    let active;
    try {
      active = document.cookie.match(/(?:^|; )md_active=([^;]+)/)?.[1];
    } catch {
      // Cookie access is optional when IndexedDB is available.
    }
    return { files: files.length ? files.map(withRevision) : fallback, active };
  } catch {
    return { files: [{ ...fallback[0], saveStatus: "Save failed" }] };
  }
}

// Records created before revision tracking start at 1. Only new drafts use 0.
function withRevision(file) {
  return file && { ...file, revision: file.revision ?? 1 };
}

export async function readFile(id) {
  return withRevision(await database.get("files", id));
}

export async function save({ saveStatus, ...file }) {
  const tx = database.transaction("files", "readwrite");
  const current = withRevision(await tx.store.get(file.id));
  // Compare and write atomically so another tab cannot win between operations.
  if ((current?.revision ?? 0) !== file.revision) {
    file.id = crypto.randomUUID();
    file.name = file.name.replace(
      /(\.[^.]+)?$/,
      " (recovered " + file.id.slice(0, 8) + ")$1",
    );
    file.revision = 0;
  }
  file.revision++;
  await tx.store.put(file);
  await tx.done;
  return { stored: file, current };
}

export function rememberSelection(id) {
  try {
    document.cookie =
      "md_active=" +
      id +
      "; Path=" +
      location.pathname.replace(/[^/]*$/, "") +
      "; Max-Age=31536000; SameSite=Strict" +
      (location.protocol === "https:" ? "; Secure" : "");
  } catch {
    // Selection can be forgotten without affecting saved content.
  }
}

export async function remove(file) {
  const tx = database.transaction("files", "readwrite");
  const current = withRevision(await tx.store.get(file.id));
  if (current && current.revision !== file.revision) {
    await tx.done;
    return null;
  }
  await tx.store.delete(file.id);
  // Select an existing record, even if other tabs also removed files.
  let next = withRevision((await tx.store.openCursor())?.value);
  if (!next) {
    next = { ...createFile("untitled.md"), revision: 1 };
    await tx.store.add(next);
  }
  await tx.done;
  return next;
}

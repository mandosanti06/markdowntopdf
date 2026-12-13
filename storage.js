import { openDB } from "idb";
import welcome from "./welcome.md?raw";

export function createFile(name, text = "") {
  return { id: crypto.randomUUID(), name, text };
}

let database;
export async function loadFiles() {
  const fallback = [createFile("welcome.md", welcome.trim())];
  try {
    database = await openDB("markdown-to-pdf", 1, {
      upgrade(db) {
        db.createObjectStore("files", { keyPath: "id" });
      },
    });
    const files = await database.getAll("files");
    if (!files.length) await database.put("files", fallback[0]);
    const active = document.cookie.match(/(?:^|; )md_active=([^;]+)/)?.[1];
    return { files: files.length ? files : fallback, active };
  } catch {
    return { files: fallback, failed: true };
  }
}

export async function save(file) {
  await database.put("files", file);
  document.cookie =
    "md_active=" +
    file.id +
    "; Path=" +
    location.pathname.replace(/[^/]*$/, "") +
    "; Max-Age=31536000; SameSite=Strict" +
    (location.protocol === "https:" ? "; Secure" : "");
}
export async function remove(id) {
  await database.delete("files", id);
}

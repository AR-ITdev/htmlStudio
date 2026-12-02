import { isTauri } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, stat, writeFile } from "@tauri-apps/plugin-fs";
import { maxProjectArchiveBytes } from "@/lib/asset-policy";

export type DesktopHstudioFile = {
  name: string;
  bytes: Uint8Array;
};

export function isDesktopApp() {
  return isTauri();
}

export async function openDesktopHstudioFile(): Promise<DesktopHstudioFile | null> {
  const path = await open({
    multiple: false,
    filters: [{ name: "Progetto Landing Builder", extensions: ["hstudio"] }],
  });
  if (!path || Array.isArray(path)) return null;

  const name = path.split(/[\\/]/).at(-1) ?? "progetto.hstudio";
  if (!name.toLocaleLowerCase("en").endsWith(".hstudio")) {
    throw new Error("Seleziona un file progetto con estensione .hstudio.");
  }
  const fileInfo = await stat(path);
  if (fileInfo.size > maxProjectArchiveBytes) {
    throw new Error("Il file .hstudio supera il limite di 100 MB compressi.");
  }

  return { name, bytes: await readFile(path) };
}

export async function saveDesktopFile(
  name: string,
  content: Uint8Array,
): Promise<string | false | null> {
  if (!isTauri()) return null;

  const extension = name.split(".").pop()?.toLocaleLowerCase("en");
  if (!extension) throw new Error("Il nome del file da salvare non ha un'estensione valida.");
  const path = await save({
    defaultPath: name,
    filters: [{ name: `${extension.toLocaleUpperCase("en")} file`, extensions: [extension] }],
  });
  if (!path) return false;

  const savedName = path.split(/[\\/]/).at(-1);
  if (!savedName) throw new Error("Il percorso di salvataggio non contiene un nome file.");

  await writeFile(path, content);
  return savedName;
}

import { findAssetForReference, getTagAttribute } from "@/lib/preview-document";
import type { EditableCode, ProjectAsset } from "@/lib/studio-data";

export type ProjectExportFile = {
  name: string;
  content: string;
  mimeType: string;
};

const MIME_TYPES = {
  html: "text/html;charset=utf-8",
  css: "text/css;charset=utf-8",
  js: "text/javascript;charset=utf-8",
} as const;

function extension(fileName: string) {
  return fileName.split(".").pop()?.toLocaleLowerCase("en") ?? "";
}

function setTagAttribute(tag: string, name: string, value: string) {
  const attribute = new RegExp(
    `(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*'|[^\\s>]+)`,
    "i",
  );
  const escapedValue = value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  if (attribute.test(tag)) {
    return tag.replace(attribute, (_match, prefix: string) => `${prefix}"${escapedValue}"`);
  }

  return tag.replace(/\s*\/?>$/, (ending) => ` ${name}="${escapedValue}"${ending.trimStart()}`);
}

function rewriteSelectedReferences(
  html: string,
  css: ProjectAsset[],
  js: ProjectAsset[],
  sanitizeAssetNames = false,
) {
  const withStylesheets = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!getTagAttribute(tag, "rel").toLocaleLowerCase("en").split(/\s+/).includes("stylesheet")) {
      return tag;
    }
    const asset = findAssetForReference(getTagAttribute(tag, "href"), css);
    return asset ? setTagAttribute(tag, "href", sanitizeAssetNames ? safeFileName(asset.name) : asset.name) : tag;
  });

  return withStylesheets.replace(/<script\b[^>]*>/gi, (tag) => {
    const asset = findAssetForReference(getTagAttribute(tag, "src"), js);
    return asset ? setTagAttribute(tag, "src", sanitizeAssetNames ? safeFileName(asset.name) : asset.name) : tag;
  });
}

function ensureHtmlDocument(html: string) {
  let document = html.trim();
  if (!/<html\b/i.test(document)) {
    document = `<!doctype html><html lang="it"><head></head><body>${document}</body></html>`;
  }
  if (!/<head\b/i.test(document)) {
    document = document.replace(/<html\b[^>]*>/i, "$&<head></head>");
  }
  if (!/<body\b/i.test(document)) {
    document = document.replace(/<\/head>/i, "</head><body>").replace(/<\/html>/i, "</body></html>");
  }
  return document;
}

function hasAssetReference(html: string, asset: ProjectAsset, kind: "css" | "js") {
  const tags = kind === "css"
    ? html.match(/<link\b[^>]*>/gi) ?? []
    : html.match(/<script\b[^>]*>/gi) ?? [];
  const attribute = kind === "css" ? "href" : "src";
  return tags.some((tag) => findAssetForReference(getTagAttribute(tag, attribute), [asset]));
}

function injectBeforeClosingTag(html: string, tag: "head" | "body", markup: string) {
  if (!markup) return html;
  const closingTag = new RegExp(`</${tag}>`, "i");
  return closingTag.test(html)
    ? html.replace(closingTag, `${markup}</${tag}>`)
    : html.replace(new RegExp(`<${tag}\\b[^>]*>`, "i"), `$&${markup}`);
}

function safeFileName(fileName: string) {
  const safeName = fileName
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .trim()
    .replace(/[. ]+$/, "");
  return safeName || "project";
}

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export function getProjectExportFiles(code: EditableCode): ProjectExportFile[] {
  let html = ensureHtmlDocument(rewriteSelectedReferences(code.html, code.css, code.js, true));
  const css = code.css
    .map((asset) => ({ ...asset, name: safeFileName(asset.name) }))
    .filter((asset) => asset.content || hasAssetReference(html, asset, "css"));
  const js = code.js
    .map((asset) => ({ ...asset, name: safeFileName(asset.name) }))
    .filter((asset) => asset.content || hasAssetReference(html, asset, "js"));

  const missingStyles = css.filter((asset) => !hasAssetReference(html, asset, "css"));
  const missingScripts = js.filter((asset) => !hasAssetReference(html, asset, "js"));
  html = injectBeforeClosingTag(
    html,
    "head",
    missingStyles.map((asset) => `<link rel="stylesheet" href="${escapeAttribute(safeFileName(asset.name))}">`).join(""),
  );
  html = injectBeforeClosingTag(
    html,
    "body",
    missingScripts.map((asset) => `<script src="${escapeAttribute(safeFileName(asset.name))}"></script>`).join(""),
  );

  const files: ProjectExportFile[] = [
    { name: safeFileName(code.htmlName || "index.html"), content: html, mimeType: MIME_TYPES.html },
    ...css.map((asset) => ({ name: asset.name, content: asset.content, mimeType: MIME_TYPES.css })),
    ...js.map((asset) => ({ name: asset.name, content: asset.content, mimeType: MIME_TYPES.js })),
  ];
  const names = new Set<string>();
  for (const file of files) {
    const key = file.name.toLocaleLowerCase("en");
    if (names.has(key)) throw new Error(`Il nome file "${file.name}" è duplicato nel progetto.`);
    names.add(key);
  }
  return files;
}

export async function importProjectFiles(files: File[]): Promise<{
  code: EditableCode;
  warnings: string[];
}> {
  const htmlFiles = files.filter((file) => ["html", "htm"].includes(extension(file.name)));
  if (htmlFiles.length !== 1) {
    throw new Error("Seleziona un solo file HTML insieme agli eventuali file CSS o JavaScript associati.");
  }

  const unsupported = files.filter((file) => !["html", "htm", "css", "js"].includes(extension(file.name)));
  if (unsupported.length) {
    throw new Error(`File non supportati: ${unsupported.map((file) => file.name).join(", ")}.`);
  }

  const names = new Set<string>();
  for (const file of files) {
    const key = file.name.toLocaleLowerCase("en");
    if (names.has(key)) throw new Error(`Il nome file "${file.name}" è selezionato più di una volta.`);
    names.add(key);
  }

  const exportNames = new Set<string>();
  for (const file of files) {
    const key = safeFileName(file.name).toLocaleLowerCase("en");
    if (exportNames.has(key)) {
      throw new Error(`Il nome file "${file.name}" diventa duplicato durante l'esportazione. Rinomina i file prima di importarli.`);
    }
    exportNames.add(key);
  }

  const contents = await Promise.all(
    files.map(async (file) => {
      try {
        return { file, content: await file.text() };
      } catch {
        throw new Error(`Non è stato possibile leggere "${file.name}".`);
      }
    }),
  );
  const htmlFile = contents.find(({ file }) => file === htmlFiles[0]);
  if (!htmlFile) throw new Error("Non è stato possibile leggere il file HTML selezionato.");

  const css = contents
    .filter(({ file }) => extension(file.name) === "css")
    .map(({ file, content }) => ({ name: file.name, content }));
  const js = contents
    .filter(({ file }) => extension(file.name) === "js")
    .map(({ file, content }) => ({ name: file.name, content }));
  const html = rewriteSelectedReferences(htmlFile.content, css, js);
  const warnings = getImportWarnings(html, css, js);

  return {
    code: { html, htmlName: htmlFile.file.name, css, js },
    warnings,
  };
}

function getImportWarnings(html: string, css: ProjectAsset[], js: ProjectAsset[]) {
  const missing = new Set<string>();
  const links = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of links) {
    const relation = getTagAttribute(tag, "rel").toLocaleLowerCase("en").split(/\s+/);
    const reference = getTagAttribute(tag, "href");
    if (relation.includes("stylesheet") && !findAssetForReference(reference, css)) {
      missing.add(reference || "file CSS non selezionato");
    } else if (reference && !relation.includes("stylesheet")) {
      missing.add(reference);
    }
  }

  const scripts = html.match(/<script\b[^>]*>/gi) ?? [];
  for (const tag of scripts) {
    const reference = getTagAttribute(tag, "src");
    if (reference && !findAssetForReference(reference, js)) missing.add(reference);
  }

  const unsupportedTags = html.match(/<(?:img|source|video|audio|iframe|object|embed)\b[^>]*>/gi) ?? [];
  for (const tag of unsupportedTags) {
    for (const attribute of ["src", "srcset", "poster", "data"]) {
      const reference = getTagAttribute(tag, attribute);
      if (reference) missing.add(reference);
    }
  }

  const cssText = [html, ...css.map((asset) => asset.content)].join("\n");
  for (const match of cssText.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
    const reference = match[2].trim();
    if (reference && !reference.startsWith("#")) missing.add(reference);
  }
  for (const match of cssText.matchAll(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1\s*\)?/gi)) {
    const reference = match[2].trim();
    if (reference && !reference.startsWith("#")) missing.add(reference);
  }

  return missing.size
    ? [`Risorse non caricate nell'anteprima: ${Array.from(missing).slice(0, 4).join(", ")}${missing.size > 4 ? " e altre" : ""}. I riferimenti restano nel codice.`]
    : [];
}

export async function createProjectZip(files: ProjectExportFile[]) {
  const archive: Record<string, Uint8Array> = {};
  for (const file of files) archive[file.name] = new TextEncoder().encode(file.content);
  const { zip } = await import("fflate");
  return new Promise<Uint8Array>((resolve, reject) => {
    zip(archive, { level: 6 }, (error, data) => {
      if (error) reject(error);
      else resolve(data);
    });
  });
}

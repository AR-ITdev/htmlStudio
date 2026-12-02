import {
  findAssetForReference,
  getTagAttribute,
  injectIntoDocumentSection,
} from "@/lib/preview-document";
import {
  maxImageAssetBytes,
  maxProjectArchiveBytes,
  maxProjectBytes,
} from "@/lib/asset-policy";
import type {
  EditableCode,
  ProjectAsset,
  ProjectImageAsset,
} from "@/lib/studio-data";

export type ProjectExportFile = {
  name: string;
  content: string | Uint8Array;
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

function rewriteImageReferences(
  html: string,
  imageAssets: ProjectImageAsset[],
  usedAssets: Set<string>,
) {
  return html.replace(/<(?:img|source|video|audio|input)\b[^>]*>/gi, (tag) => {
    let updated = tag;
    for (const attribute of ["src", "poster", "data"]) {
      const asset = findAssetForReference(getTagAttribute(updated, attribute), imageAssets);
      if (!asset) continue;
      usedAssets.add(asset.id);
      updated = setTagAttribute(updated, attribute, safeFileName(asset.name));
    }

    return updated.replace(/(\ssrcset\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i, (match, prefix, doubleQuoted, singleQuoted, unquoted) => {
      const srcset = doubleQuoted ?? singleQuoted ?? unquoted ?? "";
      const rewritten = srcset.replace(
        /(^|,)(\s*)([^\s,]+)(?=\s|,|$)/g,
        (candidate: string, separator: string, whitespace: string, reference: string) => {
          const asset = findAssetForReference(reference, imageAssets);
          if (!asset) return candidate;
          usedAssets.add(asset.id);
          return `${separator}${whitespace}${safeFileName(asset.name)}`;
        },
      );
      return `${prefix}"${escapeAttribute(rewritten)}"`;
    });
  });
}

function rewriteCssImageReferences(
  css: string,
  imageAssets: ProjectImageAsset[],
  usedAssets: Set<string>,
) {
  return css.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi, (match, reference: string) => {
    const asset = findAssetForReference(reference.trim(), imageAssets);
    if (!asset) return match;
    usedAssets.add(asset.id);
    const fileName = safeFileName(asset.name).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
    return `url("${fileName}")`;
  });
}

function rewriteInlineCssImageReferences(
  html: string,
  imageAssets: ProjectImageAsset[],
  usedAssets: Set<string>,
) {
  return html
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_match, opening, css, closing) =>
      `${opening}${rewriteCssImageReferences(css, imageAssets, usedAssets)}${closing}`,
    )
    .replace(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (match, doubleQuoted, singleQuoted) => {
      const css = doubleQuoted ?? singleQuoted ?? "";
      return ` style="${escapeAttribute(rewriteCssImageReferences(css, imageAssets, usedAssets))}"`;
    });
}

function replaceImageReference(reference: string, previousName: string, nextName: string) {
  return findAssetForReference(reference, [{ name: previousName }]) ? nextName : reference;
}

function replaceImageReferencesInCss(css: string, previousName: string, nextName: string) {
  return css.replace(
    /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi,
    (match: string, reference: string) => {
      const replacement = replaceImageReference(reference.trim(), previousName, nextName);
      return replacement === reference.trim() ? match : `url("${replacement}")`;
    },
  );
}

function replaceImageReferencesInHtml(html: string, previousName: string, nextName: string) {
  const withSources = html.replace(/<(?:img|source|video|audio|input)\b[^>]*>/gi, (tag) => {
    let updated = tag;
    for (const attribute of ["src", "poster", "data"]) {
      const reference = getTagAttribute(updated, attribute);
      if (reference) {
        const replacement = replaceImageReference(reference, previousName, nextName);
        if (replacement !== reference) updated = setTagAttribute(updated, attribute, replacement);
      }
    }

    return updated.replace(
      /(\ssrcset\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
      (_match: string, prefix: string, doubleQuoted: string, singleQuoted: string, unquoted: string) => {
        const srcset = doubleQuoted ?? singleQuoted ?? unquoted ?? "";
        const rewritten = srcset.replace(
          /(^|,)(\s*)([^\s,]+)(?=\s|,|$)/g,
          (candidate: string, separator: string, whitespace: string, reference: string) => {
            const replacement = replaceImageReference(reference, previousName, nextName);
            return replacement === reference ? candidate : `${separator}${whitespace}${replacement}`;
          },
        );
        return `${prefix}"${escapeAttribute(rewritten)}"`;
      },
    );
  });

  return withSources
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_match, opening, css, closing) =>
      `${opening}${replaceImageReferencesInCss(css, previousName, nextName)}${closing}`,
    )
    .replace(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_match, doubleQuoted, singleQuoted) => {
      const css = doubleQuoted ?? singleQuoted ?? "";
      return ` style="${escapeAttribute(replaceImageReferencesInCss(css, previousName, nextName))}"`;
    });
}

export function replaceImageAssetReferences(
  code: EditableCode,
  previousName: string,
  nextName: string,
): EditableCode {
  return {
    ...code,
    html: replaceImageReferencesInHtml(code.html, previousName, nextName),
    css: code.css.map((asset) => ({
      ...asset,
      content: replaceImageReferencesInCss(asset.content, previousName, nextName),
    })),
  };
}

export function getProjectExportFiles(
  code: EditableCode,
  imageAssets: ProjectImageAsset[] = [],
): ProjectExportFile[] {
  let html = ensureHtmlDocument(rewriteSelectedReferences(code.html, code.css, code.js, true));
  const usedImageIds = new Set<string>();
  html = rewriteImageReferences(html, imageAssets, usedImageIds);
  html = rewriteInlineCssImageReferences(html, imageAssets, usedImageIds);
  const css = code.css
    .map((asset) => ({
      ...asset,
      name: safeFileName(asset.name),
      content: rewriteCssImageReferences(asset.content, imageAssets, usedImageIds),
    }))
    .filter((asset) => asset.content || hasAssetReference(html, asset, "css"));
  const js = code.js
    .map((asset) => ({ ...asset, name: safeFileName(asset.name) }))
    .filter((asset) => asset.content || hasAssetReference(html, asset, "js"));

  const missingStyles = css.filter((asset) => !hasAssetReference(html, asset, "css"));
  const missingScripts = js.filter((asset) => !hasAssetReference(html, asset, "js"));
  html = injectIntoDocumentSection(
    html,
    "head",
    missingStyles.map((asset) => `<link rel="stylesheet" href="${escapeAttribute(safeFileName(asset.name))}">`).join(""),
  );
  html = injectIntoDocumentSection(
    html,
    "body",
    missingScripts.map((asset) => `<script src="${escapeAttribute(safeFileName(asset.name))}"></script>`).join(""),
  );

  const files: ProjectExportFile[] = [
    { name: safeFileName(code.htmlName || "index.html"), content: html, mimeType: MIME_TYPES.html },
    ...css.map((asset) => ({ name: asset.name, content: asset.content, mimeType: MIME_TYPES.css })),
    ...js.map((asset) => ({ name: asset.name, content: asset.content, mimeType: MIME_TYPES.js })),
    ...imageAssets
      .filter((asset) => usedImageIds.has(asset.id))
      .map((asset) => ({
        name: safeFileName(asset.name),
        content: asset.content,
        mimeType: asset.mimeType,
      })),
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

export function getImportWarnings(
  html: string,
  css: ProjectAsset[],
  js: ProjectAsset[],
  imageAssets: ProjectImageAsset[] = [],
) {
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

  const unsupportedTags = html.match(/<(?:img|source|video|audio)\b[^>]*>/gi) ?? [];
  for (const tag of unsupportedTags) {
    for (const attribute of ["src", "srcset", "poster", "data"]) {
      const reference = getTagAttribute(tag, attribute);
      if (reference && !findAssetForReference(reference, imageAssets)) missing.add(reference);
    }
  }

  for (const match of [html, ...css.map((asset) => asset.content)].join("\n").matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
    const reference = match[2].trim();
    if (reference && !reference.startsWith("#") && !findAssetForReference(reference, imageAssets)) missing.add(reference);
  }
  const cssText = [html, ...css.map((asset) => asset.content)].join("\n");
  for (const match of cssText.matchAll(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1\s*\)?/gi)) {
    const reference = match[2].trim();
    if (reference && !reference.startsWith("#")) missing.add(reference);
  }
  const unsupportedEmbeddedTags = html.match(/<(?:iframe|object|embed)\b[^>]*>/gi) ?? [];
  for (const tag of unsupportedEmbeddedTags) {
    const reference = getTagAttribute(tag, "src") || getTagAttribute(tag, "data");
    if (reference) missing.add(reference);
  }

  return missing.size
    ? [`Risorse non caricate nell'anteprima: ${Array.from(missing).slice(0, 4).join(", ")}${missing.size > 4 ? " e altre" : ""}. I riferimenti restano nel codice.`]
    : [];
}

export async function createProjectZip(files: ProjectExportFile[]) {
  const archive: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  const encoder = new TextEncoder();
  let totalBytes = 0;
  for (const file of files) {
    const content = typeof file.content === "string" ? encoder.encode(file.content) : file.content;
    if (content.byteLength > maxImageAssetBytes) {
      throw new Error(`Il file "${file.name}" supera il limite di 20 MB.`);
    }
    totalBytes += content.byteLength;
    if (totalBytes > maxProjectBytes) {
      throw new Error("Il progetto supera il limite di 100 MB non compressi.");
    }
    archive[file.name] =
      file.mimeType.startsWith("image/") && file.mimeType !== "image/svg+xml"
        ? [content, { level: 0 }]
        : content;
  }
  const { zip } = await import("fflate");
  return new Promise<Uint8Array>((resolve, reject) => {
    zip(archive, { level: 6 }, (error, data) => {
      if (error) reject(error);
      else if (data.byteLength > maxProjectArchiveBytes) {
        reject(new Error("Il progetto supera il limite di 100 MB compressi."));
      } else resolve(data);
    });
  });
}

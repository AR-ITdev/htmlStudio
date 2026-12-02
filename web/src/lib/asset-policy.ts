import type {
  EditableCode,
  ImageMimeType,
  ProjectImageAsset,
} from "@/lib/studio-data";
import { sanitizeSvg } from "@/lib/svg-sanitizer";

export const maxImageAssetBytes = 20 * 1024 * 1024;
export const maxImageAssets = 200;
export const maxProjectBytes = 100 * 1024 * 1024;
export const maxProjectArchiveBytes = 100 * 1024 * 1024;
export const maxManifestBytes = 1024 * 1024;
export const maxArchiveEntries = 10_000;

const imageMimeTypes: Record<string, ImageMimeType> = {
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
};
const imageExtensions: Record<ImageMimeType, string> = {
  "image/gif": "gif",
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/svg+xml": "svg",
  "image/webp": "webp",
};

export function getImageMimeType(fileName: string) {
  const extension = fileName.split(".").pop()?.toLocaleLowerCase("en") ?? "";
  return imageMimeTypes[extension];
}

export function getImageExtension(mimeType: ImageMimeType) {
  return imageExtensions[mimeType];
}

export function hasValidImageSignature(bytes: Uint8Array, mimeType: ImageMimeType) {
  if (mimeType === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;
  }
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    const signature = new TextDecoder().decode(bytes.subarray(0, 6));
    return signature === "GIF87a" || signature === "GIF89a";
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      new TextDecoder().decode(bytes.subarray(0, 4)) === "RIFF" &&
      new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP"
    );
  }
  return mimeType === "image/svg+xml";
}

export function getImageAssetsByteSize(assets: ProjectImageAsset[]) {
  return assets.reduce((total, asset) => total + asset.content.byteLength, 0);
}

export function getCodeByteSize(code: EditableCode) {
  const encoder = new TextEncoder();
  return [
    code.html,
    ...code.css.map((asset) => asset.content),
    ...code.js.map((asset) => asset.content),
  ].reduce((total, content) => total + encoder.encode(content).byteLength, 0);
}

export function normalizeAssetName(fileName: string) {
  const name = fileName
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .trim()
    .replace(/[. ]+$/, "");
  return name || "immagine";
}

export function validateImageAsset(asset: ProjectImageAsset): ProjectImageAsset {
  if (
    !/^[a-zA-Z0-9-]{1,128}$/.test(asset.id) ||
    !asset.name ||
    normalizeAssetName(asset.name) !== asset.name ||
    getImageMimeType(asset.name) !== asset.mimeType ||
    asset.content.byteLength === 0 ||
    asset.content.byteLength > maxImageAssetBytes
  ) {
    throw new Error(`La risorsa "${asset.name || "senza nome"}" non è valida o supera il limite di 20 MB.`);
  }

  if (asset.mimeType === "image/svg+xml") {
    let source: string;
    try {
      source = new TextDecoder("utf-8", { fatal: true }).decode(asset.content);
    } catch (error) {
      throw new Error(`Il file SVG "${asset.name}" non contiene testo UTF-8 valido.`, { cause: error });
    }
    const content = new TextEncoder().encode(sanitizeSvg(source));
    if (content.byteLength > maxImageAssetBytes) {
      throw new Error(`La risorsa "${asset.name}" supera il limite di 20 MB dopo la sanitizzazione.`);
    }
    return { ...asset, content };
  }

  if (!hasValidImageSignature(asset.content, asset.mimeType)) {
    throw new Error(`Il contenuto di "${asset.name}" non corrisponde al formato ${asset.mimeType}.`);
  }
  return asset;
}

export async function readImageAsset(file: File): Promise<ProjectImageAsset> {
  const mimeType = getImageMimeType(file.name);
  if (!mimeType) {
    throw new Error(`Formato non supportato per "${file.name}". Usa PNG, JPEG, WebP, GIF o SVG.`);
  }
  if (file.size === 0) throw new Error(`Il file "${file.name}" è vuoto.`);
  if (file.size > maxImageAssetBytes) {
    throw new Error(`Il file "${file.name}" supera il limite di 20 MB.`);
  }

  let content: Uint8Array;
  try {
    content = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    throw new Error(`Non è stato possibile leggere "${file.name}".`, { cause: error });
  }
  if (content.byteLength !== file.size) {
    throw new Error(`La dimensione di "${file.name}" non corrisponde ai dati letti.`);
  }

  return validateImageAsset({
    id: crypto.randomUUID(),
    name: normalizeAssetName(file.name),
    mimeType,
    content,
  });
}

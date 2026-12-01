import { unzipSync } from "fflate";
import {
  activities,
  sectionDefinitions,
  type ActivityId,
  type ContentKey,
  type Device,
  type EditableCode,
  type ImageMimeType,
  type ButtonLinkTargets,
  type EditorMode,
  type ProjectAsset,
  type ProjectImageAsset,
  type ProjectContent,
  type SectionContent,
  type SectionAlignmentOverrides,
  type SectionBackground,
  type SectionId,
  type SectionSpacing,
  type SectionStyleOverrides,
  type SectionTextAlignment,
  type Theme,
  type VisualEditorState,
  isSafeLinkTarget,
} from "@/lib/studio-data";
import {
  getImageExtension,
  getImageMimeType,
  maxArchiveEntries,
  maxImageAssetBytes,
  maxImageAssets,
  maxManifestBytes,
  maxProjectArchiveBytes,
  maxProjectBytes,
  validateImageAsset,
} from "@/lib/asset-policy";
import {
  createProjectZip,
  getProjectExportFiles,
  type ProjectExportFile,
} from "@/lib/project-files";
import { getHideableLayerIds } from "@/lib/layer-model";

const formatName = "hstudio";
const formatVersion = 6;
const supportedFormatVersions = new Set([1, 2, 3, 4, 5, formatVersion]);
const manifestPath = "manifest.json";
const contentKeys: ContentKey[] = ["title", "body", "button"];
const activityIds = new Set(activities.map((activity) => activity.id));
const sectionIds = new Set(Object.keys(sectionDefinitions));
const themeIds = new Set<Theme>(["navy", "olive", "plum"]);
const sectionAlignmentValues = new Set<SectionTextAlignment>(["left", "center", "right"]);
const deviceIds = new Set<Device>(["desktop", "tablet", "phone"]);
const sectionBackgroundValues = new Set<SectionBackground>(["paper", "white", "accent", "ink"]);
const sectionSpacingValues = new Set<SectionSpacing>(["compact", "spacious"]);
const visualModes = new Set(["suggested", "blank"]);
const codeModes = new Set<EditorMode>(["visual", "code"]);

type AssetReference = { name: string; path: string };
type ImageAssetReference = {
  id: string;
  name: string;
  mimeType: ImageMimeType;
  path: string;
};
type HstudioManifest = {
  format: typeof formatName;
  version: typeof formatVersion;
  mode: EditorMode;
  visual: VisualEditorState;
  code: {
    html: AssetReference;
    css: AssetReference[];
    js: AssetReference[];
  };
  images: ImageAssetReference[];
};

export type HstudioProject = {
  mode: EditorMode;
  visual: VisualEditorState;
  code: EditableCode;
  images: ProjectImageAsset[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeAssetName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !/[\\/:*?"<>|\u0000-\u001f]/.test(value) &&
    !/[. ]+$/.test(value)
  );
}

function validateVisualState(value: unknown, version: number): VisualEditorState {
  if (!isRecord(value)) throw new Error("Il progetto non contiene uno stato visuale valido.");
  const { activity, startMode, sections, content, theme, layout } = value;
  if (
    !(activity === "" || typeof activity === "string" && activityIds.has(activity as ActivityId)) ||
    typeof startMode !== "string" ||
    !visualModes.has(startMode) ||
    !Array.isArray(sections) ||
    sections.some((section) => typeof section !== "string" || !sectionIds.has(section)) ||
    new Set(sections).size !== sections.length ||
    typeof theme !== "string" ||
    !themeIds.has(theme as Theme) ||
    (layout !== "spacious" && layout !== "compact") ||
    !isRecord(content) ||
    typeof content.brand !== "string" ||
    !isRecord(content.sections)
  ) {
    throw new Error("Il progetto contiene dati visuali non validi.");
  }

  const hiddenLayerIds = version === 1 ? [] : value.hiddenLayerIds;
  const hideableLayerIds = new Set(getHideableLayerIds(sections as SectionId[]));
  if (
    !Array.isArray(hiddenLayerIds) ||
    hiddenLayerIds.some((id) => typeof id !== "string" || !hideableLayerIds.has(id)) ||
    new Set(hiddenLayerIds).size !== hiddenLayerIds.length
  ) {
    throw new Error("Il progetto contiene livelli nascosti non validi.");
  }

  const parsedSectionAlignments: SectionAlignmentOverrides = {};
  const activeSections = new Set(sections as SectionId[]);
  if (version >= 3 && !isRecord(value.sectionAlignments)) {
    throw new Error("Il progetto contiene allineamenti di sezione non validi.");
  } else if (version >= 3 && isRecord(value.sectionAlignments)) {
    for (const [sectionId, alignmentValue] of Object.entries(value.sectionAlignments)) {
      if (!activeSections.has(sectionId as SectionId)) {
        throw new Error("Il progetto contiene allineamenti di sezione non validi.");
      }

      if (version === 3) {
        if (
          typeof alignmentValue !== "string" ||
          !sectionAlignmentValues.has(alignmentValue as SectionTextAlignment)
        ) {
          throw new Error("Il progetto contiene allineamenti di sezione non validi.");
        }
        parsedSectionAlignments[sectionId as SectionId] = { desktop: alignmentValue as SectionTextAlignment };
        continue;
      }

      if (!isRecord(alignmentValue)) {
        throw new Error("Il progetto contiene allineamenti di sezione non validi.");
      }
      for (const [device, alignment] of Object.entries(alignmentValue)) {
        if (
          !deviceIds.has(device as Device) ||
          typeof alignment !== "string" ||
          !sectionAlignmentValues.has(alignment as SectionTextAlignment)
        ) {
          throw new Error("Il progetto contiene allineamenti di sezione non validi.");
        }
        const overrides = parsedSectionAlignments[sectionId as SectionId] ?? {};
        overrides[device as Device] = alignment as SectionTextAlignment;
        parsedSectionAlignments[sectionId as SectionId] = overrides;
      }
    }
  }

  const parsedSectionStyles: SectionStyleOverrides = {};
  const parsedButtonLinks: ButtonLinkTargets = {};
  const parsedSectionImages: VisualEditorState["sectionImages"] = {};
  if (version >= 5) {
    if (!isRecord(value.sectionStyles) || !isRecord(value.buttonLinks)) {
      throw new Error("Il progetto contiene impostazioni visuali di sezione non valide.");
    }

    if (version >= 6) {
      if (!isRecord(value.sectionImages)) {
        throw new Error("Il progetto contiene riferimenti a immagini di sezione non validi.");
      }
      for (const [sectionId, imageValue] of Object.entries(value.sectionImages)) {
        if (
          !activeSections.has(sectionId as SectionId) ||
          !isRecord(imageValue) ||
          typeof imageValue.assetId !== "string" ||
          !/^[a-zA-Z0-9-]{1,128}$/.test(imageValue.assetId) ||
          typeof imageValue.altText !== "string"
        ) {
          throw new Error("Il progetto contiene riferimenti a immagini di sezione non validi.");
        }
        parsedSectionImages[sectionId as SectionId] = {
          assetId: imageValue.assetId,
          altText: imageValue.altText,
        };
      }
    }

    for (const [sectionId, styleValue] of Object.entries(value.sectionStyles)) {
      if (!activeSections.has(sectionId as SectionId) || !isRecord(styleValue)) {
        throw new Error("Il progetto contiene impostazioni visuali di sezione non valide.");
      }

      const parsedStyle: NonNullable<SectionStyleOverrides[SectionId]> = {};
      if (
        styleValue.background !== undefined &&
        (typeof styleValue.background !== "string" ||
          !sectionBackgroundValues.has(styleValue.background as SectionBackground))
      ) {
        throw new Error("Il progetto contiene uno sfondo di sezione non valido.");
      }
      if (
        styleValue.spacing !== undefined &&
        (typeof styleValue.spacing !== "string" ||
          !sectionSpacingValues.has(styleValue.spacing as SectionSpacing))
      ) {
        throw new Error("Il progetto contiene una spaziatura di sezione non valida.");
      }
      if (Object.keys(styleValue).some((key) => key !== "background" && key !== "spacing")) {
        throw new Error("Il progetto contiene impostazioni visuali di sezione non valide.");
      }
      if (styleValue.background !== undefined) {
        parsedStyle.background = styleValue.background as SectionBackground;
      }
      if (styleValue.spacing !== undefined) {
        parsedStyle.spacing = styleValue.spacing as SectionSpacing;
      }
      parsedSectionStyles[sectionId as SectionId] = parsedStyle;
    }

    for (const [sectionId, target] of Object.entries(value.buttonLinks)) {
      if (
        !activeSections.has(sectionId as SectionId) ||
        !sectionDefinitions[sectionId as SectionId].fields.some((field) => field === "button") ||
        typeof target !== "string" ||
        !isSafeLinkTarget(target)
      ) {
        throw new Error("Il progetto contiene una destinazione di collegamento non valida.");
      }
      parsedButtonLinks[sectionId as SectionId] = target;
    }
  }

  const sectionContent: ProjectContent["sections"] = {};
  for (const [sectionId, sectionValue] of Object.entries(content.sections)) {
    if (!sectionIds.has(sectionId) || !isRecord(sectionValue)) {
      throw new Error("Il progetto contiene contenuti di sezione non validi.");
    }

    const parsed: SectionContent = {};
    for (const [key, fieldValue] of Object.entries(sectionValue)) {
      if (!contentKeys.includes(key as ContentKey) || typeof fieldValue !== "string") {
        throw new Error("Il progetto contiene un campo di contenuto non valido.");
      }
      parsed[key as ContentKey] = fieldValue;
    }
    sectionContent[sectionId as SectionId] = parsed;
  }

  return {
    activity: activity as ActivityId | "",
    startMode: startMode as VisualEditorState["startMode"],
    sections: sections as SectionId[],
    hiddenLayerIds: hiddenLayerIds as string[],
    sectionAlignments: parsedSectionAlignments,
    sectionStyles: parsedSectionStyles,
    buttonLinks: parsedButtonLinks,
    sectionImages: parsedSectionImages,
    content: { brand: content.brand, sections: sectionContent },
    theme: theme as Theme,
    layout,
  };
}

function decodeText(data: Uint8Array, label: string) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch (error) {
    throw new Error(`Il file "${label}" non contiene testo UTF-8 valido.`, { cause: error });
  }
}

function assertUniqueProjectFileNames(code: EditableCode, images: ProjectImageAsset[]) {
  const names = [
    code.htmlName,
    ...code.css.map((asset) => asset.name),
    ...code.js.map((asset) => asset.name),
    ...images.map((image) => image.name),
  ];
  const seen = new Set<string>();
  for (const name of names) {
    if (!isSafeAssetName(name)) {
      throw new Error(`Il nome file "${name}" non è valido per il progetto.`);
    }
    const key = name.toLocaleLowerCase("en");
    if (seen.has(key)) {
      throw new Error(`Il nome file "${name}" è duplicato nel progetto.`);
    }
    seen.add(key);
  }
}

function getAssetContent(
  files: Record<string, Uint8Array>,
  reference: unknown,
  label: string,
  expectedPath: string,
): ProjectAsset {
  if (
    !isRecord(reference) ||
    !isSafeAssetName(reference.name) ||
    reference.path !== expectedPath
  ) {
    throw new Error(`Il riferimento al file ${label} non è valido.`);
  }
  const data = files[reference.path];
  if (!data) {
    throw new Error(`Il file ${label} indicato nel progetto non è presente.`);
  }
  return { name: reference.name, content: decodeText(data, reference.name) };
}

function getImageAssets(value: unknown, files: Record<string, Uint8Array>, version: number) {
  if (version < 6) {
    return [] as ProjectImageAsset[];
  }
  if (!Array.isArray(value) || value.length > maxImageAssets) {
    throw new Error("Il progetto contiene troppe immagini o un elenco non valido.");
  }

  const ids = new Set<string>();
  const names = new Set<string>();
  return value.map((reference): ProjectImageAsset => {
    if (
      !isRecord(reference) ||
      typeof reference.id !== "string" ||
      !/^[a-zA-Z0-9-]{1,128}$/.test(reference.id) ||
      typeof reference.name !== "string" ||
      !isSafeAssetName(reference.name) ||
      typeof reference.mimeType !== "string" ||
      getImageMimeType(reference.name) !== reference.mimeType
    ) {
      throw new Error("Il progetto contiene una risorsa immagine non valida.");
    }

    const id = reference.id;
    const name = reference.name;
    const mimeType = reference.mimeType as ImageMimeType;
    const path = `files/images/${id}.${getImageExtension(mimeType)}`;
    if (reference.path !== path || ids.has(id) || names.has(name.toLocaleLowerCase("en"))) {
      throw new Error("Il progetto contiene riferimenti o nomi immagine duplicati o non validi.");
    }
    const content = files[path];
    if (!content) throw new Error(`L'immagine "${name}" indicata nel progetto non è presente.`);
    ids.add(id);
    names.add(name.toLocaleLowerCase("en"));
    return validateImageAsset({ id, name, mimeType, content });
  });
}

function parseManifest(value: unknown, files: Record<string, Uint8Array>): HstudioProject {
  if (
    !isRecord(value) ||
    value.format !== formatName ||
    typeof value.version !== "number" ||
    !supportedFormatVersions.has(value.version) ||
    typeof value.mode !== "string" ||
    !codeModes.has(value.mode as EditorMode) ||
    !isRecord(value.code) ||
    !Array.isArray(value.code.css) ||
    !Array.isArray(value.code.js)
  ) {
    throw new Error("Formato progetto non supportato o manifest non valido.");
  }

  const visual = validateVisualState(value.visual, value.version);
  const images = getImageAssets(value.images, files, value.version);
  const imageIds = new Set(images.map((image) => image.id));
  for (const image of Object.values(visual.sectionImages)) {
    if (!image || !imageIds.has(image.assetId) || !image.altText.trim()) {
      throw new Error("Ogni immagine assegnata a una sezione deve esistere e avere un testo alternativo.");
    }
  }
  const html = getAssetContent(files, value.code.html, "HTML", "files/html/main.html");
  const css = value.code.css.map((asset, index) =>
    getAssetContent(files, asset, `CSS ${index + 1}`, `files/css/${index}.css`),
  );
  const js = value.code.js.map((asset, index) =>
    getAssetContent(files, asset, `JavaScript ${index + 1}`, `files/js/${index}.js`),
  );
  const references = [
    isRecord(value.code.html) ? value.code.html.path : "",
    ...value.code.css.map((asset) => isRecord(asset) ? asset.path : ""),
    ...value.code.js.map((asset) => isRecord(asset) ? asset.path : ""),
  ];

  if (references.some((path) => typeof path !== "string" || !path.startsWith("files/"))) {
    throw new Error("Il manifest contiene percorsi di file non validi.");
  }
  if (new Set(references).size !== references.length) {
    throw new Error("Il manifest riutilizza lo stesso percorso per più file.");
  }

  const imagePaths = images.map((image) => `files/images/${image.id}.${getImageExtension(image.mimeType)}`);
  const expectedPaths = new Set([manifestPath, ...references as string[], ...imagePaths]);
  if (Object.keys(files).some((path) => !expectedPaths.has(path)) || expectedPaths.size !== Object.keys(files).length) {
    throw new Error("L'archivio contiene file non dichiarati nel manifest.");
  }

  const code: EditableCode = { html: html.content, htmlName: html.name, css, js };
  assertUniqueProjectFileNames(code, images);
  getProjectExportFiles(code, images);

  return {
    mode: value.mode as EditorMode,
    visual,
    code,
    images,
  };
}

function createManifest(
  project: HstudioProject,
  references: HstudioManifest["code"],
  images: HstudioManifest["images"],
): HstudioManifest {
  return {
    format: formatName,
    version: formatVersion,
    mode: project.mode,
    visual: project.visual,
    code: references,
    images,
  };
}

function assertArchiveSize(files: ProjectExportFile[]) {
  let totalBytes = 0;
  for (const file of files) {
    const size = typeof file.content === "string" ? new TextEncoder().encode(file.content).byteLength : file.content.byteLength;
    if (file.name === manifestPath && size > maxManifestBytes) {
      throw new Error("Il manifest supera il limite consentito.");
    }
    if (file.name !== manifestPath && size > maxImageAssetBytes) {
      throw new Error(`Il file "${file.name}" supera il limite di 20 MB.`);
    }
    totalBytes += size;
  }
  if (totalBytes > maxProjectBytes) {
    throw new Error("Il progetto supera il limite di 150 MB non compressi.");
  }
}

export async function createHstudioArchive(project: HstudioProject) {
  if (project.images.length > maxImageAssets) {
    throw new Error("Il progetto supera il limite di 200 immagini.");
  }
  const images = project.images.map(validateImageAsset);
  const imageIds = new Set<string>();
  const imageNames = new Set<string>();
  for (const image of images) {
    const nameKey = image.name.toLocaleLowerCase("en");
    if (imageIds.has(image.id) || imageNames.has(nameKey)) {
      throw new Error("Il progetto contiene immagini con ID o nome duplicato.");
    }
    imageIds.add(image.id);
    imageNames.add(nameKey);
  }
  assertUniqueProjectFileNames(project.code, images);
  const imageAssetIds = new Set(images.map((image) => image.id));
  for (const image of Object.values(project.visual.sectionImages)) {
    if (!image || !imageAssetIds.has(image.assetId) || !image.altText.trim()) {
      throw new Error("Ogni immagine assegnata a una sezione deve esistere e avere un testo alternativo.");
    }
  }

  const files: ProjectExportFile[] = [];
  const htmlPath = "files/html/main.html";
  const cssReferences = project.code.css.map((asset, index) => ({
    name: asset.name,
    path: `files/css/${index}.css`,
  }));
  const jsReferences = project.code.js.map((asset, index) => ({
    name: asset.name,
    path: `files/js/${index}.js`,
  }));
  const references = {
    html: { name: project.code.htmlName || "index.html", path: htmlPath },
    css: cssReferences,
    js: jsReferences,
  };
  const imageReferences = images.map((image) => ({
    id: image.id,
    name: image.name,
    mimeType: image.mimeType,
    path: `files/images/${image.id}.${getImageExtension(image.mimeType)}`,
  }));

  files.push({ name: htmlPath, content: project.code.html, mimeType: "text/html;charset=utf-8" });
  files.push(...project.code.css.map((asset, index) => ({
    name: cssReferences[index].path,
    content: asset.content,
    mimeType: "text/css;charset=utf-8",
  })));
  files.push(...project.code.js.map((asset, index) => ({
    name: jsReferences[index].path,
    content: asset.content,
    mimeType: "text/javascript;charset=utf-8",
  })));
  files.push(...images.map((image, index) => ({
    name: imageReferences[index].path,
    content: image.content,
    mimeType: image.mimeType,
  })));
  files.push({
    name: manifestPath,
    content: JSON.stringify(createManifest({ ...project, images }, references, imageReferences)),
    mimeType: "application/json;charset=utf-8",
  });
  assertArchiveSize(files);

  const archive = await createProjectZip(files);
  if (archive.byteLength > maxProjectArchiveBytes) {
    throw new Error("Il progetto supera il limite di 150 MB compressi.");
  }
  return archive;
}

export async function readHstudioProject(file: File): Promise<HstudioProject> {
  if (!file.name.toLocaleLowerCase("en").endsWith(".hstudio")) {
    throw new Error("Seleziona un file progetto con estensione .hstudio.");
  }
  if (file.size > maxProjectArchiveBytes) {
    throw new Error("Il file .hstudio supera il limite di 150 MB compressi.");
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    throw new Error(`Non è stato possibile leggere "${file.name}".`, { cause: error });
  }

  const seenPaths = new Set<string>();
  let totalBytes = 0;
  let archiveError = "";
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (entry) => {
        if (
          entry.name !== manifestPath &&
          (!entry.name.startsWith("files/") ||
            entry.name.endsWith("/") ||
            entry.name.split("/").some((part) => !part || part === "." || part === ".." || /[\\:\u0000-\u001f]/.test(part)))
        ) {
          archiveError = "L'archivio contiene un percorso non consentito.";
          return false;
        }
        if (seenPaths.has(entry.name)) {
          archiveError = "L'archivio contiene percorsi duplicati.";
          return false;
        }
        if (seenPaths.size >= maxArchiveEntries) {
          archiveError = "L'archivio contiene troppi file.";
          return false;
        }
        seenPaths.add(entry.name);
        if (!Number.isSafeInteger(entry.originalSize) || entry.originalSize < 0) {
          archiveError = "L'archivio contiene una dimensione file non valida.";
          return false;
        }
        if (entry.name === manifestPath && entry.originalSize > maxManifestBytes) {
          archiveError = "Il manifest supera il limite consentito.";
          return false;
        }
        if (entry.name !== manifestPath && entry.originalSize > maxImageAssetBytes) {
          archiveError = `Il file "${entry.name}" supera il limite di 20 MB.`;
          return false;
        }
        totalBytes += entry.originalSize;
        if (totalBytes > maxProjectBytes) {
          archiveError = "Il progetto supera il limite di 150 MB non compressi.";
          return false;
        }
        return true;
      },
    });
  } catch (error) {
    throw new Error("L'archivio .hstudio è danneggiato o non valido.", { cause: error });
  }

  if (archiveError) throw new Error(archiveError);
  const manifestData = files[manifestPath];
  if (!manifestData) throw new Error("Il file .hstudio non contiene il manifest del progetto.");

  let manifest: unknown;
  try {
    manifest = JSON.parse(decodeText(manifestData, "manifest.json")) as unknown;
  } catch (error) {
    throw new Error("Il manifest del progetto non è un JSON valido.", { cause: error });
  }

  return parseManifest(manifest, files);
}

import { unzipSync } from "fflate";
import {
  activities,
  sectionDefinitions,
  type ActivityId,
  type ContentKey,
  type Device,
  type EditableCode,
  type ImageMimeType,
  type EditorMode,
  type LayerTextColor,
  type LayerTextSize,
  type LayerTextStyles,
  type LayerStyleId,
  type SectionBackground,
  type SectionBackgrounds,
  type SectionButtonLinks,
  type SectionButtonLink,
  type ProjectAsset,
  type ProjectImageAsset,
  type ProjectContent,
  type SectionContent,
  type SectionAlignmentOverrides,
  type SectionFieldOrders,
  type SectionSpacingOverrides,
  type SectionId,
  type SectionSpacing,
  type SectionImages,
  type SectionTextAlignment,
  type Theme,
  type VisualEditorState,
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
import { isSafeLinkHref } from "@/lib/safe-link";
import {
  maxSavedTemplates,
  maxTemplateNameLength,
  type CustomTemplate,
} from "@/lib/template-library";

const formatName = "hstudio";
const formatVersion = 11;
const supportedFormatVersions = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, formatVersion]);
const manifestPath = "manifest.json";
const contentKeys: ContentKey[] = ["title", "body", "button"];
const activityIds = new Set(activities.map((activity) => activity.id));
const sectionIds = new Set(Object.keys(sectionDefinitions));
const themeIds = new Set<Theme>(["navy", "olive", "plum"]);
const sectionAlignmentValues = new Set<SectionTextAlignment>(["left", "center", "right"]);
const sectionSpacingValues = new Set<SectionSpacing>(["compact", "comfortable", "spacious"]);
const layerTextColorValues = new Set<LayerTextColor>(["ink", "muted", "accent", "light"]);
const layerTextSizeValues = new Set<LayerTextSize>(["small", "normal", "large"]);
const sectionBackgroundValues = new Set<SectionBackground>(["paper", "ink", "accent"]);
const deviceIds = new Set<Device>(["desktop", "tablet", "phone"]);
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
  customTemplates: CustomTemplate[];
};

export type HstudioProject = {
  mode: EditorMode;
  visual: VisualEditorState;
  code: EditableCode;
  images: ProjectImageAsset[];
  customTemplates: CustomTemplate[];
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
    (version >= 11 && typeof value.metaDescription !== "string") ||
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

  const lockedLayerIds = version >= 8 ? value.lockedLayerIds : [];
  if (
    !Array.isArray(lockedLayerIds) ||
    lockedLayerIds.some((id) => typeof id !== "string" || !hideableLayerIds.has(id)) ||
    new Set(lockedLayerIds).size !== lockedLayerIds.length
  ) {
    throw new Error("Il progetto contiene livelli bloccati non validi.");
  }

  const activeSections = new Set(sections as SectionId[]);
  const sectionBackgrounds: SectionBackgrounds = {};
  const sourceBackgrounds = version >= 9 ? value.sectionBackgrounds : {};
  if (version >= 9 && !isRecord(sourceBackgrounds)) {
    throw new Error("Il progetto contiene sfondi di sezione non validi.");
  } else if (isRecord(sourceBackgrounds)) {
    for (const [sectionId, background] of Object.entries(sourceBackgrounds)) {
      if (
        !activeSections.has(sectionId as SectionId) ||
        typeof background !== "string" ||
        !sectionBackgroundValues.has(background as SectionBackground)
      ) {
        throw new Error("Il progetto contiene sfondi di sezione non validi.");
      }
      sectionBackgrounds[sectionId as SectionId] = background as SectionBackground;
    }
  }

  const sectionButtonLinks: SectionButtonLinks = {};
  const sourceButtonLinks = version >= 9 ? value.sectionButtonLinks : {};
  if (version >= 9 && !isRecord(sourceButtonLinks)) {
    throw new Error("Il progetto contiene collegamenti dei pulsanti non validi.");
  } else if (isRecord(sourceButtonLinks)) {
    for (const [sectionId, linkValue] of Object.entries(sourceButtonLinks)) {
      if (
        !activeSections.has(sectionId as SectionId) ||
        !sectionDefinitions[sectionId as SectionId].fields.some((field) => field === "button") ||
        !isRecord(linkValue) ||
        Object.keys(linkValue).length !== 2 ||
        typeof linkValue.href !== "string" ||
        !isSafeLinkHref(linkValue.href) ||
        typeof linkValue.openInNewTab !== "boolean"
      ) {
        throw new Error("Il progetto contiene collegamenti dei pulsanti non validi.");
      }
      sectionButtonLinks[sectionId as SectionId] = {
        href: linkValue.href.trim(),
        openInNewTab: linkValue.openInNewTab,
      } satisfies SectionButtonLink;
    }
  }

  const parsedSectionAlignments: SectionAlignmentOverrides = {};
  const parsedSectionSpacings: SectionSpacingOverrides = {};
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

  if (version >= 5 && !isRecord(value.sectionSpacings)) {
    throw new Error("Il progetto contiene spaziature di sezione non valide.");
  } else if (version >= 5 && isRecord(value.sectionSpacings)) {
    for (const [sectionId, spacingValue] of Object.entries(value.sectionSpacings)) {
      if (!activeSections.has(sectionId as SectionId) || !isRecord(spacingValue)) {
        throw new Error("Il progetto contiene spaziature di sezione non valide.");
      }
      for (const [device, spacing] of Object.entries(spacingValue)) {
        if (
          !deviceIds.has(device as Device) ||
          typeof spacing !== "string" ||
          !sectionSpacingValues.has(spacing as SectionSpacing)
        ) {
          throw new Error("Il progetto contiene spaziature di sezione non valide.");
        }
        const overrides = parsedSectionSpacings[sectionId as SectionId] ?? {};
        overrides[device as Device] = spacing as SectionSpacing;
        parsedSectionSpacings[sectionId as SectionId] = overrides;
      }
    }
  }

  const parsedSectionFieldOrders: SectionFieldOrders = {};
  if (version >= 6 && !isRecord(value.sectionFieldOrders)) {
    throw new Error("Il progetto contiene ordini dei livelli non validi.");
  } else if (version >= 6 && isRecord(value.sectionFieldOrders)) {
    for (const [sectionId, order] of Object.entries(value.sectionFieldOrders)) {
      if (!activeSections.has(sectionId as SectionId) || !Array.isArray(order)) {
        throw new Error("Il progetto contiene ordini dei livelli non validi.");
      }
      const fields = sectionDefinitions[sectionId as SectionId].fields;
      const availableFields = new Set<ContentKey>(fields);
      if (
        order.length !== fields.length ||
        order.some((field) => typeof field !== "string" || !availableFields.has(field as ContentKey)) ||
        new Set(order).size !== order.length
      ) {
        throw new Error("Il progetto contiene ordini dei livelli non validi.");
      }
      parsedSectionFieldOrders[sectionId as SectionId] = order as ContentKey[];
    }
  }

  const parsedLayerTextStyles: LayerTextStyles = {};
  const availableLayerStyleIds = new Set(getHideableLayerIds(sections as SectionId[]));
  if (version >= 7 && !isRecord(value.layerTextStyles)) {
    throw new Error("Il progetto contiene stili dei livelli non validi.");
  } else if (version >= 7 && isRecord(value.layerTextStyles)) {
    for (const [layerId, styleValue] of Object.entries(value.layerTextStyles)) {
      if (!availableLayerStyleIds.has(layerId) || !isRecord(styleValue) || Object.keys(styleValue).length === 0) {
        throw new Error("Il progetto contiene stili dei livelli non validi.");
      }

      const style: LayerTextStyles[LayerStyleId] = {};
      for (const [property, propertyValue] of Object.entries(styleValue)) {
        if (property === "color" && typeof propertyValue === "string" && layerTextColorValues.has(propertyValue as LayerTextColor)) {
          style.color = propertyValue as LayerTextColor;
        } else if (property === "size" && typeof propertyValue === "string" && layerTextSizeValues.has(propertyValue as LayerTextSize)) {
          style.size = propertyValue as LayerTextSize;
        } else {
          throw new Error("Il progetto contiene stili dei livelli non validi.");
        }
      }
      parsedLayerTextStyles[layerId as LayerStyleId] = style;
    }
  }

  const parsedSectionImages: SectionImages = {};
  const sourceImages = version >= 10 ? value.sectionImages : {};
  if (version >= 10 && !isRecord(sourceImages)) {
    throw new Error("Il progetto contiene riferimenti a immagini di sezione non validi.");
  } else if (isRecord(sourceImages)) {
    for (const [sectionId, imageValue] of Object.entries(sourceImages)) {
      if (
        !activeSections.has(sectionId as SectionId) ||
        !isRecord(imageValue) ||
        Object.keys(imageValue).length !== 2 ||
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
    metaDescription: version >= 11 ? value.metaDescription as string : "",
    sections: sections as SectionId[],
    hiddenLayerIds: hiddenLayerIds as string[],
    lockedLayerIds: lockedLayerIds as string[],
    sectionAlignments: parsedSectionAlignments,
    sectionBackgrounds,
    sectionButtonLinks,
    sectionSpacings: parsedSectionSpacings,
    sectionFieldOrders: parsedSectionFieldOrders,
    layerTextStyles: parsedLayerTextStyles,
    sectionImages: parsedSectionImages,
    content: { brand: content.brand, sections: sectionContent },
    theme: theme as Theme,
    layout,
  };
}

function validateCustomTemplates(value: unknown, version: number): CustomTemplate[] {
  if (version < 11) return [];
  if (!Array.isArray(value) || value.length > maxSavedTemplates) {
    throw new Error("Il progetto contiene troppi template personali o un elenco non valido.");
  }

  const ids = new Set<string>();
  const names = new Set<string>();
  return value.map((templateValue): CustomTemplate => {
    if (
      !isRecord(templateValue) ||
      typeof templateValue.id !== "string" ||
      !/^[a-zA-Z0-9-]{1,128}$/.test(templateValue.id) ||
      typeof templateValue.name !== "string" ||
      !templateValue.name.trim() ||
      templateValue.name.length > maxTemplateNameLength ||
      /[\u0000-\u001f\u007f]/.test(templateValue.name) ||
      (templateValue.kind !== "page" && templateValue.kind !== "sections") ||
      ids.has(templateValue.id) ||
      names.has(templateValue.name.trim().toLocaleLowerCase("it"))
    ) {
      throw new Error("Il progetto contiene un template personale non valido.");
    }

    const visual = validateVisualState(templateValue.visual, version);
    if (templateValue.kind === "sections" && visual.sections.length === 0) {
      throw new Error("Il progetto contiene un template senza sezioni.");
    }
    ids.add(templateValue.id);
    names.add(templateValue.name.trim().toLocaleLowerCase("it"));
    return {
      id: templateValue.id,
      name: templateValue.name.trim(),
      kind: templateValue.kind,
      visual,
    };
  });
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
  if (version < 10) {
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
    if (!image || !imageIds.has(image.assetId)) {
      throw new Error("Ogni immagine assegnata a una sezione deve esistere.");
    }
  }
  const customTemplates = validateCustomTemplates(value.customTemplates, value.version);
  for (const template of customTemplates) {
    for (const image of Object.values(template.visual.sectionImages)) {
      if (!image || !imageIds.has(image.assetId)) {
        throw new Error("Un template personale fa riferimento a un'immagine non valida.");
      }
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
    customTemplates,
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
    customTemplates: project.customTemplates,
  };
}

function assertArchiveSize(files: ProjectExportFile[]) {
  if (files.length > maxArchiveEntries) {
    throw new Error("L'archivio contiene troppi file.");
  }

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
    throw new Error("Il progetto supera il limite di 100 MB non compressi.");
  }
}

function assertCompressedArchiveEntries(archive: Uint8Array) {
  let archiveError = "";
  let entryCount = 0;
  try {
    unzipSync(archive, {
      filter: (entry) => {
        if (archiveError) return false;
        entryCount += 1;
        if (entryCount > maxArchiveEntries) {
          archiveError = "L'archivio contiene troppi file.";
          return false;
        }
        if (!Number.isSafeInteger(entry.size) || entry.size < 0) {
          archiveError = "L'archivio contiene una dimensione compressa non valida.";
          return false;
        }
        const maxEntryBytes = entry.name === manifestPath ? maxManifestBytes : maxImageAssetBytes;
        if (entry.size > maxEntryBytes) {
          archiveError = entry.name === manifestPath
            ? "Il manifest supera il limite consentito."
            : `Il file "${entry.name}" supera il limite di 20 MB compressi.`;
          return false;
        }
        return false;
      },
    });
  } catch (error) {
    throw new Error("L'archivio .hstudio creato non è valido.", { cause: error });
  }
  if (archiveError) throw new Error(archiveError);
}

export async function createHstudioArchive(project: HstudioProject) {
  if (project.images.length > maxImageAssets) {
    throw new Error("Il progetto supera il limite di 200 immagini.");
  }
  const images = project.images.map(validateImageAsset);
  const customTemplates = validateCustomTemplates(project.customTemplates, formatVersion);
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
    if (!image || !imageAssetIds.has(image.assetId)) {
      throw new Error("Ogni immagine assegnata a una sezione deve esistere.");
    }
  }
  for (const template of customTemplates) {
    for (const image of Object.values(template.visual.sectionImages)) {
      if (!image || !imageAssetIds.has(image.assetId)) {
        throw new Error("Un template personale fa riferimento a un'immagine non valida.");
      }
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
    content: JSON.stringify(
      createManifest({ ...project, images, customTemplates }, references, imageReferences),
    ),
    mimeType: "application/json;charset=utf-8",
  });
  assertArchiveSize(files);

  const archive = await createProjectZip(files);
  if (archive.byteLength > maxProjectArchiveBytes) {
    throw new Error("Il progetto supera il limite di 100 MB compressi.");
  }
  assertCompressedArchiveEntries(archive);
  return archive;
}

export async function readHstudioProject(file: File): Promise<HstudioProject> {
  if (!file.name.toLocaleLowerCase("en").endsWith(".hstudio")) {
    throw new Error("Seleziona un file progetto con estensione .hstudio.");
  }
  if (file.size > maxProjectArchiveBytes) {
    throw new Error("Il file .hstudio supera il limite di 100 MB compressi.");
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    throw new Error(`Non è stato possibile leggere "${file.name}".`, { cause: error });
  }

  const seenPaths = new Set<string>();
  let totalBytes = 0;
  let entryCount = 0;
  let archiveError = "";
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (entry) => {
        if (entryCount >= maxArchiveEntries) {
          archiveError = "L'archivio contiene troppi file.";
          return false;
        }
        entryCount += 1;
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
        seenPaths.add(entry.name);
        if (
          !Number.isSafeInteger(entry.size) ||
          entry.size < 0 ||
          !Number.isSafeInteger(entry.originalSize) ||
          entry.originalSize < 0
        ) {
          archiveError = "L'archivio contiene una dimensione file non valida.";
          return false;
        }
        const maxEntryBytes = entry.name === manifestPath ? maxManifestBytes : maxImageAssetBytes;
        if (entry.size > maxEntryBytes) {
          archiveError = entry.name === manifestPath
            ? "Il manifest supera il limite consentito."
            : `Il file "${entry.name}" supera il limite di 20 MB compressi.`;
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
          archiveError = "Il progetto supera il limite di 100 MB non compressi.";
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

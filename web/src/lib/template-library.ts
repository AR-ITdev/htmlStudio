import {
  sectionDefinitions,
  type SectionId,
  type VisualEditorState,
} from "@/lib/studio-data";
import {
  pruneHiddenLayerIds,
  pruneLayerTextStyles,
  pruneLockedLayerIds,
  pruneSectionAlignments,
  pruneSectionBackgrounds,
  pruneSectionButtonLinks,
  pruneSectionFieldOrders,
  pruneSectionSpacings,
} from "@/lib/layer-model";

export const maxSavedTemplates = 50;
export const maxTemplateNameLength = 80;

export type CustomTemplate = {
  id: string;
  name: string;
  kind: "page" | "sections";
  visual: VisualEditorState;
};

export type TemplatePreset = {
  id: string;
  name: string;
  description: string;
  kind: "page" | "section";
  sections: SectionId[];
};

export type TemplateApplication = {
  kind: "page" | "section" | "sections";
  sections: SectionId[];
  visual?: VisualEditorState;
};

export const sectionTemplatePresets: TemplatePreset[] = Object.entries(sectionDefinitions).map(
  ([id, definition]) => ({
    id: `section-${id}`,
    name: definition.label,
    description: "Sezione pronta da personalizzare, senza contenuti dimostrativi.",
    kind: "section",
    sections: [id as SectionId],
  }),
);

export const pageTemplatePresets: TemplatePreset[] = [
  {
    id: "page-essential",
    name: "Presentazione essenziale",
    description: "Apertura, presentazione, servizi e contatti.",
    kind: "page",
    sections: ["hero", "about", "services", "contact"],
  },
  {
    id: "page-professional",
    name: "Professionista",
    description: "Apertura, presentazione, servizi, recensioni e contatti.",
    kind: "page",
    sections: ["hero", "about", "services", "testimonials", "contact"],
  },
  {
    id: "page-local-business",
    name: "Attività locale",
    description: "Apertura, presentazione, servizi, orari e contatti.",
    kind: "page",
    sections: ["hero", "about", "services", "hours", "contact"],
  },
  {
    id: "page-portfolio",
    name: "Portfolio creativo",
    description: "Apertura, progetti, presentazione e contatti.",
    kind: "page",
    sections: ["hero", "portfolio", "about", "contact"],
  },
];

export function createTemplateSnapshot(
  visual: VisualEditorState,
  sections: SectionId[],
  kind: CustomTemplate["kind"],
): VisualEditorState {
  const selectedSections = new Set(sections);
  const sectionContent = Object.fromEntries(
    Object.entries(visual.content.sections).filter(([sectionId]) =>
      selectedSections.has(sectionId as SectionId),
    ),
  );
  return {
    ...visual,
    sections: [...sections],
    metaDescription: kind === "page" ? visual.metaDescription : "",
    hiddenLayerIds: pruneHiddenLayerIds(visual.hiddenLayerIds, sections),
    lockedLayerIds: pruneLockedLayerIds(visual.lockedLayerIds, sections),
    sectionAlignments: pruneSectionAlignments(visual.sectionAlignments, sections),
    sectionBackgrounds: pruneSectionBackgrounds(visual.sectionBackgrounds, sections),
    sectionButtonLinks: pruneSectionButtonLinks(visual.sectionButtonLinks, sections),
    sectionSpacings: pruneSectionSpacings(visual.sectionSpacings, sections),
    sectionFieldOrders: pruneSectionFieldOrders(visual.sectionFieldOrders, sections),
    layerTextStyles: pruneLayerTextStyles(visual.layerTextStyles, sections),
    sectionImages: Object.fromEntries(
      Object.entries(visual.sectionImages).filter(([sectionId]) =>
        selectedSections.has(sectionId as SectionId),
      ),
    ),
    content: {
      brand: kind === "page" ? visual.content.brand : "",
      sections: sectionContent,
    },
  };
}

export function applyTemplateToVisual(
  current: VisualEditorState,
  template: TemplateApplication,
  operation: "insert" | "replace",
): { visual: VisualEditorState; skippedSections: SectionId[] } {
  const sourceVisual = template.visual;
  const templateSections = template.sections;

  if (operation === "replace" && template.kind === "page" && sourceVisual) {
    return {
      visual: {
        ...sourceVisual,
        sections: [...sourceVisual.sections],
        hiddenLayerIds: [...sourceVisual.hiddenLayerIds],
        lockedLayerIds: [...sourceVisual.lockedLayerIds],
        sectionAlignments: { ...sourceVisual.sectionAlignments },
        sectionBackgrounds: { ...sourceVisual.sectionBackgrounds },
        sectionButtonLinks: { ...sourceVisual.sectionButtonLinks },
        sectionSpacings: { ...sourceVisual.sectionSpacings },
        sectionFieldOrders: { ...sourceVisual.sectionFieldOrders },
        layerTextStyles: { ...sourceVisual.layerTextStyles },
        sectionImages: { ...sourceVisual.sectionImages },
        content: {
          brand: sourceVisual.content.brand,
          sections: { ...sourceVisual.content.sections },
        },
      },
      skippedSections: [],
    };
  }

  const skippedSections =
    operation === "insert"
      ? templateSections.filter((sectionId) => current.sections.includes(sectionId))
      : [];
  const sections =
    operation === "replace"
      ? [...templateSections]
      : [...current.sections, ...templateSections.filter((sectionId) => !current.sections.includes(sectionId))];
  const copiedSections =
    operation === "replace"
      ? templateSections
      : templateSections.filter((sectionId) => !current.sections.includes(sectionId));
  const metadataSource = sourceVisual ?? current;
  const nextContent = operation === "replace" ? {} : { ...current.content.sections };
  const nextSectionImages = operation === "replace" ? {} : { ...current.sectionImages };
  const nextSectionBackgrounds = operation === "replace" ? {} : { ...current.sectionBackgrounds };
  const nextSectionButtonLinks = operation === "replace" ? {} : { ...current.sectionButtonLinks };
  const nextSectionSpacings = operation === "replace" ? {} : { ...current.sectionSpacings };
  const nextSectionFieldOrders = operation === "replace" ? {} : { ...current.sectionFieldOrders };
  const nextSectionAlignments = operation === "replace" ? {} : { ...current.sectionAlignments };
  const nextHiddenLayerIds = operation === "replace" ? [] : [...current.hiddenLayerIds];
  const nextLockedLayerIds = operation === "replace" ? [] : [...current.lockedLayerIds];
  const nextLayerTextStyles = operation === "replace" ? {} : { ...current.layerTextStyles };

  for (const sectionId of copiedSections) {
    const sectionContent = metadataSource.content.sections[sectionId];
    if (sectionContent) nextContent[sectionId] = sectionContent;
    const sectionImage = metadataSource.sectionImages[sectionId];
    if (sectionImage) nextSectionImages[sectionId] = sectionImage;
    const sectionBackground = metadataSource.sectionBackgrounds[sectionId];
    if (sectionBackground) nextSectionBackgrounds[sectionId] = sectionBackground;
    const sectionButtonLink = metadataSource.sectionButtonLinks[sectionId];
    if (sectionButtonLink) nextSectionButtonLinks[sectionId] = sectionButtonLink;
    const sectionSpacing = metadataSource.sectionSpacings[sectionId];
    if (sectionSpacing) nextSectionSpacings[sectionId] = sectionSpacing;
    const sectionFieldOrder = metadataSource.sectionFieldOrders[sectionId];
    if (sectionFieldOrder) nextSectionFieldOrders[sectionId] = sectionFieldOrder;
    const sectionAlignment = metadataSource.sectionAlignments[sectionId];
    if (sectionAlignment) nextSectionAlignments[sectionId] = sectionAlignment;
    for (const [styleId, style] of Object.entries(metadataSource.layerTextStyles)) {
      if (styleId === `section:${sectionId}` || styleId.startsWith(`element:${sectionId}:`)) {
        nextLayerTextStyles[styleId as keyof typeof nextLayerTextStyles] = style;
      }
    }
    if (sourceVisual) {
      const sectionLayerPrefix = `section:${sectionId}`;
      const elementLayerPrefix = `element:${sectionId}:`;
      nextHiddenLayerIds.push(
        ...sourceVisual.hiddenLayerIds.filter(
          (id) => id === sectionLayerPrefix || id.startsWith(elementLayerPrefix),
        ),
      );
    }
  }

  const isReplacingPage = operation === "replace";
  const visual: VisualEditorState =
    sourceVisual && template.kind === "page" && isReplacingPage
      ? sourceVisual
      : {
          ...current,
          startMode: isReplacingPage
            ? sections.length ? "suggested" : "blank"
            : current.sections.length === 0 && sections.length > 0
              ? "suggested"
              : current.startMode,
          sections,
          hiddenLayerIds: pruneHiddenLayerIds([...new Set(nextHiddenLayerIds)], sections),
          lockedLayerIds: pruneLockedLayerIds([...new Set(nextLockedLayerIds)], sections),
          sectionAlignments: pruneSectionAlignments(nextSectionAlignments, sections),
          sectionBackgrounds: pruneSectionBackgrounds(nextSectionBackgrounds, sections),
          sectionButtonLinks: pruneSectionButtonLinks(nextSectionButtonLinks, sections),
          sectionSpacings: pruneSectionSpacings(nextSectionSpacings, sections),
          sectionFieldOrders: pruneSectionFieldOrders(nextSectionFieldOrders, sections),
          layerTextStyles: pruneLayerTextStyles(nextLayerTextStyles, sections),
          sectionImages: Object.fromEntries(
            Object.entries(nextSectionImages).filter(([sectionId]) =>
              sections.includes(sectionId as SectionId),
            ),
          ),
          content: {
            brand: current.content.brand,
            sections: nextContent,
          },
        };

  return { visual, skippedSections };
}

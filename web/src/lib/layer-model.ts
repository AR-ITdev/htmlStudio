import {
  fieldLabels,
  sectionDefinitions,
  type SectionAlignmentOverrides,
  type SectionBackgrounds,
  type SectionButtonLinks,
  type SectionFieldOrders,
  type SectionSpacingOverrides,
  type ContentKey,
  type LayerStyleId,
  type LayerTextStyles,
  type SectionId,
  type SectionImages,
} from "@/lib/studio-data";

export type LayerNode = {
  id: string;
  kind: "page" | "section" | "element";
  label: string;
  styleId?: LayerStyleId;
  sectionId?: SectionId;
  field?: ContentKey;
  children?: LayerNode[];
};

export function getOrderedSectionFields(
  sectionId: SectionId,
  sectionFieldOrders: SectionFieldOrders,
) {
  const fields = sectionDefinitions[sectionId].fields;
  const availableFields = new Set<ContentKey>(fields);
  const seen = new Set<ContentKey>();
  const ordered = (sectionFieldOrders[sectionId] ?? []).filter((field) => {
    if (!availableFields.has(field) || seen.has(field)) return false;
    seen.add(field);
    return true;
  });
  return [...ordered, ...fields.filter((field) => !seen.has(field))];
}

export function createLayerTree(
  sections: SectionId[],
  sectionFieldOrders: SectionFieldOrders = {},
): LayerNode {
  return {
    id: "page",
    kind: "page",
    label: "Pagina",
    children: [
      {
        id: "element:brand",
        styleId: "element:brand",
        kind: "element",
        label: "Nome dell'attività",
      },
      ...sections.map((sectionId) => {
        const definition = sectionDefinitions[sectionId];
        return {
          id: `section:${sectionId}`,
          styleId: `section:${sectionId}` as LayerStyleId,
          kind: "section" as const,
          label: definition.label,
          sectionId,
          children: getOrderedSectionFields(sectionId, sectionFieldOrders).map((field) => ({
            id: `element:${sectionId}:${field}`,
            styleId: `element:${sectionId}:${field}` as LayerStyleId,
            kind: "element" as const,
            label: `${fieldLabels[field]} · ${definition.label}`,
            sectionId,
            field,
          })),
        };
      }),
    ],
  };
}

export function getHideableLayerIds(sections: SectionId[]) {
  const ids: string[] = [];
  const visit = (node: LayerNode) => {
    if (node.kind !== "page") ids.push(node.id);
    node.children?.forEach(visit);
  };
  createLayerTree(sections).children?.forEach(visit);
  return ids;
}

export function pruneHiddenLayerIds(hiddenLayerIds: string[], sections: SectionId[]) {
  const availableIds = new Set(getHideableLayerIds(sections));
  return hiddenLayerIds.filter((id) => availableIds.has(id));
}

export function pruneLockedLayerIds(lockedLayerIds: string[], sections: SectionId[]) {
  const availableIds = new Set(getHideableLayerIds(sections));
  return lockedLayerIds.filter((id) => availableIds.has(id));
}

export function pruneSectionAlignments(
  sectionAlignments: SectionAlignmentOverrides,
  sections: SectionId[],
) {
  const retained: SectionAlignmentOverrides = {};
  for (const sectionId of sections) {
    const alignment = sectionAlignments[sectionId];
    if (alignment) retained[sectionId] = alignment;
  }
  return retained;
}

export function pruneSectionSpacings(
  sectionSpacings: SectionSpacingOverrides,
  sections: SectionId[],
) {
  const retained: SectionSpacingOverrides = {};
  for (const sectionId of sections) {
    const spacing = sectionSpacings[sectionId];
    if (spacing) retained[sectionId] = spacing;
  }
  return retained;
}

export function pruneSectionBackgrounds(
  sectionBackgrounds: SectionBackgrounds,
  sections: SectionId[],
) {
  const retained: SectionBackgrounds = {};
  for (const sectionId of sections) {
    const background = sectionBackgrounds[sectionId];
    if (background) retained[sectionId] = background;
  }
  return retained;
}

export function pruneSectionButtonLinks(
  sectionButtonLinks: SectionButtonLinks,
  sections: SectionId[],
) {
  const retained: SectionButtonLinks = {};
  for (const sectionId of sections) {
    const link = sectionButtonLinks[sectionId];
    if (link) retained[sectionId] = link;
  }
  return retained;
}

export function pruneSectionImages(sectionImages: SectionImages, sections: SectionId[]) {
  const retained: SectionImages = {};
  for (const sectionId of sections) {
    const image = sectionImages[sectionId];
    if (image) retained[sectionId] = image;
  }
  return retained;
}

export function pruneSectionFieldOrders(
  sectionFieldOrders: SectionFieldOrders,
  sections: SectionId[],
) {
  const retained: SectionFieldOrders = {};
  for (const sectionId of sections) {
    const order = sectionFieldOrders[sectionId];
    if (order) retained[sectionId] = order;
  }
  return retained;
}

export function pruneLayerTextStyles(
  layerTextStyles: LayerTextStyles,
  sections: SectionId[],
) {
  const availableStyleIds = new Set<LayerStyleId>();
  const visit = (node: LayerNode) => {
    if (node.styleId) availableStyleIds.add(node.styleId);
    node.children?.forEach(visit);
  };
  visit(createLayerTree(sections));

  const retained: LayerTextStyles = {};
  for (const [styleId, style] of Object.entries(layerTextStyles)) {
    if (availableStyleIds.has(styleId as LayerStyleId)) {
      retained[styleId as LayerStyleId] = style;
    }
  }
  return retained;
}

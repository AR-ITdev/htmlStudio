import {
  fieldLabels,
  sectionDefinitions,
  type SectionAlignmentOverrides,
  type SectionFieldOrders,
  type SectionSpacingOverrides,
  type ContentKey,
  type SectionId,
} from "@/lib/studio-data";

export type LayerNode = {
  id: string;
  kind: "page" | "section" | "element";
  label: string;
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
      { id: "element:brand", kind: "element", label: "Nome dell'attività" },
      ...sections.map((sectionId) => {
        const definition = sectionDefinitions[sectionId];
        return {
          id: `section:${sectionId}`,
          kind: "section" as const,
          label: definition.label,
          children: getOrderedSectionFields(sectionId, sectionFieldOrders).map((field) => ({
            id: `element:${sectionId}:${field}`,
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

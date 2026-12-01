import {
  fieldLabels,
  sectionDefinitions,
  type SectionTextAlignment,
  type SectionId,
} from "@/lib/studio-data";

export type LayerNode = {
  id: string;
  kind: "page" | "section" | "element";
  label: string;
  children?: LayerNode[];
};

export function createLayerTree(sections: SectionId[]): LayerNode {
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
          children: definition.fields.map((field) => ({
            id: `element:${sectionId}:${field}`,
            kind: "element" as const,
            label: `${fieldLabels[field]} · ${definition.label}`,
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
  sectionAlignments: Partial<Record<SectionId, SectionTextAlignment>>,
  sections: SectionId[],
) {
  const retained: Partial<Record<SectionId, SectionTextAlignment>> = {};
  for (const sectionId of sections) {
    const alignment = sectionAlignments[sectionId];
    if (alignment) retained[sectionId] = alignment;
  }
  return retained;
}

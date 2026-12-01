import {
  type ButtonLinkTargets,
  fieldLabels,
  sectionDefinitions,
  type SectionAlignmentOverrides,
  type SectionId,
  type SectionStyleOverrides,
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

export function pruneSectionStyles(
  sectionStyles: SectionStyleOverrides,
  sections: SectionId[],
) {
  const retained: SectionStyleOverrides = {};
  for (const sectionId of sections) {
    const style = sectionStyles[sectionId];
    if (style) retained[sectionId] = style;
  }
  return retained;
}

export function pruneButtonLinks(buttonLinks: ButtonLinkTargets, sections: SectionId[]) {
  const retained: ButtonLinkTargets = {};
  for (const sectionId of sections) {
    const target = buttonLinks[sectionId];
    if (target) retained[sectionId] = target;
  }
  return retained;
}

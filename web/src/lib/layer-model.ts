import {
  fieldLabels,
  sectionDefinitions,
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

"use client";

import Link from "next/link";
import Image from "next/image";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import {
  activities,
  activityHints,
  fieldHints,
  fieldLabels,
  sectionDefinitions,
  suggestedSections,
  type ContentKey,
  type Device,
  type EditableCode,
  type LayerTextColor,
  type LayerTextSize,
  type LayerTextStyle,
  type SectionAlignmentOverrides,
  type SectionBackground,
  type SectionSpacing,
  type StartMode,
  type Layout,
  type PreviewImageAsset,
  type ProjectImageAsset,
  type ProjectContent,
  type SectionId,
  type SectionTextAlignment,
  type Theme,
  type VisualEditorState,
} from "@/lib/studio-data";
import {
  createCodePreviewDocument,
  createEditableCode,
  getSectionPadding,
  getSectionSpacingValue,
} from "@/lib/preview-document";
import {
  createLayerTree,
  getOrderedSectionFields,
  pruneHiddenLayerIds,
  pruneLockedLayerIds,
  pruneLayerTextStyles,
  pruneSectionAlignments,
  pruneSectionBackgrounds,
  pruneSectionButtonLinks,
  pruneSectionFieldOrders,
  pruneSectionSpacings,
  pruneSectionImages,
  type LayerNode,
} from "@/lib/layer-model";
import {
  createProjectZip,
  getProjectExportFiles,
  importProjectFiles,
  getImportWarnings,
  replaceImageAssetReferences,
  type ProjectExportFile,
} from "@/lib/project-files";
import { createHstudioArchive, readHstudioProject } from "@/lib/hstudio-project";
import { isSafeLinkHref } from "@/lib/safe-link";
import {
  analyzeProjectQuality,
  type QualityFinding,
} from "@/lib/quality-audit";
import {
  getCodeByteSize,
  getImageExtension,
  getImageAssetsByteSize,
  maxImageAssetBytes,
  maxImageAssets,
  maxProjectBytes,
  normalizeAssetName,
  readImageAsset,
  validateImageAsset,
} from "@/lib/asset-policy";
import {
  applyTemplateToVisual,
  createTemplateSnapshot,
  maxSavedTemplates,
  maxTemplateNameLength,
  pageTemplatePresets,
  sectionTemplatePresets,
  type CustomTemplate,
  type TemplatePreset,
} from "@/lib/template-library";
import styles from "./StudioApp.module.css";

type Panel = "activity" | "structure" | "appearance" | "layers" | "assets" | "code" | "export";
type GuidedPathStepId = "activity" | "structure" | "content" | "appearance" | "preview" | "export";
type EditorHistoryState = {
  past: VisualEditorState[];
  present: VisualEditorState;
  future: VisualEditorState[];
};
type EditorHistoryAction =
  | { type: "commit"; next: VisualEditorState }
  | { type: "load"; state: VisualEditorState }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" };
type IconName =
  | "activity"
  | "sections"
  | "appearance"
  | "layers"
  | "undo"
  | "redo"
  | "code"
  | "import"
  | "export"
  | "close"
  | "add"
  | "desktop"
  | "tablet"
  | "phone"
  | "up"
  | "down"
  | "remove"
  | "grip"
  | "eye"
  | "eyeOff"
  | "lock"
  | "unlock"
  | "images";

const maxHistoryEntries = 50;
const invalidLinkMessage = "Usa un URL http/https, mailto o tel oppure un percorso o un'ancora locale validi.";
const layerTextColorCss: Record<LayerTextColor, string> = {
  ink: "var(--preview-ink)",
  muted: "#73818a",
  accent: "var(--preview-accent)",
  light: "#fff",
};
const layerTextSizeScales: Record<LayerTextSize, string> = {
  small: "0.85",
  normal: "1",
  large: "1.2",
};
const layerTextColorOptions: { id: LayerTextColor | null; label: string }[] = [
  { id: null, label: "Eredita" },
  { id: "ink", label: "Testo" },
  { id: "muted", label: "Secondario" },
  { id: "accent", label: "Accento" },
  { id: "light", label: "Chiaro" },
];
const layerTextSizeOptions: { id: LayerTextSize | null; label: string }[] = [
  { id: null, label: "Eredita" },
  { id: "small", label: "Piccola" },
  { id: "normal", label: "Normale" },
  { id: "large", label: "Grande" },
];
const sectionBackgroundOptions: { id: SectionBackground | null; label: string }[] = [
  { id: null, label: "Predefinito" },
  { id: "paper", label: "Chiaro" },
  { id: "ink", label: "Scuro" },
  { id: "accent", label: "Accento" },
];
type LayerStyleCSSProperties = CSSProperties & {
  "--section-text-color"?: string;
  "--section-font-scale"?: string;
  "--element-text-color"?: string;
  "--element-font-scale"?: string;
};

function getLayerStyleVariables(
  style: LayerTextStyle | undefined,
  scope: "section" | "element",
): LayerStyleCSSProperties {
  if (scope === "section") {
    return {
      "--section-text-color": style?.color ? layerTextColorCss[style.color] : undefined,
      "--section-font-scale": style?.size ? layerTextSizeScales[style.size] : undefined,
    };
  }
  return {
    "--element-text-color": style?.color ? layerTextColorCss[style.color] : undefined,
    "--element-font-scale": style?.size ? layerTextSizeScales[style.size] : undefined,
  };
}

const initialVisualEditorState: VisualEditorState = {
  activity: "",
  startMode: "suggested",
  metaDescription: "",
  sections: [...suggestedSections],
  hiddenLayerIds: [],
  lockedLayerIds: [],
  sectionAlignments: {},
  sectionBackgrounds: {},
  sectionButtonLinks: {},
  sectionSpacings: {},
  sectionFieldOrders: {},
  layerTextStyles: {},
  sectionImages: {},
  content: { brand: "", sections: {} },
  theme: "navy",
  layout: "spacious",
};
const initialEditorHistoryState: EditorHistoryState = {
  past: [],
  present: initialVisualEditorState,
  future: [],
};

function editorHistoryReducer(state: EditorHistoryState, action: EditorHistoryAction): EditorHistoryState {
  switch (action.type) {
    case "commit":
      return {
        past: [...state.past, state.present].slice(-maxHistoryEntries),
        present: action.next,
        future: [],
      };
    case "load":
      return { past: [], present: action.state, future: [] };
    case "undo": {
      if (!state.past.length) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, maxHistoryEntries),
      };
    }
    case "redo": {
      if (!state.future.length) return state;
      const [next, ...future] = state.future;
      return {
        past: [...state.past, state.present].slice(-maxHistoryEntries),
        present: next,
        future,
      };
    }
    case "reset":
      return { past: [], present: state.present, future: [] };
  }
}

const themes: { id: Theme; label: string; colors: string[]; accessibleLabel: string }[] = [
  { id: "navy", label: "Blu e oro", colors: ["#24465b", "#f2c94c", "#fbfaf6"], accessibleLabel: "Seleziona palette blu e oro" },
  { id: "olive", label: "Oliva", colors: ["#48533e", "#c2aa68", "#f4f0e2"], accessibleLabel: "Seleziona palette oliva" },
  { id: "plum", label: "Prugna", colors: ["#55404e", "#c7a2a3", "#f6f0ed"], accessibleLabel: "Seleziona palette prugna" },
];
const layouts: { id: Layout; label: string; description: string }[] = [
  { id: "spacious", label: "Aria", description: "Più spazio tra le sezioni" },
  { id: "compact", label: "Compatta", description: "Contenuti più vicini" },
];

const sectionAlignmentOptions: { id: SectionTextAlignment; label: string }[] = [
  { id: "left", label: "Sinistra" },
  { id: "center", label: "Centro" },
  { id: "right", label: "Destra" },
];
const sectionSpacingOptions: { id: SectionSpacing; label: string }[] = [
  { id: "compact", label: "Compatta" },
  { id: "comfortable", label: "Standard" },
  { id: "spacious", label: "Ampia" },
];
const sectionFlexAlignments: Record<
  SectionTextAlignment,
  "flex-start" | "center" | "flex-end"
> = {
  left: "flex-start",
  center: "center",
  right: "flex-end",
};

const devices: { id: Device; label: string; icon: IconName }[] = [
  { id: "desktop", label: "Desktop", icon: "desktop" },
  { id: "tablet", label: "Tablet", icon: "tablet" },
  { id: "phone", label: "Telefono", icon: "phone" },
];
const devicePreviewWidths: Record<Device, number> = {
  desktop: 980,
  tablet: 720,
  phone: 390,
};

const allSections = Object.keys(sectionDefinitions) as SectionId[];
const sectionDragType = "application/x-landing-builder-section";

const panelTitles: Record<Panel, string> = {
  activity: "Attività",
  structure: "Struttura",
  appearance: "Aspetto",
  layers: "Livelli",
  assets: "Risorse",
  code: "Modalità codice",
  export: "Esporta progetto",
};

function toArrayBuffer(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function toBlobBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Uint8Array(buffer);
}

function createImagePreviews(images: ProjectImageAsset[]): PreviewImageAsset[] {
  const previews: PreviewImageAsset[] = [];
  try {
    for (const image of images) {
      const blob = new Blob([toBlobBytes(image.content)], { type: image.mimeType });
      previews.push({ ...image, previewUrl: URL.createObjectURL(blob) });
    }
    return previews;
  } catch (error) {
    previews.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    throw error;
  }
}

const guidedPathSteps: {
  id: GuidedPathStepId;
  title: string;
  compactTitle: string;
  description: string;
}[] = [
  {
    id: "activity",
    title: "Scegli attività",
    compactTitle: "Attività",
    description: "Un punto di partenza, non un vincolo.",
  },
  {
    id: "structure",
    title: "Imposta la struttura",
    compactTitle: "Struttura",
    description: "Scegli, aggiungi e riordina le sezioni.",
  },
  {
    id: "content",
    title: "Modifica i contenuti",
    compactTitle: "Contenuti",
    description: "Seleziona un testo nella pagina e scrivi.",
  },
  {
    id: "appearance",
    title: "Personalizza l'aspetto",
    compactTitle: "Aspetto",
    description: "Palette, spazi e allineamenti.",
  },
  {
    id: "preview",
    title: "Verifica l'anteprima",
    compactTitle: "Anteprima",
    description: "Prova il telefono e gli altri formati.",
  },
  {
    id: "export",
    title: "Salva o esporta",
    compactTitle: "Salva / esporta",
    description: "Progetto .hstudio o sito statico ZIP.",
  },
];

function GuidedPathSteps({
  compact = false,
  onSelectStep,
}: {
  compact?: boolean;
  onSelectStep: (stepId: GuidedPathStepId) => void;
}) {
  return (
    <ol className={compact ? styles.guidedPathPanelSteps : styles.guidedPathSteps}>
      {guidedPathSteps.map((step, index) => (
        <li key={step.id}>
          <button type="button" aria-label={`${index + 1}. ${step.title}`} onClick={() => onSelectStep(step.id)}>
            <span className={styles.guidedPathNumber}>{index + 1}</span>
            <span className={styles.guidedPathStepCopy}>
              <strong>{compact ? step.compactTitle : step.title}</strong>
              {!compact && <small>{step.description}</small>}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Icon({ name }: { name: IconName }) {
  switch (name) {
    case "activity":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>;
    case "sections":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h11M9 12h11M9 19h11" /><circle cx="4" cy="5" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="19" r="1" /></svg>;
    case "appearance":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1.4a2 2 0 0 0 1.4-3.4 1.8 1.8 0 0 1 1.3-3.1H18a3 3 0 0 0 3-3c0-4.7-4-8.5-9-8.5Z" /><circle cx="7.5" cy="10" r="1" /><circle cx="11" cy="6.8" r="1" /><circle cx="16" cy="8" r="1" /></svg>;
    case "layers":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></svg>;
    case "undo":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 14-5-5 5-5M4 9h9a7 7 0 0 1 0 14h-2" /></svg>;
    case "redo":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4 5 5-5 5M20 9h-9a7 7 0 0 0 0 14h2" /></svg>;
    case "code":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" /></svg>;
    case "import":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5" /></svg>;
    case "export":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>;
    case "close":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>;
    case "add":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
    case "images":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="1.5" /><path d="m4 17 5-5 3 3 3-4 5 6" /></svg>;
    case "desktop":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="1" /><path d="M8 21h8m-4-4v4" /></svg>;
    case "tablet":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="2" /><path d="M11 18.5h2" /></svg>;
    case "phone":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18.5h2" /></svg>;
    case "up":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6" /></svg>;
    case "down":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 10 6 6 6-6" /></svg>;
    case "remove":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></svg>;
    case "grip":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="5" r="1" /><circle cx="16" cy="5" r="1" /><circle cx="8" cy="12" r="1" /><circle cx="16" cy="12" r="1" /><circle cx="8" cy="19" r="1" /><circle cx="16" cy="19" r="1" /></svg>;
    case "eye":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></svg>;
    case "eyeOff":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.5 6 10 6c1 0 1.9-.2 2.7-.5M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
    case "lock":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></svg>;
    case "unlock":
      return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 7.5-2M12 14v3" /></svg>;
  }
}

function IconButton({
  name,
  label,
  onClick,
  pressed,
  disabled = false,
  className,
  shortcuts,
}: {
  name: IconName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
  shortcuts?: string;
}) {
  return (
    <button
      className={`${styles.iconButton}${className ? ` ${className}` : ""}`}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-keyshortcuts={shortcuts}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={name} />
    </button>
  );
}

function LayerTreeItem({
  node,
  depth,
  siblingIndex = 0,
  siblingCount = 1,
  selectedLayerIds,
  hiddenLayerIds,
  lockedLayerIds,
  effectiveLockedLayerIds,
  siblingIds = [],
  inheritedHidden = false,
  inheritedLocked = false,
  onSelect,
  onToggleVisibility,
  onToggleLock,
  onMoveElement,
}: {
  node: LayerNode;
  depth: number;
  siblingIndex?: number;
  siblingCount?: number;
  selectedLayerIds: string[];
  hiddenLayerIds: string[];
  lockedLayerIds: string[];
  effectiveLockedLayerIds: Set<string>;
  siblingIds?: string[];
  inheritedHidden?: boolean;
  inheritedLocked?: boolean;
  onSelect: (node: LayerNode, additive: boolean) => void;
  onToggleVisibility: (node: LayerNode) => void;
  onToggleLock: (node: LayerNode) => void;
  onMoveElement: (sectionId: SectionId, field: ContentKey, direction: -1 | 1) => void;
}) {
  const isHidden = inheritedHidden || hiddenLayerIds.includes(node.id);
  const isLocked = inheritedLocked || lockedLayerIds.includes(node.id);
  const childNodes = node.children ?? [];
  const reorderTarget =
    node.sectionId && node.field
      ? { sectionId: node.sectionId, field: node.field }
      : null;
  return (
    <li className={styles.layerTreeItem}>
      <div
        className={`${styles.layerTreeRow}${reorderTarget ? ` ${styles.layerTreeRowReorderable}` : ""}`}
        data-layer-kind={node.kind}
      >
        <button
          className={styles.layerTreeButton}
          type="button"
          data-depth={depth}
          aria-pressed={selectedLayerIds.includes(node.id)}
          onClick={(event) => onSelect(node, event.ctrlKey || event.metaKey)}
        >
          {node.label}
        </button>
        {reorderTarget && (
          <>
            <IconButton
              name="up"
              label={`Sposta ${node.label} in alto`}
              disabled={
                isLocked ||
                siblingIndex === 0 ||
                effectiveLockedLayerIds.has(siblingIds[siblingIndex - 1] ?? "")
              }
              className={styles.layerOrderButton}
              onClick={() => onMoveElement(reorderTarget.sectionId, reorderTarget.field, -1)}
            />
            <IconButton
              name="down"
              label={`Sposta ${node.label} in basso`}
              disabled={
                isLocked ||
                siblingIndex >= siblingCount - 1 ||
                effectiveLockedLayerIds.has(siblingIds[siblingIndex + 1] ?? "")
              }
              className={styles.layerOrderButton}
              onClick={() => onMoveElement(reorderTarget.sectionId, reorderTarget.field, 1)}
            />
          </>
        )}
        {node.kind !== "page" && (
          <>
            <IconButton
              name={isHidden ? "eyeOff" : "eye"}
              label={
                inheritedHidden
                  ? `Visibilità ereditata · ${node.label}`
                  : `${isHidden ? "Mostra" : "Nascondi"} ${node.label}`
              }
              pressed={isHidden}
              disabled={inheritedHidden}
              className={styles.layerVisibilityButton}
              onClick={() => onToggleVisibility(node)}
            />
            <IconButton
              name={isLocked ? "lock" : "unlock"}
              label={
                inheritedLocked
                  ? `Blocco ereditato · ${node.label}`
                  : `${isLocked ? "Sblocca" : "Blocca"} ${node.label}`
              }
              pressed={isLocked}
              disabled={inheritedLocked}
              className={styles.layerLockButton}
              onClick={() => onToggleLock(node)}
            />
          </>
        )}
      </div>
      {childNodes.length ? (
        <ol className={styles.layerTreeChildren}>
          {childNodes.map((child, index) => (
            <LayerTreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              siblingIndex={index}
              siblingCount={childNodes.length}
              siblingIds={childNodes.map((item) => item.id)}
              selectedLayerIds={selectedLayerIds}
              hiddenLayerIds={hiddenLayerIds}
              lockedLayerIds={lockedLayerIds}
              effectiveLockedLayerIds={effectiveLockedLayerIds}
              inheritedHidden={isHidden}
              inheritedLocked={isLocked}
              onSelect={onSelect}
              onToggleVisibility={onToggleVisibility}
              onToggleLock={onToggleLock}
              onMoveElement={onMoveElement}
            />
          ))}
        </ol>
      ) : null}
    </li>
  );
}

function InlineText({
  value,
  placeholder,
  label,
  className,
  multiline = false,
  layerId,
  style,
  selected = false,
  locked = false,
  link,
  onSelect,
  onCommit,
}: {
  value: string;
  placeholder: string;
  label: string;
  className?: string;
  multiline?: boolean;
  layerId?: string;
  style?: LayerStyleCSSProperties;
  selected?: boolean;
  locked?: boolean;
  link?: { href: string; openInNewTab: boolean };
  onSelect?: () => void;
  onCommit: (value: string) => void;
}) {
  function selectPlaceholder(element: HTMLElement) {
    if (value || element.textContent !== placeholder) return;
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  function handleMouseDown(event: MouseEvent<HTMLElement>) {
    if (locked) return;
    const element = event.currentTarget;
    if (value || element.textContent !== placeholder) return;
    event.preventDefault();
    element.focus();
    selectPlaceholder(element);
  }

  function commit(event: FocusEvent<HTMLElement>) {
    if (locked) return;
    const text = event.currentTarget.innerText.replace(/\r\n/g, "\n").trimEnd();
    const nextValue = text === placeholder ? "" : text;
    if (nextValue !== value) onCommit(nextValue);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.currentTarget.textContent = value || placeholder;
      event.currentTarget.blur();
    } else if (event.key === "Enter" && !multiline) {
      event.preventDefault();
      event.currentTarget.blur();
    }
  }

  function pastePlainText(event: ClipboardEvent<HTMLElement>) {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;

    const range = selection.getRangeAt(0);
    if (!event.currentTarget.contains(range.commonAncestorContainer)) return;
    range.deleteContents();
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  const editableTextProps = {
    className: `${styles.inlineText}${!value ? ` ${styles.inlinePlaceholder}` : ""}${className ? ` ${className}` : ""}`,
    contentEditable: !locked,
    "aria-readonly": locked || undefined,
    suppressContentEditableWarning: true,
    role: "textbox" as const,
    "aria-label": label,
    "aria-multiline": multiline,
    "data-layer-id": layerId,
    "data-layer-kind": layerId ? "element" : undefined,
    "data-selected-layer": selected ? "true" : undefined,
    "data-layer-locked": locked ? "true" : undefined,
    style,
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (!locked) {
        selectPlaceholder(event.currentTarget);
        onSelect?.();
      }
    },
    onMouseDown: handleMouseDown,
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (link) {
        event.preventDefault();
        return;
      }
      if (!locked) {
        selectPlaceholder(event.currentTarget);
        onSelect?.();
      }
    },
    onBlur: commit,
    onKeyDown: handleKeyDown,
    onPaste: pastePlainText,
  };
  const text = value || placeholder;

  return link ? (
    <a
      {...editableTextProps}
      href={link.href}
      target={link.openInNewTab ? "_blank" : undefined}
      rel={link.openInNewTab ? "noopener noreferrer" : undefined}
    >
      {text}
    </a>
  ) : (
    <span {...editableTextProps}>{text}</span>
  );
}

function getSectionValues(content: ProjectContent, sectionId: SectionId) {
  return content.sections[sectionId] ?? {};
}

function getSectionAlignment(
  sectionAlignments: SectionAlignmentOverrides,
  sectionId: SectionId,
  device: Device,
) {
  const overrides = sectionAlignments[sectionId];
  if (overrides?.[device]) return overrides[device];
  if (device === "phone" && overrides?.tablet) return overrides.tablet;
  return overrides?.desktop;
}

function getDefaultSectionSpacing(sectionId: SectionId, layout: Layout): SectionSpacing {
  if (layout === "compact") return "compact";
  return sectionId === "hero" ? "spacious" : "comfortable";
}

function getHstudioFileName(htmlName: string) {
  const baseName = htmlName
    .replace(/\.html?$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .trim()
    .replace(/[. ]+$/, "");
  return `${baseName || "landing-page"}.hstudio`;
}

export function StudioApp() {
  const [visualHistory, dispatchVisualHistory] = useReducer(editorHistoryReducer, initialEditorHistoryState);
  const {
    activity,
    startMode,
    metaDescription,
    sections,
    hiddenLayerIds,
    lockedLayerIds,
    sectionAlignments,
    sectionBackgrounds,
    sectionButtonLinks,
    sectionSpacings,
    sectionFieldOrders,
    layerTextStyles,
    sectionImages,
    content,
    theme,
    layout,
  } = visualHistory.present;
  const canUndo = visualHistory.past.length > 0;
  const canRedo = visualHistory.future.length > 0;
  const [search, setSearch] = useState("");
  const [activePanel, setActivePanel] = useState<Panel | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [previewWidthPx, setPreviewWidthPx] = useState(devicePreviewWidths.desktop);
  const [codeMode, setCodeMode] = useState(false);
  const [draftCode, setDraftCode] = useState<EditableCode>({
    html: "",
    htmlName: "index.html",
    css: [],
    js: [],
  });
  const [codeDirty, setCodeDirty] = useState(false);
  const [pendingCodeExit, setPendingCodeExit] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importError, setImportError] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const [assetMessage, setAssetMessage] = useState("");
  const [assetError, setAssetError] = useState("");
  const [isImportingAssets, setIsImportingAssets] = useState(false);
  const [imageAssets, setImageAssets] = useState<PreviewImageAsset[]>([]);
  const [structureMessage, setStructureMessage] = useState("");
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateMessage, setTemplateMessage] = useState("");
  const [templateError, setTemplateError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [isFileDrag, setIsFileDrag] = useState(false);
  const [qualityFindings, setQualityFindings] = useState<QualityFinding[]>([]);
  const [isQualityAuditReady, setIsQualityAuditReady] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [draggedSection, setDraggedSection] = useState<SectionId | null>(null);
  const [selectedLayerIds, setSelectedLayerIds] = useState(["page"]);
  const [layerMessage, setLayerMessage] = useState("");
  const [linkDraft, setLinkDraft] = useState<{
    sectionId: SectionId;
    href: string;
    openInNewTab: boolean;
  } | null>(null);
  const [linkValidationState, setLinkValidationState] = useState<{
    sectionId: SectionId;
    message: string;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    sectionId: SectionId | null;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const hstudioInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const replaceImageInputRef = useRef<HTMLInputElement>(null);
  const visualPreviewRef = useRef<HTMLDivElement>(null);
  const codePreviewRef = useRef<HTMLIFrameElement>(null);
  const imageAssetsRef = useRef(imageAssets);
  const replacingImageIdRef = useRef<string | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  const selectedActivity = activities.find((item) => item.id === activity);
  const layerTree = useMemo(
    () => createLayerTree(sections, sectionFieldOrders),
    [sections, sectionFieldOrders],
  );
  const layerNodesById = useMemo(() => {
    const nodes = new Map<string, LayerNode>();
    const visit = (node: LayerNode) => {
      nodes.set(node.id, node);
      node.children?.forEach(visit);
    };
    visit(layerTree);
    return nodes;
  }, [layerTree]);
  const layerLockState = useMemo(() => {
    const effective = new Set<string>();
    const inherited = new Set<string>();
    const visit = (node: LayerNode, parentLocked = false) => {
      if (parentLocked) inherited.add(node.id);
      const isLocked = parentLocked || lockedLayerIds.includes(node.id);
      if (isLocked) effective.add(node.id);
      node.children?.forEach((child) => visit(child, isLocked));
    };
    visit(layerTree);
    return { effective, inherited };
  }, [layerTree, lockedLayerIds]);
  const effectiveLockedLayerIds = layerLockState.effective;
  const inheritedLockedLayerIds = layerLockState.inherited;
  const hasLockedSelectedLayers = selectedLayerIds.some((id) => effectiveLockedLayerIds.has(id));
  const selectedStyleIds = selectedLayerIds.flatMap((id) => {
    const styleId = layerNodesById.get(id)?.styleId;
    return styleId ? [styleId] : [];
  });
  const canEditSelectedLayerStyles =
    selectedStyleIds.length > 0 &&
    selectedStyleIds.length === selectedLayerIds.length &&
    !hasLockedSelectedLayers;
  const selectedSectionIds = sections.filter((sectionId) =>
    selectedLayerIds.includes(`section:${sectionId}`),
  );
  const selectedLayersAreSections =
    selectedSectionIds.length > 0 &&
    selectedSectionIds.length === selectedLayerIds.length &&
    !hasLockedSelectedLayers;
  const selectedSectionBackgroundValues = new Set(
    selectedSectionIds.map((sectionId) => sectionBackgrounds[sectionId] ?? "default"),
  );
  const selectedSectionBackground =
    selectedSectionBackgroundValues.size === 1 ? [...selectedSectionBackgroundValues][0] : "mixed";
  const selectedButtonSectionId =
    selectedLayerIds.length === 1
      ? sections.find((sectionId) => selectedLayerIds[0] === `element:${sectionId}:button`)
      : undefined;
  const selectedButtonLink = selectedButtonSectionId
    ? sectionButtonLinks[selectedButtonSectionId]
    : undefined;
  const activeLinkDraft =
    selectedButtonSectionId && linkDraft?.sectionId === selectedButtonSectionId
      ? linkDraft
      : undefined;
  const linkHrefDraft = activeLinkDraft?.href ?? selectedButtonLink?.href ?? "";
  const linkOpenInNewTabDraft =
    activeLinkDraft?.openInNewTab ?? selectedButtonLink?.openInNewTab ?? false;
  const linkValidationError =
    selectedButtonSectionId && linkValidationState?.sectionId === selectedButtonSectionId
      ? linkValidationState.message
      : "";
  const selectedAlignments = new Set(
    selectedSectionIds.map((sectionId) => getSectionAlignment(sectionAlignments, sectionId, device) ?? "left"),
  );
  const selectedSectionAlignment =
    selectedAlignments.size === 1 ? [...selectedAlignments][0] : null;
  const hasInheritedSectionAlignment =
    device !== "desktop" &&
    selectedSectionIds.some((sectionId) => !sectionAlignments[sectionId]?.[device]);
  const selectedSpacings = new Set(
    selectedSectionIds.map(
      (sectionId) =>
        getSectionSpacingValue(sectionSpacings, sectionId, device) ?? getDefaultSectionSpacing(sectionId, layout),
    ),
  );
  const selectedSectionSpacing = selectedSpacings.size === 1 ? [...selectedSpacings][0] : null;
  const hasInheritedSectionSpacing =
    device !== "desktop" &&
    selectedSectionIds.some((sectionId) => !sectionSpacings[sectionId]?.[device]);
  const selectedLayerTextColors = new Set<LayerTextColor | "inherit">(
    selectedStyleIds.map((id) => layerTextStyles[id]?.color ?? "inherit"),
  );
  const selectedLayerTextSizes = new Set<LayerTextSize | "inherit">(
    selectedStyleIds.map((id) => layerTextStyles[id]?.size ?? "inherit"),
  );
  const selectedLayerTextColor =
    selectedLayerTextColors.size === 1 ? [...selectedLayerTextColors][0] : "mixed";
  const selectedLayerTextSize =
    selectedLayerTextSizes.size === 1 ? [...selectedLayerTextSizes][0] : "mixed";
  const filteredActivities = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("it");
    return activities.filter((item) => item.label.toLocaleLowerCase("it").includes(query));
  }, [search]);
  const normalizedTemplateSearch = templateSearch.trim().toLocaleLowerCase("it");
  const filteredPageTemplates = useMemo(
    () =>
      pageTemplatePresets.filter(
        (item) =>
          !normalizedTemplateSearch ||
          `${item.name} ${item.description} ${item.sections
            .map((sectionId) => sectionDefinitions[sectionId].label)
            .join(" ")}`
            .toLocaleLowerCase("it")
            .includes(normalizedTemplateSearch),
      ),
    [normalizedTemplateSearch],
  );
  const filteredSectionTemplates = useMemo(
    () =>
      sectionTemplatePresets.filter(
        (item) =>
          !normalizedTemplateSearch ||
          `${item.name} ${item.description}`
            .toLocaleLowerCase("it")
            .includes(normalizedTemplateSearch),
      ),
    [normalizedTemplateSearch],
  );
  const filteredCustomTemplates = useMemo(
    () =>
      customTemplates.filter(
        (item) =>
          !normalizedTemplateSearch ||
          `${item.name} ${item.kind === "page" ? "pagina" : "sezioni"} ${item.visual.sections
            .map((sectionId) => sectionDefinitions[sectionId].label)
            .join(" ")}`
            .toLocaleLowerCase("it")
            .includes(normalizedTemplateSearch),
      ),
    [customTemplates, normalizedTemplateSearch],
  );
  const codePreview = useMemo(
    () => createCodePreviewDocument(draftCode, imageAssets),
    [draftCode, imageAssets],
  );
  const currentCode = useMemo(
    () =>
      codeMode
        ? draftCode
        : createEditableCode({
            activity: selectedActivity?.label ?? "",
            content,
            metaDescription,
            hiddenLayerIds,
            layerTextStyles,
            layout,
            sectionAlignments,
            sectionBackgrounds,
            sectionButtonLinks,
            sectionFieldOrders,
            sectionSpacings,
            imageAssets,
            sectionImages,
            sections,
            theme,
          }),
    [
      codeMode,
      content,
      draftCode,
      hiddenLayerIds,
      imageAssets,
      layerTextStyles,
      layout,
      metaDescription,
      sectionAlignments,
      sectionBackgrounds,
      sectionButtonLinks,
      sectionFieldOrders,
      sectionImages,
      sectionSpacings,
      sections,
      selectedActivity?.label,
      theme,
    ],
  );
  const exportFiles = useMemo(
    () => getProjectExportFiles(currentCode, imageAssets),
    [currentCode, imageAssets],
  );
  const previewWidth = `min(100%, ${previewWidthPx}px)`;
  const missingContentCount =
    (content.brand.trim() ? 0 : 1) +
    sections.reduce(
      (count, sectionId) =>
        count + sectionDefinitions[sectionId].fields.filter(
          (field) => !content.sections[sectionId]?.[field]?.trim(),
        ).length,
      0,
    );
  const qualityErrorCount = qualityFindings.filter((finding) => finding.severity === "error").length;
  const qualityWarningCount = qualityFindings.filter((finding) => finding.severity === "warning").length;

  const markUnsaved = useCallback(() => {
    setHasUnsavedChanges(true);
    setFileMessage("");
    setImportError("");
  }, []);

  const handleHistoryShortcut = useCallback((event: globalThis.KeyboardEvent) => {
    if (codeMode || event.defaultPrevented || !event.ctrlKey && !event.metaKey || event.altKey) return;
    if (
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.closest("input, textarea, select, [contenteditable='true']"))
    ) {
      return;
    }

    const key = event.key.toLocaleLowerCase("en");
    const undo = key === "z" && !event.shiftKey && canUndo;
    const redo = (key === "z" && event.shiftKey || key === "y" && !event.shiftKey) && canRedo;
    if (!undo && !redo) return;

    event.preventDefault();
    dispatchVisualHistory({ type: undo ? "undo" : "redo" });
    setStructureMessage(undo ? "Modifica annullata." : "Modifica ripristinata.");
    markUnsaved();
  }, [canRedo, canUndo, codeMode, markUnsaved]);

  useEffect(() => {
    window.addEventListener("keydown", handleHistoryShortcut);
    return () => window.removeEventListener("keydown", handleHistoryShortcut);
  }, [handleHistoryShortcut]);

  useEffect(() => {
    if (!contextMenu) return;

    contextMenuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!contextMenuRef.current?.contains(event.target as Node)) setContextMenu(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    imageAssetsRef.current = imageAssets;
  }, [imageAssets]);

  useEffect(() => () => {
    imageAssetsRef.current.forEach((asset) => URL.revokeObjectURL(asset.previewUrl));
  }, []);

  useEffect(() => {
    if (activePanel !== "export") return;
    const frame = window.requestAnimationFrame(() => {
      const parsedDocument = new DOMParser().parseFromString(currentCode.html, "text/html");
      const previewDocument = codeMode ? codePreviewRef.current?.contentDocument : null;
      const documentToAnalyze = previewDocument ?? parsedDocument;
      const contrastRoot = codeMode
        ? previewDocument?.body ?? null
        : visualPreviewRef.current;
      const missingResources = getImportWarnings(
        currentCode.html,
        currentCode.css,
        currentCode.js,
        imageAssets,
      );
      setQualityFindings(
        analyzeProjectQuality(documentToAnalyze, missingResources, contrastRoot, !codeMode),
      );
      setIsQualityAuditReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activePanel, codeMode, currentCode, imageAssets, previewRevision]);

  function updateImageAssets(nextAssets: PreviewImageAsset[]) {
    const retainedUrls = new Set(nextAssets.map((asset) => asset.previewUrl));
    imageAssetsRef.current.forEach((asset) => {
      if (!retainedUrls.has(asset.previewUrl)) URL.revokeObjectURL(asset.previewUrl);
    });
    imageAssetsRef.current = nextAssets;
    setImageAssets(nextAssets);
  }

  function commitVisualChange(next: VisualEditorState) {
    dispatchVisualHistory({ type: "commit", next });
    markUnsaved();
  }

  function undoVisualChange() {
    if (!canUndo || codeMode) return;
    dispatchVisualHistory({ type: "undo" });
    setStructureMessage("Modifica annullata.");
    markUnsaved();
  }

  function redoVisualChange() {
    if (!canRedo || codeMode) return;
    dispatchVisualHistory({ type: "redo" });
    setStructureMessage("Modifica ripristinata.");
    markUnsaved();
  }

  function updateBrand(value: string) {
    if (effectiveLockedLayerIds.has("element:brand")) return;
    if (content.brand === value) return;
    commitVisualChange({
      ...visualHistory.present,
      content: { ...content, brand: value },
    });
  }

  function updateSelectedSectionBackground(background: SectionBackground | null) {
    if (hasLockedSelectedLayers) return;
    if (
      selectedSectionIds.every(
        (sectionId) => sectionBackgrounds[sectionId] === (background ?? undefined),
      )
    ) {
      return;
    }

    const nextBackgrounds = { ...sectionBackgrounds };
    for (const sectionId of selectedSectionIds) {
      if (background) nextBackgrounds[sectionId] = background;
      else delete nextBackgrounds[sectionId];
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionBackgrounds: nextBackgrounds,
    });
  }

  function applySelectedButtonLink() {
    if (!selectedButtonSectionId || hasLockedSelectedLayers) return;
    const href = linkHrefDraft.trim();
    if (!isSafeLinkHref(href)) {
      setLinkValidationState({ sectionId: selectedButtonSectionId, message: invalidLinkMessage });
      return;
    }

    const currentLink = sectionButtonLinks[selectedButtonSectionId];
    if (
      currentLink?.href === href &&
      currentLink.openInNewTab === linkOpenInNewTabDraft
    ) {
      setLinkValidationState(null);
      setLinkDraft(null);
      return;
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionButtonLinks: {
        ...sectionButtonLinks,
        [selectedButtonSectionId]: {
          href,
          openInNewTab: linkOpenInNewTabDraft,
        },
      },
    });
    setLinkDraft(null);
    setLinkValidationState(null);
  }

  function removeSelectedButtonLink() {
    if (!selectedButtonSectionId || hasLockedSelectedLayers || !selectedButtonLink) return;
    const nextButtonLinks = { ...sectionButtonLinks };
    delete nextButtonLinks[selectedButtonSectionId];
    commitVisualChange({
      ...visualHistory.present,
      sectionButtonLinks: nextButtonLinks,
    });
    setLinkDraft(null);
    setLinkValidationState(null);
  }

  function updateMetaDescription(value: string) {
    if (metaDescription === value) return;
    commitVisualChange({
      ...visualHistory.present,
      metaDescription: value,
    });
  }
  function updateSectionContent(sectionId: SectionId, key: ContentKey, value: string) {
    if (effectiveLockedLayerIds.has(`element:${sectionId}:${key}`)) return;
    if ((content.sections[sectionId]?.[key] ?? "") === value) return;
    commitVisualChange({
      ...visualHistory.present,
      content: {
        ...content,
        sections: {
          ...content.sections,
          [sectionId]: {
            ...content.sections[sectionId],
            [key]: value,
          },
        },
      },
    });
  }

  function updateSectionImage(sectionId: SectionId, assetId: string) {
    const nextImages = { ...sectionImages };
    if (!assetId) {
      delete nextImages[sectionId];
    } else {
      if (!imageAssets.some((asset) => asset.id === assetId)) return;
      nextImages[sectionId] = { assetId, altText: "" };
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionImages: nextImages,
    });
  }

  function updateSectionImageAlt(sectionId: SectionId, altText: string) {
    const current = sectionImages[sectionId];
    if (!current || current.altText === altText) return;
    commitVisualChange({
      ...visualHistory.present,
      sectionImages: {
        ...sectionImages,
        [sectionId]: { ...current, altText },
      },
    });
  }

  function createCurrentCode(): EditableCode {
    return createEditableCode({
      activity: selectedActivity?.label ?? "",
      content,
      metaDescription,
      hiddenLayerIds,
      layerTextStyles,
      layout,
      sectionAlignments,
      sectionBackgrounds,
      sectionButtonLinks,
      sectionFieldOrders,
      sectionSpacings,
      imageAssets,
      sectionImages,
      sections,
      theme,
    });
  }

  function navigateToQualityFinding(finding: QualityFinding) {
    if (codeMode) {
      setActivePanel("code");
      window.setTimeout(() => {
        const previewDocument = codePreviewRef.current?.contentDocument;
        const source = previewDocument?.documentElement;
        let target: Element | null = source ?? null;
        for (const index of finding.domPath ?? []) {
          target = target?.children.item(index) ?? null;
        }
        target?.scrollIntoView({ block: "center", behavior: "smooth" });
        codePreviewRef.current?.focus();
        document.querySelector<HTMLTextAreaElement>(`.${styles.codeField} textarea`)?.focus();
      }, 0);
      return;
    }

    if (finding.focus === "description") {
      setActivePanel("export");
      window.setTimeout(() => {
        document.querySelector<HTMLTextAreaElement>('[aria-label="Descrizione SEO"]')?.focus();
      }, 0);
      return;
    }

    if (finding.focus === "brand") {
      setSelectedLayerIds(["element:brand"]);
      setActivePanel("appearance");
      window.setTimeout(() => {
        Array.from(document.querySelectorAll<HTMLElement>("[data-layer-id]"))
          .find((element) => element.dataset.layerId === "element:brand")
          ?.focus();
      }, 0);
      return;
    }

    if (finding.focus === "structure") {
      setSelectedLayerIds(finding.sectionId ? [`section:${finding.sectionId}`] : ["page"]);
      setActivePanel("structure");
      if (finding.sectionId) {
        window.setTimeout(() => {
          Array.from(document.querySelectorAll<HTMLElement>("[data-layer-id]"))
            .find((element) => element.dataset.layerId === `element:${finding.sectionId}:title`)
            ?.focus();
        }, 0);
      }
      return;
    }

    if (finding.sectionId) {
      setSelectedLayerIds(
        finding.focus === "link"
          ? [`element:${finding.sectionId}:button`]
          : [`section:${finding.sectionId}`],
      );
      setActivePanel("appearance");
      window.setTimeout(() => {
        if (finding.focus === "link") {
          document.querySelector<HTMLInputElement>(".buttonLinkForm input")?.focus();
        } else if (finding.focus === "alt") {
          const sectionId = finding.sectionId;
          if (sectionId) {
            document.querySelector<HTMLInputElement>(
              `[aria-label^="Testo alternativo · ${sectionDefinitions[sectionId].label}"]`,
            )?.focus();
          }
        } else {
          Array.from(document.querySelectorAll<HTMLElement>("[data-layer-id]"))
            .find((element) => element.dataset.layerId === `section:${finding.sectionId}`)
            ?.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }, 0);
      return;
    }

    setSelectedLayerIds(["page"]);
    setActivePanel("appearance");
    window.setTimeout(() => visualPreviewRef.current?.scrollIntoView({ block: "center" }), 0);
  }

  function togglePanel(panel: Panel) {
    setActivePanel((current) => (current === panel ? null : panel));
  }

  function selectLayer(node: LayerNode, additive = false) {
    if (additive) {
      if (node.kind === "page") {
        setLayerMessage("La pagina non può essere combinata con altri livelli.");
        return;
      }
      setSelectedLayerIds((current) => {
        const selected = current.includes("page") ? [] : current;
        if (selected.includes(node.id)) {
          const next = selected.filter((id) => id !== node.id);
          return next.length ? next : [node.id];
        }
        return [...selected, node.id];
      });
    } else {
      setSelectedLayerIds([node.id]);
    }
    setLayerMessage("");
    if (codeMode) return;

    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-layer-id]"))
      .find((element) => element.dataset.layerId === node.id);
    target?.scrollIntoView({ block: "center" });
    if (target?.isContentEditable && !additive && !effectiveLockedLayerIds.has(node.id)) target.focus();
  }

  function selectLayerId(id: string) {
    if (effectiveLockedLayerIds.has(id)) return;
    setSelectedLayerIds([id]);
    setLayerMessage("");
  }

  function updateSelectedLayerTextColor(color: LayerTextColor | null) {
    if (hasLockedSelectedLayers) return;
    let changed = false;
    const nextStyles = { ...layerTextStyles };
    for (const styleId of selectedStyleIds) {
      const current = nextStyles[styleId] ?? {};
      if (current.color === (color ?? undefined)) continue;
      const next = { ...current };
      if (color) next.color = color;
      else delete next.color;
      if (next.color === undefined && next.size === undefined) delete nextStyles[styleId];
      else nextStyles[styleId] = next;
      changed = true;
    }
    if (!changed) return;
    commitVisualChange({ ...visualHistory.present, layerTextStyles: nextStyles });
  }

  function updateSelectedLayerTextSize(size: LayerTextSize | null) {
    if (hasLockedSelectedLayers) return;
    let changed = false;
    const nextStyles = { ...layerTextStyles };
    for (const styleId of selectedStyleIds) {
      const current = nextStyles[styleId] ?? {};
      if (current.size === (size ?? undefined)) continue;
      const next = { ...current };
      if (size) next.size = size;
      else delete next.size;
      if (next.color === undefined && next.size === undefined) delete nextStyles[styleId];
      else nextStyles[styleId] = next;
      changed = true;
    }
    if (!changed) return;
    commitVisualChange({ ...visualHistory.present, layerTextStyles: nextStyles });
  }

  function updateSelectedSectionAlignment(alignment: SectionTextAlignment) {
    if (hasLockedSelectedLayers) return;
    if (
      selectedSectionIds.every(
        (sectionId) => (getSectionAlignment(sectionAlignments, sectionId, device) ?? "left") === alignment,
      )
    ) {
      return;
    }
    const nextAlignments = { ...sectionAlignments };
    for (const sectionId of selectedSectionIds) {
      nextAlignments[sectionId] = {
        ...sectionAlignments[sectionId],
        [device]: alignment,
      };
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionAlignments: nextAlignments,
    });
  }

  function resetSelectedSectionAlignment() {
    if (hasLockedSelectedLayers) return;
    if (!selectedSectionIds.some((sectionId) => sectionAlignments[sectionId]?.[device])) return;
    const nextAlignments = { ...sectionAlignments };
    for (const sectionId of selectedSectionIds) {
      const current = nextAlignments[sectionId];
      if (!current?.[device]) continue;
      const overrides = { ...current };
      delete overrides[device];
      if (Object.keys(overrides).length) nextAlignments[sectionId] = overrides;
      else delete nextAlignments[sectionId];
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionAlignments: nextAlignments,
    });
  }

  function updateSelectedSectionSpacing(spacing: SectionSpacing) {
    if (hasLockedSelectedLayers) return;
    if (
      selectedSectionIds.every(
        (sectionId) =>
          (getSectionSpacingValue(sectionSpacings, sectionId, device) ?? getDefaultSectionSpacing(sectionId, layout)) === spacing,
      )
    ) {
      return;
    }
    const nextSpacings = { ...sectionSpacings };
    for (const sectionId of selectedSectionIds) {
      nextSpacings[sectionId] = {
        ...sectionSpacings[sectionId],
        [device]: spacing,
      };
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionSpacings: nextSpacings,
    });
  }

  function resetSelectedSectionSpacing() {
    if (hasLockedSelectedLayers) return;
    if (!selectedSectionIds.some((sectionId) => sectionSpacings[sectionId]?.[device])) return;
    const nextSpacings = { ...sectionSpacings };
    for (const sectionId of selectedSectionIds) {
      const current = nextSpacings[sectionId];
      if (!current?.[device]) continue;
      const overrides = { ...current };
      delete overrides[device];
      if (Object.keys(overrides).length) nextSpacings[sectionId] = overrides;
      else delete nextSpacings[sectionId];
    }
    commitVisualChange({
      ...visualHistory.present,
      sectionSpacings: nextSpacings,
    });
  }

  function toggleLayerVisibility(node: LayerNode) {
    if (node.kind === "page") return;
    const nextHiddenLayerIds = hiddenLayerIds.includes(node.id)
      ? hiddenLayerIds.filter((id) => id !== node.id)
      : [...hiddenLayerIds, node.id];
    commitVisualChange({
      ...visualHistory.present,
      hiddenLayerIds: nextHiddenLayerIds,
    });
    setStructureMessage(
      `${node.label} ${nextHiddenLayerIds.includes(node.id) ? "nascosto" : "mostrato"}.`,
    );
  }

  function toggleLayerLock(node: LayerNode) {
    if (node.kind === "page" || inheritedLockedLayerIds.has(node.id)) return;
    const nextLockedLayerIds = lockedLayerIds.includes(node.id)
      ? lockedLayerIds.filter((id) => id !== node.id)
      : [...lockedLayerIds, node.id];
    commitVisualChange({
      ...visualHistory.present,
      lockedLayerIds: nextLockedLayerIds,
    });
    setLayerMessage(
      `${node.label} ${nextLockedLayerIds.includes(node.id) ? "bloccato" : "sbloccato"}.`,
    );
  }

  function isSectionLocked(sectionId: SectionId) {
    return effectiveLockedLayerIds.has(`section:${sectionId}`);
  }

  function hasLockedLayerInSection(sectionId: SectionId) {
    return lockedLayerIds.some(
      (id) => id === `section:${sectionId}` || id.startsWith(`element:${sectionId}:`),
    );
  }

  function focusFirstContentField() {
    setActivePanel(null);
    window.requestAnimationFrame(() => {
      const field = document.querySelector<HTMLElement>(
        'main[aria-label="Workspace visuale"] [role="textbox"]:not([aria-readonly="true"])',
      );
      if (!field) {
        setActivePanel("structure");
        return;
      }
      field.focus();
      field.scrollIntoView({ block: "center" });
    });
  }

  function handleGuidedPathStep(stepId: GuidedPathStepId) {
    switch (stepId) {
      case "activity":
        setActivePanel("activity");
        return;
      case "structure":
        setActivePanel("structure");
        return;
      case "content":
        focusFirstContentField();
        return;
      case "appearance":
        setActivePanel("appearance");
        return;
      case "preview":
        setActivePanel(null);
        setDevice("phone");
        return;
      case "export":
        setActivePanel("export");
    }
  }

  function changeStartMode(mode: StartMode) {
    const nextSections = mode === "suggested" ? [...suggestedSections] : [];
    if (mode === startMode && nextSections.length === sections.length && nextSections.every((item, index) => item === sections[index])) {
      return;
    }
    if (pruneLockedLayerIds(lockedLayerIds, nextSections).length !== lockedLayerIds.length) {
      setStructureMessage("Sblocca i livelli prima di cambiare la struttura iniziale.");
      return;
    }
    commitVisualChange({
      ...visualHistory.present,
      startMode: mode,
      sections: nextSections,
      hiddenLayerIds: pruneHiddenLayerIds(hiddenLayerIds, nextSections),
      lockedLayerIds: pruneLockedLayerIds(lockedLayerIds, nextSections),
      sectionAlignments: pruneSectionAlignments(sectionAlignments, nextSections),
      sectionBackgrounds: pruneSectionBackgrounds(sectionBackgrounds, nextSections),
      sectionButtonLinks: pruneSectionButtonLinks(sectionButtonLinks, nextSections),
      sectionFieldOrders: pruneSectionFieldOrders(sectionFieldOrders, nextSections),
      sectionSpacings: pruneSectionSpacings(sectionSpacings, nextSections),
      layerTextStyles: pruneLayerTextStyles(layerTextStyles, nextSections),
      sectionImages: pruneSectionImages(sectionImages, nextSections),
    });
    setSelectedLayerIds(["page"]);
    setStructureMessage(
      mode === "suggested"
        ? "Struttura suggerita pronta da personalizzare."
        : "Pagina vuota pronta. Aggiungi le sezioni che ti servono.",
    );
  }

  function addSection(sectionId: SectionId) {
    if (sections.includes(sectionId)) return;
    commitVisualChange({
      ...visualHistory.present,
      sections: [...sections, sectionId],
    });
    setStructureMessage(`${sectionDefinitions[sectionId].label} aggiunta alla pagina.`);
  }

  function saveCustomTemplate(kind: CustomTemplate["kind"]) {
    const name = templateName.trim();
    if (!name) {
      setTemplateError("Inserisci un nome per il template.");
      return;
    }
    if (name.length > maxTemplateNameLength) {
      setTemplateError(`Il nome può contenere al massimo ${maxTemplateNameLength} caratteri.`);
      return;
    }
    if (customTemplates.some((template) => template.name.toLocaleLowerCase("it") === name.toLocaleLowerCase("it"))) {
      setTemplateError("Esiste già un template personale con questo nome.");
      return;
    }
    if (customTemplates.length >= maxSavedTemplates) {
      setTemplateError(`Puoi salvare al massimo ${maxSavedTemplates} template personali nel progetto.`);
      return;
    }
    if (kind === "sections" && selectedSectionIds.length === 0) {
      setTemplateError("Seleziona una o più sezioni dal pannello Livelli.");
      return;
    }

    const template: CustomTemplate = {
      id: crypto.randomUUID(),
      name,
      kind,
      visual: createTemplateSnapshot(
        visualHistory.present,
        kind === "page" ? sections : selectedSectionIds,
        kind,
      ),
    };
    setCustomTemplates((current) => [...current, template]);
    setTemplateName("");
    setTemplateError("");
    setTemplateMessage(`Template "${name}" salvato nel progetto corrente.`);
    markUnsaved();
  }

  function applyReusableTemplate(
    template: TemplatePreset | CustomTemplate,
    operation: "insert" | "replace",
  ) {
    if (codeMode) {
      setTemplateMessage("Torna alla modalità visuale per applicare un template.");
      return;
    }
    if (operation === "replace" && !window.confirm("Sostituire la struttura corrente con questo template?")) {
      return;
    }

    const templateSections = "visual" in template ? template.visual.sections : template.sections;
    const application =
      "visual" in template
        ? {
            kind: template.kind,
            sections: template.visual.sections,
            visual: template.visual,
          }
        : template;
    const { visual: nextVisual, skippedSections } = applyTemplateToVisual(
      visualHistory.present,
      application,
      operation,
    );
    if (
      operation === "insert" &&
      templateSections.every((sectionId) => sections.includes(sectionId))
    ) {
      setTemplateMessage("La pagina contiene già tutte le sezioni di questo template.");
      return;
    }

    commitVisualChange(nextVisual);
    setSelectedLayerIds(["page"]);
    setTemplateMessage(
      skippedSections.length
        ? `Template applicato. Sezioni già presenti e non sovrascritte: ${skippedSections
            .map((sectionId) => sectionDefinitions[sectionId].label)
            .join(", ")}.`
        : operation === "insert"
          ? "Template aggiunto alla pagina senza sostituire i contenuti esistenti."
          : "Pagina sostituita con il template.",
    );
  }

  function removeCustomTemplate(template: CustomTemplate) {
    if (!window.confirm(`Rimuovere il template personale "${template.name}" dal progetto?`)) return;
    setCustomTemplates((current) => current.filter((item) => item.id !== template.id));
    setTemplateMessage(`Template "${template.name}" rimosso dal progetto.`);
    setTemplateError("");
    markUnsaved();
  }

  function moveSection(index: number, direction: -1 | 1) {
    const destination = index + direction;
    if (destination < 0 || destination >= sections.length) return;
    if (isSectionLocked(sections[index]) || isSectionLocked(sections[destination])) return;

    const nextSections = [...sections];
    [nextSections[index], nextSections[destination]] = [nextSections[destination], nextSections[index]];
    commitVisualChange({
      ...visualHistory.present,
      sections: nextSections,
    });
    setStructureMessage("Ordine delle sezioni aggiornato.");
  }

  function reorderSection(source: SectionId, target: SectionId) {
    if (source === target) return;
    if (isSectionLocked(source) || isSectionLocked(target)) return;
    const sourceIndex = sections.indexOf(source);
    const targetIndex = sections.indexOf(target);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const nextSections = [...sections];
    nextSections.splice(sourceIndex, 1);
    nextSections.splice(targetIndex, 0, source);
    commitVisualChange({
      ...visualHistory.present,
      sections: nextSections,
    });
    setStructureMessage("Ordine delle sezioni aggiornato.");
  }

  function moveSectionField(sectionId: SectionId, field: ContentKey, direction: -1 | 1) {
    if (isSectionLocked(sectionId) || effectiveLockedLayerIds.has(`element:${sectionId}:${field}`)) return;
    const currentOrder = getOrderedSectionFields(sectionId, sectionFieldOrders);
    const sourceIndex = currentOrder.indexOf(field);
    const targetIndex = sourceIndex + direction;
    if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= currentOrder.length) return;
    if (effectiveLockedLayerIds.has(`element:${sectionId}:${currentOrder[targetIndex]}`)) return;

    const nextOrder = [...currentOrder];
    [nextOrder[sourceIndex], nextOrder[targetIndex]] = [nextOrder[targetIndex], nextOrder[sourceIndex]];
    const nextOrders = { ...sectionFieldOrders };
    const defaultOrder = sectionDefinitions[sectionId].fields;
    if (nextOrder.every((item, index) => item === defaultOrder[index])) {
      delete nextOrders[sectionId];
    } else {
      nextOrders[sectionId] = nextOrder;
    }

    commitVisualChange({
      ...visualHistory.present,
      sectionFieldOrders: nextOrders,
    });
    setStructureMessage(`${fieldLabels[field]} spostato nella sezione.`);
  }

  function removeSection(sectionId: SectionId) {
    if (!sections.includes(sectionId) || hasLockedLayerInSection(sectionId)) return;
    const nextSections = sections.filter((item) => item !== sectionId);
    commitVisualChange({
      ...visualHistory.present,
      sections: nextSections,
      hiddenLayerIds: pruneHiddenLayerIds(hiddenLayerIds, nextSections),
      lockedLayerIds: pruneLockedLayerIds(lockedLayerIds, nextSections),
      sectionAlignments: pruneSectionAlignments(sectionAlignments, nextSections),
      sectionBackgrounds: pruneSectionBackgrounds(sectionBackgrounds, nextSections),
      sectionButtonLinks: pruneSectionButtonLinks(sectionButtonLinks, nextSections),
      sectionFieldOrders: pruneSectionFieldOrders(sectionFieldOrders, nextSections),
      sectionSpacings: pruneSectionSpacings(sectionSpacings, nextSections),
      layerTextStyles: pruneLayerTextStyles(layerTextStyles, nextSections),
      sectionImages: pruneSectionImages(sectionImages, nextSections),
    });
    setSelectedLayerIds((current) => {
      const remaining = current.filter(
        (id) => id !== `section:${sectionId}` && !id.startsWith(`element:${sectionId}:`),
      );
      return remaining.length ? remaining : ["page"];
    });
    setStructureMessage(`${sectionDefinitions[sectionId].label} rimossa dalla struttura.`);
    setContextMenu(null);
  }

  function toggleCodeMode() {
    if (!codeMode) {
      setDraftCode(createCurrentCode());
      setCodeDirty(false);
      setCodeMode(true);
      setActivePanel("code");
      markUnsaved();
      return;
    }
    if (codeDirty) {
      setPendingCodeExit(true);
      setActivePanel("code");
      return;
    }
    setCodeMode(false);
    setActivePanel(null);
    markUnsaved();
  }

  function discardCodeChanges() {
    setCodeMode(false);
    setCodeDirty(false);
    setPendingCodeExit(false);
    setActivePanel(null);
    markUnsaved();
  }

  function updateCodeHtml(value: string) {
    setDraftCode((current) => ({ ...current, html: value }));
    setCodeDirty(true);
    markUnsaved();
  }

  function updateCodeAsset(kind: "css" | "js", index: number, value: string) {
    setDraftCode((current) => ({
      ...current,
      [kind]: current[kind].map((asset, assetIndex) =>
        assetIndex === index ? { ...asset, content: value } : asset,
      ),
    }));
    setCodeDirty(true);
    markUnsaved();
  }

  function addCodeAsset(kind: "css" | "js") {
    const extension = kind === "css" ? "css" : "js";
    const baseName = kind === "css" ? "styles" : "script";
    const existing = new Set(draftCode[kind].map((asset) => asset.name.toLocaleLowerCase("en")));
    let index = 1;
    let name = `${baseName}.${extension}`;
    while (existing.has(name.toLocaleLowerCase("en"))) {
      index += 1;
      name = `${baseName}-${index}.${extension}`;
    }

    setDraftCode((current) => ({
      ...current,
      [kind]: [...current[kind], { name, content: "" }],
    }));
    setCodeDirty(true);
    markUnsaved();
  }

  async function importFiles(files: File[]) {
    if (!files.length) return;
    if (
      hasUnsavedChanges &&
      !window.confirm("Importare un nuovo progetto sostituirà le modifiche non salvate. Vuoi continuare?")
    ) {
      return;
    }

    setIsImporting(true);
    setImportError("");
    setImportWarnings([]);
    setFileMessage("");
    try {
      const imported = await importProjectFiles(files);
      dispatchVisualHistory({ type: "load", state: initialVisualEditorState });
      updateImageAssets([]);
      setDraftCode(imported.code);
      setCodeMode(true);
      setCodeDirty(true);
      setPendingCodeExit(false);
      setActivePanel("code");
      setSelectedLayerIds(["page"]);
      setLayerMessage("");
      setImportWarnings(imported.warnings);
      setAssetMessage("");
      setAssetError("");
      setHasUnsavedChanges(true);
      setFileMessage(
        `Progetto "${imported.code.htmlName}" importato. Puoi modificarlo in modalità codice ed esportarlo.`,
      );
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Importazione non riuscita.");
    } finally {
      setIsImporting(false);
    }
  }

  async function importImageFiles(files: File[]) {
    if (!files.length) return;
    setIsImportingAssets(true);
    setAssetMessage("");
    setAssetError("");
    try {
      if (imageAssets.length + files.length > maxImageAssets) {
        throw new Error("Il progetto può contenere al massimo 200 immagini.");
      }

      const currentCode = codeMode ? draftCode : createCurrentCode();
      const currentBytes = getCodeByteSize(currentCode) + getImageAssetsByteSize(imageAssets);
      const incomingBytes = files.reduce((total, file) => total + file.size, 0);
      if (currentBytes + incomingBytes > maxProjectBytes) {
        throw new Error("Le immagini superano il limite di 100 MB non compressi per progetto.");
      }

      const names = new Set([
        ...imageAssets.map((asset) => asset.name.toLocaleLowerCase("en")),
        ...currentCode.css.map((asset) => asset.name.toLocaleLowerCase("en")),
        ...currentCode.js.map((asset) => asset.name.toLocaleLowerCase("en")),
        currentCode.htmlName.toLocaleLowerCase("en"),
      ]);
      const imported: ProjectImageAsset[] = [];
      for (const file of files) {
        const name = normalizeAssetName(file.name);
        const key = name.toLocaleLowerCase("en");
        if (names.has(key)) {
          throw new Error(`Il nome "${name}" è duplicato o collide con un altro file del progetto.`);
        }
        names.add(key);
        if (file.size > maxImageAssetBytes) {
          throw new Error(`Il file "${name}" supera il limite di 20 MB.`);
        }
        imported.push(await readImageAsset(file));
      }

      const incoming = createImagePreviews(imported);
      const nextAssets = [...imageAssets, ...incoming];
      if (getCodeByteSize(currentCode) + getImageAssetsByteSize(nextAssets) > maxProjectBytes) {
        incoming.forEach((asset) => URL.revokeObjectURL(asset.previewUrl));
        throw new Error("Le immagini superano il limite di 100 MB non compressi per progetto.");
      }
      updateImageAssets(nextAssets);
      if (codeMode) {
        setImportWarnings(getImportWarnings(draftCode.html, draftCode.css, draftCode.js, nextAssets));
      }
      markUnsaved();
      setAssetMessage(`${imported.length} ${imported.length === 1 ? "immagine aggiunta" : "immagini aggiunte"} alla libreria.`);
    } catch (error) {
      setAssetError(error instanceof Error ? error.message : "Importazione delle immagini non riuscita.");
    } finally {
      setIsImportingAssets(false);
    }
  }

  async function replaceImageAsset(file: File | undefined) {
    const assetId = replacingImageIdRef.current;
    replacingImageIdRef.current = null;
    if (!file || !assetId) return;
    setIsImportingAssets(true);
    setAssetMessage("");
    setAssetError("");
    try {
      const existing = imageAssets.find((asset) => asset.id === assetId);
      if (!existing) throw new Error("L'immagine da sostituire non è più disponibile.");
      const currentCode = codeMode ? draftCode : createCurrentCode();
      if (
        getCodeByteSize(currentCode) +
          getImageAssetsByteSize(imageAssets) -
          existing.content.byteLength +
          file.size >
        maxProjectBytes
      ) {
        throw new Error("La sostituzione supererebbe il limite di 100 MB non compressi per progetto.");
      }

      const readAsset = await readImageAsset(file);
      const replacementName = readAsset.mimeType === existing.mimeType
        ? existing.name
        : normalizeAssetName(
            `${existing.name.replace(/\.[^.]+$/, "")}.${getImageExtension(readAsset.mimeType)}`,
          );
      const reservedNames = [
        ...imageAssets.filter((asset) => asset.id !== existing.id).map((asset) => asset.name),
        ...currentCode.css.map((asset) => asset.name),
        ...currentCode.js.map((asset) => asset.name),
        currentCode.htmlName,
      ].map((name) => name.toLocaleLowerCase("en"));
      if (reservedNames.includes(replacementName.toLocaleLowerCase("en"))) {
        throw new Error(`Il nome "${replacementName}" collide con un altro file del progetto.`);
      }
      const replacement = validateImageAsset({
        ...readAsset,
        id: existing.id,
        name: replacementName,
      });
      const preview = createImagePreviews([replacement])[0];
      if (
        getCodeByteSize(currentCode) +
          getImageAssetsByteSize(imageAssets) -
          existing.content.byteLength +
          replacement.content.byteLength >
        maxProjectBytes
      ) {
        URL.revokeObjectURL(preview.previewUrl);
        throw new Error("La sostituzione supererebbe il limite di 100 MB non compressi per progetto.");
      }
      const nextAssets = imageAssets.map((asset) => asset.id === assetId ? preview : asset);
      updateImageAssets(nextAssets);
      const nextCode = codeMode
        ? replaceImageAssetReferences(draftCode, existing.name, replacement.name)
        : draftCode;
      if (codeMode && nextCode !== draftCode) {
        setDraftCode(nextCode);
        setCodeDirty(true);
      }
      if (codeMode) {
        setImportWarnings(getImportWarnings(nextCode.html, nextCode.css, nextCode.js, nextAssets));
      }
      markUnsaved();
      setAssetMessage(`Immagine "${existing.name}" sostituita.`);
    } catch (error) {
      setAssetError(error instanceof Error ? error.message : "Sostituzione dell'immagine non riuscita.");
    } finally {
      setIsImportingAssets(false);
    }
  }

  function removeImageAsset(assetId: string) {
    if (Object.values(sectionImages).some((image) => image?.assetId === assetId)) {
      setAssetError("Rimuovi prima l'immagine dalle sezioni a cui è assegnata.");
      return;
    }
    if (
      customTemplates.some((template) =>
        Object.values(template.visual.sectionImages).some((image) => image?.assetId === assetId),
      )
    ) {
      setAssetError("L'immagine è usata da un template personale. Rimuovi prima il template o l'immagine dal template.");
      return;
    }
    const asset = imageAssets.find((image) => image.id === assetId);
    if (!asset) return;
    const nextAssets = imageAssets.filter((image) => image.id !== assetId);
    updateImageAssets(nextAssets);
    setAssetError("");
    if (codeMode) {
      setImportWarnings(getImportWarnings(draftCode.html, draftCode.css, draftCode.js, nextAssets));
    }
    markUnsaved();
    setAssetMessage(`Immagine "${asset.name}" rimossa dalla libreria.`);
  }

  function handleImageFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    void importImageFiles(files);
  }

  function handleImageReplacement(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    void replaceImageAsset(file);
  }

  function handleImportFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    void importFiles(files);
  }

  async function openHstudioProject(file: File) {
    if (
      hasUnsavedChanges &&
      !window.confirm("Aprire un altro progetto sostituirà le modifiche non salvate. Vuoi continuare?")
    ) {
      return;
    }

    setIsImporting(true);
    setImportError("");
    setImportWarnings([]);
    setFileMessage("");
    try {
      const project = await readHstudioProject(file);
      const previews = createImagePreviews(project.images);
      dispatchVisualHistory({ type: "load", state: project.visual });
      updateImageAssets(previews);
      setCustomTemplates(project.customTemplates);
      setDraftCode(project.code);
      setCodeMode(project.mode === "code");
      setCodeDirty(false);
      setPendingCodeExit(false);
      setActivePanel(project.mode === "code" ? "code" : null);
      setSelectedLayerIds(["page"]);
      setLayerMessage("");
      setHasUnsavedChanges(false);
      setAssetError("");
      setAssetMessage(`${project.images.length} ${project.images.length === 1 ? "immagine caricata" : "immagini caricate"} nella libreria.`);
      setFileMessage(`Progetto "${file.name}" aperto.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Apertura del progetto non riuscita.");
    } finally {
      setIsImporting(false);
    }
  }

  function handleHstudioFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (file) void openHstudioProject(file);
  }

  function handleFileDragEnter(event: DragEvent<HTMLDivElement>) {
    if (Array.from(event.dataTransfer.types).includes("Files")) setIsFileDrag(true);
  }

  function handleFileDragOver(event: DragEvent<HTMLDivElement>) {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setIsFileDrag(true);
  }

  function handleFileDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    setIsFileDrag(false);
  }

  function handleFileDrop(event: DragEvent<HTMLDivElement>) {
    const files = Array.from(event.dataTransfer.files);
    if (!files.length) return;
    event.preventDefault();
    setIsFileDrag(false);
    void importFiles(files);
  }

  function downloadProjectFile(file: ProjectExportFile) {
    try {
      const blob = new Blob([
        typeof file.content === "string" ? file.content : toArrayBuffer(file.content),
      ], { type: file.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setImportError("");
      setFileMessage(`Scaricato ${file.name}. Per salvare l'intero progetto, scarica anche gli altri file o lo ZIP.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : `Download di "${file.name}" non riuscito.`);
    }
  }

  async function downloadProjectArchive() {
    setIsExportingZip(true);
    setImportError("");
    setFileMessage("");
    try {
      const archive = await createProjectZip(exportFiles);
      const htmlName = exportFiles[0]?.name ?? "index.html";
      const archiveName = `${htmlName.replace(/\.html?$/i, "") || "landing-page"}.zip`;
      const blob = new Blob([new Uint8Array(archive)], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = archiveName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFileMessage(`Sito statico ${archiveName} scaricato. Per salvare il progetto modificabile, usa il formato .hstudio.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Creazione dell'archivio ZIP non riuscita.");
    } finally {
      setIsExportingZip(false);
    }
  }

  async function downloadHstudioProject() {
    setIsSavingProject(true);
    setImportError("");
    setFileMessage("");
    try {
      const code = codeMode ? draftCode : createCurrentCode();
      const archive = await createHstudioArchive({
        mode: codeMode ? "code" : "visual",
        visual: visualHistory.present,
        code,
        images: imageAssets.map(({ id, name, mimeType, content }) => ({
          id,
          name,
          mimeType,
          content,
        })),
        customTemplates,
      });
      const archiveName = getHstudioFileName(code.htmlName);
      const blob = new Blob([new Uint8Array(archive)], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = archiveName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setHasUnsavedChanges(false);
      setCodeDirty(false);
      setFileMessage(`Progetto modificabile ${archiveName} salvato sul tuo computer.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Salvataggio del progetto non riuscito.");
    } finally {
      setIsSavingProject(false);
    }
  }

  function openContextMenu(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const target = event.target instanceof Element ? event.target : null;
    const sectionElement = target?.closest<HTMLElement>("[data-section-id]");
    const sectionId = sectionElement?.dataset.sectionId as SectionId | undefined;
    const rect = sectionElement?.getBoundingClientRect();
    const x = event.clientX || rect?.left || 8;
    const y = event.clientY || rect?.top || 8;
    setContextMenu({
      x: Math.max(8, Math.min(x, window.innerWidth - 224)),
      y: Math.max(8, Math.min(y, window.innerHeight - 210)),
      sectionId: sectionId && sections.includes(sectionId) ? sectionId : null,
    });
  }

  function focusSectionText(sectionId: SectionId) {
    if (isSectionLocked(sectionId)) return;
    setContextMenu(null);
    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-section-id="${sectionId}"] [contenteditable="true"]`)
        ?.focus();
    });
  }

  function startSectionDrag(event: DragEvent<HTMLButtonElement>, sectionId: SectionId) {
    if (isSectionLocked(sectionId)) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(sectionDragType, sectionId);
    event.dataTransfer.setData("text/plain", sectionId);
    setDraggedSection(sectionId);
  }

  function dropSection(event: DragEvent<HTMLElement>, targetId: SectionId) {
    const rawSourceId =
      event.dataTransfer.getData(sectionDragType) || event.dataTransfer.getData("text/plain");
    const sourceId = allSections.find((sectionId) => sectionId === rawSourceId);
    if (
      !sourceId ||
      !sections.includes(sourceId) ||
      isSectionLocked(sourceId) ||
      isSectionLocked(targetId)
    ) {
      setDraggedSection(null);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    reorderSection(sourceId, targetId);
    setDraggedSection(null);
  }

  function renderVisualPreview() {
    const hiddenLayers = new Set(hiddenLayerIds);
    const visibleSections = sections.filter(
      (sectionId) => !hiddenLayers.has(`section:${sectionId}`),
    );
    return (
      <div
        ref={visualPreviewRef}
        className={styles.previewPage}
        data-theme={theme}
        data-layout={layout}
        data-device={device}
        style={{ width: previewWidth }}
        onContextMenu={openContextMenu}
      >
        <header className={styles.previewHeader}>
          {!hiddenLayers.has("element:brand") && (
            <InlineText
              value={content.brand}
              placeholder="Il nome della tua attività"
              label="Nome dell'attività"
              className={styles.previewBrand}
              layerId="element:brand"
              style={getLayerStyleVariables(layerTextStyles["element:brand"], "element")}
              selected={selectedLayerIds.includes("element:brand")}
              locked={effectiveLockedLayerIds.has("element:brand")}
              onSelect={() => selectLayerId("element:brand")}
              onCommit={updateBrand}
            />
          )}
          <nav aria-label="Menu della pagina"><span>La tua pagina</span><span>Contatti</span></nav>
        </header>
        <main
          className={styles.previewContent}
          data-layer-id="page"
          data-layer-kind="page"
          data-selected-layer={selectedLayerIds.includes("page") ? "true" : undefined}
          onClick={(event) => {
            if (event.target === event.currentTarget) selectLayerId("page");
          }}
        >
          {sections.length === 0 && (
            <section className={styles.previewEmpty}>
              <h1>La tua pagina è pronta a prendere forma</h1>
              <p>Aggiungi una sezione dalla toolbar o con il tasto destro.</p>
            </section>
          )}
          {visibleSections.map((sectionId, index) => {
            const definition = sectionDefinitions[sectionId];
            const values = getSectionValues(content, sectionId);
            const isHero = sectionId === "hero";
            const sectionLocked = isSectionLocked(sectionId);
            const titlePlaceholder = isHero ? "Il titolo della tua landing page" : "Titolo della sezione";
            const bodyPlaceholder = "Aggiungi qui le informazioni che vuoi condividere.";
            const hints = activity ? activityHints[activity]?.[sectionId] : undefined;
            const alignment = getSectionAlignment(sectionAlignments, sectionId, device);
            const spacing = getSectionSpacingValue(sectionSpacings, sectionId, device);
            const sectionStyle = {
              ...getLayerStyleVariables(layerTextStyles[`section:${sectionId}`], "section"),
              ...(alignment
                ? {
                    textAlign: alignment,
                    alignItems: isHero ? sectionFlexAlignments[alignment] : undefined,
                  }
                : {}),
              ...(spacing ? { padding: getSectionPadding(spacing, isHero, device) } : {}),
            };
            const renderSectionField = (field: ContentKey) => {
              switch (field) {
                case "title": {
                  if (hiddenLayers.has(`element:${sectionId}:title`)) return null;
                  const Heading = isHero ? "h1" : "h2";
                  return (
                    <Heading>
                      <InlineText
                        value={values.title ?? ""}
                        placeholder={titlePlaceholder}
                        label={`Titolo · ${definition.label}`}
                        className={styles.previewTitle}
                        layerId={`element:${sectionId}:title`}
                        style={getLayerStyleVariables(
                          layerTextStyles[`element:${sectionId}:title`],
                          "element",
                        )}
                        selected={selectedLayerIds.includes(`element:${sectionId}:title`)}
                        locked={effectiveLockedLayerIds.has(`element:${sectionId}:title`)}
                        onSelect={() => selectLayerId(`element:${sectionId}:title`)}
                        onCommit={(value) => updateSectionContent(sectionId, "title", value)}
                      />
                    </Heading>
                  );
                }
                case "body":
                  return hiddenLayers.has(`element:${sectionId}:body`) ? null : (
                    <p>
                      <InlineText
                        value={values.body ?? ""}
                        placeholder={hints?.body ?? fieldHints[sectionId]?.body ?? fieldHints.default?.body ?? bodyPlaceholder}
                        label={`Testo · ${definition.label}`}
                        className={styles.previewBody}
                        multiline
                        layerId={`element:${sectionId}:body`}
                        style={getLayerStyleVariables(
                          layerTextStyles[`element:${sectionId}:body`],
                          "element",
                        )}
                        selected={selectedLayerIds.includes(`element:${sectionId}:body`)}
                        locked={effectiveLockedLayerIds.has(`element:${sectionId}:body`)}
                        onSelect={() => selectLayerId(`element:${sectionId}:body`)}
                        onCommit={(value) => updateSectionContent(sectionId, "body", value)}
                      />
                    </p>
                  );
                case "button":
                  return hiddenLayers.has(`element:${sectionId}:button`) ? null : (
                    <InlineText
                      value={values.button ?? ""}
                      placeholder={hints?.button ?? fieldHints[sectionId]?.button ?? fieldHints.default?.button ?? "Il tuo pulsante"}
                      label={`Pulsante · ${definition.label}`}
                      className={styles.previewButton}
                      layerId={`element:${sectionId}:button`}
                      style={getLayerStyleVariables(
                        layerTextStyles[`element:${sectionId}:button`],
                        "element",
                      )}
                      selected={selectedLayerIds.includes(`element:${sectionId}:button`)}
                      locked={effectiveLockedLayerIds.has(`element:${sectionId}:button`)}
                      link={sectionButtonLinks[sectionId]}
                      onSelect={() => selectLayerId(`element:${sectionId}:button`)}
                      onCommit={(value) => updateSectionContent(sectionId, "button", value)}
                    />
                  );
              }
              return null;
            };
            const sectionImage = sectionImages[sectionId];
            const sectionImageAsset = sectionImage
              ? imageAssets.find((asset) => asset.id === sectionImage.assetId)
              : undefined;
            return (
              <section
                className={`${styles.previewSection}${isHero ? ` ${styles.previewHero}` : ""}${draggedSection === sectionId ? ` ${styles.isDragging}` : ""}`}
                data-section-id={sectionId}
                data-layer-id={`section:${sectionId}`}
                data-layer-kind="section"
                data-section-background={sectionBackgrounds[sectionId]}
                data-selected-layer={selectedLayerIds.includes(`section:${sectionId}`) ? "true" : undefined}
                data-layer-locked={sectionLocked ? "true" : undefined}
                style={Object.keys(sectionStyle).length ? sectionStyle : undefined}
                key={sectionId}
                onClick={(event) => {
                  const target = event.target instanceof Element ? event.target : null;
                  if (!target?.closest('[data-layer-kind="element"]')) {
                    selectLayerId(`section:${sectionId}`);
                  }
                }}
                onDragOver={(event) => {
                  const types = Array.from(event.dataTransfer.types);
                  if (
                    !sectionLocked &&
                    (types.includes(sectionDragType) || types.includes("text/plain"))
                  ) {
                    event.preventDefault();
                  }
                }}
                onDrop={(event) => dropSection(event, sectionId)}
              >
                <button
                  className={styles.dragHandle}
                  type="button"
                  draggable={!sectionLocked}
                  disabled={sectionLocked}
                  aria-label={`Trascina per riordinare ${definition.label}`}
                  title={`Trascina per riordinare ${definition.label}`}
                  onDragStart={(event) => startSectionDrag(event, sectionId)}
                  onDragEnd={() => setDraggedSection(null)}
                >
                  <Icon name="grip" />
                </button>
                <span className={styles.sectionKicker}>
                  {isHero ? selectedActivity?.label ?? "La tua attività" : definition.label}
                </span>
                {sectionImageAsset && (
                  <Image
                    className={styles.previewSectionImage}
                    src={sectionImageAsset.previewUrl}
                    alt={sectionImage?.altText ?? ""}
                    width={600}
                    height={400}
                    unoptimized
                  />
                )}
                {getOrderedSectionFields(sectionId, sectionFieldOrders).map((field) => (
                  <Fragment key={field}>{renderSectionField(field)}</Fragment>
                ))}
                <span className={styles.sectionNumber}>{String(index + 1).padStart(2, "0")}</span>
              </section>
            );
          })}
        </main>
        <footer className={styles.previewFooter}>
          {!hiddenLayers.has("element:brand") && (
            <InlineText
              value={content.brand}
              placeholder="Il nome della tua attività"
              label="Nome dell'attività nel piè di pagina"
              className={styles.previewBrand}
              layerId="element:brand"
              selected={selectedLayerIds.includes("element:brand")}
              onSelect={() => selectLayerId("element:brand")}
              onCommit={updateBrand}
            />
          )}
          <span>Creato con Landing Builder</span>
        </footer>
      </div>
    );
  }

  return (
    <div
      className={styles.app}
      onDragEnter={handleFileDragEnter}
      onDragOver={handleFileDragOver}
      onDragLeave={handleFileDragLeave}
      onDrop={handleFileDrop}
    >
      <header className={styles.toolbar}>
        <Link
          className={styles.brand}
          href="/"
          onClick={(event) => {
            if (hasUnsavedChanges && !window.confirm("Le modifiche restano solo in questa scheda. Vuoi uscire senza salvarle?")) {
              event.preventDefault();
            }
          }}
        >
          <span className={styles.brandMark} aria-hidden="true">LB</span>
          <span>Landing Builder</span>
        </Link>
        <div className={styles.toolbarActions} role="toolbar" aria-label="Comandi del progetto">
          <IconButton
            name="import"
            label={isImporting ? "Importazione in corso" : "Importa progetto"}
            disabled={isImporting}
            onClick={() => importInputRef.current?.click()}
          />
          <span className={styles.toolbarDivider} aria-hidden="true" />
          <div className={styles.historyTools} role="group" aria-label="Cronologia delle modifiche">
            <IconButton
              name="undo"
              label="Annulla"
              shortcuts="Control+Z Meta+Z"
              disabled={!canUndo || codeMode}
              onClick={undoVisualChange}
            />
            <IconButton
              name="redo"
              label="Ripristina"
              shortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
              disabled={!canRedo || codeMode}
              onClick={redoVisualChange}
            />
          </div>
          <span className={styles.toolbarDivider} aria-hidden="true" />
          <div className={styles.deviceTools} role="group" aria-label="Formato dell'anteprima">
            {devices.map((item) => (
              <IconButton
                key={item.id}
                name={item.icon}
                label={`Anteprima ${item.label.toLocaleLowerCase("it")}`}
                pressed={device === item.id}
                onClick={() => {
                  setDevice(item.id);
                  setPreviewWidthPx(devicePreviewWidths[item.id]);
                }}
              />
            ))}
          </div>
          <span className={styles.toolbarDivider} aria-hidden="true" />
          <IconButton
            name="code"
            label={codeMode ? "Modalità codice attiva" : "Apri modalità codice"}
            pressed={codeMode}
            onClick={toggleCodeMode}
          />
          <IconButton
            name="export"
            label="Esporta progetto"
            pressed={activePanel === "export"}
            onClick={() => togglePanel("export")}
          />
        </div>
        <span className={styles.saveStatus} role="status" aria-live="polite">
          <i aria-hidden="true" />
          {hasUnsavedChanges ? "Modifiche non salvate" : "Solo in questa scheda"}
        </span>
      </header>

      <input
        ref={importInputRef}
        className={styles.hiddenInput}
        type="file"
        accept=".html,.htm,.css,.js,text/html,text/css,application/javascript,text/javascript"
        multiple
        tabIndex={-1}
        aria-label="Seleziona file HTML, CSS e JavaScript del progetto"
        onChange={handleImportFiles}
      />
      <input
        ref={hstudioInputRef}
        className={styles.hiddenInput}
        type="file"
        accept=".hstudio,application/zip"
        tabIndex={-1}
        aria-label="Seleziona un progetto .hstudio"
        onChange={handleHstudioFile}
      />
      <input
        ref={imageInputRef}
        className={styles.hiddenInput}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.gif,.svg,image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        multiple
        tabIndex={-1}
        aria-label="Seleziona immagini da aggiungere alla libreria"
        onChange={handleImageFiles}
      />
      <input
        ref={replaceImageInputRef}
        className={styles.hiddenInput}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.gif,.svg,image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        tabIndex={-1}
        aria-label="Seleziona un'immagine sostitutiva"
        onChange={handleImageReplacement}
      />

      <div className={styles.workspace}>
        <nav className={styles.toolRail} role="toolbar" aria-label="Strumenti visuali">
          {([
            ["activity", "activity"],
            ["structure", "sections"],
            ["appearance", "appearance"],
            ["layers", "layers"],
            ["assets", "images"],
          ] as const).map(([panel, icon]) => (
            <IconButton
              key={panel}
              name={icon}
              label={panelTitles[panel]}
              disabled={panel === "layers" && codeMode}
              pressed={activePanel === panel}
              onClick={() => togglePanel(panel)}
            />
          ))}
          <span className={styles.railSpacer} />
          <IconButton
            name="add"
            label="Aggiungi sezione"
            pressed={activePanel === "structure"}
            onClick={() => setActivePanel("structure")}
          />
        </nav>

        <main className={styles.workspaceMain} aria-label="Workspace visuale">
          {!codeMode && !activePanel && (
            <section className={styles.guidedPath} aria-labelledby="guided-path-title">
              <div className={styles.guidedPathHeader}>
                <h2 id="guided-path-title">Percorso consigliato</h2>
                <p>Puoi seguire i passaggi in ordine o spostarti liberamente. Non serve scrivere codice.</p>
              </div>
              <nav aria-label="Passaggi del percorso consigliato">
                <GuidedPathSteps onSelectStep={handleGuidedPathStep} />
              </nav>
            </section>
          )}
          <div className={styles.canvasToolbar}>
            <div>
              <span className={styles.canvasKicker}>{selectedActivity?.label ?? "Landing page"}</span>
              <strong>{codeMode ? draftCode.htmlName : "Pagina senza titolo"}</strong>
            </div>
            <span className={styles.canvasHint}>
              {codeMode ? "Anteprima isolata · gli script non vengono eseguiti" : "Seleziona un testo per modificarlo direttamente"}
            </span>
            <label className={styles.previewWidthControl}>
              <span className={styles.previewWidthLabel}>Larghezza</span>
              <input
                type="range"
                min={320}
                max={1280}
                step={10}
                value={previewWidthPx}
                aria-label="Larghezza anteprima"
                onChange={(event) => setPreviewWidthPx(Number(event.currentTarget.value))}
              />
              <output>{previewWidthPx} px</output>
            </label>
          </div>
          <div className={styles.canvasViewport} data-device={device}>
            {codeMode ? (
              <iframe
                ref={codePreviewRef}
                className={styles.codePreview}
                title="Anteprima isolata della landing page"
                sandbox="allow-same-origin"
                srcDoc={codePreview}
                style={{ width: previewWidth }}
                onLoad={() => setPreviewRevision((revision) => revision + 1)}
              />
            ) : (
              renderVisualPreview()
            )}
          </div>
          <div className={styles.canvasStatus}>
            <span>{sections.length} {sections.length === 1 ? "sezione" : "sezioni"}</span>
            <span>Vista {device === "phone" ? "telefono" : device}</span>
            <span>Trascina il simbolo ⠿ per riordinare</span>
          </div>
        </main>
      </div>

      {activePanel && (
        <aside className={styles.commandPanel} aria-label={panelTitles[activePanel]}>
          <div className={styles.panelHeader}>
            <h2>{panelTitles[activePanel]}</h2>
            <IconButton name="close" label="Chiudi pannello" onClick={() => setActivePanel(null)} />
          </div>
          {!codeMode && (
            <nav className={styles.guidedPathPanel} aria-label="Passaggi del percorso consigliato">
              <p>Vai a un altro passaggio</p>
              <GuidedPathSteps compact onSelectStep={handleGuidedPathStep} />
            </nav>
          )}
          <div className={styles.panelContent}>
            {activePanel === "activity" && (
              <section aria-labelledby="activity-panel-title">
                <h3 id="activity-panel-title">Da dove partiamo?</h3>
                <label className={styles.srOnly} htmlFor="activity-search">Cerca attività</label>
                <input
                  id="activity-search"
                  className={styles.panelInput}
                  type="search"
                  value={search}
                  placeholder="Cerca un'attività o una professione"
                  autoComplete="off"
                  onChange={(event) => setSearch(event.target.value)}
                />
                <div className={styles.activityList} role="group" aria-label="Attività disponibili">
                  {filteredActivities.map((item) => (
                    <button
                      className={styles.activityOption}
                      type="button"
                      key={item.id}
                      aria-pressed={activity === item.id}
                      onClick={() => {
                        if (activity !== item.id) {
                          commitVisualChange({ ...visualHistory.present, activity: item.id });
                        }
                      }}
                    >
                      <span>{item.label}</span>
                      <small>{item.symbol}</small>
                    </button>
                  ))}
                  {filteredActivities.length === 0 && <p>Nessuna corrispondenza. Prova un termine più generale.</p>}
                </div>
              </section>
            )}

            {activePanel === "layers" && (
              <section aria-labelledby="layers-panel-title">
                <h3 id="layers-panel-title">Livelli della pagina</h3>
                <p className={styles.panelHint}>Seleziona un livello per raggiungerlo nel canvas. Usa Ctrl/Cmd+clic per selezionare più livelli; Aspetto mostrerà solo le proprietà condivise. I pulsanti su/giù riordinano i contenuti, l&apos;occhio ne gestisce la visibilità e il lucchetto impedisce le modifiche anche ai discendenti.</p>
                <ol className={styles.layerTree} aria-label="Gerarchia dei livelli">
                  <LayerTreeItem
                    node={layerTree}
                    depth={0}
                    selectedLayerIds={selectedLayerIds}
                    hiddenLayerIds={hiddenLayerIds}
                    lockedLayerIds={lockedLayerIds}
                    effectiveLockedLayerIds={effectiveLockedLayerIds}
                    onSelect={selectLayer}
                    onToggleVisibility={toggleLayerVisibility}
                    onToggleLock={toggleLayerLock}
                    onMoveElement={moveSectionField}
                  />
                </ol>
                {layerMessage && <p className={styles.panelHint} role="status">{layerMessage}</p>}
              </section>
            )}

            {activePanel === "assets" && (
              <section
                aria-labelledby="assets-panel-title"
                onDragEnter={(event) => {
                  if (!Array.from(event.dataTransfer.types).includes("Files")) return;
                  event.stopPropagation();
                  setIsFileDrag(false);
                }}
                onDragOver={(event) => {
                  if (!Array.from(event.dataTransfer.types).includes("Files")) return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.dataTransfer.dropEffect = "copy";
                }}
                onDrop={(event) => {
                  const files = Array.from(event.dataTransfer.files);
                  if (!files.length) return;
                  event.preventDefault();
                  event.stopPropagation();
                  setIsFileDrag(false);
                  void importImageFiles(files);
                }}
              >
                <h3 id="assets-panel-title">Libreria immagini</h3>
                <p className={styles.panelHint}>
                  Risorse locali PNG, JPEG, WebP, GIF e SVG sanificati. Massimo 20 MB ciascuna e 200 per progetto. Trascina qui le immagini per aggiungerle.
                </p>
                <button
                  className={styles.zipButton}
                  type="button"
                  disabled={isImportingAssets || imageAssets.length >= maxImageAssets}
                  onClick={() => imageInputRef.current?.click()}
                >
                  {isImportingAssets ? "Elaborazione immagini…" : "Aggiungi immagini"}
                </button>
                {assetError && <p className={styles.panelHint} role="alert">{assetError}</p>}
                {assetMessage && <p className={styles.panelHint} role="status">{assetMessage}</p>}
                <p className={styles.panelHint}>{imageAssets.length} / {maxImageAssets} immagini</p>
                {imageAssets.length === 0 ? (
                  <p className={styles.panelHint}>La libreria è vuota. Aggiungi immagini per usarle nella pagina o nel codice importato.</p>
                ) : (
                  <ul className={styles.imageAssetList}>
                    {imageAssets.map((asset) => {
                      const isAssigned = Object.values(sectionImages).some(
                        (image) => image?.assetId === asset.id,
                      ) || customTemplates.some((template) =>
                        Object.values(template.visual.sectionImages).some(
                          (image) => image?.assetId === asset.id,
                        ),
                      );
                      const sizeInMb = (asset.content.byteLength / (1024 * 1024)).toFixed(1);
                      return (
                        <li key={asset.id}>
                          <Image
                            src={asset.previewUrl}
                            alt=""
                            width={52}
                            height={52}
                            unoptimized
                          />
                          <div className={styles.imageAssetDetails}>
                            <strong title={asset.name}>{asset.name}</strong>
                            <span>{sizeInMb} MB · {asset.mimeType}</span>
                            <div>
                              <button
                                type="button"
                                disabled={isImportingAssets}
                                onClick={() => {
                                  replacingImageIdRef.current = asset.id;
                                  replaceImageInputRef.current?.click();
                                }}
                              >
                                Sostituisci
                              </button>
                              <button
                                type="button"
                                disabled={isAssigned || isImportingAssets}
                                aria-label={`Rimuovi ${asset.name}`}
                                onClick={() => removeImageAsset(asset.id)}
                              >
                                Rimuovi
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {activePanel === "structure" && (
              <section aria-labelledby="structure-panel-title">
                <h3 id="structure-panel-title">Componi la pagina</h3>
                <div className={styles.modeButtons} role="group" aria-label="Struttura iniziale">
                  <button
                    type="button"
                    aria-pressed={startMode === "suggested"}
                    onClick={() => changeStartMode("suggested")}
                  >
                    Struttura suggerita
                  </button>
                  <button
                    type="button"
                    aria-pressed={startMode === "blank"}
                    onClick={() => changeStartMode("blank")}
                  >
                    Pagina vuota
                  </button>
                </div>
                <h4>Sezioni presenti</h4>
                <ol className={styles.panelSectionList}>
                  {sections.map((sectionId, index) => (
                    <li key={`${sectionId}-${index}`}>
                      <span>{sectionDefinitions[sectionId].label}</span>
                      <div>
                        <IconButton
                          name="up"
                          label={`Sposta ${sectionDefinitions[sectionId].label} in alto`}
                          disabled={
                            index === 0 ||
                            isSectionLocked(sectionId) ||
                            isSectionLocked(sections[index - 1])
                          }
                          onClick={() => moveSection(index, -1)}
                        />
                        <IconButton
                          name="down"
                          label={`Sposta ${sectionDefinitions[sectionId].label} in basso`}
                          disabled={
                            index === sections.length - 1 ||
                            isSectionLocked(sectionId) ||
                            isSectionLocked(sections[index + 1])
                          }
                          onClick={() => moveSection(index, 1)}
                        />
                        <IconButton
                          name="remove"
                          label={`Rimuovi ${sectionDefinitions[sectionId].label}`}
                          disabled={hasLockedLayerInSection(sectionId)}
                          onClick={() => removeSection(sectionId)}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
                <h4>Aggiungi una sezione</h4>
                <div className={styles.addSectionGrid}>
                  {allSections.filter((sectionId) => !sections.includes(sectionId)).map((sectionId) => (
                    <button key={sectionId} type="button" onClick={() => addSection(sectionId)}>
                      <Icon name="add" />
                      {sectionDefinitions[sectionId].label}
                    </button>
                  ))}
                  {allSections.every((sectionId) => sections.includes(sectionId)) && (
                    <p>Tutte le sezioni disponibili sono già nella pagina.</p>
                  )}
                </div>
                <p className={styles.panelHint} role="status">{structureMessage || "Riordina le sezioni trascinandole nel canvas o usando le frecce."}</p>
                <div className={styles.templateLibrary}>
                  <h4>Libreria di sezioni e template</h4>
                  <p className={styles.panelHint}>
                    Cerca e visualizza la struttura prima di applicarla. I preset non aggiungono testi dimostrativi.
                  </p>
                  <label className={styles.panelHint} htmlFor="template-library-search">
                    Cerca template e sezioni
                  </label>
                  <input
                    id="template-library-search"
                    className={styles.panelInput}
                    type="search"
                    value={templateSearch}
                    onChange={(event) => setTemplateSearch(event.currentTarget.value)}
                  />
                  <h5>Pagine</h5>
                  {filteredPageTemplates.map((template) => (
                    <article className={styles.templateCard} key={template.id}>
                      <strong>{template.name}</strong>
                      <p>{template.description}</p>
                      <ol aria-label={`Anteprima ${template.name}`}>
                        {template.sections.map((sectionId) => (
                          <li key={sectionId}>{sectionDefinitions[sectionId].label}</li>
                        ))}
                      </ol>
                      <div className={styles.templateActions}>
                        <button
                          type="button"
                          disabled={codeMode}
                          onClick={() => applyReusableTemplate(template, "insert")}
                        >
                          Aggiungi alla pagina
                        </button>
                        <button
                          type="button"
                          disabled={codeMode}
                          onClick={() => applyReusableTemplate(template, "replace")}
                        >
                          Sostituisci pagina
                        </button>
                      </div>
                    </article>
                  ))}
                  <h5>Sezioni</h5>
                  {filteredSectionTemplates.map((template) => (
                    <article className={styles.templateCard} key={template.id}>
                      <strong>{template.name}</strong>
                      <p>{template.description}</p>
                      <ol aria-label={`Anteprima ${template.name}`}>
                        {template.sections.map((sectionId) => (
                          <li key={sectionId}>{sectionDefinitions[sectionId].label}</li>
                        ))}
                      </ol>
                      <div className={styles.templateActions}>
                        <button
                          type="button"
                          disabled={codeMode}
                          onClick={() => applyReusableTemplate(template, "insert")}
                        >
                          Aggiungi alla pagina
                        </button>
                        <button
                          type="button"
                          disabled={codeMode}
                          onClick={() => applyReusableTemplate(template, "replace")}
                        >
                          Sostituisci pagina
                        </button>
                      </div>
                    </article>
                  ))}
                  <h5>Template personali ({customTemplates.length}/{maxSavedTemplates})</h5>
                  <label className={styles.panelHint} htmlFor="custom-template-name">
                    Nome del template personale
                  </label>
                  <input
                    id="custom-template-name"
                    className={styles.panelInput}
                    type="text"
                    maxLength={maxTemplateNameLength}
                    value={templateName}
                    onChange={(event) => {
                      setTemplateName(event.currentTarget.value);
                      setTemplateError("");
                    }}
                  />
                  <div className={styles.templateActions}>
                    <button
                      type="button"
                      disabled={codeMode || customTemplates.length >= maxSavedTemplates}
                      onClick={() => saveCustomTemplate("page")}
                    >
                      Salva pagina corrente
                    </button>
                    <button
                      type="button"
                      disabled={codeMode || customTemplates.length >= maxSavedTemplates || selectedSectionIds.length === 0}
                      onClick={() => saveCustomTemplate("sections")}
                    >
                      Salva sezioni selezionate ({selectedSectionIds.length})
                    </button>
                  </div>
                  {templateError && <p className={styles.panelHint} role="alert">{templateError}</p>}
                  {filteredCustomTemplates.map((template) => (
                    <article className={styles.templateCard} key={template.id}>
                      <strong>{template.name}</strong>
                      <p>{template.kind === "page" ? "Pagina completa" : "Sezioni selezionate"}</p>
                      <ol aria-label={`Anteprima ${template.name}`}>
                        {template.visual.sections.map((sectionId) => (
                          <li key={sectionId}>{sectionDefinitions[sectionId].label}</li>
                        ))}
                        {template.visual.sections.length === 0 && <li>Pagina vuota</li>}
                      </ol>
                      <div className={styles.templateActions}>
                        <button
                          type="button"
                          disabled={codeMode}
                          onClick={() => applyReusableTemplate(template, "insert")}
                        >
                          Aggiungi alla pagina
                        </button>
                        <button
                          type="button"
                          disabled={codeMode}
                          onClick={() => applyReusableTemplate(template, "replace")}
                        >
                          Sostituisci pagina
                        </button>
                        <button type="button" onClick={() => removeCustomTemplate(template)}>
                          Rimuovi
                        </button>
                      </div>
                    </article>
                  ))}
                  {filteredPageTemplates.length + filteredSectionTemplates.length + filteredCustomTemplates.length === 0 && (
                    <p className={styles.panelHint}>Nessun template trovato. Prova un altro termine.</p>
                  )}
                  {templateMessage && <p className={styles.panelHint} role="status">{templateMessage}</p>}
                  {codeMode && <p className={styles.panelHint}>I template sono disponibili in modalità visuale.</p>}
                </div>
              </section>
            )}

            {activePanel === "appearance" && (
              <section aria-labelledby="appearance-panel-title">
                <h3 id="appearance-panel-title">Aspetto</h3>
                {hasLockedSelectedLayers && (
                  <p className={styles.panelHint} role="status">
                    Sblocca i livelli selezionati dal pannello Livelli per modificarne contenuti e proprietà.
                  </p>
                )}
                <h4>Palette</h4>
                <div className={styles.themeOptions}>
                  {themes.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={item.accessibleLabel}
                      aria-pressed={theme === item.id}
                      onClick={() => {
                        if (theme !== item.id) {
                          commitVisualChange({ ...visualHistory.present, theme: item.id });
                        }
                      }}
                    >
                      <span className={styles.swatches}>
                        {item.colors.map((color) => <i key={color} style={{ backgroundColor: color }} />)}
                      </span>
                      {item.label}
                    </button>
                  ))}
                </div>
                <h4>Spaziatura</h4>
                <div className={styles.modeButtons} role="group" aria-label="Spaziatura della pagina">
                  {layouts.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={layout === item.id}
                      title={item.description}
                      onClick={() => {
                        if (layout !== item.id) {
                          commitVisualChange({ ...visualHistory.present, layout: item.id });
                        }
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {selectedButtonSectionId && !hasLockedSelectedLayers && (
                  <section className={styles.linkInspector} aria-label="Collegamento del pulsante selezionato">
                    <h4>Collegamento del pulsante · {sectionDefinitions[selectedButtonSectionId].label}</h4>
                    <label className={styles.linkFieldLabel}>
                      Destinazione
                      <input
                        className={styles.linkField}
                        type="text"
                        value={linkHrefDraft}
                        placeholder="https://esempio.it"
                        autoCapitalize="off"
                        spellCheck={false}
                        aria-label="Destinazione del pulsante"
                        aria-invalid={Boolean(linkValidationError)}
                        aria-describedby={linkValidationError ? "button-link-error" : undefined}
                        onChange={(event) => {
                          const value = event.currentTarget.value;
                          setLinkDraft({
                            sectionId: selectedButtonSectionId,
                            href: value,
                            openInNewTab: linkOpenInNewTabDraft,
                          });
                          setLinkValidationState(
                            value.trim() && !isSafeLinkHref(value)
                              ? { sectionId: selectedButtonSectionId, message: invalidLinkMessage }
                              : null,
                          );
                        }}
                      />
                    </label>
                    {linkValidationError && (
                      <p className={styles.panelHint} id="button-link-error" role="alert">
                        {linkValidationError}
                      </p>
                    )}
                    <div className={styles.modeButtons} role="group" aria-label="Comportamento del link">
                      <button
                        type="button"
                        aria-pressed={!linkOpenInNewTabDraft}
                        disabled={!linkHrefDraft.trim() || Boolean(linkValidationError)}
                        onClick={() => setLinkDraft({
                          sectionId: selectedButtonSectionId,
                          href: linkHrefDraft,
                          openInNewTab: false,
                        })}
                      >
                        Stessa scheda
                      </button>
                      <button
                        type="button"
                        aria-pressed={linkOpenInNewTabDraft}
                        disabled={!linkHrefDraft.trim() || Boolean(linkValidationError)}
                        onClick={() => setLinkDraft({
                          sectionId: selectedButtonSectionId,
                          href: linkHrefDraft,
                          openInNewTab: true,
                        })}
                      >
                        Nuova scheda
                      </button>
                    </div>
                    <div className={styles.linkActions}>
                      <button
                        type="button"
                        disabled={!linkHrefDraft.trim() || Boolean(linkValidationError)}
                        onClick={applySelectedButtonLink}
                      >
                        Applica collegamento
                      </button>
                      <button
                        type="button"
                        disabled={!selectedButtonLink}
                        onClick={removeSelectedButtonLink}
                      >
                        Rimuovi collegamento
                      </button>
                    </div>
                    <p className={styles.panelHint}>
                      Sono accettati URL web, email, telefono e destinazioni locali; i link non vengono aperti nell&apos;anteprima.
                    </p>
                  </section>
                )}
                {selectedSectionIds.length > 0 && (
                  <>
                    <h4>Immagini delle sezioni selezionate</h4>
                    {selectedSectionIds.map((sectionId) => {
                      const label = sectionDefinitions[sectionId].label;
                      const sectionImage = sectionImages[sectionId];
                      return (
                        <fieldset className={styles.sectionImageEditor} key={sectionId}>
                          <legend>{label}</legend>
                          <label>
                            Testo alternativo
                            <input
                              className={styles.panelInput}
                              type="text"
                              aria-label={`Testo alternativo · ${label}`}
                              value={sectionImage?.altText ?? ""}
                              disabled={!sectionImage}
                              onChange={(event) => updateSectionImageAlt(sectionId, event.target.value)}
                            />
                          </label>
                          <label>
                            Immagine
                            <select
                              className={styles.panelInput}
                              aria-label={`Immagine · ${label}`}
                              value={sectionImage?.assetId ?? ""}
                              onChange={(event) => updateSectionImage(sectionId, event.target.value)}
                            >
                              <option value="">Nessuna immagine</option>
                              {imageAssets.map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                          </label>
                          {sectionImage && !sectionImage.altText.trim() && (
                            <p className={styles.panelHint} role="alert">
                              Inserisci un testo alternativo prima di salvare o esportare il progetto.
                            </p>
                          )}
                        </fieldset>
                      );
                    })}
                  </>
                )}
                {canEditSelectedLayerStyles && (
                  <>
                    <h4>Colore del testo nei livelli selezionati</h4>
                    <div className={`${styles.modeButtons} ${styles.alignmentOptions}`} role="group" aria-label="Colore del testo">
                      {layerTextColorOptions.map((item) => (
                        <button
                          key={item.id ?? "inherit"}
                          type="button"
                          aria-pressed={selectedLayerTextColor === (item.id ?? "inherit")}
                          onClick={() => updateSelectedLayerTextColor(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    {selectedLayerTextColors.size > 1 && (
                      <p className={styles.panelHint} role="status">
                        Valori misti per il colore del testo. Scegli un colore per uniformarli.
                      </p>
                    )}
                    <h4>Dimensione del testo nei livelli selezionati</h4>
                    <div className={`${styles.modeButtons} ${styles.alignmentOptions}`} role="group" aria-label="Dimensione del testo">
                      {layerTextSizeOptions.map((item) => (
                        <button
                          key={item.id ?? "inherit"}
                          type="button"
                          aria-pressed={selectedLayerTextSize === (item.id ?? "inherit")}
                          onClick={() => updateSelectedLayerTextSize(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    {selectedLayerTextSizes.size > 1 && (
                      <p className={styles.panelHint} role="status">
                        Valori misti per la dimensione del testo. Scegli una dimensione per uniformarli.
                      </p>
                    )}
                  </>
                )}
                {selectedLayersAreSections && (
                  <>
                    <h4>Sfondo delle sezioni selezionate</h4>
                    <div className={`${styles.modeButtons} ${styles.alignmentOptions}`} role="group" aria-label="Sfondo delle sezioni">
                      {sectionBackgroundOptions.map((item) => (
                        <button
                          key={item.id ?? "default"}
                          type="button"
                          aria-pressed={selectedSectionBackground === (item.id ?? "default")}
                          onClick={() => updateSelectedSectionBackground(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    {selectedSectionBackgroundValues.size > 1 && (
                      <p className={styles.panelHint} role="status">
                        Sfondi diversi nelle sezioni selezionate. Scegli un valore per uniformarle.
                      </p>
                    )}
                    <h4>
                      Allineamento delle sezioni selezionate · {devices.find((item) => item.id === device)?.label}
                    </h4>
                    <div className={`${styles.modeButtons} ${styles.alignmentOptions}`} role="group" aria-label="Allineamento delle sezioni">
                      {sectionAlignmentOptions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selectedSectionAlignment === item.id}
                          onClick={() => updateSelectedSectionAlignment(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    {selectedAlignments.size > 1 && (
                      <p className={styles.panelHint} role="status">
                        Valori misti nelle sezioni selezionate. Scegli un allineamento per uniformarle.
                      </p>
                    )}
                    {selectedAlignments.size <= 1 && hasInheritedSectionAlignment && (
                      <p className={styles.panelHint} role="status">
                        {selectedSectionIds.length === 1
                          ? "Valore ereditato da un formato più ampio. Modifica per creare un override."
                          : "Alcune sezioni ereditano l'allineamento. Modifica per creare override specifici."}
                      </p>
                    )}
                    {device !== "desktop" && (
                      <button
                        className={styles.inheritStyleButton}
                        type="button"
                        disabled={!selectedSectionIds.some((sectionId) => sectionAlignments[sectionId]?.[device])}
                        onClick={resetSelectedSectionAlignment}
                      >
                        Ripristina valore ereditato
                      </button>
                    )}
                    <h4>
                      Spaziatura interna delle sezioni selezionate · {devices.find((item) => item.id === device)?.label}
                    </h4>
                    <div className={`${styles.modeButtons} ${styles.alignmentOptions}`} role="group" aria-label="Spaziatura interna delle sezioni">
                      {sectionSpacingOptions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selectedSectionSpacing === item.id}
                          onClick={() => updateSelectedSectionSpacing(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    {selectedSpacings.size > 1 && (
                      <p className={styles.panelHint} role="status">
                        Valori di spaziatura misti nelle sezioni selezionate. Scegli un valore per uniformarle.
                      </p>
                    )}
                    {selectedSpacings.size <= 1 && hasInheritedSectionSpacing && (
                      <p className={styles.panelHint} role="status">
                        {selectedSectionIds.length === 1
                          ? "Spaziatura ereditata da un formato più ampio. Modifica per creare un override."
                          : "Alcune sezioni ereditano la spaziatura. Modifica per creare override specifici."}
                      </p>
                    )}
                    {selectedSectionIds.some((sectionId) => sectionSpacings[sectionId]?.[device]) && (
                      <button
                        className={styles.inheritStyleButton}
                        type="button"
                        onClick={resetSelectedSectionSpacing}
                      >
                        {device === "desktop"
                          ? "Ripristina spaziatura predefinita"
                          : "Ripristina spaziatura ereditata"}
                      </button>
                    )}
                  </>
                )}
              </section>
            )}

            {activePanel === "code" && (
              <section aria-labelledby="code-panel-title">
                <h3 id="code-panel-title">Modifica sorgente</h3>
                <p className={styles.panelHint}>Il progetto importato resta isolato: gli script non vengono eseguiti nell&apos;anteprima.</p>
                {pendingCodeExit && (
                  <div className={styles.codeWarning} role="alert">
                    <p>Le modifiche al codice non si sincronizzano con la pagina visuale.</p>
                    <button type="button" onClick={() => setPendingCodeExit(false)}>Resta nel codice</button>
                    <button type="button" onClick={discardCodeChanges}>Scarta le modifiche e torna al visuale</button>
                  </div>
                )}
                <label className={styles.codeField}>
                  HTML · {draftCode.htmlName}
                  <textarea spellCheck={false} value={draftCode.html} onChange={(event) => updateCodeHtml(event.target.value)} />
                </label>
                {draftCode.css.map((asset, index) => (
                  <label className={styles.codeField} key={`css-${asset.name}`}>
                    CSS · {asset.name}
                    <textarea spellCheck={false} value={asset.content} onChange={(event) => updateCodeAsset("css", index, event.target.value)} />
                  </label>
                ))}
                {draftCode.js.map((asset, index) => (
                  <label className={styles.codeField} key={`js-${asset.name}`}>
                    JavaScript · {asset.name}
                    <textarea spellCheck={false} value={asset.content} onChange={(event) => updateCodeAsset("js", index, event.target.value)} />
                  </label>
                ))}
                <div className={styles.codeAssetActions}>
                  <button type="button" onClick={() => addCodeAsset("css")}>Aggiungi CSS</button>
                  <button type="button" onClick={() => addCodeAsset("js")}>Aggiungi JavaScript</button>
                </div>
                <button className={styles.returnVisualButton} type="button" onClick={toggleCodeMode}>Torna alla pagina visuale</button>
              </section>
            )}

            {activePanel === "export" && (
              <section aria-labelledby="export-panel-title">
                <h3 id="export-panel-title">Salva ed esporta</h3>
                <p className={styles.panelHint}>Il progetto modificabile .hstudio e il sito statico ZIP sono file distinti, preparati nel browser.</p>
                {!codeMode && (missingContentCount > 0 || sections.length === 0) && (
                  <p className={styles.panelHint} role="status">
                    {sections.length === 0
                      ? "La pagina non contiene sezioni: il sito esportato mostrerà un messaggio provvisorio."
                      : `${missingContentCount} ${missingContentCount === 1 ? "contenuto non è stato compilato" : "contenuti non sono stati compilati"}: il sito esportato mostrerà testi provvisori.`}
                  </p>
                )}
                <section className={styles.qualityAudit} aria-labelledby="quality-audit-title">
                  <h4 id="quality-audit-title">Verifica SEO e accessibilità</h4>
                  <p className={styles.panelHint}>Analisi locale di titolo, descrizione, struttura, link, testi alternativi, contrasto e risorse.</p>
                  <p className={styles.qualityAuditStatus} role="status" aria-live="polite">
                    {!isQualityAuditReady
                      ? "Analisi in corso…"
                      : qualityFindings.length === 0
                        ? "Nessun problema rilevato."
                        : `${qualityErrorCount} ${qualityErrorCount === 1 ? "errore" : "errori"} · ${qualityWarningCount} ${qualityWarningCount === 1 ? "avviso" : "avvisi"}`}
                  </p>
                  {qualityFindings.length > 0 && (
                    <ul className={styles.qualityFindingList}>
                      {qualityFindings.map((finding) => (
                        <li key={finding.id}>
                          <button
                            className={styles.qualityFinding}
                            type="button"
                            data-severity={finding.severity}
                            onClick={() => navigateToQualityFinding(finding)}
                          >
                            <span className={styles.qualityFindingMeta}>
                              {finding.severity === "error" ? "Errore" : "Avviso"}
                              {" · "}
                              {finding.category === "seo"
                                ? "SEO"
                                : finding.category === "resources"
                                  ? "Risorse"
                                  : "Accessibilità"}
                            </span>
                            <span>{finding.message}</span>
                            <span className={styles.qualityFindingAction}>Vai al controllo</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className={styles.panelHint}>I risultati non bloccano il salvataggio o l&apos;esportazione.</p>
                </section>
                <label className={styles.metadataField}>
                  <span>Descrizione per i motori di ricerca</span>
                  <textarea
                    className={styles.panelInput}
                    aria-label="Descrizione SEO"
                    maxLength={320}
                    value={metaDescription}
                    placeholder="Descrivi brevemente il contenuto della pagina."
                    onChange={(event) => updateMetaDescription(event.currentTarget.value)}
                  />
                </label>
                <button
                  className={styles.zipButton}
                  type="button"
                  disabled={isSavingProject || isImporting}
                  onClick={() => void downloadHstudioProject()}
                >
                  {isSavingProject ? "Salvo il progetto…" : "Salva progetto modificabile (.hstudio)"}
                </button>
                <button
                  className={styles.returnVisualButton}
                  type="button"
                  disabled={isImporting}
                  onClick={() => hstudioInputRef.current?.click()}
                >
                  {isImporting ? "Apro il progetto…" : "Apri progetto .hstudio"}
                </button>
                <h4>File del sito statico</h4>
                {!codeMode && (missingContentCount > 0 || sections.length === 0) && (
                  <p className={styles.panelHint} role="status">
                    {sections.length === 0
                      ? "La pagina non contiene sezioni: il sito esportato mostrerà un messaggio provvisorio."
                      : `${missingContentCount} ${missingContentCount === 1 ? "contenuto non è stato compilato" : "contenuti non sono stati compilati"}: il sito esportato mostrerà testi provvisori.`}
                  </p>
                )}
                <ul className={styles.exportList}>
                  {exportFiles.map((file) => (
                    <li key={file.name}>
                      <span>{file.name}</span>
                      <button type="button" onClick={() => downloadProjectFile(file)}>Scarica</button>
                    </li>
                  ))}
                </ul>
                <button
                  className={styles.zipButton}
                  type="button"
                  disabled={isExportingZip}
                  onClick={() => void downloadProjectArchive()}
                >
                  {isExportingZip ? "Creo lo ZIP…" : "Scarica sito statico ZIP"}
                </button>
              </section>
            )}
          </div>
        </aside>
      )}

      {contextMenu && (
        <div
          ref={contextMenuRef}
          className={styles.contextMenu}
          role="menu"
          aria-label={contextMenu.sectionId ? `Azioni per ${sectionDefinitions[contextMenu.sectionId].label}` : "Azioni della pagina"}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(event) => event.preventDefault()}
        >
          {contextMenu.sectionId ? (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={isSectionLocked(contextMenu.sectionId)}
                onClick={() => focusSectionText(contextMenu.sectionId!)}
              >
                Modifica testo
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={
                  sections.indexOf(contextMenu.sectionId) === 0 ||
                  isSectionLocked(contextMenu.sectionId) ||
                  isSectionLocked(sections[sections.indexOf(contextMenu.sectionId) - 1])
                }
                onClick={() => {
                  moveSection(sections.indexOf(contextMenu.sectionId!), -1);
                  setContextMenu(null);
                }}
              >
                Sposta sezione in alto
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={
                  sections.indexOf(contextMenu.sectionId) === sections.length - 1 ||
                  isSectionLocked(contextMenu.sectionId) ||
                  isSectionLocked(sections[sections.indexOf(contextMenu.sectionId) + 1])
                }
                onClick={() => {
                  moveSection(sections.indexOf(contextMenu.sectionId!), 1);
                  setContextMenu(null);
                }}
              >
                Sposta sezione in basso
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={hasLockedLayerInSection(contextMenu.sectionId)}
                onClick={() => removeSection(contextMenu.sectionId!)}
              >
                Rimuovi sezione
              </button>
            </>
          ) : (
            <button type="button" role="menuitem" onClick={() => {
              setActivePanel("structure");
              setContextMenu(null);
            }}>
              Aggiungi una sezione…
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => {
            setActivePanel("appearance");
            setContextMenu(null);
          }}>
            Cambia aspetto…
          </button>
        </div>
      )}

      {(importError || fileMessage || importWarnings.length > 0) && (
        <div className={styles.notifications} aria-live="polite">
          {importError && <p role="alert">{importError}</p>}
          {importWarnings.map((warning) => <p key={warning}>{warning}</p>)}
          {fileMessage && <p role="status">{fileMessage}</p>}
        </div>
      )}

      {isFileDrag && (
        <div className={styles.dropOverlay} aria-live="polite">
          <Icon name="import" />
          <span>Rilascia i file HTML, CSS e JavaScript per importarli</span>
        </div>
      )}
    </div>
  );
}

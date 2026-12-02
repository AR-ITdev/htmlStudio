import { sectionDefinitions, type SectionId } from "@/lib/studio-data";

export type QualitySeverity = "error" | "warning";
export type QualityCategory = "seo" | "accessibility" | "resources";
export type QualityFocus = "brand" | "description" | "structure" | "link" | "alt" | "contrast" | "code";

export type QualityFinding = {
  id: string;
  severity: QualitySeverity;
  category: QualityCategory;
  message: string;
  focus: QualityFocus;
  sectionId?: SectionId;
  domPath?: number[];
};

type ParsedColor = { red: number; green: number; blue: number; alpha: number };

function getDomPath(element: Element) {
  const path: number[] = [];
  let current: Element | null = element;
  while (current?.parentElement) {
    const parent: Element = current.parentElement;
    path.unshift(Array.prototype.indexOf.call(parent.children, current) as number);
    current = parent;
  }
  return path;
}

function getSectionId(element: Element): SectionId | undefined {
  const sectionId = element.closest("[data-section-id]")?.getAttribute("data-section-id");
  return sectionId && Object.prototype.hasOwnProperty.call(sectionDefinitions, sectionId)
    ? sectionId as SectionId
    : undefined;
}

function getAccessibleName(element: Element) {
  const ariaLabel = element.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;
  const labelledBy = element.getAttribute("aria-labelledby");
  if (labelledBy) {
    const name = labelledBy
      .split(/\s+/)
      .map((id) => element.ownerDocument.getElementById(id)?.textContent?.trim() ?? "")
      .join(" ")
      .trim();
    if (name) return name;
  }
  const text = element.textContent?.trim();
  if (text) return text;
  const imageAlt = Array.from(element.querySelectorAll("img"))
    .map((image) => image.getAttribute("alt")?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
  return imageAlt || element.getAttribute("title")?.trim() || "";
}

function parseColor(value: string): ParsedColor | undefined {
  const match = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+)\s*)?\)$/i.exec(value);
  if (!match) return undefined;
  return {
    red: Number(match[1]),
    green: Number(match[2]),
    blue: Number(match[3]),
    alpha: match[4] === undefined ? 1 : Number(match[4]),
  };
}

function compositeColor(foreground: ParsedColor, background: ParsedColor): ParsedColor {
  const alpha = foreground.alpha + background.alpha * (1 - foreground.alpha);
  if (alpha === 0) return { red: 255, green: 255, blue: 255, alpha: 1 };
  return {
    red: (foreground.red * foreground.alpha + background.red * background.alpha * (1 - foreground.alpha)) / alpha,
    green: (foreground.green * foreground.alpha + background.green * background.alpha * (1 - foreground.alpha)) / alpha,
    blue: (foreground.blue * foreground.alpha + background.blue * background.alpha * (1 - foreground.alpha)) / alpha,
    alpha,
  };
}

function getEffectiveBackground(element: Element, root: Element, view: Window) {
  if (!root.contains(element)) return undefined;
  const ancestors: Element[] = [];
  let current: Element | null = element;
  while (current) {
    ancestors.push(current);
    current = current.parentElement;
  }

  let background: ParsedColor = { red: 255, green: 255, blue: 255, alpha: 1 };
  for (const ancestor of ancestors.reverse()) {
    const style = view.getComputedStyle(ancestor);
    if (style.backgroundImage !== "none") return undefined;
    const color = parseColor(style.backgroundColor);
    if (color) background = compositeColor(color, background);
  }
  return background;
}

function relativeLuminance(color: ParsedColor) {
  const linear = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color.red) + 0.7152 * linear(color.green) + 0.0722 * linear(color.blue);
}

function getContrastRatio(first: ParsedColor, second: ParsedColor) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function checkTextContrast(root: Element): QualityFinding[] {
  const view = root.ownerDocument.defaultView;
  if (!view) return [];
  const findings: QualityFinding[] = [];
  const textElements = root.querySelectorAll("*");
  for (const element of textElements) {
    const hasDirectText = Array.from(element.childNodes).some(
      (node) => node.nodeType === 3 && Boolean(node.textContent?.trim()),
    );
    if (
      !hasDirectText ||
      ["SCRIPT", "STYLE", "NOSCRIPT"].includes(element.tagName) ||
      element.closest("[aria-hidden='true']") ||
      element.closest(".dragHandle, .sectionNumber")
    ) {
      continue;
    }

    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const foreground = parseColor(style.color);
    const background = getEffectiveBackground(element, root, view);
    if (!foreground || !background) continue;

    let opacity = 1;
    let ancestor: Element | null = element;
    while (ancestor) {
      const ancestorOpacity = Number.parseFloat(view.getComputedStyle(ancestor).opacity);
      if (Number.isFinite(ancestorOpacity)) opacity *= ancestorOpacity;
      if (ancestor === root) break;
      ancestor = ancestor.parentElement;
    }
    if (opacity < 0.999) continue;
    const visibleForeground = compositeColor(
      { ...foreground, alpha: foreground.alpha * opacity },
      background,
    );
    const fontSize = Number.parseFloat(style.fontSize);
    const fontWeight = Number.parseInt(style.fontWeight, 10);
    const isLargeText = fontSize >= 24 || fontSize >= 18.66 && fontWeight >= 700;
    const minimumRatio = isLargeText ? 3 : 4.5;
    const ratio = getContrastRatio(visibleForeground, background);
    if (ratio + Number.EPSILON >= minimumRatio) continue;

    const sectionId = getSectionId(element);
    findings.push({
      id: `contrast-${findings.length}`,
      severity: "error",
      category: "accessibility",
      message: `Contrasto insufficiente (${ratio.toFixed(2)}:1; minimo ${minimumRatio}:1).`,
      focus: "contrast",
      sectionId,
      domPath: getDomPath(element),
    });
  }
  return findings;
}

function createFinding(
  element: Element | null,
  id: string,
  severity: QualitySeverity,
  category: QualityCategory,
  message: string,
  focus: QualityFocus,
): QualityFinding {
  return {
    id,
    severity,
    category,
    message,
    focus,
    ...(element ? { sectionId: getSectionId(element), domPath: getDomPath(element) } : {}),
  };
}

export function analyzeProjectQuality(
  document: Document,
  missingResourceWarnings: string[],
  contrastRoot: Element | null,
  visualMode: boolean,
): QualityFinding[] {
  const findings: QualityFinding[] = [];
  const title = document.querySelector("title");
  const titleText = title?.textContent?.trim() ?? "";
  if (!titleText || titleText.toLocaleLowerCase("it") === "il nome della tua attività") {
    findings.push(
      createFinding(title, "page-title", "error", "seo", "Definisci un titolo di pagina descrittivo.", visualMode ? "brand" : "code"),
    );
  }

  const description = document.querySelector('meta[name="description"]');
  if (!description?.getAttribute("content")?.trim()) {
    findings.push(
      createFinding(
        description,
        "meta-description",
        "warning",
        "seo",
        "Aggiungi una descrizione breve e specifica della pagina.",
        visualMode ? "description" : "code",
      ),
    );
  }

  const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  const headingLevels = headings.map((heading) => Number(heading.tagName.slice(1)));
  if (headingLevels.length === 0) {
    findings.push(
      createFinding(
        document.querySelector("[data-section-id]"),
        "heading-missing",
        "error",
        "accessibility",
        "Aggiungi almeno un titolo principale alla pagina.",
        visualMode ? "structure" : "code",
      ),
    );
  } else if (headingLevels[0] !== 1) {
    findings.push(
      createFinding(
        headings[0],
        "heading-first",
        "error",
        "accessibility",
        "La pagina deve iniziare con un titolo di livello 1.",
        visualMode ? "structure" : "code",
      ),
    );
  }
  for (const [index, heading] of headings.entries()) {
    if (!heading.textContent?.trim()) {
      findings.push(
        createFinding(
          heading,
          `heading-empty-${index}`,
          "error",
          "accessibility",
          "Inserisci un testo nel titolo della sezione.",
          visualMode ? "structure" : "code",
        ),
      );
    }
  }
  const h1Elements = headings.filter((heading) => heading.tagName === "H1");
  if (h1Elements.length > 1) {
    findings.push(
      createFinding(
        h1Elements[1],
        "heading-multiple-h1",
        "warning",
        "accessibility",
        "Usa un solo titolo principale di livello 1.",
        visualMode ? "structure" : "code",
      ),
    );
  }
  for (let index = 1; index < headingLevels.length; index += 1) {
    if (headingLevels[index] > headingLevels[index - 1] + 1) {
      findings.push(
        createFinding(
          headings[index],
          `heading-skip-${index}`,
          "warning",
          "accessibility",
          `La gerarchia salta dal livello ${headingLevels[index - 1]} al livello ${headingLevels[index]}.`,
          visualMode ? "structure" : "code",
        ),
      );
    }
  }

  for (const [index, link] of Array.from(document.querySelectorAll("a,button")).entries()) {
    if (!getAccessibleName(link)) {
      findings.push(
        createFinding(
          link,
          `link-name-${index}`,
          "error",
          "accessibility",
          "Aggiungi un nome accessibile al link o al pulsante.",
          visualMode ? "link" : "code",
        ),
      );
    }
  }

  for (const [index, image] of Array.from(document.querySelectorAll("img")).entries()) {
    if (!image.hasAttribute("alt")) {
      findings.push(
        createFinding(
          image,
          `image-alt-missing-${index}`,
          "error",
          "accessibility",
          "Aggiungi un testo alternativo oppure dichiara l'immagine decorativa con alt vuoto.",
          visualMode ? "alt" : "code",
        ),
      );
    } else if (
      !image.getAttribute("alt")?.trim() &&
      image.getAttribute("role") !== "presentation" &&
      !image.closest("[aria-hidden='true']")
    ) {
      findings.push(
        createFinding(
          image,
          `image-alt-empty-${index}`,
          "warning",
          "accessibility",
          "Il testo alternativo è vuoto: verifica che l'immagine sia davvero decorativa.",
          visualMode ? "alt" : "code",
        ),
      );
    }
  }

  findings.push(...checkTextContrast(contrastRoot ?? document.body));
  for (const [index, warning] of missingResourceWarnings.entries()) {
    findings.push({
      id: `missing-resource-${index}`,
      severity: "warning",
      category: "resources",
      message: warning,
      focus: "code",
    });
  }
  return findings;
}

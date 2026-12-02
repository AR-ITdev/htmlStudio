import {
  activityHints,
  fieldHints,
  sectionDefinitions,
  type EditableCode,
  type ContentKey,
  type LayerTextColor,
  type LayerTextSize,
  type LayerTextStyles,
  type PreviewImageAsset,
  type SectionAlignmentOverrides,
  type SectionFieldOrders,
  type SectionSpacingOverrides,
  type SectionSpacing,
  type Device,
  type Layout,
  type ProjectContent,
  type SectionImages,
  type SectionId,
  type SectionBackgrounds,
  type SectionButtonLinks,
  type SectionTextAlignment,
  type Theme,
} from "@/lib/studio-data";
import { getOrderedSectionFields } from "@/lib/layer-model";

type PreviewInput = {
  activity: string;
  content: ProjectContent;
  metaDescription: string;
  hiddenLayerIds: string[];
  layerTextStyles: LayerTextStyles;
  layout: Layout;
  sectionAlignments: SectionAlignmentOverrides;
  sectionBackgrounds: SectionBackgrounds;
  sectionButtonLinks: SectionButtonLinks;
  sectionFieldOrders: SectionFieldOrders;
  sectionSpacings: SectionSpacingOverrides;
  sectionImages: SectionImages;
  imageAssets: PreviewImageAsset[];
  sections: SectionId[];
  theme: Theme;
};

function isActivityHintKey(value: string): value is keyof typeof activityHints {
  return Object.prototype.hasOwnProperty.call(activityHints, value);
}

const previewCsp =
  "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src blob:; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";

const themeColors: Record<Theme, { ink: string; accent: string; paper: string }> = {
  navy: { ink: "#24465b", accent: "#f2c94c", paper: "#fbfaf6" },
  olive: { ink: "#48533e", accent: "#c2aa68", paper: "#f4f0e2" },
  plum: { ink: "#55404e", accent: "#c7a2a3", paper: "#f6f0ed" },
};
const layerTextColors: Record<LayerTextColor, string> = {
  ink: "var(--preview-ink)",
  muted: "#73818a",
  accent: "var(--preview-accent)",
  light: "#fff",
};
const layerTextSizeScales: Record<LayerTextSize, number> = {
  small: 0.85,
  normal: 1,
  large: 1.2,
};
const sectionFlexAlignments: Record<SectionTextAlignment, string> = {
  left: "flex-start",
  center: "center",
  right: "flex-end",
};
const sectionPadding: Record<Device, Record<SectionSpacing, { section: string; hero: string }>> = {
  desktop: {
    compact: { section: "16px", hero: "24px" },
    comfortable: { section: "24px", hero: "32px" },
    spacious: { section: "36px", hero: "40px" },
  },
  tablet: {
    compact: { section: "12px", hero: "16px" },
    comfortable: { section: "20px", hero: "24px" },
    spacious: { section: "28px", hero: "32px" },
  },
  phone: {
    compact: { section: "10px", hero: "12px" },
    comfortable: { section: "16px", hero: "18px" },
    spacious: { section: "20px", hero: "20px" },
  },
};

export function getSectionSpacingValue(
  sectionSpacings: SectionSpacingOverrides,
  sectionId: SectionId,
  device: Device,
) {
  const overrides = sectionSpacings[sectionId];
  if (overrides?.[device]) return overrides[device];
  if (device === "phone" && overrides?.tablet) return overrides.tablet;
  return overrides?.desktop;
}

export function getSectionPadding(spacing: SectionSpacing, isHero: boolean, device: Device) {
  return sectionPadding[device][spacing][isHero ? "hero" : "section"];
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export function getTagAttribute(tag: string, name: string) {
  const attribute = new RegExp(
    `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  ).exec(tag);
  return attribute?.[1] ?? attribute?.[2] ?? attribute?.[3] ?? "";
}

export function findAssetForReference<T extends { name: string }>(reference: string, assets: T[]) {
  const value = reference.trim();
  if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) return undefined;

  const path = value.split(/[?#]/, 1)[0].replace(/\\/g, "/");
  const encodedName = path.split("/").pop();
  if (!encodedName) return undefined;

  let name = encodedName;
  try {
    name = decodeURIComponent(encodedName);
  } catch {
    name = encodedName;
  }

  return assets.find((asset) => asset.name.toLocaleLowerCase("en") === name.toLocaleLowerCase("en"));
}

function createPageMarkup({
  activity,
  content,
  hiddenLayerIds,
  imageAssets,
  layout,
  sectionBackgrounds,
  sectionButtonLinks,
  sectionFieldOrders,
  sectionImages,
  sections,
  theme,
}: PreviewInput) {
  const colors = themeColors[theme];
  const savedBrand = content.brand.trim();
  const brand = savedBrand || "Il nome della tua attività";
  const hidden = new Set(hiddenLayerIds);
  const brandMarkup = hidden.has("element:brand")
    ? ""
    : `<strong data-layer-id="element:brand"${savedBrand ? "" : ' data-placeholder="true"'}>${escapeHtml(brand)}</strong>`;
  const sectionMarkup = sections
    .filter((sectionId) => !hidden.has(`section:${sectionId}`))
    .map((sectionId) => {
      const definition = sectionDefinitions[sectionId];
      const values = content.sections[sectionId] ?? {};
      const isHero = sectionId === "hero";
      const title = values.title?.trim() || (isHero ? "Il titolo della tua landing page" : "Titolo della sezione");
      const hints = isActivityHintKey(activity) ? activityHints[activity]?.[sectionId] : undefined;
      const body =
        values.body?.trim() ||
        hints?.body ||
        fieldHints[sectionId]?.body ||
        fieldHints.default?.body ||
        "Aggiungi qui le informazioni che vuoi condividere.";
      const button =
        values.button?.trim() ||
        hints?.button ||
        fieldHints[sectionId]?.button ||
        fieldHints.default?.button ||
        "Il tuo pulsante";
      const className = isHero ? "preview-section preview-hero" : "preview-section";
      const kicker = isHero ? activity || "La tua attività" : definition.label;
      const sectionImage = sectionImages[sectionId];
      const imageAsset = sectionImage
        ? imageAssets.find((asset) => asset.id === sectionImage.assetId)
        : undefined;
      const titlePlaceholder = values.title?.trim() ? "" : ' data-placeholder="true"';
      const bodyPlaceholder = values.body?.trim() ? "" : ' data-placeholder="true"';
      const buttonPlaceholder = values.button?.trim() ? "" : ' data-placeholder="true"';
      const buttonPlaceholderClass = values.button?.trim() ? "" : "preview-placeholder";
      const titleTag = isHero ? "h1" : "h2";
      const titleMarkup = hidden.has(`element:${sectionId}:title`)
        ? ""
        : `<${titleTag}><span data-layer-id="element:${sectionId}:title"${titlePlaceholder}>${escapeHtml(title)}</span></${titleTag}>`;
      const bodyMarkup =
        definition.fields.includes("body") && !hidden.has(`element:${sectionId}:body`)
          ? `<p><span data-layer-id="element:${sectionId}:body"${bodyPlaceholder}>${escapeHtml(body)}</span></p>`
          : "";
      const buttonMarkup =
        definition.fields.some((field) => field === "button") && !hidden.has(`element:${sectionId}:button`)
          ? sectionButtonLinks[sectionId]
            ? `<a class="preview-button${buttonPlaceholderClass ? ` ${buttonPlaceholderClass}` : ""}" href="${escapeHtml(sectionButtonLinks[sectionId].href)}"${sectionButtonLinks[sectionId].openInNewTab ? ' target="_blank" rel="noopener noreferrer"' : ""} data-layer-id="element:${sectionId}:button"><span${buttonPlaceholder}>${escapeHtml(button)}</span></a>`
            : `<button${buttonPlaceholderClass ? ` class="${buttonPlaceholderClass}"` : ""} type="button" data-layer-id="element:${sectionId}:button"><span${buttonPlaceholder}>${escapeHtml(button)}</span></button>`
          : "";
      const fieldMarkup: Record<ContentKey, string> = {
        title: titleMarkup,
        body: bodyMarkup,
        button: buttonMarkup,
      };
      const orderedContent = getOrderedSectionFields(sectionId, sectionFieldOrders)
        .map((field) => fieldMarkup[field])
        .join("");

      const background = sectionBackgrounds[sectionId];
      const backgroundAttribute = background ? ` data-section-background="${background}"` : "";
      const imageMarkup = imageAsset && !hidden.has(`element:${sectionId}:image`)
        ? `<img class="preview-section-image" src="${escapeHtml(imageAsset.name)}" alt="${escapeHtml(sectionImage?.altText ?? "")}">`
        : "";
      return `<section class="${className}" data-section-id="${sectionId}" data-layer-id="section:${sectionId}"${backgroundAttribute}><span class="preview-section-kicker">${escapeHtml(kicker)}</span>${imageMarkup}${orderedContent}</section>`;
    })
    .join("");
  const emptyMarkup = sections.length
    ? ""
    : '<section class="preview-section preview-empty"><h2>La tua pagina è pronta a prendere forma</h2><p>Aggiungi una sezione per iniziare a costruire l’anteprima.</p></section>';

  return {
    brand,
    colors,
    markup: `<header class="preview-site-header">${brandMarkup}<nav aria-label="Menu della pagina"><span>La tua pagina</span><span>Contatti</span></nav></header><main class="preview-content" data-layout="${layout}">${sectionMarkup}${emptyMarkup}</main><footer class="preview-site-footer">${brandMarkup}<span>Creato con Landing Builder</span></footer>`,
    spacing: layout === "compact" ? "11px" : "18px",
  };
}

function createLayerTextStyleRules(layerTextStyles: LayerTextStyles) {
  const overrides: string[] = [];

  for (const [layerId, style] of Object.entries(layerTextStyles)) {
    if (!style.color && !style.size) continue;

    const scope = layerId.startsWith("section:") ? "section" : "element";
    const declarations = [
      style.color ? `--${scope}-text-color:${layerTextColors[style.color]};` : "",
      style.size ? `--${scope}-font-scale:${layerTextSizeScales[style.size]};` : "",
    ].join("");
    overrides.push(`[data-layer-id="${layerId}"]{${declarations}}`);
  }

  if (!overrides.length) return "";
  const responsiveRules = `.preview-section h1,.preview-section h2{color:var(--element-text-color,var(--section-text-color,var(--preview-ink)));font-size:calc(clamp(24px,4cqw,38px)*var(--section-font-scale,1))}.preview-hero h1,.preview-hero h2{color:var(--element-text-color,var(--section-text-color,#fff));font-size:calc(clamp(34px,5cqw,56px)*var(--section-font-scale,1))}.preview-section h1 [data-layer-id],.preview-section h2 [data-layer-id],.preview-section p [data-layer-id]{color:var(--element-text-color,inherit);font-size:calc(1em*var(--element-font-scale,1))}.preview-section p{color:var(--element-text-color,var(--section-text-color,#73818a));font-size:calc(14px*var(--section-font-scale,1))}.preview-hero p{color:var(--element-text-color,var(--section-text-color,#d4dbe0))}.preview-section button,.preview-section .preview-button{color:var(--element-text-color,var(--section-button-foreground,var(--section-text-color,#192f40)));font-size:calc(12px*var(--element-font-scale,var(--section-font-scale,1)))}.preview-site-header strong{color:var(--element-text-color,var(--preview-ink));font-size:calc(14px*var(--element-font-scale,1))}.preview-site-footer strong{color:var(--element-text-color,var(--preview-ink));font-size:calc(10px*var(--element-font-scale,1))}`;
  return `${overrides.join("")}${responsiveRules}`;
}

function createSectionStyleRules(
  sectionAlignments: SectionAlignmentOverrides,
  sectionSpacings: SectionSpacingOverrides,
  device: Device,
) {
  const sectionIds = new Set(
    [...Object.keys(sectionAlignments), ...Object.keys(sectionSpacings)]
      .filter((sectionId): sectionId is SectionId => sectionId in sectionDefinitions),
  );
  return [...sectionIds]
    .map((sectionId) => {
      const declarations: string[] = [];
      const alignment = sectionAlignments[sectionId]?.[device];
      if (alignment) {
        declarations.push(`text-align:${alignment};`);
        if (sectionId === "hero") {
          declarations.push(`align-items:${sectionFlexAlignments[alignment]};`);
        }
      }
      const spacing = getSectionSpacingValue(sectionSpacings, sectionId, device);
      if (spacing) {
        declarations.push(`padding:${getSectionPadding(spacing, sectionId === "hero", device)};`);
      }
      return declarations.length
        ? `[data-section-id="${sectionId}"]{${declarations.join("")}}`
        : "";
    })
    .join("");
}

function createResponsiveSectionStyleCss(
  sectionAlignments: SectionAlignmentOverrides,
  sectionSpacings: SectionSpacingOverrides,
) {
  const desktopRules = createSectionStyleRules(sectionAlignments, sectionSpacings, "desktop");
  const tabletRules = createSectionStyleRules(sectionAlignments, sectionSpacings, "tablet");
  const phoneRules = createSectionStyleRules(sectionAlignments, sectionSpacings, "phone");
  return `${desktopRules}${tabletRules ? `@media(max-width:760px){${tabletRules}}` : ""}${phoneRules ? `@media(max-width:520px){${phoneRules}}` : ""}`;
}

function pageCss(input: PreviewInput) {
  const page = createPageMarkup(input);
  const imageRules = ".preview-section-image{display:block;max-width:100%;max-height:360px;object-fit:cover}";
  const css = `:root{--preview-ink:${page.colors.ink};--preview-accent:${page.colors.accent};--preview-paper:${page.colors.paper};--preview-gap:${page.spacing}}
*{box-sizing:border-box}
html{font-family:Arial,Helvetica,sans-serif}
body{container-type:inline-size;margin:0;color:#263d4a;background:var(--preview-paper);line-height:1.55}
.preview-site-header,.preview-site-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 24px;border-bottom:1px solid rgba(36,70,91,.12)}
.preview-site-header{min-height:54px}
.preview-site-footer{min-height:48px;border-top:1px solid rgba(36,70,91,.12);border-bottom:0;color:#8b969a;font-size:10px}
.preview-site-header strong,.preview-site-footer strong{color:var(--preview-ink);font-family:Georgia,serif;font-size:14px}
.preview-site-footer strong{font-family:Arial,Helvetica,sans-serif;font-size:10px}
.preview-site-header nav{display:flex;gap:18px;color:#78838a;font-size:11px}
.preview-content{display:grid;gap:var(--preview-gap);padding:20px}
.preview-section{min-height:170px;padding:25px;border:1px solid rgba(36,70,91,.12);background:rgba(255,255,255,.62)}
.preview-content[data-layout="compact"] .preview-section{min-height:140px;padding:17px}
.preview-hero{display:flex;min-height:290px;align-items:flex-start;flex-direction:column;justify-content:center;padding:40px;background:var(--preview-ink);color:#fff}
.preview-content[data-layout="compact"] .preview-hero{min-height:220px;padding:25px}
.preview-section-kicker{display:block;color:#94772e;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
.preview-hero .preview-section-kicker{color:var(--preview-accent)}
.preview-section h2{max-width:90%;margin:8px 0 0;color:var(--element-text-color,var(--section-text-color,var(--preview-ink)));font-family:Georgia,serif;font-size:clamp(24px,4cqw,38px);font-weight:500;letter-spacing:-.04em;line-height:1.12}
.preview-hero h2{max-width:700px;color:var(--element-text-color,var(--section-text-color,#fff));font-size:clamp(34px,5cqw,56px)}
.preview-section p{max-width:620px;margin:12px 0 0;color:var(--element-text-color,var(--section-text-color,#73818a));font-size:14px;line-height:1.7;white-space:pre-wrap}
.preview-hero p{color:var(--element-text-color,var(--section-text-color,#d4dbe0))}
.preview-section button,.preview-section .preview-button{display:inline-flex;min-height:39px;align-items:center;margin-top:18px;padding:0 16px;border:0;color:var(--element-text-color,var(--section-button-foreground,var(--section-text-color,#192f40)));background:var(--section-button-background,var(--preview-accent));font-family:inherit;font-size:12px;font-weight:750;line-height:inherit;text-decoration:none}
.preview-site-header [data-placeholder="true"],.preview-site-footer [data-placeholder="true"],.preview-section [data-placeholder="true"]{color:var(--element-text-color,var(--section-text-color,#9aa2a6));font-style:italic}
.preview-hero [data-placeholder="true"]{color:var(--element-text-color,var(--section-text-color,#c3ccd2))}
.preview-section button.preview-placeholder,.preview-section .preview-button.preview-placeholder{color:var(--element-text-color,var(--section-button-foreground,var(--section-text-color,#9aa2a6)));font-style:italic}
.preview-hero button.preview-placeholder,.preview-hero .preview-button.preview-placeholder{color:var(--element-text-color,var(--section-button-foreground,var(--section-text-color,#c3ccd2)))}
.preview-empty{min-height:250px}
.preview-empty p{color:#73818a}
@media(max-width:760px){.preview-site-header,.preview-site-footer{padding-inline:14px}.preview-site-header nav{gap:8px;font-size:9px}.preview-content{padding:12px}.preview-section{min-height:145px;padding:18px}.preview-hero{min-height:220px;padding:24px}}`;
  const backgroundRules = `[data-section-background="paper"]{background:var(--preview-paper);--section-text-color:var(--preview-ink);--section-button-background:var(--preview-accent);--section-button-foreground:var(--preview-ink)}[data-section-background="paper"] .preview-section-kicker{color:var(--preview-ink)}[data-section-background="ink"]{background:var(--preview-ink);--section-text-color:#fff;--section-button-background:var(--preview-accent);--section-button-foreground:var(--preview-ink)}[data-section-background="ink"] .preview-section-kicker{color:var(--preview-accent)}[data-section-background="accent"]{background:var(--preview-accent);--section-text-color:var(--preview-ink);--section-button-background:var(--preview-paper);--section-button-foreground:var(--preview-ink)}[data-section-background="accent"] .preview-section-kicker{color:var(--preview-ink)}`;
  const headingRules =
    ".preview-section h1{max-width:90%;margin:8px 0 0;color:var(--element-text-color,var(--section-text-color,var(--preview-ink)));font-family:Georgia,serif;font-size:clamp(24px,4cqw,38px);font-weight:500;letter-spacing:-.04em;line-height:1.12}.preview-hero h1{max-width:700px;color:var(--element-text-color,var(--section-text-color,#fff));font-size:clamp(34px,5cqw,56px)}";
  return `${css}${imageRules}${backgroundRules}${headingRules}${createResponsiveSectionStyleCss(input.sectionAlignments, input.sectionSpacings)}${createLayerTextStyleRules(input.layerTextStyles)}`;
}

function ensureDocument(html: string) {
  let document = html.trim();
  if (!/<html\b/i.test(document)) {
    document = `<!doctype html><html lang="it"><head></head><body>${document}</body></html>`;
  }
  if (!/<head\b/i.test(document)) {
    document = document.replace(/<html\b[^>]*>/i, "$&<head></head>");
  }
  if (!/<body\b/i.test(document)) {
    document = document.replace(/<\/head>/i, "</head><body>").replace(/<\/html>/i, "</body></html>");
  }
  return document;
}

export function injectIntoDocumentSection(html: string, tag: "head" | "body", markup: string) {
  if (!markup) return html;
  const closingTag = new RegExp(`</${tag}>`, "i");
  if (closingTag.test(html)) return html.replace(closingTag, `${markup}</${tag}>`);

  if (tag === "body") {
    const closingHtml = /<\/html>/i;
    return closingHtml.test(html)
      ? html.replace(closingHtml, `${markup}</body></html>`)
      : `${html}${markup}</body></html>`;
  }

  return html.replace(new RegExp(`<${tag}\\b[^>]*>`, "i"), `$&${markup}`);
}

function disablePreviewNavigation(html: string) {
  return html
    .replace(/<meta\b[^>]*>/gi, (tag) =>
      getTagAttribute(tag, "http-equiv").trim().toLocaleLowerCase("en") === "refresh" ? "" : tag,
    )
    .replace(/<(?:a|area)\b[^>]*>/gi, (tag) =>
      tag.replace(/\s+(?:href|xlink:href|target|ping)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, ""),
    );
}

function addPreviewPolicy(html: string, css: string) {
  const document = disablePreviewNavigation(ensureDocument(html));
  const headContent = `<meta http-equiv="Content-Security-Policy" content="${previewCsp}"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style>`;
  return document.replace(/<head\b[^>]*>/i, (head) => `${head}${headContent}`);
}

export function createEditableCode(input: PreviewInput): EditableCode {
  const page = createPageMarkup(input);
  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(page.brand)}</title>
    <meta name="description" content="${escapeHtml(input.metaDescription.trim())}">
  </head>
  <body>
    ${page.markup}
  </body>
</html>`;

  return {
    html,
    htmlName: "index.html",
    css: [{ name: "styles.css", content: pageCss(input) }],
    js: [],
  };
}

export function createVisualPreviewDocument(input: PreviewInput) {
  return createCodePreviewDocument(createEditableCode(input), input.imageAssets);
}

function rewritePreviewImageReferences(html: string, assets: PreviewImageAsset[]) {
  const rewrite = (reference: string) => {
    const asset = findAssetForReference(reference, assets);
    return asset?.previewUrl;
  };
  const withTagSources = html.replace(/<(?:img|source|video|audio|input)\b[^>]*>/gi, (tag) => {
    let updated = tag;
    for (const attribute of ["src", "poster", "data"]) {
      const value = getTagAttribute(updated, attribute);
      if (value) {
        const previewUrl = rewrite(value);
        if (previewUrl) updated = setTagAttribute(updated, attribute, previewUrl);
      }
    }
    return updated.replace(/(\ssrcset\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i, (match, prefix, doubleQuoted, singleQuoted, unquoted) => {
      const srcset = doubleQuoted ?? singleQuoted ?? unquoted ?? "";
      const rewritten = srcset.replace(
        /(^|,)(\s*)([^\s,]+)(?=\s|,|$)/g,
        (candidate: string, separator: string, whitespace: string, reference: string) => {
        const previewUrl = rewrite(reference);
        return previewUrl ? `${separator}${whitespace}${previewUrl}` : candidate;
        },
      );
      return `${prefix}"${escapeHtml(rewritten)}"`;
    });
  });
  return withTagSources.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote, reference) => {
    const previewUrl = rewrite(reference.trim());
    return previewUrl ? `url("${escapeHtml(previewUrl)}")` : match;
  });
}

function setTagAttribute(tag: string, name: string, value: string) {
  const attribute = new RegExp(
    `(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*'|[^\\s>]+)`,
    "i",
  );
  const escapedValue = value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  if (attribute.test(tag)) {
    return tag.replace(attribute, (_match, prefix: string) => `${prefix}"${escapedValue}"`);
  }
  return tag.replace(/\s*\/?>$/, (ending) => ` ${name}="${escapedValue}"${ending.trimStart()}`);
}

export function createCodePreviewDocument(code: EditableCode, imageAssets: PreviewImageAsset[] = []) {
  let document = ensureDocument(code.html);
  const usedStyles = new Set<string>();
  const usedScripts = new Set<string>();

  document = document.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!getTagAttribute(tag, "rel").toLocaleLowerCase("en").split(/\s+/).includes("stylesheet")) {
      return "";
    }

    const asset = findAssetForReference(getTagAttribute(tag, "href"), code.css);
    if (!asset) return "";
    usedStyles.add(asset.name.toLocaleLowerCase("en"));
    const media = getTagAttribute(tag, "media");
    return `<style${media ? ` media="${escapeHtml(media)}"` : ""}>${asset.content.replace(/<\/style/gi, "<\\/style")}</style>`;
  });

  document = document.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, (tag) => {
    const openingTag = /^<script\b[^>]*>/i.exec(tag)?.[0];
    if (!openingTag) return tag;

    const asset = findAssetForReference(getTagAttribute(openingTag, "src"), code.js);
    if (!asset) return tag;
    usedScripts.add(asset.name.toLocaleLowerCase("en"));
    const safeOpeningTag = openingTag
      .replace(/\s+src\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
      .replace(/\s+(?:integrity|crossorigin|referrerpolicy)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    return `${safeOpeningTag}${asset.content.replace(/<\/script/gi, "<\\/script")}</script>`;
  });

  const remainingStyles = code.css
    .filter((asset) => !usedStyles.has(asset.name.toLocaleLowerCase("en")) && asset.content)
    .map((asset) => `<style>${asset.content.replace(/<\/style/gi, "<\\/style")}</style>`)
    .join("");
  const remainingScripts = code.js
    .filter((asset) => !usedScripts.has(asset.name.toLocaleLowerCase("en")) && asset.content)
    .map((asset) => `<script>${asset.content.replace(/<\/script/gi, "<\\/script")}</script>`)
    .join("");

  document = injectIntoDocumentSection(document, "head", remainingStyles);
  document = injectIntoDocumentSection(document, "body", remainingScripts);
  document = document.replace(/<script\b[^>]*>[\s\S]*?(?:<\/script\s*>|$)/gi, "");
  document = rewritePreviewImageReferences(document, imageAssets);
  return addPreviewPolicy(document, "");
}

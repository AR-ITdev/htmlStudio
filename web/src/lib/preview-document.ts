import {
  sectionDefinitions,
  type EditableCode,
  type PreviewImageAsset,
  type ButtonLinkTargets,
  type SectionAlignmentOverrides,
  type Device,
  type Layout,
  type ProjectContent,
  type SectionStyleOverrides,
  type SectionImages,
  type SectionId,
  type SectionTextAlignment,
  type Theme,
} from "@/lib/studio-data";

type PreviewInput = {
  activity: string;
  buttonLinks: ButtonLinkTargets;
  content: ProjectContent;
  hiddenLayerIds: string[];
  layout: Layout;
  sectionAlignments: SectionAlignmentOverrides;
  sectionStyles: SectionStyleOverrides;
  sectionImages: SectionImages;
  imageAssets: PreviewImageAsset[];
  sections: SectionId[];
  theme: Theme;
};

const previewCsp =
  "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src blob:; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";

const themeColors: Record<Theme, { ink: string; accent: string; paper: string }> = {
  navy: { ink: "#24465b", accent: "#f2c94c", paper: "#fbfaf6" },
  olive: { ink: "#48533e", accent: "#c2aa68", paper: "#f4f0e2" },
  plum: { ink: "#55404e", accent: "#c7a2a3", paper: "#f6f0ed" },
};
const sectionFlexAlignments: Record<SectionTextAlignment, string> = {
  left: "flex-start",
  center: "center",
  right: "flex-end",
};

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
  buttonLinks,
  hiddenLayerIds,
  imageAssets,
  layout,
  sectionImages,
  sectionStyles,
  sections,
  theme,
}: PreviewInput) {
  const colors = themeColors[theme];
  const brand = content.brand.trim() || "Il nome della tua attività";
  const hidden = new Set(hiddenLayerIds);
  const brandMarkup = hidden.has("element:brand") ? "" : `<strong>${escapeHtml(brand)}</strong>`;
  const sectionMarkup = sections
    .filter((sectionId) => !hidden.has(`section:${sectionId}`))
    .map((sectionId) => {
      const definition = sectionDefinitions[sectionId];
      const values = content.sections[sectionId] ?? {};
      const isHero = sectionId === "hero";
      const title = values.title?.trim() || (isHero ? "Il titolo della tua landing page" : "Titolo della sezione");
      const body = values.body?.trim() || "Aggiungi qui le informazioni che vuoi condividere.";
      const button = values.button?.trim() || "Il tuo pulsante";
      const className = isHero ? "preview-section preview-hero" : "preview-section";
      const kicker = isHero ? activity || "La tua attività" : definition.label;
      const titleClass = values.title?.trim() ? "" : "preview-placeholder";
      const bodyClass = values.body?.trim() ? "" : "preview-placeholder";
      const styleOverrides = sectionStyles[sectionId];
      const buttonLink = buttonLinks[sectionId];
      const sectionImage = sectionImages[sectionId];
      const imageAsset = sectionImage
        ? imageAssets.find((asset) => asset.id === sectionImage.assetId)
        : undefined;
      const titleMarkup = hidden.has(`element:${sectionId}:title`)
        ? ""
        : `<h2 class="${titleClass}">${escapeHtml(title)}</h2>`;
      const bodyMarkup =
        definition.fields.includes("body") && !hidden.has(`element:${sectionId}:body`)
          ? `<p class="${bodyClass}">${escapeHtml(body)}</p>`
          : "";
      const buttonMarkup =
        definition.fields.some((field) => field === "button") && !hidden.has(`element:${sectionId}:button`)
          ? buttonLink
            ? `<a class="preview-button" href="${escapeHtml(buttonLink)}">${escapeHtml(button)}</a>`
            : `<button class="preview-button" type="button">${escapeHtml(button)}</button>`
          : "";
      const imageMarkup = imageAsset && !hidden.has(`element:${sectionId}:image`)
        ? `<img class="preview-section-image" src="${escapeHtml(imageAsset.name)}" alt="${escapeHtml(sectionImage?.altText ?? "")}">`
        : "";
      const styleAttributes = [
        styleOverrides?.background
          ? `data-section-background="${styleOverrides.background}"`
          : "",
        styleOverrides?.spacing
          ? `data-section-spacing="${styleOverrides.spacing}"`
          : "",
      ].filter(Boolean).join(" ");
      const attributes = [
        `class="${className}"`,
        `data-section-id="${sectionId}"`,
        styleAttributes,
      ].filter(Boolean).join(" ");

      return `<section ${attributes}><span class="preview-section-kicker">${escapeHtml(kicker)}</span>${imageMarkup}${titleMarkup}${bodyMarkup}${buttonMarkup}</section>`;
    })
    .join("");
  const emptyMarkup = sections.length
    ? ""
    : '<section class="preview-section preview-empty"><h2>La tua pagina è pronta a prendere forma</h2><p>Aggiungi una sezione per iniziare a costruire l’anteprima.</p></section>';

  return {
    brand,
    colors,
    markup: `<header class="preview-site-header">${brandMarkup}<nav aria-label="Menu della pagina"><span>La tua pagina</span><span>Contatti</span></nav></header><main class="preview-content">${sectionMarkup}${emptyMarkup}</main><footer class="preview-site-footer">${brandMarkup}<span>Creato con Landing Builder</span></footer>`,
    spacing: layout === "compact" ? "12px" : "20px",
  };
}

function createAlignmentRules(sectionAlignments: SectionAlignmentOverrides, device: Device) {
  return Object.entries(sectionAlignments)
    .map(([sectionId, overrides]) => {
      const alignment = overrides?.[device];
      if (!alignment) return "";
      const heroAlignment = sectionId === "hero"
        ? `align-items:${sectionFlexAlignments[alignment]};`
        : "";
      return `[data-section-id="${sectionId}"]{text-align:${alignment};${heroAlignment}}`;
    })
    .join("");
}

function createResponsiveAlignmentCss(sectionAlignments: SectionAlignmentOverrides) {
  const desktopRules = createAlignmentRules(sectionAlignments, "desktop");
  const tabletRules = createAlignmentRules(sectionAlignments, "tablet");
  const phoneRules = createAlignmentRules(sectionAlignments, "phone");
  return `${desktopRules}${tabletRules ? `@media(max-width:760px){${tabletRules}}` : ""}${phoneRules ? `@media(max-width:520px){${phoneRules}}` : ""}`;
}

function createSectionStyleCss() {
  return `[data-section-background="paper"],[data-section-background="white"]{background:var(--preview-paper);color:#263d4a}[data-section-background="white"]{background:#fff}[data-section-background="accent"]{background:var(--preview-accent);color:var(--preview-ink)}[data-section-background="ink"]{background:var(--preview-ink);color:#fff}[data-section-background="accent"] .preview-section-kicker,[data-section-background="accent"] h2,[data-section-background="accent"] p{color:var(--preview-ink)}[data-section-background="ink"] .preview-section-kicker{color:var(--preview-accent)}[data-section-background="ink"] h2,[data-section-background="ink"] p{color:#fff}[data-section-spacing="compact"]{padding:16px}.preview-hero[data-section-spacing="compact"]{padding:20px}[data-section-spacing="spacious"]{padding:40px}.preview-hero[data-section-spacing="spacious"]{padding:48px}@media(max-width:520px){[data-section-spacing="compact"]{padding:12px}.preview-hero[data-section-spacing="compact"]{padding:16px}[data-section-spacing="spacious"]{padding:24px}.preview-hero[data-section-spacing="spacious"]{padding:32px}}`;
}

function pageCss(input: PreviewInput) {
  const page = createPageMarkup(input);
  const css = `:root{--preview-ink:${page.colors.ink};--preview-accent:${page.colors.accent};--preview-paper:${page.colors.paper};--preview-gap:${page.spacing}}*{box-sizing:border-box}html{font-family:Arial,Helvetica,sans-serif}body{margin:0;color:#263d4a;background:var(--preview-paper);line-height:1.55}.preview-site-header,.preview-site-footer{display:flex;min-height:52px;align-items:center;justify-content:space-between;gap:12px;padding:12px 22px;border-bottom:1px solid rgba(36,70,91,.12)}.preview-site-header strong,.preview-site-footer strong{overflow:hidden;color:var(--preview-ink);font-family:Georgia,serif;font-size:14px;text-overflow:ellipsis;white-space:nowrap}.preview-site-header nav{display:flex;gap:16px;color:#78838a;font-size:11px}.preview-content{display:grid;gap:var(--preview-gap);padding:20px}.preview-section{padding:24px;border:1px solid rgba(36,70,91,.11);background:rgba(255,255,255,.55)}.preview-section-image{display:block;max-width:100%;max-height:360px;object-fit:cover}.preview-hero{display:flex;min-height:250px;flex-direction:column;align-items:flex-start;justify-content:center;padding:36px;background:var(--preview-ink);color:#fff}.preview-section-kicker{display:block;color:#94772e;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.preview-hero .preview-section-kicker{color:var(--preview-accent)}.preview-section h2{max-width:90%;margin:8px 0 0;color:var(--preview-ink);font-family:Georgia,serif;font-size:clamp(22px,4vw,36px);font-weight:500;letter-spacing:-.04em;line-height:1.1}.preview-hero h2{color:#fff;font-size:clamp(30px,5vw,48px)}.preview-section p{max-width:540px;margin:10px 0 0;color:#73818a;font-size:14px;line-height:1.7;white-space:pre-wrap}.preview-hero p{color:#d4dbe0}.preview-section button,.preview-section a.preview-button{display:inline-flex;min-height:38px;align-items:center;margin-top:16px;padding:0 16px;border:0;color:#192f40;background:var(--preview-accent);font-size:12px;font-weight:750;text-decoration:none}.preview-placeholder{color:#9aa2a6!important;font-style:italic}.preview-site-footer{border-top:1px solid rgba(36,70,91,.12);border-bottom:0;color:#8b969a;font-size:10px}.preview-site-footer strong{font-family:Arial,Helvetica,sans-serif;font-size:10px}.preview-empty{min-height:250px}.preview-empty p{color:#73818a}@media(max-width:520px){.preview-site-header,.preview-site-footer{padding-inline:13px}.preview-site-header nav{gap:8px;font-size:9px}.preview-content{padding:12px}.preview-section{padding:16px}.preview-hero{min-height:200px;padding:20px}.preview-section h2{font-size:24px}.preview-hero h2{font-size:30px}}`;
  return `${css}${createResponsiveAlignmentCss(input.sectionAlignments)}${createSectionStyleCss()}`;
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
    <title>${escapeHtml(page.brand)}</title>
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

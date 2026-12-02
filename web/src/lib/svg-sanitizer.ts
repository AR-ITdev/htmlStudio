import DOMPurify from "dompurify";

const svgNamespace = "http://www.w3.org/2000/svg";
const forbiddenSvgTags = [
  "a",
  "animate",
  "animatemotion",
  "animatetransform",
  "feimage",
  "foreignobject",
  "image",
  "script",
  "set",
  "style",
  "use",
];
const forbiddenSvgAttributes = ["href", "style", "xlink:href"];

function containsExternalUrl(value: string) {
  const references = [...value.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)];
  return references.some(([, , reference]) => !reference.trim().startsWith("#"));
}

export function sanitizeSvg(source: string) {
  if (typeof window === "undefined") {
    throw new Error("La sanitizzazione SVG richiede il browser.");
  }

  const sanitized = DOMPurify.sanitize(source, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: forbiddenSvgTags,
    FORBID_ATTR: forbiddenSvgAttributes,
    ALLOW_DATA_ATTR: false,
  });
  const document = new DOMParser().parseFromString(sanitized, "image/svg+xml");
  const root = document.documentElement;
  if (
    document.querySelector("parsererror") ||
    root.localName.toLocaleLowerCase("en") !== "svg"
  ) {
    throw new Error("Il file SVG non contiene un'immagine valida.");
  }

  const elements = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const element of elements) {
    if (forbiddenSvgTags.includes(element.localName.toLocaleLowerCase("en"))) {
      element.remove();
      continue;
    }

    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLocaleLowerCase("en");
      if (
        name.startsWith("on") ||
        forbiddenSvgAttributes.includes(name) ||
        containsExternalUrl(attribute.value)
      ) {
        element.removeAttribute(attribute.name);
      }
    }
  }

  root.setAttribute("xmlns", svgNamespace);
  return new XMLSerializer().serializeToString(root);
}

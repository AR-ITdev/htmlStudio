const localBaseUrl = "https://landing-builder.invalid";
const schemePattern = /^([a-z][a-z\d+.-]*):/i;

export function isSafeLinkHref(href: string) {
  const value = href.trim();
  if (!value || /[\u0000-\u001f\u007f\\]/.test(value) || value.startsWith("//")) return false;

  const scheme = schemePattern.exec(value)?.[1].toLocaleLowerCase("en");
  if (scheme === "http" || scheme === "https") {
    if (!/^https?:\/\//i.test(value)) return false;
    try {
      const url = new URL(value);
      return Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  if (scheme === "mailto") {
    const address = value.slice("mailto:".length).split(/[?#]/, 1)[0];
    return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(address);
  }

  if (scheme === "tel") {
    const number = value.slice("tel:".length).split(/[;?]/, 1)[0];
    return /^\+?[0-9(). -]+$/.test(number) && /\d/.test(number);
  }

  if (scheme) return false;

  try {
    return new URL(value, localBaseUrl).origin === localBaseUrl;
  } catch {
    return false;
  }
}

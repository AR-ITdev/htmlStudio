import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
  "base64",
);
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function pngChunk(type: string, data: Buffer) {
  const typeBytes = Buffer.from(type, "ascii");
  const checksumInput = Buffer.concat([typeBytes, data]);
  let checksum = 0xffffffff;
  for (const byte of checksumInput) {
    checksum = crcTable[(checksum ^ byte) & 0xff] ^ (checksum >>> 8);
  }
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const checksumBuffer = Buffer.alloc(4);
  checksumBuffer.writeUInt32BE((checksum ^ 0xffffffff) >>> 0);
  return Buffer.concat([header, checksumInput, checksumBuffer]);
}

function createPngAtSize(targetSize: number) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const header = pngChunk("IHDR", Buffer.from([
    0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
  ]));
  const pixels = pngChunk("IDAT", deflateSync(Buffer.from([0, 255, 0, 0, 255])));
  const end = pngChunk("IEND", Buffer.alloc(0));
  const fixed = Buffer.concat([signature, header, pixels, end]);
  const textPrefix = Buffer.from("Description\0", "ascii");
  const textLength = targetSize - fixed.length - 12;
  const text = Buffer.concat([textPrefix, Buffer.alloc(textLength - textPrefix.length, 0x78)]);
  return Buffer.concat([fixed, pngChunk("tEXt", text)]);
}

test("commits inline text edits to the project source", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Titolo aggiornato inline");
  await expect(title).toHaveText("Titolo aggiornato inline");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();

  await expect(page.getByLabel("HTML · index.html")).toHaveValue(/Titolo aggiornato inline/);
});

test("undoes and redoes inline edits with toolbar buttons and keyboard shortcuts", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  const originalTitle = await title.textContent();
  await title.click();
  await page.keyboard.insertText("Titolo con cronologia");
  await page.getByRole("button", { name: "Struttura" }).click();
  await expect(title).toHaveText("Titolo con cronologia");

  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(title).toHaveText(originalTitle ?? "");
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();
  await expect(title).toHaveText("Titolo con cronologia");

  await page.keyboard.press("Control+z");
  await expect(title).toHaveText(originalTitle ?? "");
  await page.keyboard.press("Control+y");
  await expect(title).toHaveText("Titolo con cronologia");
});

test("undoes and redoes structural changes", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Struttura" }).click();
  await page.getByRole("button", { name: "Pagina vuota" }).click();
  await expect(page.locator("[data-section-id]")).toHaveCount(0);

  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.locator("[data-section-id='hero']")).toBeVisible();
  await page.getByRole("button", { name: "Ripristina" }).click();
  await expect(page.locator("[data-section-id]")).toHaveCount(0);
});

test("adds a base section to a blank page and exposes contextual actions", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Struttura" }).click();
  await page.getByRole("button", { name: "Pagina vuota" }).click();
  await page.getByRole("button", { name: "Apertura · titolo e pulsante" }).click();

  const section = page.locator('[data-section-id="hero"]');
  await expect(section).toBeVisible();
  await section.click({ button: "right" });

  const menu = page.getByRole("menu", { name: "Azioni per Apertura · titolo e pulsante" });
  await expect(menu.getByRole("menuitem", { name: "Rimuovi sezione" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Rimuovi sezione" }).click();
  await expect(section).toHaveCount(0);
});

test("selects individual visual layers from the panel and canvas", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const panel = page.getByRole("complementary", { name: "Livelli" });
  const pageLayer = panel.getByRole("button", { name: "Pagina", exact: true });
  await expect(pageLayer).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: "Nome dell'attività", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Presentazione dell'attività", exact: true })).toBeVisible();

  const titleLayer = panel.getByRole("button", {
    name: "Titolo della sezione · Apertura · titolo e pulsante",
    exact: true,
  });
  await titleLayer.click();
  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await expect(title).toBeFocused();
  await expect(titleLayer).toHaveAttribute("aria-pressed", "true");

  const bodyLayer = panel.getByRole("button", {
    name: "Testo · Apertura · titolo e pulsante",
    exact: true,
  });
  await page.getByRole("button", { name: "Chiudi pannello" }).click();
  await page.getByRole("textbox", { name: "Testo · Apertura · titolo e pulsante" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  await expect(bodyLayer).toHaveAttribute("aria-pressed", "true");
});

test("selects multiple sections, reports mixed alignment, and persists bulk changes", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const layers = page.getByRole("complementary", { name: "Livelli" });
  const aboutLayer = layers.getByRole("button", { name: "Presentazione dell'attività", exact: true });
  await aboutLayer.click();
  await page.getByRole("button", { name: "Aspetto" }).click();

  const alignmentGroup = page.getByRole("group", { name: "Allineamento delle sezioni" });
  await alignmentGroup.getByRole("button", { name: "Centro" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");

  await page.getByRole("button", { name: "Livelli" }).click();
  const currentLayers = page.getByRole("complementary", { name: "Livelli" });
  await currentLayers.getByRole("button", { name: "Servizi o prodotti", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });
  await expect(aboutLayer).toHaveAttribute("aria-pressed", "true");
  await expect(currentLayers.getByRole("button", { name: "Servizi o prodotti", exact: true }))
    .toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Aspetto" }).click();
  await expect(page.getByText(
    "Valori misti nelle sezioni selezionate. Scegli un allineamento per uniformarle.",
  )).toBeVisible();
  await page.getByRole("group", { name: "Allineamento delle sezioni" })
    .getByRole("button", { name: "Centro" })
    .click();
  await expect(page.locator('[data-section-id="services"]')).toHaveCSS("text-align", "center");

  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.getByText(
    "Valori misti nelle sezioni selezionate. Scegli un allineamento per uniformarle.",
  )).toBeVisible();
  await page.getByRole("button", { name: "Ripristina" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
  await expect(page.locator('[data-section-id="services"]')).toHaveCSS("text-align", "center");

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });

  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
  await expect(page.locator('[data-section-id="services"]')).toHaveCSS("text-align", "center");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue(/text-align:center/);
});

test("overrides section alignment per device, inherits, resets, and exports responsive CSS", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click();

  await page.getByRole("button", { name: "Anteprima tablet" }).click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  const alignmentGroup = page.getByRole("group", { name: "Allineamento delle sezioni" });
  await expect(page.getByText(
    "Valore ereditato da un formato più ampio. Modifica per creare un override.",
  )).toBeVisible();
  await alignmentGroup.getByRole("button", { name: "Centro" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");

  await page.getByRole("button", { name: "Anteprima telefono" }).click();
  await expect(alignmentGroup.getByRole("button", { name: "Centro" }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(
    "Valore ereditato da un formato più ampio. Modifica per creare un override.",
  )).toBeVisible();
  await alignmentGroup.getByRole("button", { name: "Destra" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "right");

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });

  await page.getByRole("button", { name: "Anteprima tablet" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
  await page.getByRole("button", { name: "Anteprima telefono" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "right");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue(/@media\(max-width:760px\).*text-align:center/);
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue(/@media\(max-width:520px\).*text-align:right/);

  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByRole("button", { name: "Ripristina valore ereditato" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "right");
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
});

test("edits selected section backgrounds and spacing, including bulk values", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const layers = page.getByRole("complementary", { name: "Livelli" });
  const about = layers.getByRole("button", { name: "Presentazione dell'attività", exact: true });
  await about.click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByRole("group", { name: "Sfondo delle sezioni" })
    .getByRole("button", { name: "Colore in evidenza" }).click();
  await page.getByRole("group", { name: "Spaziatura interna delle sezioni" })
    .getByRole("button", { name: "Ampia" }).click();
  await expect(page.locator('[data-section-id="about"]'))
    .toHaveAttribute("data-section-background", "accent");
  await expect(page.locator('[data-section-id="about"]'))
    .toHaveAttribute("data-section-spacing", "spacious");
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "40px");
  await page.getByRole("button", { name: "Anteprima telefono" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "24px");
  await page.getByRole("button", { name: "Anteprima desktop" }).click();

  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Servizi o prodotti", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("button", { name: "Aspetto" }).click();
  await expect(page.getByText(
    "Sfondo diverso tra le sezioni selezionate. Scegli un valore per uniformarle.",
  )).toBeVisible();
  await expect(page.getByText(
    "Spaziatura diversa tra le sezioni selezionate. Scegli un valore per uniformarle.",
  )).toBeVisible();
  await page.getByRole("group", { name: "Sfondo delle sezioni" })
    .getByRole("button", { name: "Colore in evidenza" }).click();
  await page.getByRole("group", { name: "Spaziatura interna delle sezioni" })
    .getByRole("button", { name: "Ampia" }).click();
  await expect(page.locator('[data-section-id="services"]'))
    .toHaveAttribute("data-section-background", "accent");
  await expect(page.locator('[data-section-id="services"]'))
    .toHaveAttribute("data-section-spacing", "spacious");

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });

  await expect(page.locator('[data-section-id="about"]'))
    .toHaveAttribute("data-section-background", "accent");
  await expect(page.locator('[data-section-id="services"]'))
    .toHaveAttribute("data-section-spacing", "spacious");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("HTML · index.html"))
    .toHaveValue(/data-section-background="accent"/);
  await expect(page.getByLabel("CSS · styles.css"))
    .toHaveValue(/data-section-background="accent"\]\{background:var\(--preview-accent\)/);
});

test("saves safe button destinations and rejects active-content URL schemes", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", {
      name: "Testo del pulsante · Apertura · titolo e pulsante",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Aspetto" }).click();

  const destination = page.getByLabel("Destinazione");
  await destination.fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Salva destinazione" }).click();
  await expect(page.getByText(
    "Usa un link web, email, telefono, un'ancora o un percorso relativo.",
    { exact: true },
  )).toBeVisible();
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("HTML · index.html")).not.toHaveValue(/javascript:alert/);
  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();

  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", {
      name: "Testo del pulsante · Apertura · titolo e pulsante",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByLabel("Destinazione").fill("mailto:info@example.it");
  await page.getByRole("button", { name: "Salva destinazione" }).click();
  await expect(page.getByLabel("Destinazione")).toHaveValue("mailto:info@example.it");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("HTML · index.html"))
    .toHaveValue(/<a class="preview-button" href="mailto:info@example\.it">/);
  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });
  await expect(page.getByRole("status").filter({ hasText: "aperto." })).toBeVisible();
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", {
      name: "Testo del pulsante · Apertura · titolo e pulsante",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await expect(page.getByLabel("Destinazione")).toHaveValue("mailto:info@example.it");
});

test("opens version 4 projects with responsive alignment and default section controls", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 4,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      sectionAlignments: { hero: { desktop: "center" } },
      content: { brand: "", sections: {} },
      theme: "navy",
      layout: "spacious",
    },
    code: {
      html: { name: "index.html", path: "files/html/main.html" },
      css: [],
      js: [],
    },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(legacyManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "legacy-v4.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v4.hstudio" aperto.' })).toBeVisible();
  await expect(page.locator('[data-section-id="hero"]')).toHaveCSS("text-align", "center");
  await expect(page.locator('[data-section-id="hero"]'))
    .not.toHaveAttribute("data-section-background");
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Testo del pulsante · Apertura · titolo e pulsante", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await expect(page.getByLabel("Destinazione")).toHaveValue("");
});

test("opens version 5 projects without assets using the version 6 defaults", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 5,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      sectionAlignments: {},
      sectionStyles: {},
      buttonLinks: {},
      content: { brand: "", sections: {} },
      theme: "navy",
      layout: "spacious",
    },
    code: {
      html: { name: "index.html", path: "files/html/main.html" },
      css: [],
      js: [],
    },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(legacyManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "legacy-v5.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v5.hstudio" aperto.' })).toBeVisible();
  await expect(page.locator('[data-section-id="hero"]')).toBeVisible();
  await page.getByRole("button", { name: "Risorse" }).click();
  await expect(page.getByText("0 / 200 immagini")).toBeVisible();
});

test("rejects unsafe button destinations in a version 5 .hstudio project", async ({ page }) => {
  await page.goto("/studio");
  const manifest = {
    format: "hstudio",
    version: 5,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      sectionAlignments: {},
      sectionStyles: {},
      buttonLinks: { hero: "javascript:alert(1)" },
      content: { brand: "", sections: {} },
      theme: "navy",
      layout: "spacious",
    },
    code: {
      html: { name: "index.html", path: "files/html/main.html" },
      css: [],
      js: [],
    },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "unsafe-link.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByText(
    "Il progetto contiene una destinazione di collegamento non valida.",
    { exact: true },
  )).toBeVisible();
  await expect(page.locator('[data-section-id="hero"]')).toBeVisible();
});

test("hides and restores a layer across preview, generated HTML, and .hstudio", async ({ page }) => {
  await page.goto("/studio");

  const titleLabel = "Titolo della sezione · Apertura · titolo e pulsante";
  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Titolo temporaneamente nascosto");
  await page.getByRole("button", { name: "Livelli" }).click();

  const panel = page.getByRole("complementary", { name: "Livelli" });
  await panel.getByRole("button", { name: `Nascondi ${titleLabel}` }).click();
  await expect(title).toHaveCount(0);

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");

  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });
  await expect(page.getByRole("status").filter({ hasText: `Progetto "${project.suggestedFilename()}" aperto.` })).toBeVisible();
  await page.getByRole("button", { name: "Livelli" }).click();
  const restoredPanel = page.getByRole("complementary", { name: "Livelli" });
  await expect(restoredPanel.getByRole("button", { name: `Mostra ${titleLabel}` })).toBeVisible();

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  const generatedHtml = await page.getByLabel("HTML · index.html").inputValue();
  expect(generatedHtml).not.toContain("Titolo temporaneamente nascosto");

  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  const visiblePanel = page.getByRole("complementary", { name: "Livelli" });
  await visiblePanel.getByRole("button", { name: `Mostra ${titleLabel}` }).click();
  await expect(page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" }))
    .toHaveText("Titolo temporaneamente nascosto");

  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ripristina" }).click();
  await expect(page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" }))
    .toHaveText("Titolo temporaneamente nascosto");
});

test("hides sections and disables visibility controls for their descendants", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const panel = page.getByRole("complementary", { name: "Livelli" });
  const sectionLabel = "Apertura · titolo e pulsante";
  await panel.getByRole("button", { name: `Nascondi ${sectionLabel}` }).click();
  await expect(page.locator('[data-section-id="hero"]')).toHaveCount(0);

  const inheritedControl = panel.getByRole("button", {
    name: "Visibilità ereditata · Titolo della sezione · Apertura · titolo e pulsante",
  });
  await expect(inheritedControl).toBeDisabled();

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("HTML · index.html")).not.toHaveValue(/preview-hero/);
  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: `Mostra ${sectionLabel}` })
    .click();
  await expect(page.locator('[data-section-id="hero"]')).toBeVisible();
});

test("opens version 1 .hstudio projects with all layers visible", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 1,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      content: { brand: "", sections: {} },
      theme: "navy",
      layout: "spacious",
    },
    code: {
      html: { name: "index.html", path: "files/html/main.html" },
      css: [],
      js: [],
    },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(legacyManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "legacy.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy.hstudio" aperto.' })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" })).toBeVisible();
  await page.getByRole("button", { name: "Livelli" }).click();
  await expect(page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Nascondi Titolo della sezione · Apertura · titolo e pulsante" }))
    .toBeVisible();
});

test("opens version 2 .hstudio projects with hidden layers and default alignment", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 2,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: ["section:hero"],
      content: { brand: "", sections: {} },
      theme: "navy",
      layout: "spacious",
    },
    code: {
      html: { name: "index.html", path: "files/html/main.html" },
      css: [],
      js: [],
    },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(legacyManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "legacy-v2.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v2.hstudio" aperto.' })).toBeVisible();
  await expect(page.locator('[data-section-id="hero"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Livelli" }).click();
  await expect(page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Mostra Apertura · titolo e pulsante" }))
    .toBeVisible();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Mostra Apertura · titolo e pulsante" })
    .click();
  await expect(page.locator('[data-section-id="hero"]')).not.toHaveAttribute("style");
});

test("migrates version 3 alignments to the desktop breakpoint", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 3,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      sectionAlignments: { hero: "center" },
      content: { brand: "", sections: {} },
      theme: "navy",
      layout: "spacious",
    },
    code: {
      html: { name: "index.html", path: "files/html/main.html" },
      css: [],
      js: [],
    },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(legacyManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "legacy-v3.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v3.hstudio" aperto.' })).toBeVisible();
  await expect(page.locator('[data-section-id="hero"]')).toHaveCSS("text-align", "center");
  await page.getByRole("button", { name: "Anteprima telefono" }).click();
  await expect(page.locator('[data-section-id="hero"]')).toHaveCSS("text-align", "center");
});

test("reorders page sections by dragging in the canvas", async ({ page }) => {
  await page.goto("/studio");

  await page.getByRole("button", { name: "Trascina per riordinare Apertura · titolo e pulsante" })
    .dragTo(page.locator('[data-section-id="about"]'));

  const order = await page.locator("[data-section-id]").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-section-id")),
  );
  expect(order.slice(0, 2)).toEqual(["about", "hero"]);
});

test("imports a project dropped onto the workspace", async ({ page }) => {
  await page.goto("/studio");

  await page.getByRole("main", { name: "Workspace visuale" }).evaluate((workspace) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["<!doctype html><h1>Drop import</h1>"], "drop.html", { type: "text/html" }));
    workspace.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });

  await expect(page.getByText(/Progetto "drop\.html" importato/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Modifica sorgente" })).toBeVisible();
});

test("does not carry visual history across a successful project import", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Struttura" }).click();
  await page.getByRole("button", { name: "Pagina vuota" }).click();
  await expect(page.getByRole("button", { name: "Annulla" })).toBeEnabled();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("main", { name: "Workspace visuale" }).evaluate((workspace) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["<!doctype html><h1>New project</h1>"], "new-project.html", { type: "text/html" }));
    workspace.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });

  await expect(page.getByRole("heading", { name: "Modifica sorgente" })).toBeVisible();
  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();
  await page.getByRole("button", { name: "Scarta le modifiche e torna al visuale" }).click();
  await expect(page.getByRole("button", { name: "Annulla" })).toBeDisabled();
});

test("downloads the generated project source", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("list").getByRole("button", { name: "Scarica" }).first().click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe("index.html");
});

test("saves and restores the editable project separately from the static ZIP", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Titolo salvato nel progetto");
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByRole("button", { name: "Seleziona palette oliva" }).click();
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const siteZipPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Scarica sito statico ZIP" }).click();
  expect((await siteZipPromise).suggestedFilename()).toBe("index.zip");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();

  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  expect(project.suggestedFilename()).toBe("index.hstudio");
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");

  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });
  await expect(page.getByRole("status").filter({ hasText: 'Progetto "index.hstudio" aperto.' })).toBeVisible();
  await expect(page.getByText("Solo in questa scheda")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apri modalità codice" })).toHaveAttribute("aria-pressed", "false");

  await title.click();
  await expect(title).toHaveText("Titolo salvato nel progetto");
  await page.getByRole("button", { name: "Aspetto" }).click();
  await expect(page.getByRole("button", { name: "Seleziona palette oliva" })).toHaveAttribute("aria-pressed", "true");
});

test("saves and restores imported code and its local files in .hstudio", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Importa progetto" }).click();
  await page.getByLabel("Seleziona file HTML, CSS e JavaScript del progetto").setInputFiles([
    {
      name: "index.html",
      mimeType: "text/html",
      buffer: Buffer.from('<!doctype html><html><head><link rel="stylesheet" href="styles.css"></head><body><h1>Pagina importata</h1><script src="script.js"></script></body></html>'),
    },
    { name: "styles.css", mimeType: "text/css", buffer: Buffer.from("body { color: navy; }") },
    { name: "script.js", mimeType: "text/javascript", buffer: Buffer.from("window.projectLoaded = true;") },
  ]);
  await expect(page.getByRole("heading", { name: "Modifica sorgente" })).toBeVisible();
  await page.getByLabel("CSS · styles.css").fill("body { color: olive; }");
  await page.getByLabel("JavaScript · script.js").fill("window.projectLoaded = false;");
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });

  await expect(page.getByLabel("HTML · index.html")).toHaveValue(/Pagina importata/);
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue("body { color: olive; }");
  await expect(page.getByLabel("JavaScript · script.js")).toHaveValue("window.projectLoaded = false;");
});

test("imports, assigns, exports, and restores a local image asset", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "hero.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await expect(page.getByText("hero.png", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Livelli" }).click();
  const layers = page.getByRole("complementary", { name: "Livelli" });
  await layers.getByRole("button", { name: "Apertura · titolo e pulsante", exact: true }).click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByLabel("Immagine · Apertura · titolo e pulsante").selectOption({ label: "hero.png" });
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  await expect(page.getByText(
    'Inserisci il testo alternativo per l\'immagine assegnata a "Apertura · titolo e pulsante".',
    { exact: true },
  )).toBeVisible();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByLabel("Testo alternativo · Apertura · titolo e pulsante").fill("Una vista panoramica");
  await expect(page.locator('[data-section-id="hero"] img')).toHaveAttribute("alt", "Una vista panoramica");

  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto" }).click();
  await page.getByLabel("Immagine · Presentazione dell'attività").selectOption({ label: "hero.png" });
  await page.getByLabel("Testo alternativo · Presentazione dell'attività").fill("La stessa immagine riutilizzata");
  await expect(page.locator('[data-section-id="about"] img')).toHaveAttribute("alt", "La stessa immagine riutilizzata");
  await page.getByRole("button", { name: "Risorse" }).click();
  await expect(page.getByRole("button", { name: "Rimuovi hero.png" })).toBeDisabled();

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const staticZipPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Scarica sito statico ZIP" }).click();
  const staticZip = await staticZipPromise;
  const staticZipPath = await staticZip.path();
  if (!staticZipPath) throw new Error("Lo ZIP statico scaricato non è disponibile per il test.");
  const staticFiles = unzipSync(new Uint8Array(await readFile(staticZipPath)));
  const html = strFromU8(staticFiles["index.html"]);
  expect(html.match(/src="hero\.png"/g)).toHaveLength(2);
  expect(html).toContain('alt="Una vista panoramica"');
  expect(Object.keys(staticFiles).filter((name) => name === "hero.png")).toHaveLength(1);
  expect(Buffer.from(staticFiles["hero.png"])).toEqual(onePixelPng);

  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file .hstudio scaricato non è disponibile per il test.");
  const projectFiles = unzipSync(new Uint8Array(await readFile(projectPath)));
  const manifest = JSON.parse(strFromU8(projectFiles["manifest.json"])) as {
    version: number;
    images: Array<{ id: string; path: string }>;
    visual: { sectionImages: Record<string, { assetId: string; altText: string }> };
  };
  expect(manifest.version).toBe(6);
  expect(manifest.images).toHaveLength(1);
  expect(manifest.visual.sectionImages.hero.altText).toBe("Una vista panoramica");
  expect(manifest.visual.sectionImages.about.assetId).toBe(manifest.images[0].id);
  expect(Buffer.from(projectFiles[manifest.images[0].path])).toEqual(onePixelPng);

  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });
  await expect(page.locator('[data-section-id="hero"] img')).toHaveAttribute("alt", "Una vista panoramica");
  await expect(page.locator('[data-section-id="about"] img')).toHaveAttribute("alt", "La stessa immagine riutilizzata");
});

test("sanitizes hostile SVG before storing it in a project", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "safe-after-import.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" viewBox="0 0 10 10"><script>alert(2)</script><foreignObject><p>unsafe</p></foreignObject><rect width="10" height="10" fill="url(https://evil.invalid/image.svg)"/></svg>',
    ),
  });
  await expect(page.getByText("safe-after-import.svg", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file .hstudio scaricato non è disponibile per il test.");
  const projectFiles = unzipSync(new Uint8Array(await readFile(projectPath)));
  const manifest = JSON.parse(strFromU8(projectFiles["manifest.json"])) as {
    images: Array<{ path: string }>;
  };
  const svg = strFromU8(projectFiles[manifest.images[0].path]);
  expect(svg).toContain("<svg");
  expect(svg).not.toMatch(/<script|foreignObject|onload|evil\.invalid/i);
});

test("imports, saves, and reopens an image at the 20 MB resource limit", async ({ page }) => {
  const maxSize = 20 * 1024 * 1024;
  const image = createPngAtSize(maxSize);
  expect(image.byteLength).toBe(maxSize);
  await page.goto("/studio");
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "limite.png",
    mimeType: "image/png",
    buffer: image,
  });
  await expect(page.getByText("limite.png", { exact: true })).toBeVisible();
  await expect(page.getByText("1 / 200 immagini")).toBeVisible();

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file .hstudio scaricato non è disponibile per il test.");
  const projectFiles = unzipSync(new Uint8Array(await readFile(projectPath)));
  const manifest = JSON.parse(strFromU8(projectFiles["manifest.json"])) as {
    images: Array<{ path: string }>;
  };
  expect(projectFiles[manifest.images[0].path]).toHaveLength(maxSize);

  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });
  await page.getByRole("button", { name: "Risorse" }).click();
  await expect(page.getByText("1 / 200 immagini")).toBeVisible();
  await expect(page.getByText("limite.png", { exact: true })).toBeVisible();
});

test("resolves local image references in isolated code preview and static export", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Importa progetto" }).click();
  await page.getByLabel("Seleziona file HTML, CSS e JavaScript del progetto").setInputFiles([
    {
      name: "index.html",
      mimeType: "text/html",
      buffer: Buffer.from('<!doctype html><html><head><link rel="stylesheet" href="styles.css"></head><body><img src="local.png" alt="Immagine locale"></body></html>'),
    },
    {
      name: "styles.css",
      mimeType: "text/css",
      buffer: Buffer.from('body { background-image: url("local.png"); }'),
    },
  ]);
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "local.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await page.getByRole("button", { name: "Sostituisci", exact: true }).click();
  await page.getByLabel("Seleziona un'immagine sostitutiva").setInputFiles({
    name: "replacement.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#c22"/></svg>'),
  });
  await expect(page.getByText("local.svg", { exact: true })).toBeVisible();

  const previewImage = page
    .frameLocator('iframe[title="Anteprima isolata della landing page"]')
    .locator("img");
  await expect(previewImage).toHaveAttribute("src", /^blob:/);
  await expect(previewImage).toHaveAttribute("alt", "Immagine locale");
  await expect.poll(() => previewImage.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect.poll(() => page
    .frameLocator('iframe[title="Anteprima isolata della landing page"]')
    .locator("body")
    .evaluate((body) => getComputedStyle(body).backgroundImage))
    .toContain("blob:");

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const archivePromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Scarica sito statico ZIP" }).click();
  const download = await archivePromise;
  const archivePath = await download.path();
  if (!archivePath) throw new Error("Lo ZIP statico scaricato non è disponibile per il test.");
  const files = unzipSync(new Uint8Array(await readFile(archivePath)));
  expect(strFromU8(files["index.html"])).toContain('src="local.svg"');
  expect(strFromU8(files["styles.css"])).toContain('url("local.svg")');
  expect(Object.keys(files).filter((name) => name === "local.svg")).toHaveLength(1);
});

test("rejects duplicate image names and content with a mismatched signature", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles([
    { name: "duplicate.png", mimeType: "image/png", buffer: onePixelPng },
    { name: "duplicate.png", mimeType: "image/png", buffer: onePixelPng },
  ]);
  await expect(page.getByText(
    'Il nome "duplicate.png" è duplicato o collide con un altro file del progetto.',
    { exact: true },
  )).toBeVisible();
  await expect(page.getByRole("button", { name: "Sostituisci", exact: true })).toHaveCount(0);

  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles([
    { name: "normalized?.png", mimeType: "image/png", buffer: onePixelPng },
    { name: "normalized_.png", mimeType: "image/png", buffer: onePixelPng },
  ]);
  await expect(page.getByText(
    'Il nome "normalized_.png" è duplicato o collide con un altro file del progetto.',
    { exact: true },
  )).toBeVisible();

  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a PNG image"),
  });
  await expect(page.getByText(
    'Il contenuto di "invalid.png" non corrisponde al formato image/png.',
    { exact: true },
  )).toBeVisible();

  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "too-large.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(20 * 1024 * 1024 + 1),
  });
  await expect(page.getByText(
    'Il file "too-large.png" supera il limite di 20 MB.',
    { exact: true },
  )).toBeVisible();

  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles(
    Array.from({ length: 201 }, (_, index) => ({
      name: `image-${index}.png`,
      mimeType: "image/png",
      buffer: Buffer.alloc(0),
    })),
  );
  await expect(page.getByText(
    "Il progetto può contenere al massimo 200 immagini.",
    { exact: true },
  )).toBeVisible();
});

test("replaces an image without changing its project references and removes unused assets", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.getByLabel("Seleziona immagini da aggiungere alla libreria").setInputFiles({
    name: "replace-me.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await page.getByRole("button", { name: "Sostituisci", exact: true }).click();
  await page.getByLabel("Seleziona un'immagine sostitutiva").setInputFiles({
    name: "replacement.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await expect(page.getByText("Immagine \"replace-me.png\" sostituita.")).toBeVisible();
  await expect(page.getByText("replace-me.png", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Rimuovi replace-me.png" }).click();
  await expect(page.getByText("replace-me.png", { exact: true })).toHaveCount(0);
});

test("rejects a corrupt .hstudio file without replacing unsaved work", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "corrotto.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from("not a ZIP archive"),
  });

  await expect(page.getByText("L'archivio .hstudio è danneggiato o non valido.", { exact: true })).toBeVisible();
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
});

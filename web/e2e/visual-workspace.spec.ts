import { expect, test } from "@playwright/test";
import { randomBytes } from "node:crypto";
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

test("guides users through the no-code editing path", async ({ page }) => {
  await page.goto("/studio");

  const guide = page.getByRole("navigation", { name: "Passaggi del percorso consigliato" });
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "1. Scegli attività" }).click();
  await expect(page.getByRole("complementary", { name: "Attività" })).toBeVisible();

  await guide.getByRole("button", { name: "2. Imposta la struttura" }).click();
  await expect(page.getByRole("complementary", { name: "Struttura" })).toBeVisible();

  await guide.getByRole("button", { name: "3. Modifica i contenuti" }).click();
  await expect(page.locator('main[aria-label="Workspace visuale"] [role="textbox"]').first()).toBeFocused();

  await guide.getByRole("button", { name: "4. Personalizza l'aspetto" }).click();
  await expect(page.getByRole("complementary", { name: "Aspetto" })).toBeVisible();

  await guide.getByRole("button", { name: "5. Verifica l'anteprima" }).click();
  await expect(page.getByRole("button", { name: "Anteprima telefono" })).toHaveAttribute("aria-pressed", "true");

  await guide.getByRole("button", { name: "6. Salva o esporta" }).click();
  await expect(page.getByRole("complementary", { name: "Esporta progetto" })).toBeVisible();
});

test("keeps the no-code path usable at narrow viewport widths", async ({ page }) => {
  await page.goto("/studio");
  const guide = page.locator('[aria-labelledby="guided-path-title"]');

  for (const [width, expectedColumns] of [[320, 2], [390, 2], [768, 3], [1024, 6]] as const) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await guide.evaluate((element) => {
      const steps = element.querySelector("ol");
      if (!steps) throw new Error("I passaggi della guida non sono presenti.");
      return {
        hasHorizontalOverflow: element.scrollWidth > element.clientWidth,
        columns: getComputedStyle(steps).gridTemplateColumns.split(" ").length,
      };
    });

    expect(layout.hasHorizontalOverflow).toBe(false);
    expect(layout.columns).toBe(expectedColumns);
  }
});

test("undoes and redoes inline edits with toolbar buttons and keyboard shortcuts", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  const originalTitle = await title.textContent();
  await title.click();
  await page.keyboard.insertText("Titolo con cronologia");
  await page.getByRole("button", { name: "Struttura", exact: true }).click();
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
  await page.getByRole("button", { name: "Struttura", exact: true }).click();
  await page.getByRole("button", { name: "Pagina vuota" }).click();
  await expect(page.locator("[data-section-id]")).toHaveCount(0);

  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.locator("[data-section-id='hero']")).toBeVisible();
  await page.getByRole("button", { name: "Ripristina" }).click();
  await expect(page.locator("[data-section-id]")).toHaveCount(0);
});

test("adds a base section to a blank page and exposes contextual actions", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Struttura", exact: true }).click();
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

test("adjusts preview width and restores preset widths when switching devices", async ({ page }) => {
  await page.goto("/studio");

  const widthSlider = page.getByRole("slider", { name: "Larghezza anteprima" });
  const preview = page.locator("[data-theme][data-device]");
  await expect(widthSlider).toHaveValue("980");
  await expect(preview).toHaveCSS("width", "980px");

  await widthSlider.focus();
  await widthSlider.press("ArrowRight");
  await expect(widthSlider).toHaveValue("990");
  await expect(preview).toHaveCSS("width", "990px");

  await page.getByRole("button", { name: "Anteprima tablet" }).click();
  await expect(widthSlider).toHaveValue("720");
  await expect(preview).toHaveCSS("width", "720px");

  await widthSlider.focus();
  await widthSlider.press("ArrowRight");
  await expect(widthSlider).toHaveValue("730");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByTitle("Anteprima isolata della landing page")).toHaveCSS("width", "730px");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(widthSlider).toBeInViewport();
});

test("selects multiple sections, reports mixed alignment, and persists bulk changes", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const layers = page.getByRole("complementary", { name: "Livelli" });
  const aboutLayer = layers.getByRole("button", { name: "Presentazione dell'attività", exact: true });
  await aboutLayer.click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();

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

  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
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

test("shows only compatible controls for mixed layers and persists their text styles", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  const layers = page.getByRole("complementary", { name: "Livelli" });
  const heroTitleLayer = layers.getByRole("button", {
    name: "Titolo della sezione · Apertura · titolo e pulsante",
    exact: true,
  });
  await heroTitleLayer.click();

  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByRole("group", { name: "Colore del testo" })
    .getByRole("button", { name: "Accento" })
    .click();
  await page.getByRole("group", { name: "Dimensione del testo" })
    .getByRole("button", { name: "Piccola" })
    .click();

  await page.getByRole("button", { name: "Livelli" }).click();
  await layers.getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });
  await layers.getByRole("button", { name: "Testo · Servizi o prodotti", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();

  const colorGroup = page.getByRole("group", { name: "Colore del testo" });
  const sizeGroup = page.getByRole("group", { name: "Dimensione del testo" });
  await expect(colorGroup).toBeVisible();
  await expect(sizeGroup).toBeVisible();
  await expect(page.getByRole("group", { name: "Allineamento delle sezioni" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Spaziatura interna delle sezioni" })).toHaveCount(0);
  await expect(page.getByText(
    "Valori misti per il colore del testo. Scegli un colore per uniformarli.",
  )).toBeVisible();
  await expect(page.getByText(
    "Valori misti per la dimensione del testo. Scegli una dimensione per uniformarli.",
  )).toBeVisible();

  const heroTitle = page.locator('[data-layer-id="element:hero:title"]');
  const aboutSection = page.locator('[data-section-id="about"]');
  const servicesBody = page.locator('[data-layer-id="element:services:body"]');
  const titleBefore = await heroTitle.innerText();
  const bodyBefore = await servicesBody.innerText();
  const titleSizeBefore = await heroTitle.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize),
  );
  await colorGroup.getByRole("button", { name: "Accento" }).click();
  await sizeGroup.getByRole("button", { name: "Grande" }).click();

  await expect(heroTitle).toHaveCSS("color", "rgb(242, 201, 76)");
  await expect(aboutSection.locator("h2")).toHaveCSS("color", "rgb(242, 201, 76)");
  await expect(aboutSection.locator("p")).toHaveCSS("color", "rgb(242, 201, 76)");
  await expect(servicesBody).toHaveCSS("color", "rgb(242, 201, 76)");
  await expect.poll(() =>
    heroTitle.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
  ).toBeGreaterThan(titleSizeBefore);
  await expect(heroTitle).toHaveText(titleBefore);
  await expect(servicesBody).toHaveText(bodyBefore);

  const titleSizeAfter = await heroTitle.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize),
  );
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect.poll(() =>
    heroTitle.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
  ).toBeLessThan(titleSizeAfter);
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();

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

  await expect(heroTitle).toHaveCSS("color", "rgb(242, 201, 76)");
  await expect(aboutSection.locator("p")).toHaveCSS("color", "rgb(242, 201, 76)");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("CSS · styles.css"))
    .toHaveValue(/\[data-layer-id="section:about"\]\{--section-text-color:var\(--preview-accent\);--section-font-scale:1\.2;\}/);
  await expect(page.getByLabel("CSS · styles.css"))
    .toHaveValue(/\[data-layer-id="element:hero:title"\]\{--element-text-color:var\(--preview-accent\);--element-font-scale:1\.2;\}/);
  await expect(page.getByLabel("CSS · styles.css"))
    .toHaveValue(/\[data-layer-id="element:services:body"\]\{--element-text-color:var\(--preview-accent\);--element-font-scale:1\.2;\}/);
});

test("an element text size overrides its section size, including in overlapping bulk selection", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const layers = page.getByRole("complementary", { name: "Livelli" });
  const heroSectionLayer = layers.getByRole("button", {
    name: "Apertura · titolo e pulsante",
    exact: true,
  });
  const heroTitleLayer = layers.getByRole("button", {
    name: "Titolo della sezione · Apertura · titolo e pulsante",
    exact: true,
  });

  await heroSectionLayer.click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  const sizeGroup = page.getByRole("group", { name: "Dimensione del testo" });
  await sizeGroup.getByRole("button", { name: "Grande" }).click();

  const heroTitle = page.locator('[data-layer-id="element:hero:title"]');
  const titleToHeadingScale = () => heroTitle.evaluate((element) => {
    const heading = element.closest("h1, h2");
    if (!heading) throw new Error("Il titolo dell'apertura non è contenuto in un heading.");
    return Number.parseFloat(getComputedStyle(element).fontSize) /
      Number.parseFloat(getComputedStyle(heading).fontSize);
  });
  await expect.poll(titleToHeadingScale).toBeCloseTo(1.2, 2);

  await page.getByRole("button", { name: "Livelli" }).click();
  await heroTitleLayer.click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByRole("group", { name: "Dimensione del testo" })
    .getByRole("button", { name: "Piccola" })
    .click();
  await expect.poll(titleToHeadingScale).toBeCloseTo(0.85, 2);

  await page.getByRole("button", { name: "Livelli" }).click();
  await heroSectionLayer.click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await expect(page.getByText(
    "Valori misti per la dimensione del testo. Scegli una dimensione per uniformarli.",
  )).toBeVisible();
  await page.getByRole("group", { name: "Dimensione del testo" })
    .getByRole("button", { name: "Grande" })
    .click();
  await expect.poll(titleToHeadingScale).toBeCloseTo(1.2, 2);

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("CSS · styles.css"))
    .toHaveValue(/var\(--element-font-scale,var\(--section-font-scale,1\)\)/);
});

test("overrides section alignment per device, inherits, resets, and exports responsive CSS", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click();

  await page.getByRole("button", { name: "Anteprima tablet" }).click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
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
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByRole("button", { name: "Ripristina valore ereditato" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "right");
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
});

test("applies responsive spacing to multiple sections and persists it", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  const layers = page.getByRole("complementary", { name: "Livelli" });
  const aboutLayer = layers.getByRole("button", { name: "Presentazione dell'attività", exact: true });
  await aboutLayer.click();
  await layers.getByRole("button", { name: "Apertura · titolo e pulsante", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });

  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  const spacingGroup = page.getByRole("group", { name: "Spaziatura interna delle sezioni" });
  await expect(page.getByText(
    "Valori di spaziatura misti nelle sezioni selezionate. Scegli un valore per uniformarle.",
  )).toBeVisible();
  await spacingGroup.getByRole("button", { name: "Ampia" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "36px");
  await expect(page.locator('[data-section-id="hero"]')).toHaveCSS("padding-top", "40px");

  await page.getByRole("button", { name: "Anteprima tablet" }).click();
  await expect(page.getByText(
    "Alcune sezioni ereditano la spaziatura. Modifica per creare override specifici.",
  )).toBeVisible();
  await spacingGroup.getByRole("button", { name: "Compatta" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "12px");
  await expect(page.locator('[data-section-id="hero"]')).toHaveCSS("padding-top", "16px");

  await page.getByRole("button", { name: "Anteprima telefono" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "10px");
  await spacingGroup.getByRole("button", { name: "Standard" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "16px");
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

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue(/padding:36px/);
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue(/@media\(max-width:760px\).*padding:12px/);
  await expect(page.getByLabel("CSS · styles.css")).toHaveValue(/@media\(max-width:520px\).*padding:16px/);

  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();
  await page.getByRole("button", { name: "Anteprima tablet" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  const restoredLayers = page.getByRole("complementary", { name: "Livelli" });
  await restoredLayers.getByRole("button", { name: "Presentazione dell'attività", exact: true }).click();
  await restoredLayers.getByRole("button", { name: "Apertura · titolo e pulsante", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByRole("button", { name: "Ripristina spaziatura ereditata" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "28px");
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "12px");
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "28px");
});

test("reorders content layers with the keyboard and persists semantic HTML order", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  const layers = page.getByRole("complementary", { name: "Livelli" });
  const moveBodyUp = layers.getByRole("button", {
    name: "Sposta Testo · Presentazione dell'attività in alto",
  });
  await moveBodyUp.press("Enter");

  const getAboutContentOrder = () =>
    page.locator('[data-section-id="about"]').evaluate((section) =>
      Array.from(section.children)
        .filter((child) => child.matches("h2, p"))
        .map((child) => child.tagName),
    );
  await expect.poll(getAboutContentOrder).toEqual(["P", "H2"]);
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect.poll(getAboutContentOrder).toEqual(["H2", "P"]);
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();
  await expect.poll(getAboutContentOrder).toEqual(["P", "H2"]);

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
  await expect.poll(getAboutContentOrder).toEqual(["P", "H2"]);

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  const html = await page.getByLabel("HTML · index.html").inputValue();
  const aboutStart = html.indexOf('data-section-id="about"');
  const aboutEnd = html.indexOf("</section>", aboutStart);
  const aboutMarkup = html.slice(aboutStart, aboutEnd);
  expect(aboutMarkup.indexOf("<p")).toBeLessThan(aboutMarkup.indexOf("<h2"));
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

  await page.getByRole("button", { name: "Livelli", exact: true }).click();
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

test("locks a section and descendants, preserves visibility controls, and persists the lock", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();

  const layers = page.getByRole("complementary", { name: "Livelli" });
  const sectionLabel = "Apertura · titolo e pulsante";
  const titleLabel = "Titolo della sezione · Apertura · titolo e pulsante";
  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await layers.getByRole("button", { name: `Blocca ${sectionLabel}` }).click();

  const unlockSection = layers.getByRole("button", { name: `Sblocca ${sectionLabel}` });
  await expect(unlockSection).toHaveAttribute("aria-pressed", "true");
  await expect(layers.getByRole("button", { name: `Blocco ereditato · ${titleLabel}` }))
    .toBeDisabled();
  await expect(title).toHaveAttribute("contenteditable", "false");
  await expect(title).toHaveAttribute("aria-readonly", "true");

  await layers.getByRole("button", { name: sectionLabel, exact: true }).click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await expect(page.getByText(
    "Sblocca i livelli selezionati dal pannello Livelli per modificarne contenuti e proprietà.",
  )).toBeVisible();
  await expect(page.getByRole("group", { name: "Allineamento delle sezioni" })).toHaveCount(0);

  await page.getByRole("button", { name: "Livelli" }).click();
  await layers.getByRole("button", { name: `Nascondi ${sectionLabel}` }).click();
  await expect(page.locator('[data-section-id="hero"]')).toHaveCount(0);
  await layers.getByRole("button", { name: `Mostra ${sectionLabel}` }).click();
  await expect(page.locator('[data-section-id="hero"]')).toBeVisible();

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

  await page.getByRole("button", { name: "Livelli" }).click();
  const restoredLayers = page.getByRole("complementary", { name: "Livelli" });
  await expect(restoredLayers.getByRole("button", { name: `Sblocca ${sectionLabel}` }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(title).toHaveAttribute("contenteditable", "false");

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("HTML · index.html")).not.toHaveValue(/data-layer-locked/);
  await page.getByRole("button", { name: "Torna alla pagina visuale" }).click();
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: `Sblocca ${sectionLabel}` })
    .click();
  await expect(title).toHaveAttribute("contenteditable", "true");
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
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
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

test("opens version 4 projects without section spacing overrides", async ({ page }) => {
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
  await expect(page.locator('[data-section-id="hero"]')).toHaveCSS("padding-top", "40px");
});

test("migrates version 5 spacing projects with the default content order", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 5,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["about"],
      hiddenLayerIds: [],
      sectionAlignments: { about: { desktop: "center" } },
      sectionSpacings: { about: { desktop: "spacious", phone: "compact" } },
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
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("text-align", "center");
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "36px");
  await page.getByRole("button", { name: "Anteprima telefono" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveCSS("padding-top", "10px");

  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  const html = await page.getByLabel("HTML · index.html").inputValue();
  const aboutStart = html.indexOf('data-section-id="about"');
  const aboutEnd = html.indexOf("</section>", aboutStart);
  const aboutMarkup = html.slice(aboutStart, aboutEnd);
  expect(aboutMarkup.indexOf("<h2")).toBeLessThan(aboutMarkup.indexOf("<p"));
});

test("migrates version 6 projects with default layer text styles", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 6,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["about"],
      hiddenLayerIds: [],
      sectionAlignments: { about: { desktop: "center" } },
      sectionSpacings: { about: { desktop: "spacious" } },
      sectionFieldOrders: { about: ["body", "title"] },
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
    name: "legacy-v6.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v6.hstudio" aperto.' })).toBeVisible();
  const aboutSection = page.locator('[data-section-id="about"]');
  await expect(aboutSection).toHaveCSS("text-align", "center");
  await expect(aboutSection).toHaveCSS("padding-top", "36px");
  await expect.poll(() =>
    aboutSection.evaluate((section) =>
      Array.from(section.children)
        .filter((child) => child.matches("h2, p"))
        .map((child) => child.tagName),
    ),
  ).toEqual(["P", "H2"]);

  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await expect(page.getByRole("group", { name: "Colore del testo" })
    .getByRole("button", { name: "Eredita" }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Dimensione del testo" })
    .getByRole("button", { name: "Eredita" }))
    .toHaveAttribute("aria-pressed", "true");
});

test("migrates version 9 projects with an empty image library", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 9,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["about"],
      hiddenLayerIds: [],
      lockedLayerIds: [],
      sectionAlignments: {},
      sectionBackgrounds: {},
      sectionButtonLinks: {},
      sectionSpacings: {},
      sectionFieldOrders: { about: ["title", "body"] },
      layerTextStyles: {},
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
    name: "legacy-v9.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v9.hstudio" aperto.' })).toBeVisible();
  await page.getByRole("button", { name: "Risorse" }).click();
  await expect(page.getByText("0 / 200 immagini")).toBeVisible();
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file .hstudio migrato non è disponibile per il test.");
  const files = unzipSync(new Uint8Array(await readFile(projectPath)));
  const migratedManifest = JSON.parse(strFromU8(files["manifest.json"])) as {
    version: number;
    images: unknown[];
    visual: { sectionImages: Record<string, unknown> };
  };
  expect(migratedManifest.version).toBe(11);
  expect(migratedManifest.images).toEqual([]);
  expect(migratedManifest.visual.sectionImages).toEqual({});
});

test("migrates version 7 projects with no locked layers", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 7,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      sectionAlignments: { hero: { desktop: "left" } },
      sectionSpacings: { hero: { desktop: "spacious" } },
      sectionFieldOrders: { hero: ["title", "body", "button"] },
      layerTextStyles: {},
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
    name: "legacy-v7.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v7.hstudio" aperto.' }))
    .toBeVisible();
  await page.getByRole("button", { name: "Livelli" }).click();
  await expect(page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Blocca Apertura · titolo e pulsante" }))
    .toHaveAttribute("aria-pressed", "false");
});

test("migrates version 8 projects with default contextual controls", async ({ page }) => {
  await page.goto("/studio");
  const legacyManifest = {
    format: "hstudio",
    version: 8,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      lockedLayerIds: [],
      sectionAlignments: {},
      sectionSpacings: {},
      sectionFieldOrders: { hero: ["title", "body", "button"] },
      layerTextStyles: {},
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
    name: "legacy-v8.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v8.hstudio" aperto.' }))
    .toBeVisible();
  await expect(page.locator('[data-section-id="hero"]')).not.toHaveAttribute("data-section-background");
  await expect(page.locator('[data-layer-id="element:hero:button"]')).toHaveJSProperty("tagName", "SPAN");
});

test("edits contextual section backgrounds and button links and persists them in .hstudio", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  const layers = page.getByRole("complementary", { name: "Livelli" });
  await layers.getByRole("button", { name: "Presentazione dell'attività", exact: true }).click();
  await layers.getByRole("button", { name: "Servizi o prodotti", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();

  const backgroundGroup = page.getByRole("group", { name: "Sfondo delle sezioni" });
  await backgroundGroup.getByRole("button", { name: "Scuro" }).click();
  await expect(page.locator('[data-section-id="about"]')).toHaveAttribute("data-section-background", "ink");
  await expect(page.locator('[data-section-id="services"]')).toHaveAttribute("data-section-background", "ink");
  await expect(page.locator('[data-section-id="about"] h2')).toHaveCSS("color", "rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Livelli" }).click();
  await layers.getByRole("button", { name: "Testo del pulsante · Apertura · titolo e pulsante", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  const destination = page.getByRole("textbox", { name: "Destinazione del pulsante" });
  await destination.fill("javascript:alert(1)");
  await expect(page.locator("#button-link-error")).toHaveText(
    "Usa un URL http/https, mailto o tel oppure un percorso o un'ancora locale validi.",
  );
  await expect(page.getByRole("button", { name: "Applica collegamento" })).toBeDisabled();

  await destination.fill("https://example.test/reserve");
  const linkBehavior = page.getByRole("group", { name: "Comportamento del link" });
  await linkBehavior.getByRole("button", { name: "Nuova scheda" }).click();
  await page.getByRole("button", { name: "Applica collegamento" }).click();
  const previewLink = page.locator('[data-layer-id="element:hero:button"]');
  await expect(previewLink).toHaveAttribute("href", "https://example.test/reserve");
  await expect(previewLink).toHaveAttribute("target", "_blank");
  await expect(previewLink).toHaveAttribute("rel", "noopener noreferrer");
  const editorUrl = page.url();
  await previewLink.evaluate((element: HTMLAnchorElement) => element.click());
  await expect(page).toHaveURL(editorUrl);
  await expect(previewLink).toHaveAttribute("href", "https://example.test/reserve");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(previewLink).toHaveAttribute("href", "https://example.test/reserve");
  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file progetto scaricato non è disponibile per il test.");
  const projectBytes = await readFile(projectPath);
  const manifest = JSON.parse(strFromU8(unzipSync(projectBytes)["manifest.json"])) as {
    visual: {
      sectionButtonLinks: Record<string, { href: string; openInNewTab: boolean }>;
    };
  };
  expect(manifest.visual.sectionButtonLinks.hero).toEqual({
    href: "https://example.test/reserve",
    openInNewTab: true,
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: projectBytes,
  });

  await expect(page.getByRole("status").filter({
    hasText: `Progetto "${project.suggestedFilename()}" aperto.`,
  })).toBeVisible();
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Testo del pulsante · Apertura · titolo e pulsante", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Destinazione del pulsante" }))
    .toHaveValue("https://example.test/reserve");
  await expect(page.locator('[data-section-id="about"]')).toHaveAttribute("data-section-background", "ink");
  await expect(page.locator('[data-section-id="services"]')).toHaveAttribute("data-section-background", "ink");
  await expect(page.locator('a[data-layer-id="element:hero:button"]')).toHaveAttribute("target", "_blank");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();
  await expect(page.getByLabel("HTML · index.html"))
    .toHaveValue(/href="https:\/\/example\.test\/reserve" target="_blank" rel="noopener noreferrer"/);
  await expect(page.getByLabel("HTML · index.html"))
    .toHaveValue(/data-section-background="ink"/);
  await expect(page.getByLabel("CSS · styles.css"))
    .toHaveValue(/\[data-section-background="ink"\]\{background:var\(--preview-ink\)/);
});

test("reorders page sections by dragging in the canvas", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/studio");

  await page.getByRole("button", { name: "Trascina per riordinare Apertura · titolo e pulsante" })
    .dragTo(page.locator('[data-section-id="about"]'));

  const order = await page.locator("[data-section-id]").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-section-id")),
  );
  expect(order.slice(0, 2)).toEqual(["about", "hero"]);
});

test("reorders page sections from the structure panel using the keyboard", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Struttura", exact: true }).click();

  const moveAboutUp = page.getByRole("button", {
    name: "Sposta Presentazione dell'attività in alto",
  });
  await moveAboutUp.press("Enter");

  const sectionOrder = () =>
    page.locator("[data-section-id]").evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-section-id")),
    );
  await expect.poll(sectionOrder).toEqual(["about", "hero", "services", "contact"]);

  await page.getByRole("button", { name: "Annulla" }).click();
  await expect.poll(sectionOrder).toEqual(["hero", "about", "services", "contact"]);
  await page.getByRole("button", { name: "Ripristina", exact: true }).click();
  await expect.poll(sectionOrder).toEqual(["about", "hero", "services", "contact"]);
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
  await page.getByRole("button", { name: "Struttura", exact: true }).click();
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
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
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
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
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
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByLabel("Immagine · Apertura · titolo e pulsante").selectOption({ label: "hero.png" });
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  await expect(page.getByRole("button", {
    name: /Il testo alternativo è vuoto: verifica che l'immagine sia davvero decorativa/,
  })).toBeVisible();
  await expect(page.getByText(
    'Inserisci il testo alternativo per l\'immagine assegnata a "Apertura · titolo e pulsante".',
    { exact: true },
  )).toBeVisible();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByLabel("Testo alternativo · Apertura · titolo e pulsante").fill("Una vista panoramica");
  await expect(page.locator('[data-section-id="hero"] img')).toHaveAttribute("alt", "Una vista panoramica");

  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", { name: "Presentazione dell'attività", exact: true })
    .click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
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
  expect(manifest.version).toBe(11);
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

test("adds local images dropped onto the asset library", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Risorse" }).click();
  await page.locator('section[aria-labelledby="assets-panel-title"]').evaluate((section, bytes) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)], "dropped.png", { type: "image/png" }));
    for (const type of ["dragenter", "dragover", "drop"]) {
      section.dispatchEvent(new DragEvent(type, {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }));
    }
  }, Array.from(onePixelPng));
  await expect(page.getByText("dropped.png", { exact: true })).toBeVisible();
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

test("rejects .hstudio paths with parent segments without replacing unsaved work", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const archive = zipSync({
    "manifest.json": strToU8("{}"),
    "files/../outside.txt": strToU8("non deve essere estratto"),
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "percorso-non-valido.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByText("L'archivio contiene un percorso non consentito.", { exact: true }))
    .toBeVisible();
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
});

test("rejects .hstudio styles for unknown layers without replacing unsaved work", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  const invalidManifest = {
    format: "hstudio",
    version: 7,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      sectionAlignments: {},
      sectionSpacings: {},
      sectionFieldOrders: { hero: ["title", "body", "button"] },
      layerTextStyles: { page: { color: "accent" } },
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
    "manifest.json": strToU8(JSON.stringify(invalidManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "stili-non-validi.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByText("Il progetto contiene stili dei livelli non validi.", { exact: true }))
    .toBeVisible();
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
});

for (const invalidLockCase of [
  { label: "lock IDs with unknown layers", fileName: "sconosciuti", ids: ["element:unknown:title"] },
  { label: "duplicate lock IDs", fileName: "duplicati", ids: ["section:hero", "section:hero"] },
  { label: "a missing v8 lockedLayerIds field", fileName: "campo-mancante", ids: undefined },
]) {
  test(`rejects .hstudio ${invalidLockCase.label} without replacing unsaved work`, async ({ page }) => {
    await page.goto("/studio");

    const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
    await title.click();
    await page.keyboard.insertText("Modifica da preservare");
    await page.getByRole("button", { name: "Esporta progetto" }).click();
    await expect(page.getByText("Modifiche non salvate")).toBeVisible();
    const invalidManifest = {
      format: "hstudio",
      version: 8,
      mode: "visual",
      visual: {
        activity: "",
        startMode: "suggested",
        sections: ["hero"],
        hiddenLayerIds: [],
        ...(invalidLockCase.ids ? { lockedLayerIds: invalidLockCase.ids } : {}),
        sectionAlignments: {},
        sectionSpacings: {},
        sectionFieldOrders: { hero: ["title", "body", "button"] },
        layerTextStyles: {},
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
      "manifest.json": strToU8(JSON.stringify(invalidManifest)),
      "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
    });
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
      name: `blocchi-${invalidLockCase.fileName}.hstudio`,
      mimeType: "application/zip",
      buffer: Buffer.from(archive),
    });

    await expect(page.getByText("Il progetto contiene livelli bloccati non validi.", { exact: true }))
      .toBeVisible();
    await expect(title).toHaveText("Modifica da preservare");
    await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  });
}

test("rejects unsafe button links in .hstudio projects without replacing unsaved work", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  const invalidManifest = {
    format: "hstudio",
    version: 9,
    mode: "visual",
    visual: {
      activity: "",
      startMode: "suggested",
      sections: ["hero"],
      hiddenLayerIds: [],
      lockedLayerIds: [],
      sectionAlignments: {},
      sectionSpacings: {},
      sectionFieldOrders: { hero: ["title", "body", "button"] },
      layerTextStyles: {},
      sectionBackgrounds: {},
      sectionButtonLinks: { hero: { href: "javascript:alert(1)", openInNewTab: false } },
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
    "manifest.json": strToU8(JSON.stringify(invalidManifest)),
    "files/html/main.html": strToU8("<!doctype html><html><body></body></html>"),
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "collegamento-non-valido.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByText("Il progetto contiene collegamenti dei pulsanti non validi.", { exact: true }))
    .toBeVisible();
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
});

test("rejects a .hstudio entry exceeding the compressed per-file limit", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chrome", "La fixture compressa da 20 MiB viene eseguita solo in Chrome.");
  await page.goto("/studio");

  const archive = zipSync({
    "manifest.json": new TextEncoder().encode("{}"),
    "files/data.bin": randomBytes(20 * 1024 * 1024),
  });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "file-compresso.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByText('Il file "files/data.bin" supera il limite di 20 MB compressi.', { exact: true })).toBeVisible();
});

test("rejects a .hstudio archive with more than 10,000 entries", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chrome", "La fixture con 10.001 voci viene eseguita solo in Chrome.");
  await page.goto("/studio");

  const files: Record<string, Uint8Array> = {
    "manifest.json": new TextEncoder().encode("{}"),
  };
  for (let index = 0; index < 10_000; index += 1) {
    files[`files/data/${index}.txt`] = new Uint8Array();
  }
  const archive = zipSync(files, { level: 0 });
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "troppe-voci.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(archive),
  });

  await expect(page.getByText("L'archivio contiene troppi file.", { exact: true })).toBeVisible();
});

test("warns about unfinished content and exports a mobile-ready document", async ({ page, context }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByRole("status").filter({ hasText: /contenuti non sono stati compilati/ }).first())
    .toBeVisible();

  const htmlDownload = page.waitForEvent("download");
  await page.getByRole("listitem").filter({ hasText: "index.html" }).getByRole("button", { name: "Scarica" }).click();
  const html = await readFile(await (await htmlDownload).path(), "utf8");
  const cssDownload = page.waitForEvent("download");
  await page.getByRole("listitem").filter({ hasText: "styles.css" }).getByRole("button", { name: "Scarica" }).click();
  const css = await readFile(await (await cssDownload).path(), "utf8");

  expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
  await context.route("**/export-check/**", async (route) => {
    if (route.request().url().endsWith("/index.html")) {
      await route.fulfill({ contentType: "text/html", body: html });
    } else if (route.request().url().endsWith("/styles.css")) {
      await route.fulfill({ contentType: "text/css", body: css });
    } else {
      await route.abort();
    }
  });
  const exportedPage = await context.newPage();
  await exportedPage.setViewportSize({ width: 390, height: 844 });
  await exportedPage.goto("/export-check/index.html");
  await expect(exportedPage.locator(".preview-hero")).toHaveCSS("padding", "24px");
  expect(await exportedPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await exportedPage.close();
});

test("updates export warnings when content is completed or the page is empty", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByRole("heading", { name: "Salva ed esporta" })).toBeVisible();
  await page.getByRole("button", { name: "Chiudi pannello" }).click();
  const fields = page.locator('[contenteditable="true"]');
  for (let index = 0; index < await fields.count(); index += 1) {
    await fields.nth(index).fill(`Contenuto ${index + 1}`);
    await fields.nth(index).blur();
  }

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByText(/il sito esportato mostrerà testi provvisori/)).toHaveCount(0);
  await page.getByRole("button", { name: "Struttura", exact: true }).click();
  await page.getByRole("button", { name: "Pagina vuota" }).click();
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByRole("status").filter({ hasText: /La pagina non contiene sezioni/ }).first())
    .toBeVisible();
});

test("does not add a viewport to an imported HTML document", async ({ page }) => {
  await page.goto("/studio");
  await page.getByLabel("Seleziona file HTML, CSS e JavaScript del progetto").setInputFiles({
    name: "imported.html",
    mimeType: "text/html",
    buffer: Buffer.from("<!doctype html><html><head><title>Import</title></head><body>Import</body></html>"),
  });
  await expect(page.getByRole("heading", { name: "Modifica sorgente" })).toBeVisible();
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByText(/il sito esportato mostrerà testi provvisori/)).toHaveCount(0);
  const htmlDownload = page.waitForEvent("download");
  await page.getByRole("listitem").filter({ hasText: "imported.html" }).getByRole("button", { name: "Scarica" }).click();
  const html = await readFile(await (await htmlDownload).path(), "utf8");
  expect(html).not.toMatch(/<meta[^>]+name=["']viewport["']/i);
});

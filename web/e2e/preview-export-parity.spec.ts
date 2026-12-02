import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";

type StaticExportFiles = Record<string, Uint8Array>;

async function installStaticExportRoute(page: Page) {
  let exportedFiles: StaticExportFiles = {};
  await page.route("https://landing-export.test/**", async (route) => {
    const fileName = new URL(route.request().url()).pathname.slice(1);
    const content = exportedFiles[fileName];
    if (!content) {
      await route.fulfill({ status: 404, body: "File non trovato" });
      return;
    }

    const contentType = fileName.endsWith(".css") ? "text/css" : "text/html";
    await route.fulfill({
      status: 200,
      contentType,
      body: Buffer.from(content),
    });
  });
  return (files: StaticExportFiles) => {
    exportedFiles = files;
  };
}

async function downloadStaticExport(page: Page): Promise<StaticExportFiles> {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Scarica sito statico ZIP" }).click();
  const download = await downloadPromise;
  const zipPath = await download.path();
  if (!zipPath) throw new Error("Lo ZIP statico esportato non è disponibile per il test.");
  return unzipSync(await readFile(zipPath));
}

test("keeps static ZIP exports visually aligned with the canvas across palettes and spacing modes", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await page.goto("/studio");
  const previewSelector = "[data-layout][data-device]";
  await expect(page.locator(previewSelector)).toBeVisible();
  const exportedPage = await context.newPage();
  const setExportedFiles = await installStaticExportRoute(exportedPage);
  const palettes = [
    "Seleziona palette blu e oro",
    "Seleziona palette oliva",
    "Seleziona palette prugna",
  ];
  const spacingModes = ["Aria", "Compatta"];
  const viewportWidths = [390, 1280];
  const collectMetrics = (target: Page, selector: string) =>
    target.locator(selector).evaluate((root) => {
      const rootRect = root.getBoundingClientRect();
      const readElement = (element: Element | null, label: string) => {
        if (!element) throw new Error(`Elemento di anteprima non trovato: ${label}`);
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x - rootRect.x,
          y: rect.y - rootRect.y,
          width: rect.width,
          height: rect.height,
          color: style.color,
          backgroundColor: style.backgroundColor,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          textTransform: style.textTransform,
          gap: style.gap,
          minHeight: style.minHeight,
          maxWidth: style.maxWidth,
          paddingTop: style.paddingTop,
          paddingRight: style.paddingRight,
          paddingBottom: style.paddingBottom,
          paddingLeft: style.paddingLeft,
          marginTop: style.marginTop,
          borderTopWidth: style.borderTopWidth,
          borderTopStyle: style.borderTopStyle,
          borderTopColor: style.borderTopColor,
          borderBottomWidth: style.borderBottomWidth,
          borderBottomStyle: style.borderBottomStyle,
          borderBottomColor: style.borderBottomColor,
          text: ["header", "main", "footer"].includes(label) || /^section:[^.]+$/.test(label)
            ? ""
            : element.textContent?.trim() ?? "",
        };
      };
      const metrics: Record<string, Record<string, number | string>> = {
        page: { width: rootRect.width },
      };
      const add = (label: string, element: Element | null) => {
        metrics[label] = readElement(element, label);
      };
      const addOptional = (label: string, element: Element | null) => {
        if (element) add(label, element);
      };
      const header = root.querySelector(":scope > header");
      const main = root.querySelector(":scope > main");
      const footer = root.querySelector(":scope > footer");
      add("header", header);
      add("brand", header?.querySelector('[data-layer-id="element:brand"]') ?? null);
      add("navigation", header?.querySelector("nav") ?? null);
      add("main", main);
      if (!main) throw new Error("Main della pagina non trovato");

      for (const section of main.querySelectorAll(":scope > [data-section-id]")) {
        const sectionId = section.getAttribute("data-section-id");
        if (!sectionId) throw new Error("Sezione senza ID nel rendering visuale");
        const label = `section:${sectionId}`;
        add(label, section);
        add(`${label}.kicker`, section.querySelector(":scope > span"));
        addOptional(`${label}.title`, section.querySelector(":scope > h2"));
        addOptional(`${label}.body`, section.querySelector(":scope > p"));
        addOptional(`${label}.button`, section.querySelector('[data-layer-id$=":button"]'));
      }

      add("footer", footer);
      add("footerBrand", footer?.querySelector('[data-layer-id="element:brand"]') ?? null);
      return metrics;
    });

  try {
    for (const palette of palettes) {
      for (const spacing of spacingModes) {
        await page.getByRole("button", { name: "Aspetto", exact: true }).click();
        await page.getByRole("button", { name: palette }).click();
        await page.getByRole("group", { name: "Spaziatura della pagina" })
          .getByRole("button", { name: spacing, exact: true })
          .click();
        await page.getByRole("button", { name: "Esporta progetto" }).click();
        const exportedFiles = await downloadStaticExport(page);
        setExportedFiles(exportedFiles);

        for (const viewportWidth of viewportWidths) {
          await page.setViewportSize({ width: viewportWidth, height: 1000 });
          const canvasRoot = page.locator(previewSelector);
          await expect(canvasRoot).toBeVisible();
          const canvasWidth = await canvasRoot.evaluate((element) => element.getBoundingClientRect().width);
          await exportedPage.setViewportSize({
            width: Math.max(1, Math.round(canvasWidth)),
            height: 1000,
          });
          await exportedPage.goto("https://landing-export.test/index.html");

          const canvasMetrics = await collectMetrics(page, previewSelector);
          const exportMetrics = await collectMetrics(exportedPage, "body");
          const variant = `${palette}, ${spacing}, viewport ${viewportWidth}px`;
          const overflow = await exportedPage.evaluate(() => {
            const viewportWidth = document.documentElement.clientWidth;
            const overflowElements = Array.from(document.body.querySelectorAll("*"))
              .filter((element) => {
                const rect = element.getBoundingClientRect();
                return rect.left < -1 || rect.right > viewportWidth + 1;
              })
              .map((element) => element.tagName.toLowerCase());
            return {
              documentWidth: document.documentElement.scrollWidth,
              viewportWidth,
              overflowElements,
            };
          });
          expect(overflow.documentWidth, variant).toBeLessThanOrEqual(overflow.viewportWidth + 1);
          expect(overflow.overflowElements, variant).toEqual([]);
          const mismatches: string[] = [];
          for (const [element, expected] of Object.entries(canvasMetrics)) {
            const actual = exportMetrics[element];
            if (!actual) {
              mismatches.push(`${element}: elemento assente nell'export`);
              continue;
            }
            for (const [property, value] of Object.entries(expected)) {
              const actualValue = actual[property];
              if (typeof value === "number" && typeof actualValue === "number") {
                if (Math.abs(actualValue - value) > 1) {
                  mismatches.push(`${element}.${property}: canvas=${value}, export=${actualValue}`);
                }
              } else if (actualValue !== value) {
                mismatches.push(`${element}.${property}: canvas=${value}, export=${actualValue}`);
              }
            }
          }
          expect(mismatches, variant).toEqual([]);
        }
      }
    }
  } finally {
    await exportedPage.close();
  }
});

test("preserves individual text styles in the static export", async ({ page, context }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  await page.getByRole("complementary", { name: "Livelli" })
    .getByRole("button", {
      name: "Titolo della sezione · Apertura · titolo e pulsante",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Aspetto", exact: true }).click();
  await page.getByRole("group", { name: "Colore del testo" })
    .getByRole("button", { name: "Accento" })
    .click();
  await page.getByRole("group", { name: "Dimensione del testo" })
    .getByRole("button", { name: "Piccola" })
    .click();
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const exportedFiles = await downloadStaticExport(page);

  const exportedPage = await context.newPage();
  const setExportedFiles = await installStaticExportRoute(exportedPage);
  setExportedFiles(exportedFiles);
  const selector = '[data-section-id="hero"] h2 [data-layer-id="element:hero:title"]';

  try {
    const canvasWidth = await page.locator("[data-layout][data-device]")
      .evaluate((element) => element.getBoundingClientRect().width);
    await exportedPage.setViewportSize({ width: Math.round(canvasWidth), height: 1000 });
    await exportedPage.goto("https://landing-export.test/index.html");
    const getAppearance = (target: Page) =>
      target.locator(selector).evaluate((element) => {
        const style = getComputedStyle(element);
        return { color: style.color, fontSize: style.fontSize };
      });

    expect(await getAppearance(exportedPage)).toEqual(await getAppearance(page));
  } finally {
    await exportedPage.close();
  }
});

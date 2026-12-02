import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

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
  await page.getByRole("button", { name: "Ripristina" }).click();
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

test("warns about unfinished content and exports a mobile-ready document", async ({ page, context }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByText(/contenuti non sono stati compilati/)).toBeVisible();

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
  await expect(exportedPage.locator(".preview-hero")).toHaveCSS("padding", "20px");
  expect(await exportedPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await exportedPage.close();
});

test("updates export warnings when content is completed or the page is empty", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByRole("heading", { name: "File del progetto" })).toBeVisible();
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
  await expect(page.getByText(/La pagina non contiene sezioni/)).toBeVisible();
});

test("does not add a viewport to an imported HTML document", async ({ page }) => {
  await page.goto("/studio");
  await page.locator('input[type="file"]').setInputFiles({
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

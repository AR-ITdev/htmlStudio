import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

test("migrates version 10 projects with default v11 fields", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file .hstudio non è disponibile per il test.");
  const files = unzipSync(new Uint8Array(await readFile(projectPath)));
  const manifest = JSON.parse(strFromU8(files["manifest.json"])) as Record<string, unknown>;
  manifest.version = 10;
  delete manifest.customTemplates;
  delete (manifest.visual as Record<string, unknown>).metaDescription;
  files["manifest.json"] = strToU8(JSON.stringify(manifest));

  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: "legacy-v10.hstudio",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(files)),
  });
  await expect(page.getByRole("status").filter({ hasText: 'Progetto "legacy-v10.hstudio" aperto.' }))
    .toBeVisible();

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByLabel("Descrizione SEO")).toHaveValue("");
  const migratedPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const migrated = await migratedPromise;
  const migratedPath = await migrated.path();
  if (!migratedPath) throw new Error("Il progetto migrato non è disponibile per il test.");
  const migratedFiles = unzipSync(new Uint8Array(await readFile(migratedPath)));
  const migratedManifest = JSON.parse(strFromU8(migratedFiles["manifest.json"])) as {
    version: number;
    visual: { metaDescription: string };
    customTemplates: unknown[];
  };
  expect(migratedManifest.version).toBe(11);
  expect(migratedManifest.visual.metaDescription).toBe("");
  expect(migratedManifest.customTemplates).toEqual([]);
});

test("saves and restores custom section templates in the editable project", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Livelli" }).click();
  const layers = page.getByRole("complementary", { name: "Livelli" });
  await layers.getByRole("button", { name: "Presentazione dell'attività", exact: true }).click();
  await layers.getByRole("button", { name: "Servizi o prodotti", exact: true })
    .click({ modifiers: ["ControlOrMeta"] });

  await page.getByRole("button", { name: "Struttura", exact: true }).click();
  await page.getByLabel("Nome del template personale").fill("Sezioni utili");
  await page.getByRole("button", { name: "Salva sezioni selezionate (2)" }).click();
  await expect(page.getByText('Template "Sezioni utili" salvato nel progetto corrente.')).toBeVisible();
  await page.getByRole("button", { name: "Pagina vuota" }).click();
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const projectPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();
  const project = await projectPromise;
  const projectPath = await project.path();
  if (!projectPath) throw new Error("Il file .hstudio non è disponibile per il test.");
  await page.getByLabel("Seleziona un progetto .hstudio").setInputFiles({
    name: project.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(projectPath),
  });
  await expect(page.getByRole("status").filter({ hasText: 'Progetto "index.hstudio" aperto.' }))
    .toBeVisible();
  await page.getByRole("button", { name: "Struttura", exact: true }).click();
  await expect(page.getByText("Template personali (1/50)")).toBeVisible();
  await page.locator("article").filter({ hasText: "Sezioni utili" })
    .getByRole("button", { name: "Aggiungi alla pagina" }).click();
  await expect(page.locator("[data-section-id]")).toHaveCount(2);
});

test("audits SEO issues without blocking static site export", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const exportPanel = page.getByRole("region", { name: "Salva ed esporta" });
  await expect(exportPanel.getByRole("heading", { name: "Verifica SEO e accessibilità" })).toBeVisible();
  await expect(exportPanel.getByRole("button", {
    name: /Definisci un titolo di pagina descrittivo/,
  })).toBeVisible();
  await expect(exportPanel.getByRole("button", {
    name: /Aggiungi una descrizione breve e specifica della pagina/,
  })).toBeVisible();
  await expect(exportPanel.getByRole("button", { name: "Scarica sito statico ZIP" })).toBeEnabled();

  await exportPanel.getByRole("button", {
    name: /Aggiungi una descrizione breve e specifica della pagina/,
  }).click();
  const description = page.getByLabel("Descrizione SEO");
  await expect(description).toBeFocused();
  await description.fill("Una descrizione chiara della pagina.");
  await expect(exportPanel.getByRole("button", {
    name: /Aggiungi una descrizione breve e specifica della pagina/,
  })).toHaveCount(0);
  await expect(exportPanel.getByRole("button", { name: "Scarica sito statico ZIP" })).toBeEnabled();
});

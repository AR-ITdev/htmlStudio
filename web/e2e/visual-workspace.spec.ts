import { expect, test } from "@playwright/test";

test("commits inline text edits to the project source", async ({ page }) => {
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Titolo aggiornato inline");
  await expect(title).toHaveText("Titolo aggiornato inline");
  await page.getByRole("button", { name: "Apri modalità codice" }).click();

  await expect(page.getByLabel("HTML · index.html")).toHaveValue(/Titolo aggiornato inline/);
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

test("downloads the generated project source", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Esporta progetto" }).click();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("list").getByRole("button", { name: "Scarica" }).first().click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe("index.html");
});

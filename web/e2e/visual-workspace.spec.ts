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
  await page.getByRole("button", { name: "Ripristina" }).click();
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

import { expect, test, type Page } from "@playwright/test";
import { createHstudioArchive } from "../src/lib/hstudio-project";
import type { VisualEditorState } from "../src/lib/studio-data";

type DesktopMockOptions = {
  openPath: string | null;
  statSize: number;
  readBytes?: number[];
  savePath?: string | null;
  savePaths?: Array<string | null>;
  statError?: string;
  readError?: string;
  writeError?: string;
};

async function installDesktopMock(page: Page, options: DesktopMockOptions) {
  await page.addInitScript(({ openPath, statSize, readBytes, savePath, savePaths, statError, readError, writeError }) => {
    const commands: string[] = [];
    const dialogs: Array<{ command: string; options: unknown }> = [];
    const writes: Array<{ path: string; byteLength: number; signature: number[] }> = [];
    let saveIndex = 0;
    Object.defineProperty(globalThis, "isTauri", { configurable: true, value: true });
    Object.defineProperty(globalThis, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {
        invoke: async (
          command: string,
          payload?: unknown,
          invokeOptions?: { headers?: { path?: string } },
        ) => {
          commands.push(command);
          if (command === "plugin:dialog|open" || command === "plugin:dialog|save") {
            const optionsValue = typeof payload === "object" && payload !== null && "options" in payload
              ? payload.options
              : undefined;
            dialogs.push({ command, options: optionsValue });
            if (command === "plugin:dialog|open") return openPath;
            const selectedPath = savePaths?.[saveIndex] ?? savePath ?? null;
            saveIndex += 1;
            return selectedPath;
          }
          if (command === "plugin:fs|stat") {
            if (statError) throw new Error(statError);
            return {
              isFile: true,
              isDirectory: false,
              isSymlink: false,
              size: statSize,
              mtime: null,
              atime: null,
              birthtime: null,
              readonly: false,
            };
          }
          if (command === "plugin:fs|read_file") {
            if (readError) throw new Error(readError);
            return readBytes ?? [];
          }
          if (command === "plugin:fs|write_file") {
            if (writeError) throw new Error(writeError);
            const bytes = payload instanceof Uint8Array ? Array.from(payload) : [];
            const encodedPath = invokeOptions?.headers?.path;
            if (!encodedPath) throw new Error("Missing native write path");
            writes.push({
              path: decodeURIComponent(encodedPath),
              byteLength: bytes.length,
              signature: bytes.slice(0, 4),
            });
            return null;
          }
          throw new Error(`Unexpected Tauri command: ${command}`);
        },
      },
    });
    Object.defineProperty(window, "__tauriTestCommands", {
      configurable: true,
      value: commands,
    });
    Object.defineProperty(window, "__tauriTestDialogs", {
      configurable: true,
      value: dialogs,
    });
    Object.defineProperty(window, "__tauriTestWrites", {
      configurable: true,
      value: writes,
    });
  }, options);
}

async function getTauriCommands(page: Page) {
  return page.evaluate(() => {
    const commands = Reflect.get(window, "__tauriTestCommands") as string[] | undefined;
    return commands ?? [];
  });
}

async function getTauriDialogs(page: Page) {
  return page.evaluate(() => {
    const dialogs = Reflect.get(window, "__tauriTestDialogs") as Array<{
      command: string;
      options: unknown;
    }> | undefined;
    return dialogs ?? [];
  });
}

async function getTauriWrites(page: Page) {
  return page.evaluate(() => {
    const writes = Reflect.get(window, "__tauriTestWrites") as Array<{
      path: string;
      byteLength: number;
      signature: number[];
    }> | undefined;
    return writes ?? [];
  });
}

function getFileStatus(page: Page, message: string) {
  return page.getByRole("status").filter({ hasText: message });
}

async function createDesktopProjectBytes() {
  const visual: VisualEditorState = {
    activity: "",
    startMode: "suggested",
    sections: ["hero"],
    hiddenLayerIds: [],
    lockedLayerIds: [],
    sectionAlignments: {},
    sectionBackgrounds: {},
    sectionButtonLinks: {},
    sectionSpacings: {},
    sectionFieldOrders: {},
    layerTextStyles: {},
    sectionImages: {},
    content: {
      brand: "Progetto desktop",
      sections: {
        hero: {
          title: "Titolo caricato dal desktop",
          body: "Contenuto del progetto di test.",
          button: "Contattaci",
        },
      },
    },
    theme: "navy",
    layout: "spacious",
  };
  const archive = await createHstudioArchive({
    mode: "visual",
    visual,
    code: {
      html: "<!doctype html><html><body>Desktop test</body></html>",
      htmlName: "index.html",
      css: [],
      js: [],
    },
    images: [],
  });
  return Array.from(archive);
}

test("canceled native dialogs preserve unsaved project changes", async ({ page }) => {
  await installDesktopMock(page, { openPath: null, statSize: 0 });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica non salvata");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  await page.getByRole("button", { name: "Apri progetto .hstudio" }).click();
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();

  await expect(title).toHaveText("Modifica non salvata");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|open",
    "plugin:dialog|save",
  ]);
});

test("blocks beforeunload while an inline edit is uncommitted", async ({ page }) => {
  await installDesktopMock(page, { openPath: null, statSize: 0 });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da conservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();

  const isUnloadPrevented = await page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

  expect(isUnloadPrevented).toBe(true);
  await expect(title).toHaveText("Modifica da conservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
});

test("canceling an inline edit with Escape clears its pending warning", async ({ page }) => {
  await installDesktopMock(page, { openPath: null, statSize: 0 });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  const initialTitle = await title.innerText();
  await title.click();
  await page.keyboard.insertText("Modifica da annullare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(title).toHaveText(initialTitle);
  await expect(page.getByText("Modifiche non salvate")).not.toBeVisible();
});

test("checks the native project size before reading its bytes", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: "C:\\sandbox\\oversized.hstudio",
    statSize: 104_857_601,
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Apri progetto .hstudio" }).click();

  await expect(page.getByText("Il file .hstudio supera il limite di 100 MB compressi.")).toBeVisible();
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|open",
    "plugin:fs|stat",
  ]);
});

test("rejects an invalid native project extension before checking the file", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: "C:\\sandbox\\not-a-project.html",
    statSize: 64,
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Apri progetto .hstudio" }).click();

  await expect(page.locator('p[role="alert"]'))
    .toContainText("Seleziona un file progetto con estensione .hstudio.");
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual(["plugin:dialog|open"]);
});

test("surfaces native stat errors without replacing unsaved changes", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: "C:\\sandbox\\unreadable.hstudio",
    statSize: 64,
    statError: "Accesso al file negato.",
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Apri progetto .hstudio" }).click();

  await expect(page.locator('p[role="alert"]')).toContainText("Accesso al file negato.");
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|open",
    "plugin:fs|stat",
  ]);
});

test("surfaces native read errors without replacing unsaved changes", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: "C:\\sandbox\\unreadable.hstudio",
    statSize: 64,
    readError: "Lettura del file non riuscita.",
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Apri progetto .hstudio" }).click();

  await expect(page.locator('p[role="alert"]')).toContainText("Lettura del file non riuscita.");
  await expect(title).toHaveText("Modifica da preservare");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|open",
    "plugin:fs|stat",
    "plugin:fs|read_file",
  ]);
  expect(await getTauriDialogs(page)).toEqual([{
    command: "plugin:dialog|open",
    options: {
      multiple: false,
      filters: [{ name: "Progetto Landing Builder", extensions: ["hstudio"] }],
    },
  }]);
});

test("opens a valid project through native filesystem IPC", async ({ page }) => {
  const bytes = await createDesktopProjectBytes();
  await installDesktopMock(page, {
    openPath: "C:\\sandbox\\opened.hstudio",
    statSize: bytes.length,
    readBytes: bytes,
  });
  await page.goto("/studio");

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Apri progetto .hstudio" }).click();

  await expect(page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" }))
    .toHaveText("Titolo caricato dal desktop");
  await expect(getFileStatus(page, 'Progetto "opened.hstudio" aperto.'))
    .toContainText('Progetto "opened.hstudio" aperto.');
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|open",
    "plugin:fs|stat",
    "plugin:fs|read_file",
  ]);
});

test("saves a .hstudio archive through native filesystem IPC", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePath: "C:\\sandbox\\saved.hstudio",
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Progetto da salvare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();

  await expect(getFileStatus(page, "Progetto modificabile saved.hstudio salvato sul tuo computer."))
    .toContainText("Progetto modificabile saved.hstudio salvato sul tuo computer.");
  await expect(page.getByText("Modifiche non salvate")).not.toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|save",
    "plugin:fs|write_file",
  ]);
  expect(await getTauriDialogs(page)).toEqual([{
    command: "plugin:dialog|save",
    options: {
      defaultPath: "index.hstudio",
      filters: [{ name: "HSTUDIO file", extensions: ["hstudio"] }],
    },
  }]);
  expect(await getTauriWrites(page)).toEqual([{
    path: "C:\\sandbox\\saved.hstudio",
    byteLength: expect.any(Number),
    signature: [80, 75, 3, 4],
  }]);
  expect((await getTauriWrites(page))[0].byteLength).toBeGreaterThan(0);
});

test("saves the static site ZIP natively without marking the editable project saved", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePath: "C:\\sandbox\\custom-site.zip",
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica ancora da salvare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Scarica sito statico ZIP" }).click();

  await expect(getFileStatus(page, "Sito statico custom-site.zip salvato sul tuo computer."))
    .toContainText("Sito statico custom-site.zip salvato sul tuo computer.");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|save",
    "plugin:fs|write_file",
  ]);
  expect(await getTauriDialogs(page)).toEqual([{
    command: "plugin:dialog|save",
    options: {
      defaultPath: "index.zip",
      filters: [{ name: "ZIP file", extensions: ["zip"] }],
    },
  }]);
  const [write] = await getTauriWrites(page);
  expect(write.path).toBe("C:\\sandbox\\custom-site.zip");
  expect(write.byteLength).toBeGreaterThan(0);
  expect(write.signature).toEqual([80, 75, 3, 4]);
});

test("canceling the native static ZIP save preserves the unsaved project", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePath: null,
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica ancora da salvare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Scarica sito statico ZIP" }).click();

  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  await expect(getFileStatus(page, "Sito statico")).toHaveCount(0);
  expect(await getTauriCommands(page)).toEqual(["plugin:dialog|save"]);
  expect(await getTauriWrites(page)).toEqual([]);
});

test("saves an individual site file natively without marking the editable project saved", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePath: "C:\\sandbox\\homepage.html",
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica ancora da salvare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("list").getByRole("button", { name: "Scarica" }).first().click();

  await expect(getFileStatus(page, "Salvato homepage.html sul tuo computer."))
    .toContainText("Salvato homepage.html sul tuo computer.");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|save",
    "plugin:fs|write_file",
  ]);
  expect(await getTauriDialogs(page)).toEqual([{
    command: "plugin:dialog|save",
    options: {
      defaultPath: "index.html",
      filters: [{ name: "HTML file", extensions: ["html"] }],
    },
  }]);
  const [write] = await getTauriWrites(page);
  expect(write.path).toBe("C:\\sandbox\\homepage.html");
  expect(write.byteLength).toBeGreaterThan(0);
});

test("clears an old single-file save message when the next save is canceled", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePaths: ["C:\\sandbox\\index.html", null],
  });
  await page.goto("/studio");

  await page.getByRole("button", { name: "Esporta progetto" }).click();
  const downloadButton = page.getByRole("list").getByRole("button", { name: "Scarica" }).first();
  await downloadButton.click();
  await expect(getFileStatus(page, "Salvato index.html sul tuo computer."))
    .toContainText("Salvato index.html sul tuo computer.");

  await downloadButton.click();

  await expect(getFileStatus(page, "Salvato")).toHaveCount(0);
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|save",
    "plugin:fs|write_file",
    "plugin:dialog|save",
  ]);
  expect(await getTauriWrites(page)).toHaveLength(1);
});

test("canceling the native single-file save preserves the unsaved project", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePath: null,
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica ancora da salvare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("list").getByRole("button", { name: "Scarica" }).first().click();

  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  await expect(getFileStatus(page, "Salvato")).toHaveCount(0);
  expect(await getTauriCommands(page)).toEqual(["plugin:dialog|save"]);
  expect(await getTauriWrites(page)).toEqual([]);
});

test("surfaces native write errors without marking the project saved", async ({ page }) => {
  await installDesktopMock(page, {
    openPath: null,
    statSize: 0,
    savePath: "C:\\sandbox\\saved.hstudio",
    writeError: "Spazio su disco insufficiente.",
  });
  await page.goto("/studio");

  const title = page.getByRole("textbox", { name: "Titolo · Apertura · titolo e pulsante" });
  await title.click();
  await page.keyboard.insertText("Modifica da preservare");
  await page.getByRole("button", { name: "Esporta progetto" }).click();
  await page.getByRole("button", { name: "Salva progetto modificabile (.hstudio)" }).click();

  await expect(page.locator('p[role="alert"]')).toContainText("Spazio su disco insufficiente.");
  await expect(page.getByText("Modifiche non salvate")).toBeVisible();
  expect(await getTauriCommands(page)).toEqual([
    "plugin:dialog|save",
    "plugin:fs|write_file",
  ]);
  expect(await getTauriWrites(page)).toEqual([]);
});

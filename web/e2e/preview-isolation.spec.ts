import { expect, test } from "@playwright/test";
import { resolve } from "node:path";

const fixture = (name: string) => resolve("e2e", "fixtures", name);

test("isolates imported project preview without dropping CSS", async ({ page }) => {
  const interceptedRequests: string[] = [];
  await page.route("**/*preview-probe=*", async (route) => {
    interceptedRequests.push(route.request().url());
    await route.abort();
  });

  await page.goto("/studio");
  const [fileChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Importa progetto" }).click(),
  ]);
  await fileChooser.setFiles([
    fixture("preview-isolation.html"),
    fixture("preview-isolation.css"),
    fixture("preview-isolation.js"),
  ]);

  await expect(page.getByText(/Progetto "preview-isolation\.html" importato/)).toBeVisible();
  await expect(page.getByText("Gli script del progetto non vengono eseguiti nell'anteprima")).toBeVisible();

  const iframe = page.locator("iframe.preview-frame");
  await expect(iframe).toHaveAttribute("sandbox", "");
  const srcdoc = await iframe.getAttribute("srcdoc");
  expect(srcdoc).not.toBeNull();
  expect(srcdoc).toContain("script-src 'none'");
  expect(srcdoc).toContain("img-src 'none'");
  expect(srcdoc).not.toMatch(/<script\b/i);
  expect(srcdoc).not.toMatch(/http-equiv\s*=\s*["']?refresh/i);
  expect(srcdoc).not.toMatch(/rel\s*=\s*["']?preconnect/i);
  expect(srcdoc).not.toMatch(/<(?:a|area)\b[^>]*\b(?:href|xlink:href|ping)\s*=/i);

  const preview = page.frameLocator("iframe.preview-frame");
  await expect(preview.getByRole("heading", { name: "Preview isolation" })).toBeVisible();
  await expect(preview.locator("body")).toHaveCSS("color", "rgb(1, 2, 3)");
  await preview.getByText("Probe link").click();

  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/studio$/);
  expect(interceptedRequests).toEqual([]);
});

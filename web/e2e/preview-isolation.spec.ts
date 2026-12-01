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
  await page.getByLabel("Seleziona file HTML, CSS e JavaScript del progetto").setInputFiles([
    fixture("preview-isolation.html"),
    fixture("preview-isolation.css"),
    fixture("preview-isolation.js"),
  ]);

  await expect(page.getByText(/Progetto "preview-isolation\.html" importato/)).toBeVisible();
  await expect(page.getByText(/gli script non vengono eseguiti nell'anteprima/i)).toBeVisible();

  const iframe = page.locator('iframe[title="Anteprima isolata della landing page"]');
  await expect(iframe).toHaveAttribute("sandbox", "allow-same-origin");
  await expect(iframe).not.toHaveAttribute("sandbox", /allow-scripts/);
  const srcdoc = await iframe.getAttribute("srcdoc");
  expect(srcdoc).not.toBeNull();
  expect(srcdoc).toContain("script-src 'none'");
  expect(srcdoc).toContain("img-src blob:");
  expect(srcdoc).not.toMatch(/<script\b/i);
  expect(srcdoc).not.toMatch(/http-equiv\s*=\s*["']?refresh/i);
  expect(srcdoc).not.toMatch(/rel\s*=\s*["']?preconnect/i);
  expect(srcdoc).not.toMatch(/<(?:a|area)\b[^>]*\b(?:href|xlink:href|ping)\s*=/i);

  await page.getByRole("button", { name: "Chiudi pannello" }).click();
  const preview = page.frameLocator('iframe[title="Anteprima isolata della landing page"]');
  await expect(preview.getByRole("heading", { name: "Preview isolation" })).toBeVisible();
  await expect(preview.locator("body")).toHaveCSS("color", "rgb(1, 2, 3)");
  await preview.getByText("Probe link").click();

  await expect(page).toHaveURL(/\/studio$/);
  expect(interceptedRequests).toEqual([]);
});

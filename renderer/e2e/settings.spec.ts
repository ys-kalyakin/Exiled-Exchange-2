import { expect, test } from "@playwright/test";
import { mockHost } from "./fixtures/host";

test("settings saves a changed setting back to the host", async ({ page }) => {
  const host = await mockHost(page);
  await page.goto("/");
  await host.waitForReady();

  await page.locator("button:has(.fa-cog)").first().click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "General", exact: true }).click();
  await page
    .getByRole("button", { name: /Fully hide overlay when it loses focus/ })
    .click();

  const beforeSave = host.clientEvents.length;
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const hostConfig = await host.waitForClientEvent(
    "CLIENT->MAIN::update-host-config",
    { after: beforeSave },
  );
  expect(hostConfig.hideOverlayOnBlur).toBe(true);
  expect(hostConfig.language).toBe("en");
});

import { expect, test } from "@playwright/test";
import { mockHost } from "./fixtures/host";

test("smoke: app loads, connects to the host, and shows the menu", async ({
  page,
}) => {
  const host = await mockHost(page);

  await page.goto("/");
  await host.waitForReady();

  await expect(page.getByPlaceholder(/price check/i).first()).toBeVisible();
  await host.waitForClientEvent("CLIENT->MAIN::update-host-config");
});

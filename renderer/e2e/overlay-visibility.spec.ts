import { expect, test } from "@playwright/test";
import { mockHost } from "./fixtures/host";

// Host.isElectron is derived from the user agent; this flips the overlay path.
test.use({ userAgent: "Mozilla/5.0 (X11; Linux x86_64) Electron/44.0.0" });

test("overlay visibility follows host focus events", async ({ page }) => {
  const host = await mockHost(page);
  await page.goto("/");
  await host.waitForClientEvent("CLIENT->MAIN::update-host-config");

  const menu = page.getByPlaceholder(/price check/i).first();
  await expect(menu).toBeHidden();

  host.emit("MAIN->OVERLAY::focus-change", {
    game: false,
    overlay: true,
    usingHotkey: false,
  });
  await expect(menu).toBeVisible();

  host.emit("MAIN->OVERLAY::focus-change", {
    game: true,
    overlay: false,
    usingHotkey: false,
  });
  await expect(menu).toBeHidden();
});

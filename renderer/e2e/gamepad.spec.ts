import { expect, test } from "@playwright/test";
import { mockHost } from "./fixtures/host";

test.use({ userAgent: "Mozilla/5.0 (X11; Linux x86_64) Electron/44.0.0" });

test("gamepad focus moves and B closes the topmost window", async ({
  page,
}) => {
  const host = await mockHost(page);
  await page.goto("/");
  await host.waitForClientEvent("CLIENT->MAIN::update-host-config");

  host.emit("MAIN->OVERLAY::focus-change", {
    game: false,
    overlay: true,
    usingHotkey: false,
  });

  await page.locator("button:has(.fa-cog)").first().click();
  const saveButton = page.getByRole("button", { name: "Save", exact: true });
  await expect(saveButton).toBeVisible();

  const focus = () => page.locator(".focused-gamepad");
  host.emit("MAIN->CLIENT::gamepad-input", {
    button: "DPAD_DOWN",
    phase: "down",
  });
  await expect(focus()).toHaveCount(1);
  const first = await focus().evaluate((element) => element.outerHTML);

  host.emit("MAIN->CLIENT::gamepad-input", {
    button: "DPAD_DOWN",
    phase: "down",
  });
  await expect
    .poll(() => focus().evaluate((element) => element.outerHTML))
    .not.toBe(first);

  host.emit("MAIN->CLIENT::gamepad-input", { button: "B", phase: "down" });
  await expect(saveButton).toBeHidden();
});

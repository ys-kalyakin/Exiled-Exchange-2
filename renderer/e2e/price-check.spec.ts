import { expect, test } from "@playwright/test";
import { mockHost } from "./fixtures/host";
import { RARE_ITEM_TEXT } from "./fixtures/items";
import { tradeProxy } from "./fixtures/trade";

test("price check parses a rare item and renders filters", async ({ page }) => {
  const host = await mockHost(page, { proxy: tradeProxy });
  await page.goto("/");
  await host.waitForReady();

  // Playwright's fill emits intermediate input events; a paste is one event.
  await page
    .getByPlaceholder(/price check/i)
    .first()
    .evaluate((element, text) => {
      (element as HTMLTextAreaElement).value = text;
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }, RARE_ITEM_TEXT);

  const priceWindow = page.locator("#price-window");
  await expect(priceWindow).toBeVisible();
  await expect(priceWindow).toContainText("Category: Bow");
  await expect(priceWindow).toContainText("Item Level: 80");
  await expect(priceWindow).toContainText("Total DPS: 173");
  await expect(priceWindow).toContainText("Elemental DPS: 103");
  await expect(priceWindow).toContainText("Fate of the Vaal");
  await expect(priceWindow).toContainText("Collapse Hidden");

  await priceWindow
    .getByRole("button", { name: "Search", exact: true })
    .click();
  await expect(priceWindow).toContainText(/2\s*regal/i);
});

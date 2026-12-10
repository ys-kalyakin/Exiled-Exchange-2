import { expect, test } from "@playwright/test";
import { mockHost } from "./fixtures/host";

test("notepad and timer are created from the menu and saved", async ({
  page,
}) => {
  const host = await mockHost(page);
  await page.goto("/");
  await host.waitForReady();

  const addWidget = async (name: string) => {
    await page.locator("button:has(.fa-ellipsis-h)").first().click();
    const button = page.getByRole("button", { name, exact: true });
    await expect(button).toBeVisible();
    // tippy's content wrapper intercepts the pointer in headless Chromium
    await button.evaluate((element) => (element as HTMLElement).click());
  };

  await addWidget("Notepad");

  const notepadBody = page.getByPlaceholder(/Type your notes here/);
  await expect(notepadBody).toBeVisible();
  await notepadBody.fill("e2e note");

  await addWidget("Stopwatch");
  await expect(page.getByText("00:00:00", { exact: true })).toBeVisible();
  await expect(page.getByText("paused", { exact: true })).toBeVisible();

  const beforeSave = host.clientEvents.length;
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const saved = await host.waitForClientEvent("CLIENT->MAIN::save-config", {
    after: beforeSave,
  });

  const contents = JSON.parse(saved.contents);
  expect(
    contents.widgets.find(
      (widget: { wmType: string }) => widget.wmType === "notepad",
    )?.notepadBody,
  ).toBe("e2e note");
  expect(
    contents.widgets.some(
      (widget: { wmType: string }) => widget.wmType === "timer",
    ),
  ).toBe(true);
});

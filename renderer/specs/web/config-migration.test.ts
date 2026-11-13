import { describe, expect, it, vi } from "vitest";

// The global setup mocks @/web/Config; the migration tests need the real module.
vi.mock("@/web/Config", async (importOriginal) => {
  return await importOriginal<typeof import("@/web/Config")>();
});
// The real registry pulls in .vue components, which the test runner cannot compile.
vi.mock("@/web/overlay/widget-registry.js", () => ({
  registry: { widgets: [] as Array<{ widget: { type: string } }> },
}));

import { defaultConfig, upgradeConfig, upgradeConfigSafe } from "@/web/Config";
import type { Config } from "@/web/Config";

function configWithRemovedWidgets(): Config {
  const config = defaultConfig();
  config.configVersion = 38;
  // upgradeConfig post-processing expects the price-check widget to exist
  config.widgets.push({
    wmId: 899,
    wmType: "price-check",
    wmTitle: "",
    wmWants: "hide",
    wmZorder: null,
    wmFlags: [],
    savedAugments: {},
  } as Config["widgets"][number]);
  config.widgets.push({
    wmId: 900,
    wmType: "delve-grid",
    wmTitle: "Delve",
    wmWants: "hide",
    wmZorder: null,
    wmFlags: [],
    toggleKey: null,
    gamepadHotkey: null,
  } as Config["widgets"][number]);
  config.widgets.push({
    wmId: 901,
    wmType: "image-strip",
    wmTitle: "Cheat sheets",
    wmWants: "hide",
    wmZorder: null,
    wmFlags: [],
    anchor: { pos: "tc", x: 50, y: 10 },
    images: [{ id: 1, url: "syndicate.jpg" }],
  } as Config["widgets"][number]);
  return config;
}

describe("Config migration v39 (removed PoE1-only widgets)", () => {
  it("filters delve-grid and image-strip widgets from old configs", () => {
    const config = upgradeConfig(configWithRemovedWidgets());

    expect(config.configVersion).toBe(40);
    expect(
      config.widgets.some(
        (w) => w.wmType === "delve-grid" || w.wmType === "image-strip",
      ),
    ).toBe(false);
    expect(config.widgets.some((w) => w.wmType === "price-check")).toBe(true);
  });

  it("fresh default config is at the migrated version without removed widgets", () => {
    const config = defaultConfig();

    expect(config.configVersion).toBe(40);
    expect(
      config.widgets.some(
        (w) => w.wmType === "delve-grid" || w.wmType === "image-strip",
      ),
    ).toBe(false);
  });
});

describe("Config migration robustness (missing widgets / malformed config)", () => {
  function configWithWidgetsOnly(wmTypes: string[]): Config {
    const config = defaultConfig();
    config.configVersion = 2;
    config.widgets = wmTypes.map((wmType, i) => ({
      wmId: i + 1,
      wmType,
      wmTitle: "",
      wmWants: "hide",
      wmZorder: null,
      wmFlags: [],
    })) as Config["widgets"];
    return config;
  }

  it("skips widget-targeted rungs when the target widget is absent", () => {
    // a config that only carries the menu widget: every price-check,
    // item-check, item-search and library rung must be skipped silently
    const config = configWithWidgetsOnly(["menu"]);

    let migrated: Config | undefined;
    expect(() => {
      migrated = upgradeConfig(config);
    }).not.toThrow();
    expect(migrated!.configVersion).toBe(40);
    expect(migrated!.widgets.some((w) => w.wmType === "menu")).toBe(true);
  });

  it("falls back to defaults when migration throws on a malformed config", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const malformed = {
        configVersion: 2,
        widgets: null,
      } as unknown as Config;

      const result = upgradeConfigSafe(malformed);

      expect(result).toEqual(defaultConfig());
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});

describe("Config migration v40 (gamepad device profile)", () => {
  it("fills the device profile default into a config saved without it", () => {
    // a config saved by the previous release: gamepad section present, no
    // deviceProfile field yet
    const config = defaultConfig();
    config.configVersion = 39;
    delete (config.gamepad as Partial<typeof config.gamepad>).deviceProfile;
    config.gamepad.repeatDelayMs = 250;

    const migrated = upgradeConfig(config);

    expect(migrated.configVersion).toBe(40);
    expect(migrated.gamepad.deviceProfile).toBe("eightBitDoPro2");
    // the rest of the gamepad section is kept as saved
    expect(migrated.gamepad.repeatDelayMs).toBe(250);
  });

  it("keeps a user-selected profile and the fresh default carries it", () => {
    const config = defaultConfig();
    config.configVersion = 39;
    config.gamepad.deviceProfile = "logitechF310";

    const migrated = upgradeConfig(config);

    expect(migrated.configVersion).toBe(40);
    expect(migrated.gamepad.deviceProfile).toBe("logitechF310");

    expect(defaultConfig().gamepad.deviceProfile).toBe("eightBitDoPro2");
  });
});

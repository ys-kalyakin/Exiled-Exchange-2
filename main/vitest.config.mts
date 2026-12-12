import { configDefaults, defineConfig } from "vitest/config";

// the only tests are colocated `import.meta.vitest` blocks inside src (the
// renderer follows the same pattern); build/apprun-patch.test.mjs is an
// electron-builder hook, not a test suite
export default defineConfig({
  test: {
    includeSource: ["src/**/*.ts"],
    exclude: [...configDefaults.exclude, "build/**"],
  },
});

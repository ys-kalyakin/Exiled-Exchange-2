import { defineConfig } from "vitest/config";

// the only tests are colocated `import.meta.vitest` blocks inside src (the
// renderer follows the same pattern); no separate spec files exist yet
export default defineConfig({
  test: {
    includeSource: ["src/**/*.ts"],
  },
});

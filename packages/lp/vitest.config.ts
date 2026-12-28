import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // build.test.ts は Astro のビルドを実行するため、既定の 5 秒では足りないことがある
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});

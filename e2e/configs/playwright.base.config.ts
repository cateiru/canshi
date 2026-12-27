import type { PlaywrightTestConfig, Project } from "@playwright/test";
import { devices } from "@playwright/test";

// すべてのページはログインが必要なため、先にセッションを保存する
export const setupProject: Project = {
  name: "setup",
  testMatch: /auth\.setup\.ts$/,
};

export const chromiumProject: Project = {
  name: "chromium",
  use: {
    ...devices["Desktop Chrome"],
    storageState: "e2e/.auth/user.json",
  },
  dependencies: ["setup"],
};

// 通常の e2e (playwright.config.ts) と VRT (playwright.vrt.config.ts) で共通の設定
export const baseConfig: PlaywrightTestConfig = {
  testDir: "../app",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // next dev と Chromium を並列起動するとメモリ負荷が大きいため、CI では直列実行にする
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [setupProject, chromiumProject],
  webServer: {
    cwd: "../..",
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
};

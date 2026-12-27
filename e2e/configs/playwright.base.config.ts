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
  // 同じテストデータを消す後片付けがぶつかるため、CI では直列実行にする
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [setupProject, chromiumProject],
  webServer: {
    cwd: "../..",
    // CI では、本番と同じ形（ビルドしたファイルと Worker）で確かめる。CSS の順番や、HTML に入れた画面がどの URL でも
    // 同じことによる違いは、開発サーバーでは出ない。手元で同じ形にするときは、先に下のコマンドで起動しておく
    command: process.env.CI ? "pnpm cf:preview --port 3000" : "pnpm dev",
    url: "http://localhost:3000",
    // ビルドの時間を含む
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
};

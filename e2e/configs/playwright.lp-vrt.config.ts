import { defineConfig, devices } from "@playwright/test";

// LP（packages/lp）のビジュアルリグレッションテスト (reg-suit)。`pnpm vrt:lp` で、LP をビルドしてから
// 実行する。ビルドした静的ファイル（packages/lp/dist）を `astro preview` で配信して撮るため、メインアプリの
// VRT（playwright.vrt.config.ts）の baseConfig（next dev・ログイン）は使わずに単独で設定する。
// 本番の配信（wrangler）と違い、public/_headers の Content-Security-Policy は付かない。撮影のときに
// Playwright が足すスタイル（takeSnapshot の addStyleTag）が CSP で止められないようにするため。
// 撮影結果は regconfig.lp.json で、メインアプリ・管理画面・共通のパッケージの VRT とは別に比較する
const PORT = 4322;

export default defineConfig({
  testDir: "../lp",
  testMatch: /vrt\.spec\.ts$/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      metadata: {
        // e2e/vrt-snapshot.ts の書き出し先。regconfig.lp.json の core.actualDir と揃える
        vrtActualDir: "vrt-screenshots/lp/actual",
        // LP のフッターはバージョンなど撮るたびに変わるものを出さないため、マスクせずに撮る
        vrtMaskFooter: false,
      },
    },
  ],
  webServer: {
    cwd: "../..",
    // astro preview は、ほかの preview が動いているとロックファイルを見て起動せずに終わるため、
    // ロックを見ないで起動する（残ったロックで Playwright が「早く終わった」と失敗しないように）
    command: `pnpm --filter @canshi/lp exec astro preview --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});

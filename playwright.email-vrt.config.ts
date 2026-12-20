import { defineConfig, devices } from "@playwright/test";

// お知らせのメール（packages/email）のビジュアルリグレッションテスト (reg-suit)。`pnpm vrt:email` で実行する。
// テンプレートから作った HTML をそのままページに読み込んで撮るため、サーバーは起動しない。メインアプリの VRT
// （playwright.vrt.config.ts）の baseConfig（next dev・ログイン）は使わずに単独で設定する。
// 撮影結果は regconfig.email.json で、メインアプリなどの VRT とは別に比較する
export default defineConfig({
  testDir: "./e2e-email",
  testMatch: /vrt\.spec\.ts$/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  use: {
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      metadata: {
        // e2e/vrt-snapshot.ts の書き出し先。regconfig.email.json の core.actualDir と揃える
        vrtActualDir: "vrt-screenshots/email/actual",
        // メールには撮るたびに変わるものがなく、アプリのフッターもないため、マスクせずに撮る
        vrtMaskFooter: false,
      },
    },
  ],
});

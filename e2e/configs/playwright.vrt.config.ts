import { defineConfig } from "@playwright/test";
import {
  baseConfig,
  chromiumProject,
  setupProject,
} from "./playwright.base.config";

// ブラウザの日時（e2e/vrt-snapshot.ts が固定する）。e2e/fixtures/vrt-seed.sql の「きょう」「きのう」の記録と揃える
const metadata = { vrtNow: "2026-09-22T12:00:00+09:00" };

const notificationCenterTests = /notification-center\.vrt\.spec\.ts$/;

export default defineConfig({
  ...baseConfig,
  testMatch: /vrt\.spec\.ts$/,
  use: {
    ...baseConfig.use,
    // グラフの描画や紙吹雪など、JavaScript のアニメーションの途中を撮らないよう、端末で動きを減らす設定のときと
    // 同じく止める（CSS のアニメーションは、撮影するときに takeSnapshot が終わりまで進める）
    reducedMotion: "reduce",
    // 記録のフォームの日時の初期値は、端末のタイムゾーンの日時になる
    timezoneId: "Asia/Tokyo",
  },
  projects: [
    setupProject,
    {
      name: "vrt-setup",
      testMatch: /vrt\.setup\.ts$/,
      dependencies: ["setup"],
    },
    {
      ...chromiumProject,
      metadata,
      testIgnore: notificationCenterTests,
      dependencies: ["vrt-setup"],
    },
    {
      ...chromiumProject,
      metadata,
      name: "notification-center",
      testMatch: notificationCenterTests,
      // 通知の生成で他の撮影に未読バッジが写らないよう、最後に実行する
      dependencies: ["chromium"],
    },
  ],
});

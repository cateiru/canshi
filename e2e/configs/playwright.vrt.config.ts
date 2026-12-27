import { defineConfig } from "@playwright/test";
import {
  baseConfig,
  chromiumProject,
  setupProject,
} from "./playwright.base.config";

const notificationCenterTests = /notification-center\.vrt\.spec\.ts$/;

export default defineConfig({
  ...baseConfig,
  testMatch: /vrt\.spec\.ts$/,
  projects: [
    setupProject,
    {
      name: "vrt-setup",
      testMatch: /vrt\.setup\.ts$/,
      dependencies: ["setup"],
    },
    {
      ...chromiumProject,
      testIgnore: notificationCenterTests,
      dependencies: ["vrt-setup"],
    },
    {
      ...chromiumProject,
      name: "notification-center",
      testMatch: notificationCenterTests,
      // 通知の生成で他の撮影に未読バッジが写らないよう、最後に実行する
      dependencies: ["chromium"],
    },
  ],
});

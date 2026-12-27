import path from "node:path";
import type { EmailLinks } from "@canshi/email";
import { expect, type Page } from "@playwright/test";

// お知らせのメール（packages/email）のビジュアルリグレッションテスト (reg-suit)。
//
// `pnpm vrt:email` で実行する（e2e/configs/playwright.email-vrt.config.ts）。送るときと同じ関数でテンプレートから
// HTML を作り、そのままページに読み込んで撮る。
//
// - お知らせが 1 件・複数件のメールと、テストメールを、メールアプリの PC の表示幅とスマートフォンの幅で撮る
// - ロゴの画像はアプリのオリジンから読み込むため、リクエストを横取りして public/icons の画像を返す

export const APP_URL = "https://canshi.example";

export const LINKS: EmailLinks = {
  appUrl: APP_URL,
  unsubscribeUrl: `${APP_URL}/unsubscribe/header.payload.signature`,
};

export const VIEWPORTS = [
  // メールアプリ・ブラウザのメールの本文を表示する幅
  { name: "PC", viewport: { width: 800, height: 600 } },
  { name: "スマートフォン", viewport: { width: 390, height: 844 } },
] as const;

/** メールの HTML を読み込み、ロゴの画像まで表示されるのを待つ */
export async function openEmail(page: Page, html: string) {
  await page.route(`${APP_URL}/icons/**`, (route) =>
    route.fulfill({
      path: path.join(
        process.cwd(),
        "public",
        new URL(route.request().url()).pathname,
      ),
    }),
  );
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  // 読み込めなかった画像があれば、壊れた画像を撮る前に失敗させる
  expect(
    await page.evaluate(() =>
      [...document.images]
        .filter((image) => !image.complete || image.naturalWidth === 0)
        .map((image) => image.src),
    ),
  ).toEqual([]);
}

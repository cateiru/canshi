import path from "node:path";
import {
  type EmailLinks,
  type EmailNotificationItem,
  renderNotificationEmail,
  renderTestEmail,
} from "@canshi/email";
import type { Page } from "@playwright/test";
import { expect, takeSnapshot, test } from "../vrt-snapshot";

// お知らせのメール（packages/email）のビジュアルリグレッションテスト (reg-suit)。
//
// `pnpm vrt:email` で実行する（e2e/configs/playwright.email-vrt.config.ts）。送るときと同じ関数でテンプレートから
// HTML を作り、そのままページに読み込んで撮る。
//
// - お知らせが 1 件・複数件のメールと、テストメールを、メールアプリの PC の表示幅とスマートフォンの幅で撮る
// - ロゴの画像はアプリのオリジンから読み込むため、リクエストを横取りして public/icons の画像を返す

const APP_URL = "https://canshi.example";

const LINKS: EmailLinks = {
  appUrl: APP_URL,
  unsubscribeUrl: `${APP_URL}/unsubscribe/header.payload.signature`,
};

const NOTIFICATIONS: [EmailNotificationItem, ...EmailNotificationItem[]] = [
  {
    title: "たまの3歳の誕生日",
    body: "たまが3歳になりました",
    url: `${APP_URL}/cats/cat-1`,
  },
  {
    title: "ごはんはあげましたか？",
    body: "08:00のごはんの記録がありません。あげていたら記録しておきましょう",
    url: `${APP_URL}/cats/cat-1/feeding-records`,
  },
  {
    title: "メンテナンスのお知らせ",
    body: "12月28日 2:00〜4:00 にメンテナンスを行います。\nこの間は、記録の追加・変更ができません。",
    url: `${APP_URL}/announcements/announcement-1`,
  },
];

const VIEWPORTS = [
  // メールアプリ・ブラウザのメールの本文を表示する幅
  { name: "PC", viewport: { width: 800, height: 600 } },
  { name: "スマートフォン", viewport: { width: 390, height: 844 } },
] as const;

/** メールの HTML を読み込み、ロゴの画像まで表示されるのを待つ */
async function openEmail(page: Page, html: string) {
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

for (const { name, viewport } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport });

    test("お知らせが1件のメール", async ({ page }, testInfo) => {
      await openEmail(
        page,
        renderNotificationEmail({
          notifications: [NOTIFICATIONS[0]],
          ...LINKS,
        }),
      );
      await takeSnapshot(page, testInfo);
    });

    test("お知らせが複数件のメール", async ({ page }, testInfo) => {
      await openEmail(
        page,
        renderNotificationEmail({ notifications: NOTIFICATIONS, ...LINKS }),
      );
      await takeSnapshot(page, testInfo);
    });

    test("テストメール", async ({ page }, testInfo) => {
      await openEmail(page, renderTestEmail(LINKS));
      await takeSnapshot(page, testInfo);
    });
  });
}

import type { Page } from "@playwright/test";
import { expect, takeSnapshot, test } from "../vrt-snapshot";

// LP（packages/lp）のビジュアルリグレッションテスト (reg-suit)。
//
// `pnpm vrt:lp` で LP をビルドし、`astro preview` で配信して撮る（e2e/configs/playwright.lp-vrt.config.ts）。
//
// - トップページと 404 のページを、PC とスマートフォンの幅で撮る
// - よくある質問は、答えを開いた見た目も撮る
// - 画面の例は遅延読み込み（loading="lazy"）で、ページ全体を撮っても読み込まれないため、撮る前に
//   すべての画像を読み込ませる

const VIEWPORTS = [
  { name: "PC", viewport: { width: 1280, height: 800 } },
  { name: "スマートフォン", viewport: { width: 390, height: 844 } },
] as const;

/** 遅延読み込みの画像も含めて、ページのすべての画像を読み込み、描画できる状態になるまで待つ */
async function loadAllImages(page: Page) {
  await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) {
      image.loading = "eager";
    }
    await Promise.all(images.map((image) => image.decode()));
    await document.fonts.ready;
  });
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

    test("トップページ", async ({ page }, testInfo) => {
      await page.goto("/");
      await loadAllImages(page);
      await takeSnapshot(page, testInfo);
    });

    test("トップページ（よくある質問の答えを開いた状態）", async ({
      page,
    }, testInfo) => {
      await page.goto("/");
      const questions = page.locator("#faq summary");
      for (const question of await questions.all()) {
        await question.click();
      }
      await expect(page.locator("#faq details:not([open])")).toHaveCount(0);
      await loadAllImages(page);
      await takeSnapshot(page, testInfo);
    });

    test("404 のページ", async ({ page }, testInfo) => {
      const response = await page.goto("/not-found-page-for-vrt");
      expect(response?.status()).toBe(404);
      await loadAllImages(page);
      await takeSnapshot(page, testInfo);
    });
  });
}

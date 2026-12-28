import { expect, type Page } from "@playwright/test";

// LP（packages/lp）のビジュアルリグレッションテスト (reg-suit)。
//
// `pnpm vrt:lp` で LP をビルドし、`astro preview` で配信して撮る（e2e/configs/playwright.lp-vrt.config.ts）。
//
// - トップページと 404 のページを、PC とスマートフォンの幅で撮る
// - よくある質問は、答えを開いた見た目も撮る
// - 画面の例は遅延読み込み（loading="lazy"）で、ページ全体を撮っても読み込まれないため、撮る前に
//   すべての画像を読み込ませる

export const VIEWPORTS = [
  { name: "PC", viewport: { width: 1280, height: 800 } },
  { name: "スマートフォン", viewport: { width: 390, height: 844 } },
] as const;

/** 遅延読み込みの画像も含めて、ページのすべての画像を読み込み、描画できる状態になるまで待つ */
export async function loadAllImages(page: Page) {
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

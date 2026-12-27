import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { loadAllImages, VIEWPORTS } from "./pages";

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
  });
}

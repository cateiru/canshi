import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { loadAllImages, VIEWPORTS } from "./pages";

for (const { name, viewport } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport });

    test("404 のページ", async ({ page }, testInfo) => {
      const response = await page.goto("/not-found-page-for-vrt");
      expect(response?.status()).toBe(404);
      await loadAllImages(page);
      await takeSnapshot(page, testInfo);
    });
  });
}

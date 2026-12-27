import { createPng } from "../../src/features/media/testing/createPng";
import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { fillAndKeep, pressUntilVisible } from "./helpers";
import { VRT_OWNER_AUTH } from "./vrt-users";

test.describe("メモのメディアギャラリー", () => {
  test.use({
    storageState: VRT_OWNER_AUTH,
    // フッターのマスクとビューアーが重ならない高さで撮影する。
    viewport: { width: 1280, height: 900 },
  });

  test.beforeEach(async ({ page }) => {
    const image = Buffer.from(
      createPng(640, 360, (x) =>
        x < 320 ? [221, 160, 92, 255] : [73, 122, 151, 255],
      ),
    );
    await page.route(
      /\/media\/vrt-gallery-(photo(?:\/thumbnail)?|video\/thumbnail)$/,
      (route) => route.fulfill({ contentType: "image/png", body: image }),
    );
    await page.route("**/media/vrt-gallery-video", (route) =>
      route.fulfill({
        contentType: "video/webm",
        path: "e2e/fixtures/sample.webm",
      }),
    );
    await page.goto("/cats/vrt-cat-media/memo-records");
  });

  test("写真を拡大したときの見た目", async ({ page }, testInfo) => {
    const dialog = page.getByRole("dialog", { name: "メモの画像 1 / 2" });
    await pressUntilVisible(
      page.getByRole("button", { name: "メモの画像 1 を表示" }),
      dialog,
    );
    const image = dialog.getByRole("img", { name: "メモの画像 1" });
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(640);
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("動画を拡大したときの見た目", async ({ page }, testInfo) => {
    const dialog = page.getByRole("dialog", { name: "メモの画像 2 / 2" });
    await pressUntilVisible(
      page.getByRole("button", { name: "メモの画像 2 を表示" }),
      dialog,
    );
    const video = dialog.locator("video");
    // Chromium の読み込み表示が消えた、先頭フレームで一時停止した状態を撮影する。
    await video.evaluate(async (element: HTMLVideoElement) => {
      await element.play();
      element.pause();
      if (element.currentTime > 0) {
        await new Promise<void>((resolve) => {
          element.addEventListener("seeked", () => resolve(), { once: true });
          element.currentTime = 0;
        });
      }
    });
    await expect
      .poll(() =>
        video.evaluate(
          (element: HTMLVideoElement) =>
            element.readyState === element.HAVE_ENOUGH_DATA,
        ),
      )
      .toBe(true);
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test("開発用のメディアアップロード確認ページの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/dev/media");
  await expect(
    page.getByRole("heading", { name: "メディアアップロード確認" }),
  ).toBeVisible();
  // 初期値はランダムなので、実際の入力欄から一定の記録 ID を指定する。
  const id = page.getByRole("textbox", {
    name: "記録 ID（オブジェクトキーのプレフィックス）",
  });
  await fillAndKeep(id, "vrt-media-upload");
  await id.blur();
  await takeSnapshot(page, testInfo);
});

import { createPng } from "../../src/features/media/testing/createPng";
import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { fillAndKeep, pressUntilVisible } from "./helpers";
import { VRT_OWNER_AUTH } from "./vrt-users";

const CAT = "vrt-cat-populated";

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
    // 再生の位置を表すバーは、先頭に戻した後もブラウザが遅れて描き直すため、操作の部品ごと外して撮る
    await video.evaluate((element: HTMLVideoElement) => {
      element.controls = false;
    });
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test.describe("HEIC の写真", () => {
  // 記録日時の初期値は実行日時になる
  test.use({
    ignoreSelectors: ['input[type="date"]', 'input[type="time"]'],
  });

  // Chromium は HEIC を表示できない。サーバーで変換している間の見た目を撮るため、応答を返さないままにする
  const heic = {
    name: "IMG_0001.HEIC",
    mimeType: "image/heic",
    buffer: Buffer.from("\0\0\0\x18ftypheic\0\0\0\0mif1heic"),
  };

  test.beforeEach(async ({ page }) => {
    await page.route("**/api/media/uploads", () => {});
  });

  test("アップロードしている間の見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${CAT}/poop-records/new`);
    await page.getByLabel("写真").setInputFiles(heic);
    const tile = page.getByRole("img", { name: heic.name });
    // 表示できないとわかると、写真の代わりの絵になる
    await expect(tile.locator("svg")).toBeVisible();
    await tile.scrollIntoViewIfNeeded();
    await takeSnapshot(page, testInfo);
  });

  test("切り抜く写真を変換している間の見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${CAT}/edit`);
    await page.getByLabel("プロフィール画像のファイル").setInputFiles(heic);
    const dialog = page.getByRole("dialog", {
      name: "プロフィール画像の範囲を選ぶ",
    });
    await expect(dialog.getByRole("status")).toContainText(
      "写真を読み込んでいます",
    );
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

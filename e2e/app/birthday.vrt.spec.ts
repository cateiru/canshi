import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { showFixedText } from "./helpers";

test.describe("誕生日のお祝い", () => {
  test.use({ reducedMotion: "reduce", timezoneId: "Asia/Tokyo" });

  test("お祝いモーダルの見た目", async ({ page }, testInfo) => {
    // お祝いするかどうかは端末の日付で決まる。
    await page.clock.setFixedTime(new Date("2026-04-01T12:00:00+09:00"));
    await page.goto("/cats/vrt-cat-populated");
    const dialog = page.getByRole("dialog", { name: "お誕生日おめでとう！" });
    await expect(
      dialog.getByText("今日はVRTテスト猫の11歳の誕生日です。"),
    ).toBeVisible();
    // 背景の年齢と期間はサーバーの日時を使う。背景のマスクがダイアログに重ならないよう、文字だけを固定する。
    await showFixedText(
      page.locator("dd").filter({ hasText: /^2015-04-01/ }),
      "2015-04-01（11歳）",
    );
    await showFixedText(
      page.locator("dd").filter({ hasText: "お迎えから" }),
      "2015-06-01（お迎えから10年10ヶ月）",
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

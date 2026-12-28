import { expect, takeSnapshot, test } from "../vrt-snapshot";

test.describe("誕生日のお祝い", () => {
  test("お祝いモーダルの見た目", async ({ page }, testInfo) => {
    // お祝いするかどうかは端末の日付で決まるため、VRT 全体で固定している日時を誕生日に変える
    await page.clock.setFixedTime("2026-04-01T12:00:00+09:00");
    await page.goto("/cats/vrt-cat-populated");
    const dialog = page.getByRole("dialog", { name: "お誕生日おめでとう！" });
    await expect(
      dialog.getByText("今日はVRTテスト猫の11歳の誕生日です。"),
    ).toBeVisible();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

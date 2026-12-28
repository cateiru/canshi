import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { executeSql, moveMouseAway, pressUntilVisible } from "./helpers";
import { VRT_MEMBER_AUTH, VRT_OWNER_AUTH } from "./vrt-users";

test.describe.configure({ mode: "default" });

// 通知センターを開くと別の家のねこについても通知が生成される。
// 次回の撮影に持ち越さないよう、共通フィクスチャから生成した通知を片付ける。
// 撮影用に投入した本人宛ての通知は対象外。
test.afterAll(async () => {
  await executeSql(`
    DELETE FROM notifications
    WHERE household_id = 'vrt-household'
      OR cat_id IN (SELECT id FROM cats WHERE household_id = 'vrt-household');
  `);
});

test.describe("通知があるユーザーの通知センター", () => {
  test.use({ storageState: VRT_OWNER_AUTH });

  test("未対応の見た目", async ({ page }, testInfo) => {
    await page.goto("/notifications");
    await expect(page.getByRole("tab", { name: "未対応（1）" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "メンテナンスのお知らせ" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("対応済みの見た目", async ({ page }, testInfo) => {
    await page.goto("/notifications");
    await pressUntilVisible(
      page.getByRole("tab", { name: "対応済み" }),
      page.getByRole("link", { name: "プライバシーポリシーを改定します" }),
    );
    await moveMouseAway(page);
    await takeSnapshot(page, testInfo);
  });
});

test.describe("通知がないユーザーの通知センター", () => {
  test.use({ storageState: VRT_MEMBER_AUTH });

  test("未対応のお知らせがないときの見た目", async ({ page }, testInfo) => {
    await page.goto("/notifications");
    await expect(page.getByText("未対応の通知はありません。")).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

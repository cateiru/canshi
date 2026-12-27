import { expect, test } from "@playwright/test";

// "/" は登録済みの猫の数によって猫の詳細へもリダイレクトされうるため（src/app/page.test.tsx で確かめる）、
// ここでは、なくしたホーム（"/home"）の古い URL からねこ一覧を開けることだけを確認する
test("以前のホームの URL を開くと、ねこ一覧に移る", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/cats$/);
  await expect(
    page.getByRole("heading", { name: "ねこ一覧", level: 1 }),
  ).toBeVisible();
});

test.describe("ログインしていないとき", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("以前のホームの URL を開くと、ログイン後にねこ一覧へ移るログイン画面を開く", async ({
    page,
  }) => {
    await page.goto("/home");
    // ログインした後に /home に戻っても、上のとおりねこ一覧へ移る
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2F(cats|home)$/);
  });
});

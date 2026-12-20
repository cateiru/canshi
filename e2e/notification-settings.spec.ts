import { expect, test } from "@playwright/test";
import {
  oneClickUnsubscribePath,
  unsubscribePagePath,
} from "../src/features/email-notifications/domain/unsubscribe";
import {
  DEVELOPMENT_UNSUBSCRIBE_SECRET,
  signUnsubscribeToken,
} from "../src/features/email-notifications/infrastructure/unsubscribeToken";
import { openCatRegistration, pressUntilVisible } from "./helpers";

test("通知設定（全体・猫ごと）を確認・変更できる", async ({ page }) => {
  // 全体設定：通知時刻は 18:00 固定のため、案内の表示だけ確認する
  await page.goto("/settings/notifications");
  await expect(
    page.getByText("お知らせは毎日 18:00（日本時間）に届きます。", {
      exact: false,
    }),
  ).toBeVisible();

  // 猫ごとの通知設定
  const catName = `テスト猫-${Date.now()}`;
  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { name: catName })).toBeVisible();

  await page.goto("/settings/notifications");
  await page.getByRole("link", { name: catName }).click();
  await expect(
    page.getByRole("heading", { name: `${catName}の通知設定` }),
  ).toBeVisible();

  await page.getByText("シャンプー経過の通知を有効にする").click();
  await page.getByLabel("経過月数").fill("3");
  await page.getByLabel("経過日数").fill("21");
  await page.getByRole("button", { name: "保存する" }).click();

  await expect(page).toHaveURL(/notification-settings$/);
  await expect(
    page.getByRole("checkbox", { name: "シャンプー経過の通知を有効にする" }),
  ).not.toBeChecked();
  await expect(page.getByLabel("経過月数")).toHaveValue("3");
  await expect(page.getByLabel("経過日数")).toHaveValue("21");

  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(catName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
});

// メールでの通知は、公開するまで管理者だけに表示する（src/features/email-notifications/domain/availability.ts）。
// e2e のユーザーは、空の D1 ではじめてログインしたユーザーのため管理者になっている（e2e/auth.setup.ts）
test("お知らせをメールでも受け取るかを変え、テストメールを予約できる", async ({
  page,
}) => {
  await page.goto("/settings/notifications");
  const toggle = page.getByRole("checkbox", { name: "メールでも受け取る" });
  const label = page.locator("label").filter({ hasText: "メールでも受け取る" });
  const testButton = page.getByRole("button", { name: "テストメールを送る" });
  // ほかのテストやシードでオンになっていても、オフから始める
  if (await toggle.isChecked()) {
    await pressUntilVisible(label, label.getByText("オフ"));
  }
  await expect(testButton).toHaveCount(0);

  await pressUntilVisible(label, testButton);
  await expect(toggle).toBeChecked();
  await testButton.click();
  await expect(page.getByText("テストメールを予約しました。")).toBeVisible();

  // 設定は端末ではなくユーザーに保存するため、開き直しても残る
  await page.reload();
  await expect(toggle).toBeChecked();

  await pressUntilVisible(label, label.getByText("オフ"));
  await page.reload();
  await expect(toggle).not.toBeChecked();
});

// メールから開くため、ログインしていなくてもログイン画面へ送られないことを確かめる。トークンで実際に止まることは、
// メールをオンにしていないユーザーのトークンでは分からないため、単体テスト（route.test.ts など）で確かめる
test.describe("ログインしていないとき", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("メールの配信停止の URL を使える", async ({ page, request }) => {
    const token = await signUnsubscribeToken(
      "e2e-unsubscribed-user",
      DEVELOPMENT_UNSUBSCRIBE_SECRET,
    );

    // メールアプリの「配信停止」で送られるリクエスト。リダイレクトせずに 200 を返す
    const response = await request.post(oneClickUnsubscribePath(token), {
      form: { "List-Unsubscribe": "One-Click" },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);

    // 「配信停止」に対応していないメールアプリは、同じ URL をブラウザで開く
    await page.goto(oneClickUnsubscribePath(token));
    await expect(page).toHaveURL(unsubscribePagePath(token));
    await expect(
      page.getByText("メールでの通知は止まっています。"),
    ).toBeVisible();

    await page.goto(unsubscribePagePath(`${token}x`));
    await expect(page.getByText("このリンクは使えません。")).toBeVisible();
  });
});

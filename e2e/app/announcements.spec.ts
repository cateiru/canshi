import { expect, test } from "@playwright/test";
import { DEVELOPMENT_LOGIN_EMAIL } from "../../src/features/auth/infrastructure/developmentLogin";
import { executeSql } from "./helpers";

test("運営からのお知らせの通知から詳細を開き、通知を完了にする", async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const id = `e2e-announcement-${suffix}`;
  const title = `E2E のお知らせ ${suffix}`;

  // 管理画面の送信と同じく、お知らせと通知を作る（管理画面は別の Worker のため、
  // ローカルの D1 に直接書き込む）
  await executeSql(
    `INSERT INTO announcements (id, title, body, sends_push, sends_email)
    VALUES ('${id}', '${title}', '詳しくは https://canshi.app/help をご覧ください。', 0, 0);
    INSERT INTO notifications (id, user_id, kind, reference_id, dedupe_key, title, body, url, due_at, status)
      SELECT '${id}', id, 'announcement', '${id}', 'announcement:${id}', '${title}', '詳しくは', '/announcements/${id}', unixepoch(), 'pending'
      FROM users WHERE email = '${DEVELOPMENT_LOGIN_EMAIL}'`,
  );

  try {
    await page.goto("/notifications");
    const notification = page.getByRole("listitem").filter({ hasText: title });
    await expect(notification).toBeVisible({ timeout: 40_000 });
    await expect(
      notification.getByRole("button", { name: /延期|無視/ }),
    ).toHaveCount(0);

    await notification.getByRole("link", { name: "詳細を見る" }).click();
    // dev サーバーでは、はじめて開くページのコンパイルに時間がかかる
    await expect(page).toHaveURL(`/announcements/${id}`, { timeout: 40_000 });
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "https://canshi.app/help" }),
    ).toBeVisible();

    await page
      .getByRole("navigation", { name: "パンくずリスト" })
      .getByRole("link", { name: "通知センター" })
      .click();
    await notification.getByRole("button", { name: "完了にする" }).click();
    await expect(notification).toHaveCount(0, { timeout: 40_000 });
  } finally {
    await executeSql(
      `DELETE FROM notifications WHERE reference_id = '${id}';
      DELETE FROM announcements WHERE id = '${id}'`,
    );
  }
});

test("見つからないお知らせの詳細は 404 にする", async ({ page }) => {
  await page.goto("/announcements/not-found");
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible({ timeout: 40_000 });
});

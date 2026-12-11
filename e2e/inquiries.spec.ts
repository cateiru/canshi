import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { DEVELOPMENT_LOGIN_EMAIL } from "../src/features/auth/infrastructure/developmentLogin";
import { pressUntilVisible } from "./helpers";

/**
 * ローカルの D1 に SQL を流す。dev サーバーが同じ D1 を使っているため、書き込みが重なると
 * SQLITE_BUSY で失敗することがあり、少し待ってやり直す
 */
async function executeSql(command: string) {
  await expect(async () => {
    execFileSync(
      "node_modules/.bin/wrangler",
      [
        "d1",
        "execute",
        "DB",
        "--local",
        "--persist-to",
        ".wrangler/state",
        "--command",
        command,
      ],
      { stdio: "inherit" },
    );
  }).toPass({ intervals: [1_000, 2_000, 5_000], timeout: 60_000 });
}

/**
 * テストで作ったお問い合わせを消す。ローカルでは e2e と VRT が同じユーザーを使うため、返信を待っている
 * お問い合わせが残ると、上限（10 件）に達して新しく送れなくなる
 */
async function deleteInquiry(inquiryId: string) {
  await executeSql(
    `DELETE FROM notifications WHERE kind = 'inquiry_replied' AND reference_id = '${inquiryId}';
    DELETE FROM inquiry_messages WHERE inquiry_id = '${inquiryId}';
    DELETE FROM inquiries WHERE id = '${inquiryId}'`,
  );
}

test("設定からお問い合わせを送ると、会話のページを開き、一覧にも表示する", async ({
  page,
}) => {
  const body = `E2E のお問い合わせ ${Date.now().toString(36)}`;

  await page.goto("/settings");
  await page
    .getByRole("navigation", { name: "設定メニュー" })
    .getByRole("link", { name: /お問い合わせ/ })
    .click();
  await expect(page).toHaveURL("/contact");
  await page.getByRole("textbox", { name: "お問い合わせ内容" }).fill(body);
  await page.getByRole("button", { name: "送信する" }).click();

  // dev サーバーでは、はじめて開くページのコンパイルに時間がかかる
  await expect(page).toHaveURL(/\/contact\/[^/]+$/, { timeout: 40_000 });
  const inquiryId = decodeURIComponent(
    new URL(page.url()).pathname.split("/").at(-1) ?? "",
  );
  try {
    await expect(
      page.getByRole("article", { name: /^あなたが/ }),
    ).toContainText(body);
    await expect(page.getByText("返信待ち", { exact: true })).toBeVisible();

    await page
      .getByRole("navigation", { name: "パンくずリスト" })
      .getByRole("link", { name: "お問い合わせ", exact: true })
      .click();
    await expect(page).toHaveURL("/contact");
    const item = page.getByRole("listitem").filter({ hasText: body });
    await expect(item).toContainText("返信待ち");
    await item.getByRole("link").click();
    await expect(page).toHaveURL(`/contact/${inquiryId}`);
  } finally {
    await deleteInquiry(inquiryId);
  }
});

test("内容が空のお問い合わせは送らない", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "送信する" }).click();
  await expect(page).toHaveURL("/contact");
  await expect(
    page.getByRole("textbox", { name: "お問い合わせ内容" }),
  ).toBeFocused();
});

test("運営の返信の通知から会話を開き、続きを送ると通知が完了になる", async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const inquiryId = `e2e-inquiry-${suffix}`;
  const reply = `E2E の返信 ${suffix}`;

  // 管理画面の返信と同じく、運営の返信と通知を作る（管理画面は別の Worker のため、
  // ローカルの D1 に直接書き込む）
  await executeSql(
    `INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at)
      SELECT '${inquiryId}', id, 'admin', unixepoch(), unixepoch() FROM users WHERE email = '${DEVELOPMENT_LOGIN_EMAIL}';
    INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
    VALUES
      ('${inquiryId}-1', '${inquiryId}', 'user', 'E2E のお問い合わせ ${suffix}', unixepoch() - 60),
      ('${inquiryId}-2', '${inquiryId}', 'admin', '${reply}', unixepoch());
    INSERT INTO notifications (id, user_id, kind, reference_id, dedupe_key, title, body, url, due_at, status)
      SELECT '${inquiryId}-notification', user_id, 'inquiry_replied', id, 'inquiry_replied:${inquiryId}-2',
        'お問い合わせに返信がありました', '${reply}', '/contact/${inquiryId}', unixepoch(), 'pending'
      FROM inquiries WHERE id = '${inquiryId}'`,
  );

  try {
    await replyFromNotification(page, inquiryId, reply, suffix);
  } finally {
    await deleteInquiry(inquiryId);
  }
});

async function replyFromNotification(
  page: Page,
  inquiryId: string,
  reply: string,
  suffix: string,
) {
  await page.goto("/notifications");
  const notification = page.getByRole("listitem").filter({ hasText: reply });
  await expect(notification).toBeVisible({ timeout: 40_000 });
  // 返信の通知は延期・無視を出さず、「完了にする」と「返信する」を表示する
  await expect(
    notification.getByRole("button", { name: "完了にする" }),
  ).toBeVisible();
  await expect(notification.getByRole("button", { name: /延期/ })).toHaveCount(
    0,
  );
  await expect(
    notification.getByRole("button", { name: "無視する" }),
  ).toHaveCount(0);

  await notification.getByRole("link", { name: "返信する" }).click();
  // dev サーバーでは、はじめて開くページのコンパイルに時間がかかる
  await expect(page).toHaveURL(new RegExp(`/contact/${inquiryId}#reply$`), {
    timeout: 40_000,
  });
  await expect(
    page.getByRole("article", { name: /^CANSHIが/ }).getByText(reply),
  ).toBeVisible();

  const body = page.getByRole("textbox", { name: "続きの内容" });
  await body.fill(`E2E の続き ${suffix}`);
  await page.getByRole("button", { name: "送信する" }).click();
  await expect(
    page.getByRole("article", { name: /^あなたが/ }).last(),
  ).toContainText(`E2E の続き ${suffix}`);
  await expect(body).toHaveValue("");
  await expect(page.getByText("返信待ち", { exact: true })).toBeVisible();

  // 続きを送ると、返信の通知は対応済みになる
  await page.goto("/notifications");
  await expect(
    page.getByRole("heading", { name: "通知センター", exact: true }),
  ).toBeVisible({ timeout: 40_000 });
  await expect(
    page.getByRole("listitem").filter({ hasText: reply }),
  ).toHaveCount(0, { timeout: 40_000 });
}

test("お問い合わせを解決済みにすると、続きを送れなくなり、返信の通知も完了になる", async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const inquiryId = `e2e-inquiry-close-${suffix}`;
  const reply = `E2E の返信 ${suffix}`;

  await executeSql(
    `INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at)
      SELECT '${inquiryId}', id, 'admin', unixepoch(), unixepoch() FROM users WHERE email = '${DEVELOPMENT_LOGIN_EMAIL}';
    INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
    VALUES
      ('${inquiryId}-1', '${inquiryId}', 'user', 'E2E のお問い合わせ ${suffix}', unixepoch() - 60),
      ('${inquiryId}-2', '${inquiryId}', 'admin', '${reply}', unixepoch());
    INSERT INTO notifications (id, user_id, kind, reference_id, dedupe_key, title, body, url, due_at, status)
      SELECT '${inquiryId}-notification', user_id, 'inquiry_replied', id, 'inquiry_replied:${inquiryId}-2',
        'お問い合わせに返信がありました', '${reply}', '/contact/${inquiryId}', unixepoch(), 'pending'
      FROM inquiries WHERE id = '${inquiryId}'`,
  );

  try {
    await page.goto(`/contact/${inquiryId}`);
    await expect(page.getByText("返信あり", { exact: true })).toBeVisible({
      timeout: 40_000,
    });
    const dialog = page.getByRole("dialog", { name: "解決済みにしますか？" });
    // ハイドレーションの前に押すと開かないため、開くまで押し直す
    await pressUntilVisible(
      page.getByRole("button", { name: "解決済みにする" }),
      dialog,
    );
    await dialog.getByRole("button", { name: "解決済みにする" }).click();

    await expect(page.getByText("解決済み", { exact: true })).toBeVisible();
    await expect(page.getByText(/あなたが解決済みにしました$/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "続きは送れません" }),
    ).toBeVisible();
    await expect(page.getByRole("textbox", { name: "続きの内容" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "クローズする" }),
    ).toHaveCount(0);

    // 一覧でも解決済みにする
    await page.goto("/contact");
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: `E2E のお問い合わせ ${suffix}` }),
    ).toContainText("解決済み");

    // 返信の通知は対応済みになる
    await page.goto("/notifications");
    await expect(
      page.getByRole("heading", { name: "通知センター", exact: true }),
    ).toBeVisible({ timeout: 40_000 });
    await expect(
      page.getByRole("listitem").filter({ hasText: reply }),
    ).toHaveCount(0, { timeout: 40_000 });
  } finally {
    await deleteInquiry(inquiryId);
  }
});

// 本人のお問い合わせでなければ、見つからないものと同じく 404 にする（持ち主の確認は単体テストで確かめる）
test("見つからないお問い合わせの会話は 404 にする", async ({ page }) => {
  const response = await page.goto("/contact/e2e-inquiry-not-found");
  expect(response?.status()).toBe(404);
});

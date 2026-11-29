import { execFileSync } from "node:child_process";
import { expect, type Locator, test } from "@playwright/test";
import { normalizeEmail } from "../src/features/auth/domain/email";
import { DEVELOPMENT_LOGIN_EMAIL } from "../src/features/auth/infrastructure/developmentLogin";

const CLIENT_ID = "e2e-client";
const GRANT_ID = "e2eGrant";
const CAT_ID = "e2e-ai-connection-cat";
const CAT_NAME = "AIとの接続のE2E猫";

// 接続（OAuth の grant）は AI のアプリから同意しないと作れないため、ローカルの D1 に
// `@cloudflare/workers-oauth-provider` と同じキー・形式で直接追加する
// （`e2e/fixtures/vrt-seed.sql` と同じ）。dev サーバーと書き込みが重なると SQLITE_BUSY で
// 失敗することがあるため、少し待ってやり直す（e2e/auth.setup.ts と同じ）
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

const loginUserId = `(SELECT id FROM users WHERE email = '${normalizeEmail(
  DEVELOPMENT_LOGIN_EMAIL,
)}')`;

// 範囲のページで記録の種類を選べるよう、ログインユーザーの家に猫も追加する。CI では
// このファイルが猫を登録するテストより先に走り、家に猫がいないことがあるため
test.beforeEach(async () => {
  await executeSql(
    `INSERT OR REPLACE INTO oauth_kv_entries (key, value)
    VALUES ('client:${CLIENT_ID}', json_object('clientId', '${CLIENT_ID}', 'clientName', 'E2Eのアプリ', 'redirectUris', json_array('https://e2e.example.test/cb')));
    INSERT OR REPLACE INTO oauth_kv_entries (key, value)
    SELECT 'grant:' || id || ':${GRANT_ID}', json_object('id', '${GRANT_ID}', 'clientId', '${CLIENT_ID}', 'userId', id, 'scope', json_array(), 'metadata', json_object(), 'encryptedProps', '', 'createdAt', unixepoch(), 'redirectUri', 'https://e2e.example.test/cb')
    FROM users WHERE id = ${loginUserId};
    INSERT OR REPLACE INTO cats (id, household_id, name, sex, created_at, updated_at)
    SELECT '${CAT_ID}', household_id, '${CAT_NAME}', 'unknown', unixepoch(), unixepoch()
    FROM household_members WHERE user_id = ${loginUserId}
    ORDER BY created_at, household_id LIMIT 1;`,
  );
});

// 後続のテスト（VRT など）に影響しないよう、追加した接続・範囲・猫を消す
test.afterEach(async () => {
  await executeSql(
    `DELETE FROM oauth_kv_entries WHERE key IN ('client:${CLIENT_ID}', 'grant:' || ${loginUserId} || ':${GRANT_ID}');
    DELETE FROM mcp_permissions WHERE client_id = '${CLIENT_ID}';
    DELETE FROM mcp_connection_usages WHERE grant_id = '${GRANT_ID}';
    DELETE FROM cats WHERE id = '${CAT_ID}';`,
  );
});

test("AIとの接続ごとに、読み取り・書き込みを許可する範囲を保存すると、再読み込み後も保たれる", async ({
  page,
}) => {
  await page.goto("/settings/ai-connections");
  const connection = page.getByRole("region", { name: "E2Eのアプリとの接続" });
  await connection.getByRole("link", { name: "許可する範囲" }).click();
  await expect(page).toHaveURL(`/settings/ai-connections/${GRANT_ID}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "E2Eのアプリ" }),
  ).toBeVisible();

  const permissions = page.getByRole("region", { name: "許可する範囲" });
  // 記録の種類ごとの選択は、家の「詳細な設定」と猫の名前を押すと開く中にある（既定では閉じる）。
  // 猫がどの家にいるかはほかのテストに左右されるため、すべての家の詳細な設定を開く
  // ハイドレーションの前に押すと開かないため、開くまで押し直す
  const expand = async (trigger: Locator) => {
    await expect(async () => {
      if ((await trigger.getAttribute("aria-expanded")) !== "true") {
        await trigger.click();
      }
      await expect(trigger).toHaveAttribute("aria-expanded", "true", {
        timeout: 1_000,
      });
    }).toPass();
  };
  const expandCat = async () => {
    const triggers = permissions.getByRole("button", {
      name: /の詳細な設定$/,
    });
    for (const trigger of await triggers.all()) {
      await expand(trigger);
    }
    await expand(
      permissions.getByRole("button", { name: CAT_NAME, exact: true }),
    );
  };
  await expandCat();
  // ほかのテストで残った猫に影響されないよう、beforeEach で追加した猫の記録を操作する
  const records = permissions.getByRole("group", { name: `${CAT_NAME}の記録` });
  // Checkbox の実体（input）は視覚的に隠れておりクリック不可のため、
  // クリックは input を含む label、状態確認は checkbox ロールに対して行う
  const checkboxIn = (name: string) =>
    records.getByRole("checkbox", { name, exact: true });
  const click = (name: string) =>
    records
      .locator("label", {
        has: page.getByRole("checkbox", { name, exact: true }),
      })
      .click();

  const readPoop = checkboxIn("うんちを読む");
  const writeFeeding = checkboxIn("ごはんを書く");
  // 範囲を保存していない接続は、読み取りも書き込みも何も許可していない
  await expect(readPoop).not.toBeChecked();
  await expect(writeFeeding).not.toBeChecked();
  await expect(permissions.getByText(/まだ何も許可していません/)).toBeVisible();

  await click("うんちを読む");
  await click("ごはんを書く");
  await expect(readPoop).toBeChecked();
  await expect(writeFeeding).toBeChecked();
  // 書き込みは読み取りを含む
  await expect(checkboxIn("ごはんを読む")).toBeChecked();
  await expect(permissions.getByText(/まだ何も許可していません/)).toHaveCount(
    0,
  );

  await permissions.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("許可する範囲を保存しました")).toBeVisible();
  // 保存した後も、ページを開いたときの状態に戻らず、選んだチェックのまま表示する（Issue #527）。
  // チェックが戻るのはトーストより後の、ページの再検証が終わって送信中の表示が消えるときのため、
  // ボタンが押せるようになるまで待ってから確かめる
  await expect(
    permissions.getByRole("button", { name: "保存する" }),
  ).toBeEnabled();
  await expect(readPoop).toBeChecked();
  await expect(writeFeeding).toBeChecked();

  await page.reload();
  await expandCat();
  await expect(readPoop).toBeChecked();
  await expect(checkboxIn("ごはんを読む")).toBeChecked();
  await expect(writeFeeding).toBeChecked();
  await expect(checkboxIn("うんちを書く")).not.toBeChecked();
  await expect(checkboxIn("体重を読む")).not.toBeChecked();
});

test("AIとの接続の一覧に、接続を最後に使った日時を表示する", async ({
  page,
}) => {
  await page.goto("/settings/ai-connections");
  const connection = page.getByRole("region", { name: "E2Eのアプリとの接続" });
  const lastUsedAt = connection
    .getByText("最終接続日時", { exact: true })
    .locator("xpath=following-sibling::dd");
  await expect(lastUsedAt).toHaveText("記録がありません");

  await executeSql(
    `INSERT INTO mcp_connection_usages (user_id, grant_id, last_used_at)
    SELECT id, '${GRANT_ID}', unixepoch() FROM users WHERE id = ${loginUserId};`,
  );
  await page.reload();
  await expect(lastUsedAt).toHaveText(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test("解除した接続や、存在しない接続の範囲のページは表示しない", async ({
  page,
}) => {
  const response = await page.goto("/settings/ai-connections/missingGrant");
  expect(response?.status()).toBe(404);
});

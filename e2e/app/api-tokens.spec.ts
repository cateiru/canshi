import { execFileSync } from "node:child_process";
import { expect as baseExpect, type Locator, test } from "@playwright/test";
import { fillAndKeep } from "./helpers";

// dev サーバーでは、はじめて開くページ・呼ぶ API のコンパイルに時間がかかるため、既定（5 秒）より長く待つ
const expect = baseExpect.configure({ timeout: 30_000 });

const TOKEN_NAME = "E2EのAPIトークン";

// 後片付けが、ほかのテストで使っているトークンまで消さないよう、このファイルのテストは並べて実行しない
test.describe.configure({ mode: "default" });

// 発行したトークンが後続のテスト（VRT など）に残らないよう、途中で失敗したときも消す。
// dev サーバーと書き込みが重なると SQLITE_BUSY で失敗することがあるため、少し待ってやり直す
test.afterEach(async () => {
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
        `DELETE FROM api_access_logs WHERE api_token_id IN (SELECT id FROM api_tokens WHERE name = '${TOKEN_NAME}');
        DELETE FROM api_tokens WHERE name = '${TOKEN_NAME}';`,
      ],
      { stdio: "inherit" },
    );
  }).toPass({ intervals: [1_000, 2_000, 5_000], timeout: 60_000 });
});

/** ハイドレーションの前に押しても反応しないため、効果が出るまで押し直す */
async function pressUntil(
  button: Locator,
  isDone: () => Promise<boolean>,
): Promise<void> {
  await expect(async () => {
    if (!(await isDone())) {
      await button.click();
    }
    expect(await isDone()).toBe(true);
  }).toPass();
}

test("API トークンを発行して API を呼び、書き込みの許可を変え、削除できる", async ({
  page,
  request,
}) => {
  // ページを続けて開くため、コンパイルを待つと既定の制限時間（30 秒）を超えることがある
  test.setTimeout(120_000);
  await page.goto("/settings/external-connections");
  await page
    .getByRole("navigation", { name: "外部接続のメニュー" })
    .getByRole("link", { name: /APIトークン/ })
    .click();
  await page.getByRole("link", { name: "トークンを発行する" }).click();
  await expect(page).toHaveURL("/settings/api-tokens/new");

  // 期限なしを選ぶと警告を出す
  const expiration = page.getByRole("button", { name: /有効期限/ });
  const option = page.getByRole("option", { name: "期限なし" });
  await pressUntil(expiration, () => option.isVisible());
  await option.click();
  await expect(
    page.getByText("期限なしのトークンは、削除するまで使い続けられます"),
  ).toBeVisible();

  // 「読む」は外せない。「書く」は、選ばなければ許可しない
  await expect(page.getByRole("checkbox", { name: "読む" })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "書く" })).not.toBeChecked();

  await fillAndKeep(page.getByLabel("トークンの名前"), TOKEN_NAME);
  await page.getByRole("button", { name: "トークンを発行する" }).click();
  const dialog = page.getByRole("dialog", { name: "トークンを発行しました" });
  await expect(dialog).toBeVisible();
  const token = await dialog.getByLabel("API トークン").inputValue();
  expect(token).toMatch(/^canshi_/);
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(page).toHaveURL("/settings/api-tokens");

  const card = page.getByRole("region", { name: `トークン「${TOKEN_NAME}」` });
  await expect(card.getByText("期限なし")).toBeVisible();
  await expect(card.getByText("まだ使われていません")).toBeVisible();

  // ログインの Cookie ではなく、トークンで認証する
  const callApi = (query: string, headers: Record<string, string>) =>
    request.post("/api/v2/graphql", { headers, data: { query } });
  const authorization = { Authorization: `Bearer ${token}` };
  expect((await callApi("{ cats { id } }", {})).status()).toBe(401);
  const response = await callApi(
    "{ households { id name } cats { id } }",
    authorization,
  );
  expect(response.status()).toBe(200);
  const { data } = (await response.json()) as {
    data: { households: { id: string; name: string }[] };
  };
  const [household] = data.households;

  // 同じ名前で保存し、書き込めるかだけを確かめる
  const rename = async () => {
    const result = await callApi(
      `mutation { updateHousehold(id: "${household.id}", input: { name: ${JSON.stringify(household.name)} }) { household { id } } }`,
      authorization,
    );
    return (await result.json()) as {
      errors?: { extensions: { code: string } }[];
    };
  };
  expect((await rename()).errors?.[0].extensions.code).toBe("FORBIDDEN");

  // API を試す画面で、トークンを入れて実行する
  const graphiql = await page.context().newPage();
  const headers = JSON.stringify({ Authorization: `Bearer ${token}` });
  // エディターを描き終わる前に入れると、見本のトークンが残ることがあるため、置き換わるまで開き直す
  await expect(async () => {
    await graphiql.goto("/api/v2/graphql");
    await graphiql.getByText('"Bearer canshi_xxxx"').click();
    await graphiql.keyboard.press("ControlOrMeta+A");
    await graphiql.keyboard.insertText(headers);
    // エディターが補った閉じ括弧を消す
    await graphiql.keyboard.press("ControlOrMeta+Shift+End");
    await graphiql.keyboard.press("Delete");
    await expect(
      graphiql.getByText(headers, { exact: true }).first(),
    ).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await graphiql.getByRole("button", { name: /^Execute query/ }).click();
  await expect(
    graphiql.getByRole("region", { name: "Result Window" }),
  ).toContainText('"cats"');
  // トークンは、ブラウザに保存しない
  expect(
    await graphiql.evaluate(() => JSON.stringify({ ...localStorage })),
  ).not.toContain(token);
  await graphiql.close();

  // 履歴は応答の後に記録するため、表示されるまで読み込み直す
  await expect(async () => {
    await page.reload();
    await expect(card.getByText("まだ使われていません")).toHaveCount(0);
  }).toPass();

  // 「書く」を許可すると、書き込めるようになる
  await expect(card.getByText("読む", { exact: true })).toBeVisible();
  await card.getByRole("link", { name: "権限を変更" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: TOKEN_NAME }),
  ).toBeVisible();
  const write = page.getByRole("checkbox", { name: "書く" });
  await pressUntil(page.locator("label", { has: write }), () =>
    write.isChecked(),
  );
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("権限を保存しました")).toBeVisible();
  expect((await rename()).errors).toBeUndefined();

  await page.goto("/settings/api-tokens");
  const deleteDialog = page.getByRole("dialog", {
    name: "トークンを削除しますか？",
  });
  await pressUntil(card.getByRole("button", { name: "削除" }), () =>
    deleteDialog.isVisible(),
  );
  await deleteDialog.getByRole("button", { name: "削除する" }).click();
  await expect(card).toHaveCount(0);
  expect((await callApi("{ cats { id } }", authorization)).status()).toBe(401);
});

test("削除したトークンや、存在しないトークンのページは表示しない", async ({
  page,
}) => {
  await page.goto("/settings/api-tokens/missing-token");
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
});

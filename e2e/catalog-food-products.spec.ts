import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { DEVELOPMENT_LOGIN_EMAIL } from "../src/features/auth/infrastructure/developmentLogin";

/**
 * ローカルの D1 に SQL を流す。dev サーバーと書き込みが重なると SQLITE_BUSY で失敗することが
 * あるため、少し待ってやり直す（e2e/auth.setup.ts と同じ）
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

// 共通のごはん商品は管理画面（packages/admin）からしか登録できないため、ローカルの D1 に
// 直接追加する。内容量の候補は `packageSizes`（JSON）で渡し、
// 省略すると候補を追加する前に登録された商品と同じく空にする（14g/本 が唯一の候補になる）
async function insertCatalogFoodProduct(
  id: string,
  name: string,
  packageSizes = "[]",
) {
  await executeSql(
    `INSERT INTO catalog_food_products (id, name, manufacturer, kcal_per_100g, package_amount_g, package_unit, nutrition_type, texture_type, life_stages, package_sizes)
    VALUES ('${id}', '${name}', 'E2Eフーズ', 40, 14, '本', 'general', 'wet', '["senior"]', '${packageSizes}')`,
  );
}

test("共通のごはん商品を検索して家に追加し、追加した商品を編集できる", async ({
  page,
}) => {
  const suffix = Date.now();
  const productName = `共通のちゅーる-${suffix}`;
  await insertCatalogFoodProduct(
    `e2e-catalog-${suffix}`,
    productName,
    '[{"amountG":14,"unit":"本"},{"amountG":70,"unit":null}]',
  );

  await page.goto("/food-products");
  await page
    .getByRole("main")
    .getByRole("link", { name: "商品を登録する" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/food-products\/add/);
  await page.getByRole("link", { name: /共通のごはん商品から探す/ }).click();
  await expect(page).toHaveURL(/\/food-products\/search/);

  // 詳しい条件（メーカー名）も合わせて検索する
  await page.getByLabel("商品名・メーカー名").fill(`ちゅーる-${suffix}`);
  await page.getByRole("button", { name: "詳しい条件で絞り込む" }).click();
  await page.getByLabel("メーカー名", { exact: true }).fill("E2Eフーズ");
  await page.getByRole("button", { name: "検索する" }).click();
  await expect(page).toHaveURL(/manufacturer=/);

  const candidate = page.getByRole("article", { name: productName });
  await expect(candidate).toBeVisible();
  await expect(candidate).toContainText("一般食 ・ ウェット ・ 40kcal/100g");
  await expect(candidate).toContainText("対象：シニア");
  // 追加するボタンのメニューで、内容量の候補から追加する内容量を選ぶ
  await expect(candidate).toContainText("14g/本 / 70g");
  await candidate
    .getByRole("button", { name: `${productName}を追加する` })
    .click();
  await page.getByRole("menuitem", { name: "70g" }).click();

  // 家のごはん商品一覧に、内容を写した商品が追加される
  await expect(page).toHaveURL(/\/food-products$/);
  const added = page.getByRole("article", { name: productName });
  await expect(added).toBeVisible();
  await expect(added).toContainText("E2Eフーズ");
  await expect(added.locator("dd").filter({ hasText: "70" })).toHaveText("70g");

  // 同じ家ではもう一度追加しないよう「追加済み」と表示する
  await page.goto(
    `/food-products/search?q=${encodeURIComponent(`ちゅーる-${suffix}`)}`,
  );
  await expect(
    page.getByRole("article", { name: productName }).getByText("追加済み"),
  ).toBeVisible();

  // 追加した商品は、手動で登録した商品と同じく自由に編集できる
  await page.goto("/food-products");
  await page
    .getByRole("article", { name: productName })
    .getByRole("link", { name: "編集する" })
    .click();
  const editedName = `${productName}（編集済み）`;
  await page.getByLabel("商品名").fill(editedName);
  await page.getByRole("button", { name: "更新する" }).click();
  await expect(page).toHaveURL(/\/food-products$/);
  await expect(
    page.getByRole("heading", { name: editedName, exact: true }),
  ).toBeVisible();
});

test("登録方法の選択・検索のページは履歴に残らず、登録した後に戻ると登録を始めた画面に戻る", async ({
  page,
}) => {
  const suffix = Date.now();
  const productName = `履歴の確認-${suffix}`;
  const switchedProductName = `選び直しの確認-${suffix}`;
  await insertCatalogFoodProduct(`e2e-catalog-history-${suffix}`, productName);
  await insertCatalogFoodProduct(
    `e2e-catalog-switch-${suffix}`,
    switchedProductName,
  );

  await page.goto("/settings/households");
  await page
    .getByRole("link")
    .filter({ hasText: "あなたはオーナー" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/households\/[^/]+$/);
  const householdPage = new URL(page.url()).pathname;
  const householdId = householdPage.split("/").at(-1) ?? "";
  const listUrl = `/food-products?householdId=${encodeURIComponent(householdId)}`;

  const openRegistration = async (option: RegExp) => {
    await page
      .getByRole("navigation", { name: "ごはんの設定" })
      .getByRole("link", { name: /ごはん商品一覧/ })
      .click();
    await expect(page).toHaveURL(listUrl);
    await page
      .getByRole("main")
      .getByRole("link", { name: "商品を登録する" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/food-products\/add/);
    await page.getByRole("link", { name: option }).click();
  };

  // 手動で入力して登録する
  await openRegistration(/手動で入力する/);
  await expect(page).toHaveURL(/\/food-products\/new/);
  await page.getByLabel("商品名").fill(`手動の商品-${suffix}`);
  await page.getByLabel("カロリー（kcal/100g）").fill("380");
  await page.getByLabel("内容量（g）").fill("500");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(listUrl);
  await page.goBack();
  await expect(page).toHaveURL(householdPage);

  // 共通のごはん商品から探して追加する（検索し直しても履歴を積まない）
  await openRegistration(/共通のごはん商品から探す/);
  await expect(page).toHaveURL(/\/food-products\/search/);
  await page.getByLabel("商品名・メーカー名").fill(productName);
  await page.getByRole("button", { name: "検索する" }).click();
  await expect(page).toHaveURL(/q=/);
  await page
    .getByRole("article", { name: productName })
    .getByRole("button", { name: `${productName}を追加する` })
    .click();
  await expect(page).toHaveURL(listUrl);
  await expect(page.getByRole("article", { name: productName })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(householdPage);

  // 手動で入力するページからパンくずで登録方法を選び直しても、手動のページを履歴に残さない
  await openRegistration(/手動で入力する/);
  await expect(page).toHaveURL(/\/food-products\/new/);
  await page
    .getByRole("navigation", { name: "パンくずリスト" })
    .getByRole("link", { name: "登録する" })
    .click();
  await expect(page).toHaveURL(/\/food-products\/add/);
  await page.getByRole("link", { name: /共通のごはん商品から探す/ }).click();
  await page.getByLabel("商品名・メーカー名").fill(switchedProductName);
  await page.getByRole("button", { name: "検索する" }).click();
  await expect(page).toHaveURL(/q=/);
  await page
    .getByRole("article", { name: switchedProductName })
    .getByRole("button", { name: `${switchedProductName}を追加する` })
    .click();
  await expect(page).toHaveURL(listUrl);
  await page.goBack();
  await expect(page).toHaveURL(householdPage);
});

test("見つからなかった条件で、お問い合わせから共通のごはん商品をリクエストする", async ({
  page,
}) => {
  const keyword = `見つからない商品-${Date.now()}`;

  await page.goto(
    `/food-products/search?q=${encodeURIComponent(keyword)}&textureType=wet`,
  );
  await expect(
    page.getByRole("heading", { name: "見つかりませんでした" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "お問い合わせからリクエストする" })
    .click();

  // 検索した条件を入れたお問い合わせの画面が開き、そのまま送ればよい
  await expect(page).toHaveURL(/\/contact\?catalogRequest=/, {
    timeout: 40_000,
  });
  await expect(
    page.getByText(
      /検索で見つからなかった条件を、お問い合わせ内容に入れました/,
    ),
  ).toBeVisible();
  const expectedBody = [
    "共通のごはん商品に、次の条件で検索して見つからなかった商品を追加してください。",
    "",
    `キーワード：${keyword}`,
    "種類：ウェット",
  ].join("\n");
  await expect(
    page.getByRole("textbox", { name: "お問い合わせ内容" }),
  ).toHaveValue(expectedBody);
  await page.getByRole("button", { name: "送信する" }).click();

  // dev サーバーでは、はじめて開くページのコンパイルに時間がかかる
  await expect(page).toHaveURL(/\/contact\/[^/?]+$/, { timeout: 40_000 });
  const inquiryId = decodeURIComponent(
    new URL(page.url()).pathname.split("/").at(-1) ?? "",
  );
  try {
    await expect(
      page.getByRole("article", { name: /^あなたが/ }),
    ).toContainText(`キーワード：${keyword}`);
  } finally {
    // ローカルでは e2e と VRT が同じユーザーを使うため、返信を待っているお問い合わせが残ると、
    // 上限（10 件）に達して新しく送れなくなる（e2e/inquiries.spec.ts と同じく消す）
    await executeSql(
      `DELETE FROM inquiry_messages WHERE inquiry_id = '${inquiryId}';
      DELETE FROM inquiries WHERE id = '${inquiryId}'`,
    );
  }
});

test("以前に送られた共通のごはん商品のリクエストが完了にされると、通知が届く", async ({
  page,
}) => {
  const keyword = `リクエストした商品-${Date.now()}`;
  const requestId = `e2e-request-${Date.now()}`;

  // 新しいリクエストはお問い合わせで受け付けるため、以前に画面から送られたリクエストを直接作り、
  // 管理画面の完了の処理と同じく、通知を作ってから完了にする
  // （管理画面は別の Worker のため、ローカルの D1 に直接書き込む）
  await executeSql(
    `INSERT INTO catalog_food_product_requests (id, user_id, search_query, label)
    SELECT '${requestId}', id, 'q=${encodeURIComponent(keyword)}', 'キーワード：${keyword}'
    FROM users WHERE email = '${DEVELOPMENT_LOGIN_EMAIL}';
    INSERT INTO notifications (id, user_id, kind, reference_id, dedupe_key, title, body, url, due_at, status)
    SELECT lower(hex(randomblob(16))), r.user_id, 'catalog_request_completed', r.id, 'catalog_request_completed:' || r.id,
      '共通のごはん商品のリクエストに対応しました', 'リクエストした検索条件（' || r.label || '）に対応しました。もう一度検索してみてください',
      '/food-products/search?' || r.search_query, unixepoch(), 'pending'
    FROM catalog_food_product_requests r WHERE r.id = '${requestId}' AND r.completed_at IS NULL
    ON CONFLICT (dedupe_key) DO NOTHING;
    UPDATE catalog_food_product_requests SET completed_at = unixepoch() WHERE id = '${requestId}'`,
  );

  await page.goto("/notifications");
  const notification = page
    .getByRole("listitem")
    .filter({ hasText: `キーワード：${keyword}` });
  await expect(notification).toBeVisible({ timeout: 40_000 });
  // リクエストの完了通知は知らせるだけのため、延期・無視は出さず完了だけを表示する
  await expect(
    notification.getByRole("button", { name: "完了にする" }),
  ).toBeVisible();
  await expect(notification.getByRole("button", { name: /延期/ })).toHaveCount(
    0,
  );
  await expect(
    notification.getByRole("button", { name: "無視する" }),
  ).toHaveCount(0);
  await notification
    .getByRole("link", { name: "共通のごはん商品のリクエストに対応しました" })
    .click();
  await expect(page).toHaveURL(/\/food-products\/search\?q=/);
  await expect(
    page.getByRole("heading", { name: "見つかりませんでした" }),
  ).toBeVisible();
});

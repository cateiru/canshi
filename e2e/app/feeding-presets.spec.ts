import { expect, type Locator, type Page, test } from "@playwright/test";

// ごはんプリセット一覧での編集・削除ができることを検証する（新規作成とごはん記録での利用は feeding-records.spec.ts で検証済み）
test("ごはんプリセットの編集・削除ができる", async ({ page }) => {
  const productName = `プリセット用商品-${Date.now()}`;
  const presetName = `テストプリセット-${Date.now()}`;

  await page.goto("/food-products/new");
  await page.getByLabel("商品名").fill(productName);
  await page.getByLabel("カロリー（kcal/100g）").fill("100");
  await page.getByLabel("内容量（g）").fill("500");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/food-products$/);

  await page.goto("/feeding-presets/new");
  await page.getByLabel("プリセット名").fill(presetName);
  await page.getByLabel("商品", { exact: true }).click();
  await page.getByRole("option", { name: productName }).click();
  await page.getByLabel("与える量（g）").fill("30");
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page).toHaveURL(/feeding-presets$/);
  const preset = page.getByRole("article", { name: presetName });
  await expect(preset).toBeVisible();
  await expect(preset.getByText(productName)).toBeVisible();
  await expect(preset.getByText("30g", { exact: true })).toBeVisible();

  await preset.getByRole("link", { name: "編集する" }).click();
  await expect(page.getByLabel("プリセット名")).toHaveValue(presetName);
  await page.getByLabel("与える量（g）").fill("45");
  await page.getByRole("button", { name: "更新する" }).click();

  await expect(page).toHaveURL(/feeding-presets$/);
  await expect(preset.getByText("45g", { exact: true })).toBeVisible();

  await preset.getByRole("button", { name: "削除する" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page.getByRole("article", { name: presetName })).toHaveCount(0);
});

/** `handle` をマウスでつかみ、`target` の位置まで動かして離す */
async function dragOnto(page: Page, handle: Locator, target: Locator) {
  await handle.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  await handle.hover();
  await page.mouse.down();
  const box = await target.boundingBox();
  if (!box) {
    throw new Error("動かす先が見えていない");
  }
  // 一度に動かすと、途中のカードと入れ替わる動きが起きないため、少しずつ動かす
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 10,
  });
  await page.mouse.up();
}

test("プリセットの商品を並べ替えて保存できる", async ({ page }) => {
  const suffix = Date.now();
  const [wet, dry] = [
    `並べ替えウェット-${suffix}`,
    `並べ替えカリカリ-${suffix}`,
  ];
  const presetName = `並べ替えプリセット-${suffix}`;

  for (const name of [wet, dry]) {
    await page.goto("/food-products/new");
    await page.getByLabel("商品名").fill(name);
    await page.getByLabel("カロリー（kcal/100g）").fill("100");
    await page.getByLabel("内容量（g）").fill("500");
    await page.getByRole("button", { name: "登録する" }).click();
    await expect(page).toHaveURL(/food-products$/);
  }

  await page.goto("/feeding-presets/new");
  await page.getByLabel("プリセット名").fill(presetName);
  await page.getByRole("button", { name: "商品を追加する" }).click();
  for (const [index, [name, amount]] of [
    [wet, "45"],
    [dry, "20"],
  ].entries()) {
    const item = page.getByRole("group", { name: `商品 ${index + 1}` });
    await item.getByLabel("商品", { exact: true }).click();
    await page.getByRole("option", { name }).click();
    await item.getByLabel("与える量（g）").fill(amount);
  }

  // つかんで動かし、離してすぐに保存する
  await dragOnto(
    page,
    page.getByRole("button", { name: `「${dry}」を並べ替える` }),
    page.getByRole("button", { name: `「${wet}」を並べ替える` }),
  );
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/feeding-presets$/);
  const preset = page.getByRole("article", { name: presetName });
  await expect(preset.getByRole("term")).toHaveText([dry, wet]);
  await expect(preset.getByRole("definition")).toHaveText(["20g", "45g"]);

  // 編集の画面でも、上下のボタンで動かせる
  await preset.getByRole("link", { name: "編集する" }).click();
  await page.getByRole("button", { name: `「${dry}」を下へ` }).click();
  await page.getByRole("button", { name: "更新する" }).click();
  await expect(page).toHaveURL(/feeding-presets$/);
  await expect(preset.getByRole("term")).toHaveText([wet, dry]);

  await preset.getByRole("button", { name: "削除する" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(preset).toHaveCount(0);
});

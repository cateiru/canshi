import { expect, type Locator, type Page, test } from "@playwright/test";
import { deleteCat, openCatRegistration, pressUntilVisible } from "./helpers";

/** `handle` をマウスでつかみ、`target` の位置まで動かして離す */
async function dragOnto(page: Page, handle: Locator, target: Locator) {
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

test("プリセットを並べ替えると、一覧とごはんの記録の画面の両方に反映される", async ({
  page,
}) => {
  const suffix = Date.now();
  const catName = `並べ替え猫-${suffix}`;
  const productName = `並べ替え用商品-${suffix}`;
  const [first, second] = [`朝-${suffix}`, `夜-${suffix}`];

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { name: catName })).toBeVisible();

  await page.goto("/food-products/new");
  await page.getByLabel("商品名").fill(productName);
  await page.getByLabel("カロリー（kcal/100g）").fill("100");
  await page.getByLabel("内容量（g）").fill("500");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/food-products$/);

  for (const name of [first, second]) {
    await page.goto("/feeding-presets/new");
    await page.getByLabel("プリセット名").fill(name);
    await page.getByLabel("商品", { exact: true }).click();
    await page.getByRole("option", { name: productName }).click();
    await page.getByLabel("与える量（g）").fill("30");
    await page.getByRole("button", { name: "登録する" }).click();
    await expect(page).toHaveURL(/feeding-presets$/);
    await expect(page.getByRole("article", { name })).toBeVisible();
  }

  // ほかのテストのプリセットが混ざっていても、このテストのものだけの順番を見る
  const headings = page.getByRole("heading", { level: 2, name: `-${suffix}` });
  await expect(headings).toHaveText([second, first]);
  await page.getByRole("button", { name: "並べ替える", exact: true }).click();
  await dragOnto(
    page,
    page.getByRole("button", { name: `「${first}」を並べ替える` }),
    page.getByRole("button", { name: `「${second}」を並べ替える` }),
  );
  await expect(headings).toHaveText([first, second]);
  await page.getByRole("button", { name: "完了" }).click();
  await expect(page.getByText("プリセットを並べ替えました")).toBeVisible();
  await expect(headings).toHaveText([first, second]);

  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await page.getByRole("link", { name: "ごはん記録" }).click();
  await page.getByRole("link", { name: "記録する" }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(`^(朝|夜)-${suffix}$`) }),
  ).toHaveText([first, second]);

  await page.goto("/feeding-presets");
  for (const name of [first, second]) {
    const preset = page.getByRole("article", { name });
    await pressUntilVisible(
      preset.getByRole("button", { name: "削除する" }),
      page.getByRole("dialog"),
    );
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "削除する" })
      .click();
    await expect(preset).toHaveCount(0);
  }
  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await deleteCat(page, catName);
});

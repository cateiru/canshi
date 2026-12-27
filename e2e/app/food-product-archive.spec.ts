import { expect, type Page, test } from "@playwright/test";
import { fillAndKeep, pressUntilVisible } from "./helpers";

async function registerFoodProduct(page: Page, name: string) {
  await page.goto("/food-products/new");
  await fillAndKeep(page.getByLabel("商品名"), name);
  await page.getByLabel("カロリー（kcal/100g）").fill("400");
  await page.getByLabel("内容量（g）").fill("500");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/food-products$/);
}

/** 一覧の商品の「保管庫に移動する」を押し、ダイアログを開く */
async function openArchiveDialog(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name: "保管庫に移動" });
  await pressUntilVisible(
    page
      .getByRole("article", { name })
      .getByRole("button", { name: "保管庫に移動する" }),
    dialog,
  );
  return dialog;
}

test("ごはん商品を保管庫に移すと選択肢から消え、戻すと元どおり使える", async ({
  page,
}) => {
  const productName = `もう食べないキトン-${Date.now()}`;
  await registerFoodProduct(page, productName);
  const product = page.getByRole("article", { name: productName });
  const editHref = await product
    .getByRole("link", { name: "編集する" })
    .getAttribute("href");

  const dialog = await openArchiveDialog(page, productName);
  await dialog.getByRole("button", { name: "移動する" }).click();
  await expect(
    page.getByText(`「${productName}」を保管庫に移動しました`),
  ).toBeVisible();
  await expect(product).toHaveCount(0);

  // ごはんの商品を選ぶ画面の選択肢にも出ない
  await page.goto("/feeding-presets/new");
  const options = page.getByRole("option");
  await pressUntilVisible(
    page.getByLabel("商品", { exact: true }),
    options.first(),
  );
  await expect(page.getByRole("option", { name: productName })).toHaveCount(0);

  // 保管庫では、戻すことだけができる
  await page.goto("/food-products");
  await page.getByRole("link", { name: "保管庫", exact: true }).click();
  await expect(page).toHaveURL(/\/food-products\/archive/);
  await expect(product).toBeVisible();
  await expect(product.getByRole("link")).toHaveCount(0);
  await expect(product.getByRole("button")).toHaveCount(1);

  // 編集の画面を直接開いても編集できず、保管庫へ移動する
  await page.goto(editHref as string);
  await expect(page).toHaveURL(/\/food-products\/archive/);

  await product
    .getByRole("button", { name: `「${productName}」を保管庫から戻す` })
    .click();
  await expect(
    page.getByText(`「${productName}」を保管庫から戻しました`),
  ).toBeVisible();
  await expect(product).toHaveCount(0);

  await page.goto("/food-products");
  await expect(product.getByRole("link", { name: "編集する" })).toBeVisible();
});

test("プリセットに使われているごはん商品は、理由を表示して保管庫に移さない", async ({
  page,
}) => {
  const productName = `プリセットで使う商品-${Date.now()}`;
  await registerFoodProduct(page, productName);

  await page.goto("/feeding-presets/new");
  await fillAndKeep(
    page.getByLabel("プリセット名"),
    `保管庫のテスト-${Date.now()}`,
  );
  const option = page.getByRole("option", { name: productName });
  await pressUntilVisible(page.getByLabel("商品", { exact: true }), option);
  await option.click();
  await page.getByLabel("与える量（g）").fill("30");
  await page.getByRole("button", { name: "登録する" }).click();
  // dev サーバーが別の画面をコンパイルしているあいだは、保存した後の一覧の表示に時間がかかる
  await expect(page).toHaveURL(/feeding-presets$/, { timeout: 15_000 });

  await page.goto("/food-products");
  const dialog = await openArchiveDialog(page, productName);
  await expect(dialog).toContainText(
    "この商品を使ったプリセットがあるため保管庫に移動できません。",
  );
  await expect(dialog.getByRole("button", { name: "移動する" })).toHaveCount(0);
});

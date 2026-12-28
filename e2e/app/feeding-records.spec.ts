import { expect, test } from "@playwright/test";
import {
  deleteCat,
  openCatRegistration,
  pressUntilVisible,
  waitForViewTransition,
} from "./helpers";

test("複数商品のごはん記録とプリセットからの自動入力ができる", async ({
  page,
}) => {
  const catName = `テスト猫-${Date.now()}`;
  const wetProductName = `ウェットNg-${Date.now()}`;
  const dryProductName = `カリカリNg-${Date.now()}`;
  const presetName = `朝ごはんセット-${Date.now()}`;
  // 一覧の見出し（きょう）を確定させるため、日付は JST の「今日」を使う
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { name: catName })).toBeVisible();

  await page.goto("/food-products/new");
  await page.getByLabel("商品名").fill(wetProductName);
  await page.getByLabel("カロリー（kcal/100g）").fill("90");
  await page.getByLabel("内容量（g）").fill("85");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/food-products$/);

  await page.goto("/food-products/new");
  await page.getByLabel("商品名").fill(dryProductName);
  await page.getByLabel("カロリー（kcal/100g）").fill("380");
  await page.getByLabel("内容量（g）").fill("1500");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/food-products$/);

  await page.goto("/feeding-presets/new");
  await page.getByLabel("プリセット名").fill(presetName);
  await page.getByLabel("商品", { exact: true }).first().click();
  await page.getByRole("option", { name: wetProductName }).click();
  await page.getByLabel("与える量（g）").fill("45");
  await page.getByRole("button", { name: "商品を追加する" }).click();
  await page.getByLabel("商品", { exact: true }).nth(1).click();
  await page.getByRole("option", { name: dryProductName }).click();
  await page.getByLabel("与える量（g）").nth(1).fill("20");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/feeding-presets$/);
  await expect(page.getByText(presetName)).toBeVisible();

  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await page.getByRole("link", { name: "ごはん記録" }).click();
  await page.getByRole("link", { name: "記録する" }).click();

  await page.getByRole("button", { name: presetName }).click();

  await expect(page.getByLabel("与えた量（g）").first()).toHaveValue("45");
  await expect(page.getByLabel("与えた量（g）").nth(1)).toHaveValue("20");

  await page.getByLabel("残した量（g）").first().fill("5");
  await page.getByLabel("日付", { exact: true }).fill(today);
  await page.getByRole("button", { name: "記録する" }).click();

  await expect(page).toHaveURL(/feeding-records$/);
  await expect(
    page.getByRole("heading", { name: "きょう", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(wetProductName)).toBeVisible();
  await expect(page.getByText(dryProductName)).toBeVisible();
  const summary = page.getByLabel("食事の合計（推定）");
  await expect(summary).toContainText("60g");
  await expect(summary).toContainText("112.0kcal");

  await page.getByRole("link", { name: "編集する", exact: true }).click();
  await expect(page.getByLabel("与えた量（g）").first()).toHaveValue("45");
  await expect(page.getByLabel("残した量（g）").first()).toHaveValue("5");
  await page.getByRole("button", { name: "商品 2を削除" }).click();
  await expect(page.getByLabel("与えた量（g）")).toHaveCount(1);
  await page.getByRole("button", { name: "更新する" }).click();
  await expect(page).toHaveURL(/feeding-records$/);
  await expect(summary).toContainText("40g");
  await expect(summary).toContainText("36.0kcal");

  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "キャンセル" })
    .click();
  await expect(summary).toBeVisible();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page.getByText("まだごはん記録がありません。")).toBeVisible();

  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await deleteCat(page, catName);
});

test("あいまいモードのプリセットからごはんを段階で記録し、基準量から食べた量とカロリーを計算できる", async ({
  page,
}) => {
  const catName = `あいまい猫-${Date.now()}`;
  const productName = `あいまい用カリカリ-${Date.now()}`;
  const presetName = `あいまいセット-${Date.now()}`;

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { name: catName })).toBeVisible();

  await page.goto("/food-products/new");
  await page.getByLabel("商品名").fill(productName);
  await page.getByLabel("カロリー（kcal/100g）").fill("380");
  await page.getByLabel("内容量（g）").fill("1500");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/food-products$/);

  await page.goto("/feeding-presets/new");
  await page.getByLabel("プリセット名").fill(presetName);
  await page.getByRole("radio", { name: "あいまいモード" }).click();
  await page.getByLabel("商品", { exact: true }).click();
  await page.getByRole("option", { name: productName }).click();
  await page
    .getByRole("radiogroup", { name: "与える量" })
    .getByText("少なめ", { exact: true })
    .click();
  await page.getByLabel("基準量（g）").fill("50");
  await page.getByLabel("与える量の増減率（%）").fill("10");
  await expect(page.getByText("推定: 与える量 45g")).toBeVisible();
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/feeding-presets$/);
  const preset = page.getByRole("article", { name: presetName });
  await expect(preset.getByText("あいまいモード")).toBeVisible();
  await expect(preset.getByText("少なめ（基準量 50g）")).toBeVisible();

  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await page.getByRole("link", { name: "ごはん記録" }).click();
  await page.getByRole("link", { name: "記録する" }).click();

  // 記録方法は折りたたまれていて、見出しの行に今のモードだけを表示する。プリセットを選ぶと、
  // 閉じたままでもプリセットの記録方法に変わる
  const modeTrigger = page.getByRole("button", {
    name: "記録方法",
    exact: true,
  });
  await expect(modeTrigger).toHaveAttribute("aria-expanded", "false");
  await expect(modeTrigger).toHaveAccessibleDescription("厳格モード");
  // 見出しの文字だけでなく、行の右端の開閉の印を押しても開閉できる。印はボタンの外にあるため、
  // 見出しのボタンの要素ではなく、印のある位置を押す。位置を直接押す操作は押し直されないため、
  // ページ移動のクロスフェードが操作を受け止めているあいだは押さず、終わってから位置を取り直して押す
  // （移った直後に押すと、サーバーが温まって表示が速い回だけクリックが消えて落ちていた）
  const pressChevron = async () => {
    await waitForViewTransition(page);
    const chevron = await page
      .locator("section", { has: modeTrigger })
      .locator("svg")
      .last()
      .boundingBox();
    if (!chevron) {
      throw new Error("記録方法の開閉の印が見つからない");
    }
    await page.mouse.click(
      chevron.x + chevron.width / 2,
      chevron.y + chevron.height / 2,
    );
  };
  await pressChevron();
  await expect(modeTrigger).toHaveAttribute("aria-expanded", "true");
  await pressChevron();
  await expect(modeTrigger).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: presetName }).click();
  await expect(modeTrigger).toHaveAccessibleDescription("あいまいモード");
  await expect(page.getByLabel("与えた量（g）")).toHaveCount(0);
  await expect(
    page
      .getByRole("radiogroup", { name: "与えた量" })
      .getByRole("radio", { name: "少なめ" }),
  ).toBeChecked();
  await page
    .getByRole("radiogroup", { name: "残した量" })
    .getByText("少し残し", { exact: true })
    .click();
  await expect(
    page.getByText("推定: 与えた量 45g・残した量 2.3g"),
  ).toBeVisible();

  // 商品を足すと、その商品の基準量は空になる。記録方法を閉じたまま送ろうとしても、開いて空の欄を示す
  await page.getByRole("button", { name: "商品を追加する" }).click();
  await expect(modeTrigger).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "記録する" }).click();
  await expect(modeTrigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator('input[name="items.1.baseAmount"]')).toBeFocused();
  await page.getByRole("button", { name: "商品 2を削除" }).click();
  await page.getByRole("button", { name: "記録する" }).click();

  await expect(page).toHaveURL(/feeding-records$/);
  // フォームにも商品の名前があるため、一覧に切り替わってから確かめる
  await expect(
    page.getByRole("heading", { name: "ごはん記録", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(productName)).toBeVisible();
  await expect(page.getByText("あいまいモード")).toBeVisible();
  await expect(page.getByText("少なめ", { exact: true })).toBeVisible();
  await expect(page.getByText("少し残し", { exact: true })).toBeVisible();
  // 基準量 50g の「少なめ」（45g）から 5% を残した 42.75g と、その 380kcal/100g
  const totals = page.getByLabel("食事の合計（推定）");
  await expect(totals.getByText("42.8g")).toBeVisible();
  await expect(totals.getByText("162.5kcal")).toBeVisible();
  await expect(page.getByText("ごはんの推移")).toBeVisible();

  await page.getByRole("link", { name: "編集する", exact: true }).click();
  const approximateMode = page.getByRole("radio", { name: "あいまいモード" });
  await pressUntilVisible(modeTrigger, approximateMode);
  await expect(approximateMode).toBeChecked();
  await expect(page.getByLabel("基準量（g）")).toHaveValue("50");
  await expect(page.getByLabel("与えた量の増減率（%）")).toHaveValue("10");
  await expect(
    page
      .getByRole("radiogroup", { name: "残した量" })
      .getByRole("radio", { name: "少し残し" }),
  ).toBeChecked();

  // 見出しの「?」を押すとヘルプの名前が吹き出しで出て、外側を押すと閉じる。吹き出しを押すとヘルプへ移る
  const help = page.getByRole("button", { name: "記録方法のヘルプ" });
  const helpLink = page.getByRole("link", {
    name: "「厳格モード」「あいまいモード」とは？",
  });
  await pressUntilVisible(help, helpLink);
  await page.getByRole("heading", { name: "食事の日時" }).click();
  await expect(helpLink).toBeHidden();
  await pressUntilVisible(help, helpLink);
  await helpLink.click();
  await expect(page).toHaveURL(/help\/feeding-modes$/);
  await expect(
    page.getByRole("heading", {
      name: "「厳格モード」「あいまいモード」とは？",
    }),
  ).toBeVisible();

  await page.goto("/cats");
  await page.getByRole("heading", { name: catName }).click();
  await deleteCat(page, catName);
});

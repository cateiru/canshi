import { expect, test } from "@playwright/test";
import { deleteCat, openCatRegistration } from "./helpers";

/** 記録の日時と同じ、日本時間の今日の日付 */
function todayInJapan(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

test("タイムラインで、日と月を選んで記録を見返せる", async ({ page }) => {
  const catName = `テスト猫-${Date.now()}`;
  const today = todayInJapan();
  const [year, month, day] = today.split("-").map(Number);
  const lastMonth = new Date(Date.UTC(year, month - 2, 1))
    .toISOString()
    .slice(0, 7);

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { name: catName })).toBeVisible();
  const catPath = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "タイムライン" }).click();
  await expect(
    page.getByRole("heading", { name: `${catName}のタイムライン` }),
  ).toBeVisible();
  await expect(page).toHaveTitle(`${catName}のタイムライン | CANSHI`);
  // メニューから開いたときは、今日を選んだ状態にする
  await expect(
    page.getByText(`${year}年${month}月${day}日の記録がありません。`),
  ).toBeVisible();

  for (const [date, memo] of [
    [today, "今日のシャンプー"],
    [`${lastMonth}-15`, "先月のシャンプー"],
  ]) {
    await page.goto(`${catPath}/shampoo-records/new`);
    await page.getByLabel("実施日").fill(date);
    await page.getByLabel("実施時刻").fill("08:00");
    await page.getByLabel("備考").fill(memo);
    await page.getByRole("button", { name: "記録する" }).click();
    await expect(page).toHaveURL(/shampoo-records$/);
  }

  await page.goto(`${catPath}/timeline`);
  const card = page.getByRole("article");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("今日のシャンプー");
  // 選んでいる日をもう一度押すと、月全体の表示に戻る
  await page
    .getByRole("link", { name: `${day}日の絞り込みを解除`, exact: true })
    .click();
  await expect(page).toHaveURL(`${catPath}/timeline?ym=${today.slice(0, 7)}`);
  await expect(card).toContainText("今日のシャンプー");
  await expect(
    page.getByText(`${year}年${month}月${day}日の記録`),
  ).toBeHidden();

  await page.getByRole("link", { name: "前の月" }).click();
  await expect(page).toHaveURL(`${catPath}/timeline?ym=${lastMonth}`);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("先月のシャンプー");
  await page.getByRole("link", { name: "15日: シャンプー" }).click();
  await expect(page).toHaveURL(
    `${catPath}/timeline?ym=${lastMonth}&date=${lastMonth}-15`,
  );
  await expect(card).toContainText("先月のシャンプー");
  await page.getByRole("link", { name: "14日", exact: true }).click();
  await expect(page.getByText(/月14日の記録がありません。$/)).toBeVisible();
  await expect(card).toHaveCount(0);

  await page.goBack();
  await expect(card).toContainText("先月のシャンプー");
  await page.getByRole("link", { name: "編集する" }).click();
  await expect(page.getByLabel("備考")).toHaveValue("先月のシャンプー");

  await page.goto(catPath);
  await deleteCat(page, catName);
});

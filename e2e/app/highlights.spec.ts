import { expect, test } from "@playwright/test";
import { deleteCat, openCatRegistration } from "./helpers";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 日本時間のきょうから `days` 日前の日付 */
function daysAgo(days: number): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000 - days * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

test("記録からわかったことを、ねこの詳細とハイライトのページで見られる", async ({
  page,
}) => {
  const catName = `テスト猫-${Date.now()}`;
  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { name: catName })).toBeVisible();
  const catPath = new URL(page.url()).pathname;
  const section = page.getByRole("region", { name: "ハイライト" });
  await expect(section).toBeHidden();

  // 間隔は 70 日と 30 日で、ふだんの間隔は 50 日。前回から 100 日たち、「シャンプーの時期」（2 か月）も過ぎている
  for (const days of [200, 130, 100]) {
    await page.goto(`${catPath}/shampoo-records/new`);
    await page.getByLabel("実施日").fill(daysAgo(days));
    await page.getByLabel("実施時刻").fill("10:00");
    await page.getByRole("button", { name: "記録する" }).click();
    await expect(page).toHaveURL(/shampoo-records$/);
  }
  const exceeded = "前回から100日。いつもの間隔より50日長めです。";

  // ハイライトを読めなくても、記録の導線は使える
  const graphql = "**/api/app/graphql";
  await page.route(graphql, (route) =>
    route.request().postData()?.includes("query CatHighlights")
      ? route.abort()
      : route.fallback(),
  );
  await page.goto(catPath);
  const retry = section.getByRole("button", { name: "もう一度読み込む" });
  await expect(retry).toBeVisible();
  await expect(
    page.getByRole("link", { name: "シャンプー記録" }),
  ).toBeVisible();
  await page.unroute(graphql);
  await retry.click();

  // いちばん見てほしいものから並ぶ。「ことしは N 回」が出るかはテストした日で変わるため、枚数は確かめない
  await expect(section.getByRole("article").first()).toContainText(exceeded);

  // すべてを見るページは、直接開いても表示される
  await page.goto(`${catPath}/highlights`);
  await expect(
    page.getByRole("heading", { name: `${catName}のハイライト` }),
  ).toBeVisible();
  await expect(page).toHaveTitle(`${catName}のハイライト | CANSHI`);
  for (const [group, text] of [
    ["いつもとの違い", exceeded],
    ["習慣と傾向", "平均50日ごとに、シャンプーしています。"],
    ["節目と予定", "前回のシャンプーから、100日たちました。"],
  ]) {
    await expect(page.getByRole("region", { name: group })).toContainText(text);
  }
  await expect(
    page.getByRole("heading", { name: "気にしておきたいこと" }),
  ).toBeHidden();

  // カードを押すと、その記録の一覧へ移る
  await page.getByRole("link", { name: exceeded }).click();
  await expect(
    page.getByRole("heading", { name: `${catName}のシャンプー記録` }),
  ).toBeVisible();

  await page.goto(catPath);
  await deleteCat(page, catName);
});

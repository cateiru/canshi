import { expect, test } from "@playwright/test";
import { pageTransitionName } from "../src/features/navigation/pageCrossfade";
import { openCatRegistration, trackViewTransitions } from "./helpers";

test("別のページへ移るとクロスフェードし、同じページの中で表示を変えてもクロスフェードしない", async ({
  page,
}) => {
  const transitions = await trackViewTransitions(page);
  const catName = `テスト猫-${Date.now()}`;

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(
    page.getByRole("heading", { name: catName, exact: true }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/\/cats\/new$/);
  const catPath = new URL(page.url()).pathname;

  // 別のページへ移ると、前のページが薄くなって消え、移った先のページが現れる
  await transitions.clear();
  await page.getByRole("link", { name: "タイムライン" }).click();
  await expect(page).toHaveURL(`${catPath}/timeline`);
  await expect
    .poll(transitions.fadedOut)
    .toEqual([pageTransitionName(catPath)]);
  await expect
    .poll(transitions.fadedIn)
    .toEqual([pageTransitionName(`${catPath}/timeline`)]);

  // 月を送るとカレンダーだけがスライドし、ページはクロスフェードしない
  await transitions.clear();
  await page.getByRole("link", { name: "次の月" }).click();
  await expect(page).toHaveURL(/[?&]ym=/);
  await expect
    .poll(() => transitions.started("new", /^calendar-slide$/))
    .not.toEqual([]);
  expect(await transitions.fadedOut()).toEqual([]);
  expect(await transitions.fadedIn()).toEqual([]);

  await page.goto(catPath);
  await page.getByRole("button", { name: "削除する" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(catName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page).toHaveURL(/\/cats$/);
});

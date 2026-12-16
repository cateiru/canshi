import { expect, test } from "@playwright/test";
import { openCatRegistration, trackViewTransitions } from "./helpers";

test("ねこ一覧で押したねこの画像と名前が、猫の詳細の画像と名前まで動く", async ({
  page,
}) => {
  const transitions = await trackViewTransitions(page);
  const catName = `テスト猫-${Date.now()}`;

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  const catHeading = page.getByRole("heading", { name: catName, exact: true });
  await expect(catHeading).toBeVisible();
  await expect(page).not.toHaveURL(/\/cats\/new$/);
  const catId = new URL(page.url()).pathname.split("/").at(-1);
  const catElements = [`cat-avatar-${catId}`, `cat-name-${catId}`];

  await page
    .getByRole("navigation", { name: "パンくずリスト" })
    .getByRole("link", { name: "ねこ一覧" })
    .click();
  await expect(page).toHaveURL(/\/cats$/);
  await expect(catHeading).toBeVisible();

  await transitions.clear();
  await catHeading.click();
  await expect(page).toHaveURL(`/cats/${catId}`);
  await expect.poll(transitions.moved).toEqual(catElements);

  await page.getByRole("button", { name: "削除する" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(catName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page).toHaveURL(/\/cats$/);
});

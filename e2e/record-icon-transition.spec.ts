import { expect, type Page, test } from "@playwright/test";
import { openCatRegistration } from "./helpers";

/** ページの移動で動いたアイコン（ViewTransition の名前）を、動いた順に記録しておく */
async function trackMovedIcons(page: Page) {
  await page.addInitScript(() => {
    const moved: string[] = [];
    Object.assign(window, { movedIcons: moved });
    document.addEventListener("animationstart", (event) => {
      const name = event.pseudoElement.match(
        /^::view-transition-group\((record-icon-.+)\)$/,
      )?.[1];
      if (name) {
        moved.push(name);
      }
    });
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { movedIcons: string[] }).movedIcons,
    );
}

test("猫の詳細の記録の導線と記録のページのあいだで、アイコンが動く", async ({
  page,
}) => {
  const getMovedIcons = await trackMovedIcons(page);
  const catName = `テスト猫-${Date.now()}`;

  await openCatRegistration(page);
  await page.getByLabel("名前").fill(catName);
  await page.getByRole("button", { name: "登録する" }).click();
  const catHeading = page.getByRole("heading", { name: catName, exact: true });
  await expect(catHeading).toBeVisible();

  await page.getByRole("link", { name: "ごはん記録" }).click();
  await expect(
    page.getByRole("heading", { name: `${catName}のごはん記録` }),
  ).toBeVisible();
  await expect.poll(getMovedIcons).toEqual(["record-icon-feeding-records"]);

  // パンくずで戻ると、逆向きに動く
  await page
    .getByRole("navigation", { name: "パンくずリスト" })
    .getByRole("link", { name: catName })
    .click();
  await expect(catHeading).toBeVisible();
  await expect
    .poll(getMovedIcons)
    .toEqual(["record-icon-feeding-records", "record-icon-feeding-records"]);

  await page.getByRole("button", { name: "削除する" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(catName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page).toHaveURL(/\/cats$/);
});

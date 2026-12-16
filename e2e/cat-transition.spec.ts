import { expect, type Page, test } from "@playwright/test";
import { openCatRegistration } from "./helpers";

/** ページの移動で動いた要素（ViewTransition の名前）を集める */
async function trackMovedElements(page: Page) {
  await page.addInitScript(() => {
    const moved = new Set<string>();
    Object.assign(window, { movedElements: moved });
    document.addEventListener("animationstart", (event) => {
      const name = event.pseudoElement.match(
        /^::view-transition-group\((.+)\)$/,
      )?.[1];
      if (name) {
        moved.add(name);
      }
    });
  });
  return {
    get: () =>
      page.evaluate(() =>
        [
          ...(window as unknown as { movedElements: Set<string> })
            .movedElements,
        ].sort(),
      ),
    clear: () =>
      page.evaluate(() =>
        (
          window as unknown as { movedElements: Set<string> }
        ).movedElements.clear(),
      ),
  };
}

test("ねこ一覧で押したねこの画像と名前が、猫の詳細の画像と名前まで動く", async ({
  page,
}) => {
  const moved = await trackMovedElements(page);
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

  await moved.clear();
  await catHeading.click();
  await expect(page).toHaveURL(`/cats/${catId}`);
  await expect.poll(moved.get).toEqual(catElements);

  await page.getByRole("button", { name: "削除する" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(catName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page).toHaveURL(/\/cats$/);
});

import { expect, type Page, test } from "@playwright/test";
import { openCatRegistration } from "./helpers";

/**
 * ページの移動で動いた要素（ViewTransition の名前）を集める。
 * 返す関数は、前に呼んでから動いた要素の名前を並べて返し、記録を空にする
 */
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

test("ねこ一覧・猫の詳細・記録のページのあいだで、押した要素が移った先まで動く", async ({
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
  const breadcrumb = page.getByRole("navigation", { name: "パンくずリスト" });

  // ねこ一覧 → 猫の詳細：プロフィール画像と名前が動く
  await breadcrumb.getByRole("link", { name: "ねこ一覧" }).click();
  await expect(page).toHaveURL(/\/cats$/);
  await expect(catHeading).toBeVisible();
  await moved.clear();
  await catHeading.click();
  await expect(page).toHaveURL(`/cats/${catId}`);
  await expect
    .poll(moved.get)
    .toEqual([`cat-avatar-${catId}`, `cat-name-${catId}`]);

  // 猫の詳細 → 記録のページ：記録のアイコンが動く
  await moved.clear();
  await page.getByRole("link", { name: "ごはん記録" }).click();
  await expect(
    page.getByRole("heading", { name: `${catName}のごはん記録` }),
  ).toBeVisible();
  await expect.poll(moved.get).toEqual(["record-icon-feeding-records"]);

  // パンくずで戻ると、逆向きに動く
  await moved.clear();
  await breadcrumb.getByRole("link", { name: catName }).click();
  await expect(catHeading).toBeVisible();
  await expect.poll(moved.get).toEqual(["record-icon-feeding-records"]);

  await page.getByRole("button", { name: "削除する" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(catName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page).toHaveURL(/\/cats$/);
});

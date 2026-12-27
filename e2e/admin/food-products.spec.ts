import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { openAdminPage, testAdminPages } from "./pages";

testAdminPages([
  { title: "共通のごはん商品", path: "/food-products" },
  { title: "共通のごはん商品を登録する", path: "/food-products/new" },
]);

test("共通のごはん商品の編集ページの見た目", async ({ page }, testInfo) => {
  await openAdminPage(page, "/food-products/vrt-catalog-1/edit");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "VRTテストフード を編集する",
    }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("共通のごはん商品を登録した結果の見た目", async ({ page }, testInfo) => {
  await openAdminPage(
    page,
    "/food-products?catalogChange=created&product=vrt-catalog-2",
  );
  await expect(page.getByRole("status")).toHaveText(
    "VRTまぐろパウチ を登録しました。",
  );
  await takeSnapshot(page, testInfo);
});

test("共通のごはん商品を検索した結果の見た目", async ({ page }, testInfo) => {
  await openAdminPage(
    page,
    `/food-products?manufacturer=${encodeURIComponent("VRTフーズ")}&q=${encodeURIComponent("まぐろ")}`,
  );
  await expect(page.getByText("3 件中 1 件")).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("共通のごはん商品を削除する前の確認の見た目", async ({
  page,
}, testInfo) => {
  await openAdminPage(
    page,
    `/food-products?manufacturer=${encodeURIComponent("VRTフーズ")}&q=${encodeURIComponent("まぐろ")}`,
  );
  // 確認ダイアログを開くだけで、削除はしない
  await page.getByRole("button", { name: "VRTまぐろパウチを削除する" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "VRTまぐろパウチ を削除しますか？",
  );
  await takeSnapshot(page, testInfo);
});

import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { openAdminPage, testAdminPages } from "./pages";

testAdminPages([
  {
    title: "お問い合わせの一覧ページ",
    path: "/inquiries",
    heading: "お問い合わせ",
  },
  // ユーザーと運営のやりとり、返信のフォーム、解決済み・クローズにする操作、返信後の通知を表示する
  {
    title: "お問い合わせの詳細ページ",
    path: "/inquiries/vrt-inquiry-replied?reply=replied",
    heading: "お問い合わせの詳細",
  },
  // ユーザーが解決済みにしたお問い合わせ。終えた日時を表示し、返信のフォームと終える操作を出さない
  {
    title: "解決済みのお問い合わせの詳細ページ",
    path: "/inquiries/vrt-inquiry-resolved",
    heading: "お問い合わせの詳細",
  },
]);

test("お問い合わせを解決済みにする前の確認の見た目", async ({
  page,
}, testInfo) => {
  await openAdminPage(page, "/inquiries/vrt-inquiry-replied");
  // 確認ダイアログを開くだけで、解決済みにはしない
  await page.getByRole("button", { name: "解決済みにする" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "このお問い合わせを解決済みにしますか？",
  );
  await takeSnapshot(page, testInfo);
});

test("お問い合わせを解決済みにした結果の見た目", async ({ page }, testInfo) => {
  // 書き込みのあとに移動する URL のクエリで、結果の表示を再現する
  await openAdminPage(page, "/inquiries/vrt-inquiry-resolved?close=resolved");
  await expect(page.getByRole("status")).toHaveText("解決済みにしました。");
  await takeSnapshot(page, testInfo);
});

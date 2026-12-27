import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { openAdminPage, testAdminPages } from "./pages";

testAdminPages([
  {
    title: "お知らせの一覧ページ",
    path: "/announcements",
    heading: "お知らせ",
  },
  // 送った直後の結果も表示する
  {
    title: "お知らせの詳細ページ",
    path: "/announcements/vrt-announcement-1?sent=1",
    heading: "お知らせの詳細",
  },
  { title: "お知らせを送る", path: "/announcements/new" },
]);

test("お知らせを送る前の確認の見た目", async ({ page }, testInfo) => {
  // ボタンを押すときにページがスクロールすると、背景の幕がずれて写るため、フォームが収まる高さにする
  await page.setViewportSize({ width: 1280, height: 1200 });
  await openAdminPage(page, "/announcements/new");
  await page
    .getByRole("textbox", { name: "タイトル" })
    .fill("メンテナンスのお知らせ");
  await page
    .getByRole("textbox", { name: "本文" })
    .fill(
      "メンテナンスのため、次の時間は CANSHI を使えません。\n\n7月1日 2:00〜4:00",
    );
  await page.getByText("プッシュ通知で送る", { exact: true }).click();
  // 確認ダイアログを開くだけで、送らない
  await page.getByRole("button", { name: "内容を確かめる" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "このお知らせを、すべてのユーザーに送りますか？",
  );
  await takeSnapshot(page, testInfo);
});

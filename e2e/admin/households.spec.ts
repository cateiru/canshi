import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { openAdminPage, testAdminPages } from "./pages";

testAdminPages([
  { title: "家", path: "/households" },
  // メンバー・猫（メモリーへ移した猫を含む）・まだ使われていない招待と、メンバーの追加のフォームを表示する
  {
    title: "家の詳細",
    path: "/households/vrt-household",
    heading: "VRTの家",
  },
]);

test("家にメンバーを追加した結果の見た目", async ({ page }, testInfo) => {
  await openAdminPage(
    page,
    "/households/vrt-household?memberChange=added&user=vrt-inviter",
  );
  await expect(page.getByRole("status")).toContainText(
    "メンバーに追加しました。",
  );
  await takeSnapshot(page, testInfo);
});

test("家にメンバーを追加できなかった結果の見た目", async ({
  page,
}, testInfo) => {
  await openAdminPage(
    page,
    "/households/vrt-household?memberChange=add-failed&user=vrt-inviter",
  );
  await expect(page.getByRole("alert")).toContainText(
    "メンバーに追加できませんでした",
  );
  await takeSnapshot(page, testInfo);
});

test("家からメンバーを外した結果の見た目", async ({ page }, testInfo) => {
  await openAdminPage(
    page,
    "/households/vrt-invite-household?memberChange=removed&user=vrt-user",
  );
  await expect(page.getByRole("status")).toHaveText(
    "VRTユーザー を VRT招待元の家 から外しました。",
  );
  await takeSnapshot(page, testInfo);
});

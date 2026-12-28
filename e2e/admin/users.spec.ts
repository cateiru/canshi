import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { openAdminPage, testAdminPages } from "./pages";

testAdminPages([
  { title: "ユーザー", path: "/users" },
  // ログイン中の端末（シードのセッション）と、所属する家を表示する
  { title: "ユーザーの詳細", path: "/users/vrt-inviter", heading: "VRT招待者" },
]);

test("すべての端末からログアウトさせた結果の見た目", async ({
  page,
}, testInfo) => {
  await openAdminPage(page, "/users/vrt-inviter?loggedOut=1");
  await expect(page.getByRole("status")).toHaveText(
    "VRT招待者 をすべての端末からログアウトさせました。",
  );
  await takeSnapshot(page, testInfo);
});

test("ユーザーの権限を変えた結果の見た目", async ({ page }, testInfo) => {
  await openAdminPage(page, "/users/vrt-inviter?roleChange=updated");
  await expect(page.getByRole("status")).toHaveText(
    "VRT招待者 の権限を一般にしました。",
  );
  await takeSnapshot(page, testInfo);
});

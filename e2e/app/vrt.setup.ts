import { expect, test } from "@playwright/test";
import { executeSql, fillAndKeep } from "./helpers";
import { VRT_MEMBER_AUTH, VRT_OWNER_AUTH } from "./vrt-users";

test("VRT専用データを用意してオーナーと一般メンバーでログインする", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await executeSql({ file: "e2e/fixtures/vrt-app-seed.sql" });

  for (const { email, storageState } of [
    { email: "vrt-inviter@example.com", storageState: VRT_OWNER_AUTH },
    { email: "vrt-member@example.com", storageState: VRT_MEMBER_AUTH },
  ]) {
    const context = await browser.newContext({ baseURL });
    try {
      const page = await context.newPage();
      await page.goto("/login");
      await fillAndKeep(page.getByLabel("メールアドレス（開発用）"), email);
      await page.getByRole("button", { name: "ログイン", exact: true }).click();
      await expect(page).not.toHaveURL(/\/login/);
      await context.storageState({ path: storageState });
    } finally {
      await context.close();
    }
  }
});

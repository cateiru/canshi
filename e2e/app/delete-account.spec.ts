import { type Browser, expect, test } from "@playwright/test";
import { TOUR_COOKIE_NAME } from "../../src/features/tour/domain/tourCookie";
import { executeSql, fillAndKeep, pressUntilVisible } from "./helpers";

/** 共有の e2e ユーザーを消さないよう、このテスト専用の新しいユーザーでログインする */
async function loginAs(browser: Browser, baseURL: string, email: string) {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/login");
  await fillAndKeep(page.getByLabel("メールアドレス（開発用）"), email);
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  // はじめてログインしたときのモーダルを出さない
  await context.clearCookies({ name: TOUR_COOKIE_NAME });

  const graphql = async (query: string, variables = {}) => {
    const response = await context.request.post("/api/app/graphql", {
      data: { query, variables },
      headers: { Origin: baseURL },
    });
    const { data, errors } = await response.json();
    expect(errors).toBeUndefined();
    return data;
  };
  return { context, page, graphql };
}

type LoggedIn = Awaited<ReturnType<typeof loginAs>>;

async function createHousehold({ graphql }: LoggedIn, name: string) {
  const data = await graphql(
    "mutation ($name: String!) { createHousehold(input: { name: $name }) { household { id } } }",
    { name },
  );
  return data.createHousehold.household.id as string;
}

test("自分だけの家は消し、家族のいる家は引き継いで、アカウントを削除できる", async ({
  browser,
  baseURL,
}) => {
  const suffix = Date.now();
  const email = `e2e-delete-account-${suffix}@example.com`;
  const me = await loginAs(browser, baseURL as string, email);
  // 公開するまでは、管理者だけが使える（#1053）。権限は管理画面（別の Worker）で変えるため、D1 で直す
  await executeSql(`UPDATE users SET role = 'admin' WHERE email = '${email}'`);
  const family = await loginAs(
    browser,
    baseURL as string,
    `e2e-delete-account-family-${suffix}@example.com`,
  );
  await family.graphql(
    'mutation { updateViewer(input: { name: "家族" }) { viewer { id } } }',
  );

  const soloId = await createHousehold(me, "仕事場");
  await me.graphql(
    "mutation ($input: CreateCatInput!) { createCat(input: $input) { cat { id } } }",
    { input: { householdId: soloId, name: "くろ", sex: "MALE" } },
  );
  const sharedId = await createHousehold(me, "わが家");
  const invitation = await me.graphql(
    "mutation ($id: ID!) { createHouseholdInvitation(householdId: $id) { path } }",
    { id: sharedId },
  );
  await family.graphql(
    "mutation ($token: String!) { acceptHouseholdInvitation(token: $token) { household { id } } }",
    { token: invitation.createHouseholdInvitation.path.split("/").at(-1) },
  );

  await me.page.goto("/settings/account");
  await me.page.getByRole("link", { name: "アカウントを削除" }).click();
  await expect(me.page).toHaveURL("/settings/account/delete");
  await expect(
    me.page.getByRole("region", { name: "一緒に削除される家" }),
  ).toContainText("ねこ 1 匹と、記録・写真もすべて");

  const dialog = me.page.getByRole("dialog", {
    name: "アカウントを削除しますか？",
  });
  await pressUntilVisible(
    me.page.getByRole("button", { name: "アカウントを削除" }),
    dialog,
  );
  await expect(dialog.getByRole("listitem")).toHaveText([
    "仕事場：ねこ 1 匹と、記録・写真も削除",
    "わが家：「家族」がオーナーになる",
  ]);
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(me.page).toHaveURL(/\/login$/);

  const { households } = await family.graphql(
    "{ households { name viewerRole members { name } } }",
  );
  expect(households).toEqual([
    { name: "わが家", viewerRole: "OWNER", members: [{ name: "家族" }] },
  ]);

  // 同じメールアドレスでログインし直すと、新しいユーザーになる
  const again = await loginAs(browser, baseURL as string, email);
  expect(await again.graphql("{ households { id } }")).toEqual({
    households: [],
  });
  for (const { context } of [me, family, again]) {
    await context.close();
  }
});

test("公開するまでは、管理者ではないユーザーに、アカウントの削除を出さない", async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await loginAs(
    browser,
    baseURL as string,
    `e2e-delete-account-member-${Date.now()}@example.com`,
  );
  await page.goto("/settings/account");
  await expect(
    page.getByRole("button", { name: "ログアウト", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "アカウントを削除" }),
  ).toHaveCount(0);

  await page.goto("/settings/account/delete");
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
  await context.close();
});

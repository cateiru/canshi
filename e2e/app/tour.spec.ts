import { expect, type Page, test } from "@playwright/test";
import { DEVELOPMENT_LOGIN_EMAIL } from "../../src/features/auth/domain/loginOptions";
import { TOUR_COOKIE_NAME } from "../../src/features/tour/domain/tourCookie";
import { fillAndKeep, skipWelcomeModal } from "./helpers";

// はじめてガイドは、はじめてログインしたユーザーに出るため、保存済みのセッションを使わず、
// 毎回新しいユーザーでログインする（`next dev` の `/login` は入力したメールアドレスでログインする）
test.use({ storageState: { cookies: [], origins: [] } });

function guideOf(page: Page) {
  return page.getByRole("region", { name: "はじめてガイド" });
}

/**
 * ガイドのパネルのボタンを押し、押したあとの表示になるまで待つ。
 * ハイドレーション前に押すと反応しないため、表示が変わるまで押し直す
 */
async function pressInGuide(page: Page, name: string, after: string) {
  const guide = guideOf(page);
  const button = guide.getByRole("button", { name, exact: true });
  await expect(async () => {
    if (await button.isVisible()) {
      await button.click();
    }
    await expect(guide.getByText(after)).toBeVisible({ timeout: 2000 });
  }).toPass();
}

function welcomeOf(page: Page) {
  return page.getByRole("dialog", {
    name: "アカウントを作成いただきありがとうございます！",
  });
}

/** 新しいユーザーでログインする。ウェルカムモーダルが出たところで止める */
async function signUp(page: Page) {
  await page.goto("/login");
  await fillAndKeep(
    page.getByLabel("メールアドレス（開発用）"),
    `e2e-tour-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
  );
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/cats$/);
  await expect(welcomeOf(page)).toBeVisible();
}

/** 新しいユーザーでログインし、ウェルカムモーダルで「もっていない」を選んでガイドをはじめる */
async function loginAsNewUser(page: Page) {
  await signUp(page);
  await skipWelcomeModal(page);
}

test("はじめてログインするとウェルカムモーダルが出て、招待 URL を持っていなければガイドをはじめる", async ({
  page,
}) => {
  await signUp(page);
  const welcome = welcomeOf(page);
  await expect(
    welcome.getByText("とつぜんですが、招待URLはお持ちですか？"),
  ).toBeVisible();
  // ウェルカムモーダルのあいだは、ガイドのパネルを出さない
  await expect(guideOf(page)).toHaveCount(0);

  // Escape キーでは閉じない
  await page.keyboard.press("Escape");
  await expect(welcome).toBeVisible();

  await skipWelcomeModal(page);
  await expect(guideOf(page).getByText("ステップ 1 / 4")).toBeVisible();

  // 選んだあとは、ページを開き直してもウェルカムモーダルは出ない
  await page.reload();
  await expect(welcomeOf(page)).toHaveCount(0);
  await expect(guideOf(page)).toBeVisible();
});

test("ウェルカムモーダルで招待 URL を入力すると、招待のページへ移り、ガイドははじめない", async ({
  page,
}) => {
  await signUp(page);
  const welcome = welcomeOf(page);
  const invitationDialog = page.getByRole("dialog", {
    name: "もっている招待URLを入力してください",
  });
  // ハイドレーション前に押すと反応しないため、入力画面に変わるまで押し直す
  await expect(async () => {
    if (await welcome.isVisible()) {
      await welcome.getByRole("button", { name: "もっている" }).click();
    }
    await expect(invitationDialog).toBeVisible({ timeout: 2000 });
  }).toPass();

  // 招待 URL の形でなければ、エラーを出してモーダルのまま
  const input = invitationDialog.getByRole("textbox", { name: "招待URL" });
  await fillAndKeep(input, "https://example.com/cats");
  await invitationDialog.getByRole("button", { name: "適用" }).click();
  await expect(
    invitationDialog.getByText(/招待URLの形式が正しくありません/),
  ).toBeVisible();

  // 右上の ✕ を押すと、もっているかどうかの選択に戻る
  await invitationDialog.getByRole("button", { name: "閉じる" }).click();
  await expect(welcome).toBeVisible();
  await welcome.getByRole("button", { name: "もっている" }).click();

  await fillAndKeep(
    invitationDialog.getByRole("textbox", { name: "招待URL" }),
    "http://localhost:3000/invitations/e2e-welcome-token",
  );
  await invitationDialog.getByRole("button", { name: "適用" }).click();
  await expect(page).toHaveURL(/\/invitations\/e2e-welcome-token$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // 招待のページから離れても、ウェルカムモーダルもガイドも出ない
  await page.goto("/cats");
  await expect(
    page.getByRole("heading", { name: "ねこ一覧", level: 1 }),
  ).toBeVisible();
  await expect(welcomeOf(page)).toHaveCount(0);
  await expect(guideOf(page)).toHaveCount(0);
});

test("招待 URL から新しく登録すると、招待のページでお礼だけを出し、閉じてもガイドははじめない", async ({
  page,
}) => {
  // ログインしていない状態で招待 URL を開くと、ログイン画面へ移り、ログイン後に招待のページへ戻る
  await page.goto("/invitations/e2e-invited-welcome-token");
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);
  await fillAndKeep(
    page.getByLabel("メールアドレス（開発用）"),
    `e2e-tour-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
  );
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/invitations\/e2e-invited-welcome-token$/);

  // 招待 URL を持っているかは聞かず、お礼と右上の ✕ だけを出す
  const welcome = welcomeOf(page);
  await expect(welcome).toBeVisible();
  await expect(welcome.getByText(/招待URLはお持ちですか/)).toHaveCount(0);
  await expect(welcome.getByRole("button")).toHaveCount(1);
  await expect(guideOf(page)).toHaveCount(0);

  // ハイドレーション前に押すと反応しないため、閉じるまで押し直す
  await expect(async () => {
    if (await welcome.isVisible()) {
      await welcome.getByRole("button", { name: "閉じる" }).click();
    }
    await expect(welcome).toBeHidden({ timeout: 2000 });
  }).toPass();
  // 招待のページのまま、招待の案内が見える
  await expect(page).toHaveURL(/\/invitations\/e2e-invited-welcome-token$/);
  await expect(page.getByText("この招待 URL は使えません。")).toBeVisible();
  // 閉じたらガイドの Cookie を消す（モーダルは、消すのを待たずに閉じる）
  await expect
    .poll(async () =>
      (await page.context().cookies()).some(
        (cookie) => cookie.name === TOUR_COOKIE_NAME,
      ),
    )
    .toBe(false);

  // 開き直しても、ほかのページへ移っても、お礼のモーダルもガイドも出ない
  await page.reload();
  await expect(page.getByText("この招待 URL は使えません。")).toBeVisible();
  await expect(welcomeOf(page)).toHaveCount(0);
  await page.goto("/cats");
  await expect(
    page.getByRole("heading", { name: "ねこ一覧", level: 1 }),
  ).toBeVisible();
  await expect(welcomeOf(page)).toHaveCount(0);
  await expect(guideOf(page)).toHaveCount(0);
});

test("はじめてログインすると、家の作成からごはんの時間・プリセットまで順に案内する", async ({
  page,
}) => {
  // 登録画面を 5 つ続けて開くため、`next dev` が各ページをはじめてコンパイルするときは時間がかかる
  test.slow();
  await loginAsNewUser(page);
  const guide = guideOf(page);

  // ステップ 1：家の作成。家がないうちはスキップできない
  await expect(guide.getByText("ステップ 1 / 4")).toBeVisible();
  await expect(
    guide.getByRole("heading", { name: "家を作成しましょう" }),
  ).toBeVisible();
  await expect(guide.getByRole("button", { name: "スキップする" })).toHaveCount(
    0,
  );

  await guide.getByRole("link", { name: "家の作成へ進む" }).click();
  await expect(page).toHaveURL(/\/settings\/households\/new$/);
  await expect(
    guide.getByText("家の名前を入力して「家を作成する」を押してください。"),
  ).toBeVisible();
  await fillAndKeep(
    page.getByRole("textbox", { name: "家の名前" }),
    "ガイドで作成した家",
  );
  await page.getByRole("button", { name: "家を作成する" }).click();
  await expect(page).toHaveURL(/\/settings\/households\/[^/]+$/);
  await expect(
    guide.getByRole("heading", { name: "家の準備ができました" }),
  ).toBeVisible();

  // ステップ 2：ねこの登録。登録画面へ移り、作成した家が選ばれている
  await pressInGuide(page, "次へ：ねこの登録", "ステップ 2 / 4");
  await expect(page).toHaveURL(/\/cats\/new\?householdId=/);

  // ステップ 3・4：登録せずにスキップできる
  await pressInGuide(page, "スキップする", "ステップ 3 / 4");
  await expect(page).toHaveURL(/\/food-products\/add\?householdId=/);
  await pressInGuide(page, "スキップする", "ステップ 4 / 4");
  await expect(page).toHaveURL(
    /\/settings\/households\/[^/]+\/feeding-schedules$/,
  );
  const checklist = guide.getByRole("listitem");
  await expect(
    guide.getByRole("link", { name: "ごはんプリセットを設定する" }),
  ).toHaveAttribute("href", /^\/feeding-presets\/new\?householdId=/);
  await expect(
    checklist.filter({ hasText: "ごはんの時間" }).getByText("（未登録）"),
  ).toBeAttached();

  // ごはんの時間を登録すると、チェックリストにチェックが付く
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(
    checklist.filter({ hasText: "ごはんの時間" }).getByText("（登録済み）"),
  ).toBeAttached();
  await expect(
    guide.getByRole("link", { name: "ごはんの時間を確認する" }),
  ).toBeVisible();

  // 完了の案内を閉じると、パネルが消える
  await pressInGuide(page, "ガイドを完了する", "準備ができました");
  await guide.getByRole("button", { name: "ガイドを閉じる" }).click();
  await expect(guide).toBeHidden();
  await page.reload();
  await expect(guide).toBeHidden();
});

test("ガイドはいつでもやめられ、ヘルプから続きを再開できる", async ({
  page,
}) => {
  await loginAsNewUser(page);
  const guide = guideOf(page);

  // 家を作成したところでやめる
  await guide.getByRole("link", { name: "家の作成へ進む" }).click();
  await fillAndKeep(
    page.getByRole("textbox", { name: "家の名前" }),
    "ガイドを再開する家",
  );
  await page.getByRole("button", { name: "家を作成する" }).click();
  await expect(
    guide.getByRole("heading", { name: "家の準備ができました" }),
  ).toBeVisible();
  await guide.getByRole("button", { name: "ガイドをやめる" }).click();
  await expect(guide).toBeHidden();
  await expect(
    page.getByText(
      "はじめてガイドをやめました。ヘルプからいつでも再開できます。",
    ),
  ).toBeVisible();

  // ヘルプからはじめると、まだ登録していないねこの登録から再開する
  await page.goto("/help");
  await page.getByRole("button", { name: "ガイドをはじめる" }).click();
  await expect(page).toHaveURL(/\/cats\/new\?householdId=/);
  await expect(guide.getByText("ステップ 2 / 4")).toBeVisible();
  await expect(
    guide.getByText("名前などを入力して「登録する」を押してください。"),
  ).toBeVisible();
});

test("同じブラウザで別のユーザーに切り替えると、前のユーザーのガイドは出ない", async ({
  page,
}) => {
  await loginAsNewUser(page);
  await expect(guideOf(page)).toBeVisible();

  // ログアウトせずにセッションの Cookie だけを消し、ガイドの Cookie が残った状態で
  // 既存のユーザー（e2e のユーザー）としてログインし直す
  await page.context().clearCookies({ name: "canshi-session" });
  await page.goto("/login");
  await fillAndKeep(
    page.getByLabel("メールアドレス（開発用）"),
    DEVELOPMENT_LOGIN_EMAIL,
  );
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/cats/);
  await expect(guideOf(page)).toHaveCount(0);
});

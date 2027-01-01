import { expect, test } from "@playwright/test";
import { skipWelcomeModal } from "./helpers";

// ログイン前の状態を確認するため、保存済みのセッションを使わない
test.use({ storageState: { cookies: [], origins: [] } });

/** ログイン画面の URL（`/settings/login` などパスの途中に `/login` を含むページとは区別する） */
const LOGIN_PAGE_URL = /^https?:\/\/[^/]+\/login(\?|$)/;

test("未ログインでページを開くとログイン画面にリダイレクトされ、ログイン後に元のページへ戻る", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fsettings$/);
  await expect(
    page.getByRole("button", { name: "ログイン", exact: true }),
  ).toBeVisible();
  // 未ログインではヘッダーの通知・設定へのリンクを出さない
  await expect(
    page.getByRole("link", { name: "設定", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "ログイン", exact: true }).click();

  await expect(page).toHaveURL(/\/settings$/);
  await expect(
    page.getByRole("heading", { name: "設定", exact: true }),
  ).toBeVisible();
});

test("未ログインでもログイン画面から見た目設定を開いて変えられ、ログイン後は元のページへ戻る", async ({
  page,
}) => {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fnotifications$/);
  await page.getByRole("link", { name: /見た目設定/ }).click();
  await expect(page).toHaveURL(
    "/settings/appearance?callbackUrl=%2Fnotifications",
  );
  await expect(
    page.getByRole("heading", { name: "見た目設定", exact: true }),
  ).toBeVisible();

  const html = page.locator("html");
  await page.getByRole("radio", { name: "特大", exact: true }).click();
  await expect(html).toHaveAttribute("data-font-size", "xlarge");
  await expect
    .poll(async () =>
      (await page.context().cookies()).map(({ name, value }) =>
        [name, value].join("="),
      ),
    )
    .toContain("canshi-font-size=xlarge");

  // パンくずからログイン画面へ戻ると、変えた文字の大きさで表示される
  await page
    .getByRole("navigation", { name: "パンくずリスト" })
    .getByRole("link", { name: "ログイン" })
    .click();
  await expect(page).toHaveURL("/login?callbackUrl=%2Fnotifications");
  await expect(html).toHaveAttribute("data-font-size", "xlarge");

  // 見た目設定を行き来しても、ログイン後の遷移先は失われない
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/notifications$/);
});

test("未ログインでもログイン画面から利用規約・プライバシーポリシーを開け、ログイン後は元のページへ戻る", async ({
  page,
}) => {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fnotifications$/);
  // フッターにも利用規約へのリンクがあるため、遷移先を引き継ぐ同意の文（main の中）のリンクを開く
  await page
    .getByRole("main")
    .getByRole("link", { name: "利用規約", exact: true })
    .click();
  await expect(page).toHaveURL("/terms?callbackUrl=%2Fnotifications");
  await expect(
    page.getByRole("heading", { level: 1, name: "利用規約" }),
  ).toBeVisible();

  // 本文のリンクでプライバシーポリシーへ移っても、ログイン後の遷移先は失われない
  await page
    .getByRole("region", { name: /（個人情報の取り扱い）/ })
    .getByRole("link", { name: "プライバシーポリシー" })
    .click();
  await expect(page).toHaveURL("/privacy?callbackUrl=%2Fnotifications");
  await expect(
    page.getByRole("heading", { level: 1, name: "プライバシーポリシー" }),
  ).toBeVisible();

  // パンくずからログイン画面へ戻っても、ログイン後の遷移先は失われない
  await page
    .getByRole("navigation", { name: "パンくずリスト" })
    .getByRole("link", { name: "ログイン" })
    .click();
  await expect(page).toHaveURL("/login?callbackUrl=%2Fnotifications");
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/notifications$/);
});

test("DB にないセッションの Cookie ではログインしたことにならない", async ({
  page,
  baseURL,
}) => {
  // Cookie の有無ではなく、D1 のセッションと照合して判定する
  await page.context().addCookies([
    { name: "canshi-session", value: "forged-session-token", url: baseURL },
    { name: "canshi-refresh", value: "forged-refresh-token", url: baseURL },
  ]);

  await page.goto("/food-products");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Ffood-products$/);

  const media = await page.request.get("/media/unknown-asset", {
    maxRedirects: 0,
  });
  expect(media.status()).toBe(401);
});

test("未ログインでは API・メディアに 401 を返す", async ({ request }) => {
  const media = await request.get("/media/unknown-asset", {
    maxRedirects: 0,
  });
  expect(media.status()).toBe(401);

  const upload = await request.post("/api/media/uploads", { maxRedirects: 0 });
  expect(upload.status()).toBe(401);
});

test("PWA の manifest はログインなしで取得できる", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(200);
});

test("robots.txt はログインなしで取得でき、ヘルプ・規約だけをクロールさせる", async ({
  request,
}) => {
  const response = await request.get("/robots.txt", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/plain");

  const body = await response.text();
  expect(body).toContain("Allow: /help\n");
  expect(body).toContain("Allow: /terms\n");
  expect(body).toContain("Allow: /privacy\n");
  expect(body).toContain("Disallow: /\n");
  // 先に一致した行を使うクローラーのため、Allow を Disallow: / より先に書く
  expect(body.indexOf("Allow: /privacy")).toBeLessThan(
    body.indexOf("Disallow: /\n"),
  );
  expect(body).toMatch(/^Sitemap: https?:\/\/[^/]+\/sitemap\.xml$/m);
});

test("sitemap.xml はログインなしで取得でき、ヘルプ・規約を載せる", async ({
  request,
}) => {
  const response = await request.get("/sitemap.xml", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("xml");

  const body = await response.text();
  expect(body).toMatch(/<loc>https?:\/\/[^/<]+\/help<\/loc>/);
  expect(body).toMatch(/<loc>https?:\/\/[^/<]+\/help\/feeding-modes<\/loc>/);
  expect(body).toMatch(/<loc>https?:\/\/[^/<]+\/terms<\/loc>/);
  expect(body).toMatch(/<loc>https?:\/\/[^/<]+\/privacy<\/loc>/);
});

test("ログアウトするとログイン画面に戻り、ページを開けなくなる", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);

  const tokenCookies = (await page.context().cookies()).filter((cookie) =>
    ["canshi-session", "canshi-refresh"].includes(cookie.name),
  );
  expect(tokenCookies).toHaveLength(2);

  await page.goto("/settings/account");
  // 端末一覧にもほかの端末の「ログアウト」ボタンが並ぶため、「ログアウト」の欄の中から押す
  await page
    .getByRole("region", { name: "ログアウト", exact: true })
    .getByRole("button", { name: "ログアウト", exact: true })
    .click();
  // ログイン画面の URL は `/login` を含むほかのページと区別するため、パス全体で比べる
  await expect(page).toHaveURL(LOGIN_PAGE_URL);

  await page.goto("/cats");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fcats$/);

  // ログアウトでセッションを DB から削除するため、ログアウト前の Cookie を
  // 持ち出して使い回してもログインしたことにならない
  await page.context().addCookies(tokenCookies);
  await page.goto("/cats");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fcats$/);
});

test("セッショントークンの期限が切れても、ログインし直さずに続けて使える", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  const readTokens = async () =>
    Object.fromEntries(
      (await page.context().cookies())
        .filter(({ name }) => /^canshi-(session|refresh)$/.test(name))
        .map(({ name, value }) => [name, value]),
    );
  const before = await readTokens();

  // 期限が切れたブラウザと同じく、セッショントークンだけがない状態にする。画面を開くと複数のリクエストが
  // 同時に送られ、どれも同じリフレッシュトークンで作り直そうとする
  await page.context().clearCookies({ name: "canshi-session" });
  await page.goto("/settings/account");
  await expect(
    page.getByRole("row").filter({ hasText: "この端末" }),
  ).toHaveCount(1);

  const after = await readTokens();
  expect(after["canshi-session"]).toBeTruthy();
  expect(after["canshi-session"]).not.toBe(before["canshi-session"]);
  expect(after["canshi-refresh"]).not.toBe(before["canshi-refresh"]);

  // 新しいトークンで、続けて使える
  await page.goto("/cats");
  await expect(page).toHaveURL(/\/cats$/);
  expect(await readTokens()).toEqual(after);
});

test("すべての端末からログアウトすると、ほかの端末のセッションも使えなくなる", async ({
  browser,
  page,
}) => {
  // 共有の e2e ユーザーのセッションを消すと並行して動くほかのテストが失敗するため、
  // このテスト専用のメールアドレスでログインする
  const email = "e2e-logout-all-devices@example.com";
  const login = async (target: typeof page) => {
    await target.goto("/login?callbackUrl=%2Fsettings%2Faccount");
    await target.getByLabel("メールアドレス（開発用）").fill(email);
    await target.getByRole("button", { name: "ログイン", exact: true }).click();
    await expect(target).toHaveURL(/\/settings\/account$/);
  };

  // 別の端末として、Cookie を共有しない別のコンテキストでもログインしておく
  const otherDevice = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const otherPage = await otherDevice.newPage();
  await login(otherPage);
  await login(page);

  await page
    .getByRole("button", { name: "すべての端末からログアウト" })
    .click();
  await page
    .getByRole("dialog", { name: "すべての端末からログアウトしますか？" })
    .getByRole("button", { name: "すべての端末からログアウト" })
    .click();
  await expect(page).toHaveURL(LOGIN_PAGE_URL);

  await otherPage.goto("/cats");
  await expect(otherPage).toHaveURL(/\/login\?callbackUrl=%2Fcats$/);
  await otherDevice.close();
});

test("ログイン中の端末の一覧から、ほかの端末をログアウトさせられる", async ({
  browser,
  page,
}) => {
  // 共有の e2e ユーザーのセッションを消すと並行して動くほかのテストが失敗するため、
  // このテスト専用のメールアドレスでログインする
  const email = "e2e-logout-session@example.com";
  const login = async (target: typeof page) => {
    await target.goto("/login?callbackUrl=%2Fsettings%2Faccount");
    await target.getByLabel("メールアドレス（開発用）").fill(email);
    await target.getByRole("button", { name: "ログイン", exact: true }).click();
    await expect(target).toHaveURL(/\/settings\/account$/);
  };

  // 別の端末として、iPhone の Safari の User-Agent を送る別のコンテキストでもログインしておく
  const otherDevice = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  });
  const otherPage = await otherDevice.newPage();
  await login(otherPage);
  await login(page);

  const sessions = page
    .getByRole("table", { name: "ログイン中の端末" })
    .getByRole("row");
  // 前回までの実行で残ったセッションも並ぶため、件数ではなく行の中身で確かめる
  await expect(sessions.filter({ hasText: "この端末" })).toHaveCount(1);
  await expect(
    sessions.filter({ hasText: "この端末" }).getByRole("button"),
  ).toHaveCount(0);
  const otherSession = sessions.filter({ hasText: "iPhone・Safari" }).first();
  // 最終アクセス日の列に日付を表示する
  await expect(otherSession.getByRole("cell").first()).toHaveText(
    /^\d{4}-\d{2}-\d{2}$/,
  );

  const iphoneCount = await sessions
    .filter({ hasText: "iPhone・Safari" })
    .count();
  await otherSession.getByRole("button", { name: "ログアウト" }).click();
  await page
    .getByRole("dialog", { name: "端末をログアウトしますか？" })
    .getByRole("button", { name: "ログアウト" })
    .click();
  await expect(
    page.getByText("「iPhone・Safari」をログアウトしました"),
  ).toBeVisible();
  await expect(sessions.filter({ hasText: "iPhone・Safari" })).toHaveCount(
    iphoneCount - 1,
  );

  // ログアウトさせた端末はページを開けなくなり、この端末はログインしたまま
  await otherPage.goto("/cats");
  await expect(otherPage).toHaveURL(/\/login\?callbackUrl=%2Fcats$/);
  await page.goto("/cats");
  await expect(page).toHaveURL(/\/cats$/);
  await otherDevice.close();
});

test("別のメールアドレスでログインすると、別のユーザーになる", async ({
  page,
}) => {
  // e2e では Auth0 を設定しないため、`/login` は開発用のログインになる
  // （Cloudflare Access を通さず、入力したメールアドレスでログインする）
  // 毎回新しいユーザーにする（ローカルの D1 に前回のユーザーが残っていても、同じ結果になるように）
  await page.goto("/login?callbackUrl=%2Fsettings%2Faccount%2Fprofile");
  await page
    .getByLabel("メールアドレス（開発用）")
    .fill(`e2e-another-user-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/account\/profile$/);
  // はじめてログインしたユーザーにはウェルカムモーダルが出るため、「もっていない」を選んで閉じる
  // （ねこ一覧へ移るため、プロフィールの画面を開き直す）
  await skipWelcomeModal(page);
  await page.goto("/settings/account/profile");

  // 新しく作ったユーザーは、メールアドレスから名前を作らない
  await expect(page.getByRole("textbox", { name: "名前" })).toHaveValue(
    "ユーザー",
  );
  // 家に所属していないため、e2e のユーザーの家（オーナーの家）は見えない
  await page.goto("/settings/households");
  await expect(
    page.getByRole("link").filter({ hasText: "あなたはオーナー" }),
  ).toHaveCount(0);
});

test("ログイン画面のフッターから、ログインしていなくてもヘルプを開ける", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByRole("navigation", { name: "フッター" })
    .getByRole("link", { name: "ヘルプ" })
    .click();
  await expect(page).toHaveURL("/help");
  await expect(
    page.getByRole("heading", { level: 1, name: "ヘルプ" }),
  ).toBeVisible();
});

test("フッターから、ログインしていなくても利用規約・プライバシーポリシーを開け、ログイン後の遷移先も失われない", async ({
  page,
}) => {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fnotifications$/);
  const footerNav = page.getByRole("navigation", { name: "フッター" });

  // 遷移先は、ブラウザで動き出してからリンクに入る
  const terms = footerNav.getByRole("link", { name: "利用規約" });
  await expect(terms).toHaveAttribute(
    "href",
    "/terms?callbackUrl=%2Fnotifications",
  );
  await terms.click();
  await expect(page).toHaveURL("/terms?callbackUrl=%2Fnotifications");
  await expect(
    page.getByRole("heading", { level: 1, name: "利用規約" }),
  ).toBeVisible();

  await footerNav.getByRole("link", { name: "プライバシーポリシー" }).click();
  await expect(page).toHaveURL("/privacy?callbackUrl=%2Fnotifications");
  await expect(
    page.getByRole("heading", { level: 1, name: "プライバシーポリシー" }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "パンくずリスト" })
    .getByRole("link", { name: "ログイン" })
    .click();
  await expect(page).toHaveURL("/login?callbackUrl=%2Fnotifications");
});

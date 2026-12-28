import type { Page } from "@playwright/test";
import { unsubscribePagePath } from "../../src/features/email-notifications/domain/unsubscribe";
import {
  DEVELOPMENT_UNSUBSCRIBE_SECRET,
  signUnsubscribeToken,
} from "../../src/features/email-notifications/infrastructure/unsubscribeToken";
import { DEFAULT_PERMISSIONS } from "../../src/features/external-access/domain/permissionRules";
import {
  getHelpTopic,
  HELP_CATEGORIES,
  helpHref,
} from "../../src/features/help/topics";
import { createPng } from "../../src/features/media/testing/createPng";
import type { TourPosition } from "../../src/features/tour/domain/tour";
import {
  encodeTourCookie,
  TOUR_COOKIE_NAME,
} from "../../src/features/tour/domain/tourCookie";
import { expect, takeSnapshot, test } from "../vrt-snapshot";
import {
  fillAndKeep,
  moveMouseAway,
  pressUntilVisible,
  showFixedText,
  skipWelcomeModal,
} from "./helpers";
import { openMcpConsentPage } from "./mcpConsent";
import { VRT_MEMBER_AUTH, VRT_OWNER_AUTH } from "./vrt-users";

// ビジュアルリグレッションテスト (reg-suit)。
//
// 猫データに依存するページは、実行日時に依存しない固定フィクスチャ
// (e2e/fixtures/vrt-seed.sql) を使って対象にする。ローカルで実行する場合は
// `pnpm db:migrate:local && pnpm vrt:seed` を先に実行してフィクスチャを
// 投入しておくこと（VRT のワークフロー（.github/workflows/vrt.yml）の vrt ジョブでは自動的に
// 実行される）。PR では、メインアプリに関わるファイルを変えたときだけ実行する（同じワークフローの
// changes ジョブで判定する。管理画面・LP などのパッケージや docs だけの変更では実行しない）。
//
// - EMPTY_CAT: どの記録も登録していない猫。各記録一覧の「何もないケース」用
// - CAT: 各記録種別を1件ずつ登録した猫。「データがあるケース」用。
//   掃除記録の対象・服薬予定はそれぞれ2件登録し、1件だけ実績なしにすることで、
//   ネストした一覧ページの「データがある/何もない」の両方をこの1匹で再現する。
//   メモは日付ありと日付なしを1件ずつ登録し、一覧で両方のカードを撮る
// - BUSY_CAT: 同じ日に5種類の記録を登録した猫。タイムラインのカレンダーで1日のアイコンが
//   表示上限を超えて「+1」になるケース用
//   水の記録は 51 件登録し、記録一覧のページング（1 ページ 50 件）の表示にも使う
// - APPROXIMATE_CAT: あいまいモードのごはん記録だけを登録した猫。ごはん記録一覧・
//   タイムラインのあいまいモード表示用。きょう・きのうの記録もあり、一覧の日付の見出しにも使う
// - MEMORIAL_CAT: メモリー（思い出）へ移した猫。記録の追加・編集の導線を出さない表示と、
//   タイムラインをメモリーへ移した日で区切る表示用
//
// 以下は対象外 (意図的な除外):
// - "/release-notes" : release-notes.json を追記するたびに差分が出るため、同じ表示を
//   固定のダミーデータで描く "/dev/release-notes" を代わりに撮る
// - 通院記録・掃除記録の「データがあるケース」に表示されるカレンダーグラフは
//   直近365日のヒートマップで実行日時に依存するため、その部分だけ ignoreSelectors
//   で除外している（ページ自体は対象にする）

const EMPTY_CAT = "vrt-cat-empty";
const CAT = "vrt-cat-populated";
const BUSY_CAT = "vrt-cat-busy";
const APPROXIMATE_CAT = "vrt-cat-approximate";
const MEMORIAL_CAT = "vrt-cat-memorial";
const YM = "2024-06";

// CAT の誕生日（フィクスチャの生年月日 2015-04-01 と同じ 4/1）に実行すると、猫一覧・猫の詳細で
// お祝いのモーダル（BirthdayCelebration）が開き、スクリーンショットに写り込んだり
// 以降の操作を遮ったりする。この端末ではお祝い済みとして localStorage に記録しておき、
// 実行日に関わらずモーダルが開かないようにする（キーは `birthdayCelebratedStorageKey` と同じ形式）
test.beforeEach(async ({ page }) => {
  await page.addInitScript((catId) => {
    const years = new Date().getFullYear() - 2015;
    try {
      window.localStorage.setItem(
        `canshi:birthday-celebrated:${catId}:yearly:${years}`,
        "vrt",
      );
    } catch {
      // localStorage が使えないページ（about:blank など）では何もしない
    }
  }, CAT);
});

test("オフラインページの見た目", async ({ page }, testInfo) => {
  await page.goto("/offline");
  await expect(
    page.getByRole("heading", { name: "オフラインです" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test.describe("ログインページ", () => {
  // ログイン済みだと元のページへリダイレクトされるため、保存済みのセッションを使わない
  test.use({ storageState: { cookies: [], origins: [] } });

  test("ログインページの見た目", async ({ page }, testInfo) => {
    await page.goto("/login");
    // 開いてから、開発用のログインの欄に切り替わる
    await expect(page.getByLabel("メールアドレス（開発用）")).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  // `next dev` では Auth0 を設定しないため、/login は開発用のログインになる。Auth0 でログインするときの
  // ボタンとエラーの表示は、同じ中身を描く開発用ページ（src/app/dev/login-page）で撮る
  for (const [name, query] of [
    ["", ""],
    ["メールアドレスの確認が済んでいないとき", "?error=unverified-email"],
    ["ログインできなかったとき", "?error=1"],
  ]) {
    test(`ログインページ（Auth0${name ? `・${name}` : ""}）の見た目`, async ({
      page,
    }, testInfo) => {
      await page.goto(`/dev/login-page${query}`);
      await expect(
        page.getByRole("button", { name: "ログイン・新規登録" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo);
    });
  }
});

// ヘルプの記事は、ログイン中だけ手順に自分の家・ねこの画面への導線を出す（上の「ヘルプ「…」の見た目」）。
// ログインしていないときの、導線のない見た目を撮る
test.describe("ログインしていないときのヘルプ", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("ヘルプ「ねこの登録方法」（ログインしていないとき）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto(helpHref("add-cat"));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: getHelpTopic("add-cat").title,
      }),
    ).toBeVisible();
    await loadAllImages(page);
    await takeSnapshot(page, testInfo);
  });
});

// 利用規約・プライバシーポリシーは新規登録の前に読めるよう、ログインしていなくても見られる。ログイン画面から
// 開いたときの見た目（パンくずがログイン画面へ戻る）を撮る。ログイン中の見た目はパンくずだけが違う
test.describe("ログインしていないときの利用規約", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("プライバシーポリシー（ログインしていないとき）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/privacy");
    await expect(
      page.getByRole("heading", { level: 1, name: "プライバシーポリシー" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("プライバシーポリシーの差分（ログインしていないとき）の見た目", async ({
    page,
  }, testInfo) => {
    // 次の改定で中身が変わらないよう、日付を付けた URL を撮る
    await page.goto("/privacy/changes/2026-12-28");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "プライバシーポリシーの差分",
      }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("利用規約（ログインしていないとき）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/terms");
    await expect(
      page.getByRole("heading", { level: 1, name: "利用規約" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("利用規約の差分（ログインしていないとき）の見た目", async ({
    page,
  }, testInfo) => {
    // 次の改定で中身が変わらないよう、日付を付けた URL を撮る
    await page.goto("/terms/changes/2027-01-07");
    await expect(
      page.getByRole("heading", { level: 1, name: "利用規約の差分" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

// お知らせのメールから開くページ。ログインしていなくても、URL のトークンのユーザーのメールを止められる
test.describe("メールの配信停止のページ", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("見た目", async ({ page }, testInfo) => {
    // シードでメールでの通知をオンにしているユーザー（e2e/fixtures/vrt-seed.sql の email_subscriptions）
    const token = await signUnsubscribeToken(
      "vrt-user",
      DEVELOPMENT_UNSUBSCRIBE_SECRET,
    );
    await page.goto(unsubscribePagePath(token));
    await expect(
      page.getByRole("button", { name: "メールでの通知を止める" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("止めた後の見た目", async ({ page }, testInfo) => {
    const token = await signUnsubscribeToken(
      "vrt-unsubscribed-user",
      DEVELOPMENT_UNSUBSCRIBE_SECRET,
    );
    await page.goto(unsubscribePagePath(token));
    await expect(
      page.getByText("メールでの通知は止まっています。"),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("使えないリンクの見た目", async ({ page }, testInfo) => {
    await page.goto(unsubscribePagePath("vrt-invalid-token"));
    await expect(page.getByText("このリンクは使えません。")).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

// フィクスチャのユーザーは、はじめてガイドのステップをすべて登録済みのため、ガイドをはじめる欄は出ない
// （出る見た目は「はじめてガイド」の「ヘルプ一覧（ガイドをはじめる欄）の見た目」で撮る）
test("ヘルプ一覧ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/help");
  await expect(
    page.getByRole("heading", { level: 1, name: "ヘルプ" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// ホーム画面への追加を勧めるバナー（src/features/pwa/InstallAppBanner.tsx）は、ホーム画面から
// 開いていないときに画面の下に出る。iOS は追加方法のヘルプへのリンク、Android はその場で追加する
// ボタンを出す。スマートフォンの UA と画面の大きさで撮る
test.describe("ホーム画面への追加のバナー", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("ホーム画面への追加のバナー（iOS）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/help");
    await expect(page.getByRole("link", { name: "追加方法" })).toBeVisible();
    // 画面に固定して出すため、ページ全体ではなく見えている範囲を撮る
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test.describe("Android", () => {
    test.use({
      userAgent:
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
    });

    test("ホーム画面への追加のバナー（Android）の見た目", async ({
      page,
    }, testInfo) => {
      await page.goto("/help");
      await expect(
        page.getByRole("heading", { level: 1, name: "ヘルプ" }),
      ).toBeVisible();
      // ブラウザがインストールできると判断したときに発火するイベントは、撮影のブラウザでは
      // 発火しないため、同じイベントを発火してバナーを出す。ハイドレーション前に発火すると
      // 受け取られないため、出るまで繰り返す
      const installButton = page.getByRole("button", { name: "追加する" });
      await expect(async () => {
        await page.evaluate(() => {
          window.dispatchEvent(
            Object.assign(new Event("beforeinstallprompt"), {
              prompt: async () => {},
              userChoice: new Promise(() => {}),
            }),
          );
        });
        await expect(installButton).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 30_000 });
      await takeSnapshot(page, testInfo, { fullPage: false });
    });
  });
});

/**
 * ページ内の画像をすべて読み込む。ヘルプのスクリーンショットは遅延読み込みのため、
 * ページ全体を撮っても画面の外の画像は読み込まれず、空の枠のまま写ってしまう
 */
async function loadAllImages(page: Page) {
  await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) {
      image.loading = "eager";
    }
    await Promise.all(images.map((image) => image.decode()));
  });
}

// ヘルプの記事はすべて撮る（記事の一覧は src/features/help/topics.ts）。
// スクリーンショットの画像（`pnpm help:screenshots`）を撮り直すと、記事のページにも差分が出る
for (const topic of HELP_CATEGORIES.flatMap((category) => category.topics)) {
  test(`ヘルプ「${topic.title}」の見た目`, async ({ page }, testInfo) => {
    await page.goto(helpHref(topic.slug));
    await expect(
      page.getByRole("heading", { level: 1, name: topic.title }),
    ).toBeVisible();
    await loadAllImages(page);
    await takeSnapshot(page, testInfo);
  });
}

async function fixCatListAges(page: Page) {
  // 固定フィクスチャの年齢とお迎えからの期間は撮影日で変わる。
  // 既存のベースラインを撮影した 2026-09-22 の表示に揃える。
  const catDetails = page
    .getByRole("heading", { name: "VRTテスト猫", exact: true })
    .locator("..");
  const age = catDetails.getByText(/^\d+歳(?:\d+ヶ月)?$/);
  const timeSinceAdoption = catDetails.getByText(
    /^お迎えから\d+年(?:\d+ヶ月)?$/,
  );
  await expect(age).toBeVisible();
  await expect(timeSinceAdoption).toBeVisible();
  await showFixedText(age, "11歳5ヶ月");
  await showFixedText(timeSinceAdoption, "お迎えから11年3ヶ月");
}

test("猫一覧ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/cats");
  await expect(page.getByRole("heading", { name: "ねこ一覧" })).toBeVisible();
  await fixCatListAges(page);
  await takeSnapshot(page, testInfo);
});

test("猫一覧の「追加する」メニューを開いたときの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/cats");
  await fixCatListAges(page);
  const menu = page.getByRole("menu");
  await pressUntilVisible(page.getByRole("button", { name: "追加する" }), menu);
  await expect(
    menu.getByRole("menuitem", { name: "ねこを登録する" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "家を作成する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("トップページ（ねこが2匹以上いるユーザー）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/cats$/);
  await fixCatListAges(page);
  await takeSnapshot(page, testInfo);
});

test.describe("トップページ（ねこがいないユーザー）", () => {
  test.use({ storageState: VRT_MEMBER_AUTH });

  test("ねこ一覧に移るときの見た目", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/cats$/);
    await expect(page.getByRole("heading", { name: "ねこ一覧" })).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

test.describe("トップページ（ねこが1匹いるユーザー）", () => {
  test.use({ storageState: VRT_OWNER_AUTH });

  test("ねこの詳細に移るときの見た目", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/cats\/vrt-cat-media$/);
    await expect(
      page.getByRole("heading", { name: "VRTメディア猫", exact: true }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

test("猫登録ページの生まれた月が未入力のときの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/cats/new");
  const precision = page.getByLabel("生年月日のわかる範囲");
  const yearMonth = page.getByRole("option", { name: "年月のみ" });
  await fillAndKeep(
    page.getByRole("textbox", { name: "名前", exact: true }),
    "VRT登録猫",
  );
  await pressUntilVisible(precision, yearMonth);
  await yearMonth.click();
  await fillAndKeep(page.getByLabel("生まれた年（西暦）"), "2020");
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByText("生まれた月を選択してください")).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("猫登録ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/cats/new");
  await expect(
    page.getByRole("heading", { name: "ねこを登録する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはん商品一覧ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/food-products");
  await expect(
    page.getByRole("heading", { name: "ごはん商品一覧" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはん商品登録ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/food-products/new");
  await expect(
    page.getByRole("heading", { name: "ごはん商品を登録する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはん商品の編集ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/food-products/vrt-food-1/edit");
  await expect(
    page.getByRole("heading", { name: "VRTテストフードを編集する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはん商品の登録方法の選択ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/food-products/add?householdId=vrt-household");
  await expect(
    page.getByRole("link", { name: /共通のごはん商品から探す/ }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 「VRT」で検索し、家に追加済みの商品（追加済み）・追加した後に保管庫へ移した商品（保管庫から戻す）・
// 未追加の商品（追加する）を並べる。
// 最後に、探している商品をお問い合わせからリクエストするリンクを置く
test("共通のごはん商品の検索ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/food-products/search?householdId=vrt-household&q=VRT");
  await expect(
    page.getByRole("article", { name: "VRTまぐろパウチ" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("article", { name: "VRTテストフード" })
      .getByText("追加済み"),
  ).toBeVisible();
  await expect(
    page
      .getByRole("article", { name: "VRTキトンフード" })
      .getByText("保管庫から戻す"),
  ).toBeVisible();
  await expect(
    page.getByText("探している商品が見つかりませんか？"),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 見つからなかったときの空の状態と、その条件でお問い合わせから共通のごはん商品をリクエストするリンク
test("共通のごはん商品の検索で見つからなかったときの見た目", async ({
  page,
}, testInfo) => {
  await page.goto(
    `/food-products/search?householdId=vrt-household&q=${encodeURIComponent("VRTにない商品")}`,
  );
  await expect(
    page.getByRole("link", { name: "お問い合わせからリクエストする" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはんプリセット一覧ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/feeding-presets");
  await expect(
    page.getByRole("heading", { name: "ごはんプリセット一覧" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 家の詳細設定から開いたときは、その家の商品・プリセットだけを表示し、
// パンくずに家の設定と家の名前が入る
test("家の設定から開いたごはん商品一覧ページの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/food-products?householdId=vrt-household");
  await expect(
    page.getByRole("heading", { name: "ごはん商品一覧" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "パンくずリスト" })
      .getByRole("link", { name: "VRTの家", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// フィクスチャの商品はごはん記録・プリセットに使われているため、削除の代わりに理由を表示する
test("使われているごはん商品の削除ダイアログの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/food-products?householdId=vrt-household");
  const dialog = page.getByRole("dialog", { name: "商品の削除" });
  // ハイドレーションの前に押すと開かないため、開くまで押し直す
  await pressUntilVisible(
    page
      .getByRole("article", { name: "VRTテストフード" })
      .getByRole("button", { name: "削除する" }),
    dialog,
  );
  await expect(
    dialog.getByText("この商品を使ったごはん記録があるため削除できません。"),
  ).toBeVisible();
  await takeSnapshot(page, testInfo, { fullPage: false });
});

// フィクスチャの商品はプリセットに使われているため、保管庫に移せない理由を表示する
test("プリセットに使われているごはん商品の保管庫への移動ダイアログの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/food-products?householdId=vrt-household");
  const dialog = page.getByRole("dialog", { name: "保管庫に移動" });
  await pressUntilVisible(
    page
      .getByRole("article", { name: "VRTテストフード" })
      .getByRole("button", { name: "保管庫に移動する" }),
    dialog,
  );
  await expect(
    dialog.getByText(
      "この商品を使ったプリセットがあるため保管庫に移動できません。",
    ),
  ).toBeVisible();
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("ごはん商品の保管庫ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/food-products/archive?householdId=vrt-household");
  await expect(
    page.getByRole("article", { name: "VRTキトンフード" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("家の設定から開いたごはんプリセット一覧ページの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/feeding-presets?householdId=vrt-household");
  await expect(
    page.getByRole("heading", { name: "ごはんプリセット一覧" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "パンくずリスト" })
      .getByRole("link", { name: "VRTの家", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// フィクスチャ投入後は food_products が1件存在するため、このページは
// 「先に商品を登録してください」の分岐ではなく、実際の登録フォームの分岐を表示する
test("ごはんプリセット登録ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/feeding-presets/new");
  await expect(
    page.getByRole("heading", { name: "ごはんプリセットを登録する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 記録方法を「あいまいモード」に切り替え、与える量が段階の選択肢になった状態を撮る。
// 保存はしないため、フィクスチャのデータは変わらない
test("ごはんプリセット登録ページ（あいまいモード）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/feeding-presets/new");
  await expect(
    page.getByRole("heading", { name: "ごはんプリセットを登録する" }),
  ).toBeVisible();
  await page.getByRole("radio", { name: "あいまいモード" }).click();
  await expect(
    page.getByRole("radiogroup", { name: "与える量" }).first(),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

for (const { id, mode, name } of [
  { id: "vrt-preset-strict", mode: "厳格モード", name: "VRT朝ごはん" },
  { id: "vrt-preset-approximate", mode: "あいまいモード", name: "VRTおやつ" },
]) {
  test(`ごはんプリセットの編集ページ（${mode}）の見た目`, async ({
    page,
  }, testInfo) => {
    await page.goto(`/feeding-presets/${id}/edit`);
    await expect(
      page.getByRole("heading", { name: "ごはんプリセットを編集する" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "プリセット名" }),
    ).toHaveValue(name);
    await takeSnapshot(page, testInfo);
  });
}

test("プリセットの削除ダイアログの見た目", async ({ page }, testInfo) => {
  await page.goto("/feeding-presets");
  const preset = page.getByRole("article", { name: "VRT朝ごはん" });
  await pressUntilVisible(
    preset.getByRole("button", { name: "削除する" }),
    page.getByRole("dialog", { name: "プリセットの削除" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("設定ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "設定", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test.describe("アカウント設定", () => {
  // 端末一覧のログイン日時は実行日時になるため除外する
  test.use({ ignoreSelectors: ['[class*="loggedInAt"]'] });

  test("アカウント設定ページの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/account");
    await expect(
      page.getByRole("heading", { level: 1, name: "アカウント設定" }),
    ).toBeVisible();
    // 管理者だけに出る欄は、ほかの欄の後から出る
    await expect(
      page.getByRole("region", { name: "アカウントの削除" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

test.describe("アカウントの削除（オーナー）", () => {
  test.use({ storageState: VRT_OWNER_AUTH });

  test("自分だけの家と、引き継ぐ家があるときの見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/settings/account/delete");
    await expect(
      page.getByRole("region", { name: "一緒に削除される家" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("アカウントを削除する確認の見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/account/delete");
    await pressUntilVisible(
      page.getByRole("button", { name: "アカウントを削除" }),
      page.getByRole("dialog", { name: "アカウントを削除しますか？" }),
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test.describe("アカウントの削除（メンバー）", () => {
  test.use({ storageState: VRT_MEMBER_AUTH });

  test("自動で抜ける家だけがあるときの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/account/delete");
    await expect(
      page.getByRole("region", { name: "自動で抜ける家" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

test.describe("ログイン中の端末の確認ダイアログ", () => {
  // この端末のログイン日時だけを固定し、別の端末はフィクスチャの日時を表示する。
  test.use({ storageState: VRT_OWNER_AUTH });

  test.beforeEach(async ({ page }) => {
    await page.goto("/settings/account");
    const currentDevice = page.getByRole("row").filter({ hasText: "この端末" });
    await expect(currentDevice).toBeVisible();
    // ページの最後にあり、端末の一覧より後に出る。出る前にスクロールすると、止まる位置が変わる
    await expect(
      page.getByRole("link", { name: "アカウントを削除" }),
    ).toBeVisible();
    await showFixedText(
      currentDevice.getByRole("cell").first(),
      "2024-06-03 09:00",
    );
  });

  test("すべての端末からログアウトする確認の見た目", async ({
    page,
  }, testInfo) => {
    // 押すときのスクロールでは、押し直した回数によって止まる位置が変わるため、先に決まった位置へ動かす
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await pressUntilVisible(
      page.getByRole("button", { name: "すべての端末からログアウト" }),
      page.getByRole("dialog", {
        name: "すべての端末からログアウトしますか？",
      }),
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("別の端末をログアウトする確認の見た目", async ({ page }, testInfo) => {
    const devices = page.getByRole("table", { name: "ログイン中の端末" });
    await pressUntilVisible(
      devices.getByRole("button", { name: "ログアウト", exact: true }),
      page.getByRole("dialog", { name: "端末をログアウトしますか？" }),
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test("外部接続ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/external-connections");
  await expect(
    page.getByRole("heading", { level: 1, name: "外部接続" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 発行したトークンのダイアログを撮るときは実際にトークンを発行するため、一覧の撮影と重ならないよう
// 直列にし、撮影後に発行したトークンを削除して元に戻す
test.describe("APIトークン", () => {
  test.describe.configure({ mode: "serial" });

  test("APIトークンページの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/api-tokens");
    await expect(
      page.getByRole("heading", { level: 1, name: "APIトークン" }),
    ).toBeVisible();
    // フィクスチャの、期限内・期限なし・期限切れのトークンが並ぶ
    await expect(page.getByRole("region", { name: /^トークン「/ })).toHaveCount(
      3,
    );
    await takeSnapshot(page, testInfo);
  });

  test("APIトークンの削除のダイアログの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/api-tokens");
    const dialog = page.getByRole("dialog", {
      name: "トークンを削除しますか？",
    });
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await page
          .getByRole("region", { name: "トークン「体重計との連携」" })
          .getByRole("button", { name: "削除" })
          .click();
      }
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("APIトークンの許可する範囲ページの見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/settings/api-tokens/vrt-api-token-active");
    await expect(
      page.getByRole("heading", { level: 1, name: "体重計との連携" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("APIトークンの発行ページの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/api-tokens/new");
    await expect(
      page.getByRole("heading", { level: 1, name: "APIトークンを発行する" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  /** 発行ページで、有効期限に「期限なし」を選ぶ */
  async function selectUnlimited(page: Page) {
    await page.goto("/settings/api-tokens/new");
    const option = page.getByRole("option", { name: "期限なし" });
    // ハイドレーションの前に押すと開かないため、開くまで押し直す
    await expect(async () => {
      if (!(await option.isVisible())) {
        await page.getByRole("button", { name: /有効期限/ }).click();
      }
      await expect(option).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await option.click();
    await expect(
      page.getByText("期限なしのトークンは、削除するまで使い続けられます"),
    ).toBeVisible();
  }

  test("APIトークンの発行ページ（期限なしを選んだケース）の見た目", async ({
    page,
  }, testInfo) => {
    await selectUnlimited(page);
    // 選んだ後に有効期限の欄に残るフォーカスとホバーの表示を外す
    await page.getByRole("button", { name: /有効期限/ }).blur();
    await page.mouse.move(0, 0);
    await takeSnapshot(page, testInfo);
  });

  test("発行したAPIトークンのダイアログの見た目", async ({
    page,
  }, testInfo) => {
    const tokenName = "VRTのAPIトークン";
    await selectUnlimited(page);
    await fillAndKeep(page.getByLabel("トークンの名前"), tokenName);
    await page.getByRole("button", { name: "トークンを発行する" }).click();
    const dialog = page.getByRole("dialog", { name: "トークンを発行しました" });
    const tokenField = dialog.getByRole("textbox", { name: "API トークン" });
    await expect(tokenField).toHaveValue(/^canshi_/);

    try {
      // トークンは発行のたびに変わるため、固定の値に置き換えて撮る
      await tokenField.evaluate((element: HTMLInputElement) => {
        element.value = "canshi_vrt-api-token";
      });
      await takeSnapshot(page, testInfo, { fullPage: false });
    } finally {
      await dialog.getByRole("button", { name: "閉じる" }).click();
      const issued = page.getByRole("region", {
        name: `トークン「${tokenName}」`,
      });
      const deleteDialog = page.getByRole("dialog", {
        name: "トークンを削除しますか？",
      });
      await expect(async () => {
        if (!(await deleteDialog.isVisible())) {
          await issued.getByRole("button", { name: "削除" }).click();
        }
        await expect(deleteDialog).toBeVisible({ timeout: 1_000 });
      }).toPass();
      await deleteDialog.getByRole("button", { name: "削除する" }).click();
      await expect(issued).toHaveCount(0);
    }
  });
});

// 未発行・発行したダイアログ・発行済みを順に撮るため直列にし、最後に停止して未発行に戻す
test.describe("カレンダー連携", () => {
  test.describe.configure({ mode: "serial" });

  const issueButton = (page: Page) =>
    page.getByRole("button", { name: "URL を発行する" });

  /**
   * 発行日時・最後に読んだ日時は撮るたびに変わるため、固定の値に置き換える。ダイアログの後ろにも
   * 写るため、マスク（ダイアログの上にも塗られる）ではなく文字を置き換える
   */
  async function fixFeedDates(page: Page) {
    const dates = page.locator('[class*="details"] dd');
    await expect(dates).toHaveCount(2);
    for (const date of await dates.all()) {
      await showFixedText(date, "2026-12-04 12:00");
    }
  }

  /** 発行済みなら停止して、未発行に戻す（前の実行が途中で止まったときのため） */
  async function stopIfIssued(page: Page) {
    const stopButton = page.getByRole("button", { name: "停止する" });
    const stopDialog = page.getByRole("dialog", {
      name: "カレンダーとの連携を停止しますか？",
    });
    await expect(issueButton(page).or(stopButton)).toBeVisible();
    if (await issueButton(page).isVisible()) {
      return;
    }
    await expect(async () => {
      if (!(await stopDialog.isVisible())) {
        await stopButton.click();
      }
      await expect(stopDialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await stopDialog.getByRole("button", { name: "停止する" }).click();
    await expect(issueButton(page)).toBeVisible();
  }

  test("カレンダー連携ページ（未発行）の見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/calendar");
    await expect(
      page.getByRole("heading", { level: 1, name: "カレンダー連携" }),
    ).toBeVisible();
    await stopIfIssued(page);
    await takeSnapshot(page, testInfo);
  });

  test("発行したカレンダーの URL のダイアログの見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/settings/calendar");
    await stopIfIssued(page);
    const dialog = page.getByRole("dialog", { name: "URL を発行しました" });
    // ハイドレーションの前に押すと発行されないため、ダイアログが開くまで押し直す
    await expect(async () => {
      if (await issueButton(page).isVisible()) {
        await issueButton(page).click();
      }
      await expect(dialog).toBeVisible({ timeout: 2_000 });
    }).toPass();
    const urlField = dialog.getByRole("textbox", { name: "カレンダーの URL" });
    await expect(urlField).toHaveValue(/\/calendar\/[A-Za-z0-9_-]{43}\.ics$/);

    // 発行すると、ダイアログの後ろのページが発行済みの表示に変わる。モーダルの外は読み上げの対象から
    // 外れる（今の React Aria は inert、以前は aria-hidden）ため、隠れた要素も含めて探す
    await expect(
      page.getByRole("button", { name: "URL を作り直す", includeHidden: true }),
    ).toBeVisible();
    await fixFeedDates(page);
    // URL は発行のたびに変わるため、固定の値に置き換えて撮る。後ろのページが変わるときに描き直されて元の値に戻るため、
    // 変わり終わってから置き換える
    await urlField.evaluate((element: HTMLInputElement) => {
      element.value = "https://canshi.app/calendar/vrt-calendar-feed-token.ics";
    });
    await takeSnapshot(page, testInfo, { fullPage: false });
    await dialog.getByRole("button", { name: "閉じる" }).click();
  });

  test("カレンダー連携ページ（発行済み）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/settings/calendar");
    await expect(
      page.getByRole("button", { name: "URL を作り直す" }),
    ).toBeVisible();
    await fixFeedDates(page);
    await takeSnapshot(page, testInfo);
  });

  test("カレンダーの URL の作り直しのダイアログの見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/settings/calendar");
    const dialog = page.getByRole("dialog", { name: "URL を作り直しますか？" });
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await page.getByRole("button", { name: "URL を作り直す" }).click();
      }
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await fixFeedDates(page);
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("カレンダー連携の停止のダイアログの見た目", async ({
    page,
  }, testInfo) => {
    await page.goto("/settings/calendar");
    const dialog = page.getByRole("dialog", {
      name: "カレンダーとの連携を停止しますか？",
    });
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await page.getByRole("button", { name: "停止する" }).click();
      }
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await fixFeedDates(page);
    await takeSnapshot(page, testInfo, { fullPage: false });
    // 未発行に戻す
    await dialog.getByRole("button", { name: "停止する" }).click();
    await expect(issueButton(page)).toBeVisible();
  });
});

test("AIとの接続ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/ai-connections");
  await expect(
    page.getByRole("heading", { level: 1, name: "AIとの接続" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("AIとの接続を解除する確認ダイアログの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/settings/ai-connections");
  const connection = page.getByRole("region", { name: "ChatGPTとの接続" });
  await pressUntilVisible(
    connection.getByRole("button", { name: "解除", exact: true }),
    page.getByRole("dialog", { name: "接続を解除しますか？" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("AIとの接続の読み取る範囲ページの見た目", async ({ page }, testInfo) => {
  // e2e/fixtures/vrt-seed.sql の接続
  await page.goto("/settings/ai-connections/vrtGrant");
  await expect(
    page.getByRole("heading", { level: 1, name: "ChatGPT" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("AIとの接続の読み取る範囲ページ（詳細な設定を開いたケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/settings/ai-connections/vrtGrant");
  const details = page.getByRole("button", { name: "VRTの家の詳細な設定" });
  // ハイドレーションの前に押すと開かないため、開くまで押し直す
  await expect(async () => {
    if ((await details.getAttribute("aria-expanded")) !== "true") {
      await details.click();
    }
    await expect(details).toHaveAttribute("aria-expanded", "true", {
      timeout: 1_000,
    });
  }).toPass();
  await page.getByRole("button", { name: "VRTテスト猫", exact: true }).click();
  await expect(
    page.getByRole("group", { name: "VRTテスト猫の記録" }),
  ).toBeVisible();
  // クリックしたままだと開閉ボタンにホバーの背景が付くかどうかが実行ごとに変わるため、マウスを外す
  await page.mouse.move(0, 0);
  await takeSnapshot(page, testInfo);
});

test("AIとの接続の読み取る範囲ページ（ねこの行にカーソルを合わせたケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/settings/ai-connections/vrtGrant");
  const details = page.getByRole("button", { name: "VRTの家の詳細な設定" });
  // ハイドレーションの前に押すと開かないため、開くまで押し直す
  await expect(async () => {
    if ((await details.getAttribute("aria-expanded")) !== "true") {
      await details.click();
    }
    await expect(details).toHaveAttribute("aria-expanded", "true", {
      timeout: 1_000,
    });
  }).toPass();
  // ホバーの背景と右の「読む」「書く」のチェックボックスの間が空いていることを撮る
  const catTrigger = page.getByRole("button", {
    name: "VRTテスト猫",
    exact: true,
  });
  await catTrigger.hover();
  await expect(catTrigger).toHaveAttribute("data-hovered", "true");
  await takeSnapshot(page, testInfo);
});

test("MCP の同意画面の見た目", async ({ page }, testInfo) => {
  // 許可するボタンが画面より下にあると出る案内（下のテストで撮る）が、撮影で画面を伸ばすあいだに出たり消えたり
  // するため、はじめから全体が入る高さにする
  await page.setViewportSize({ width: 1280, height: 1100 });
  // はじめて接続するアプリとして、何も許可していない状態と案内を撮る
  await openMcpConsentPage(page, {
    householdName: "VRTの家",
    catNames: ["VRTテスト猫", "VRTメディア猫"],
  });
  await expect(page.getByRole("button", { name: "許可する" })).toBeVisible();
  await expect(page.getByText(/まだ何も許可していません/)).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test.describe("MCP の同意画面（許可するボタンが画面より下にあるケース）", () => {
  // 許可する範囲がどれだけあっても許可するボタンが画面より下になるよう、狭い画面で撮る
  test.use({ viewport: { width: 390, height: 600 } });

  test("MCP の同意画面（許可するボタンへの案内）の見た目", async ({
    page,
  }, testInfo) => {
    // 前に接続したアプリとして、一部を許可した状態で開く
    await openMcpConsentPage(page, {
      householdName: "VRTの家",
      catNames: ["VRTテスト猫", "VRTメディア猫"],
      permissions: {
        ...DEFAULT_PERMISSIONS,
        readableHouseholdIds: ["house"],
        readableCatIds: ["cat-0"],
        readableRecordTypes: { "cat-0": ["feeding", "weight"] },
      },
    });
    await expect(
      page.getByRole("button", { name: "許可するボタンへ" }),
    ).toBeVisible();
    // 画面に見えている範囲だけを撮る（全体を撮ると許可するボタンが画面に入り、案内が消える）
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test("プロフィールの編集ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/account/profile");
  await expect(
    page.getByRole("heading", { level: 1, name: "プロフィールを編集する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("プロフィールの名前が空欄のときの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/account/profile");
  await fillAndKeep(page.getByRole("textbox", { name: "名前" }), " ");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("名前を入力してください")).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("家の設定ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/households");
  await expect(
    page.getByRole("heading", { name: "家の設定", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはんの時間ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/households/vrt-household/feeding-schedules");
  await expect(
    page.getByRole("heading", { level: 1, name: "ごはんの時間" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ごはんの時間の削除ダイアログの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/households/vrt-household/feeding-schedules");
  await pressUntilVisible(
    page.getByRole("button", { name: "07:00のごはんの時間を削除する" }),
    page.getByRole("dialog", { name: "ごはんの時間の削除" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test.describe("メモのラベルページ", () => {
  const MEMO_LABELS_PATH = "/settings/households/vrt-household/memo-labels";

  test("見た目", async ({ page }, testInfo) => {
    await page.goto(MEMO_LABELS_PATH);
    await expect(
      page.getByRole("heading", { level: 1, name: "メモのラベル" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  // ハイドレーション前に押すと反応しないため、モーダルが開くまで押し直す
  async function openDialog(page: Page, buttonName: string, title: string) {
    const dialog = page.getByRole("dialog", { name: title });
    await page.goto(MEMO_LABELS_PATH);
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await page.getByRole("button", { name: buttonName }).click();
      }
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    return dialog;
  }

  test("追加のモーダルの見た目", async ({ page }, testInfo) => {
    await openDialog(page, "ラベルを追加する", "ラベルの追加");
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("編集のモーダルの見た目", async ({ page }, testInfo) => {
    const dialog = await openDialog(
      page,
      "「お手入れ」を編集する",
      "ラベルの編集",
    );
    await expect(dialog.getByRole("textbox", { name: "名前" })).toHaveValue(
      "お手入れ",
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("メモに付いているラベルの削除ダイアログの見た目", async ({
    page,
  }, testInfo) => {
    const dialog = await openDialog(
      page,
      "「好きなもの」を削除する",
      "ラベルの削除",
    );
    await expect(
      dialog.getByText("このラベルは2件のメモに付いているため削除できません。"),
    ).toBeVisible();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("メモに付いていないラベルの削除ダイアログの見た目", async ({
    page,
  }, testInfo) => {
    const dialog = await openDialog(page, "「病院」を削除する", "ラベルの削除");
    await expect(
      dialog.getByRole("button", { name: "削除する" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test("記録の出力ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/households/vrt-household/record-exports");
  await expect(
    page.getByRole("heading", { level: 1, name: "記録の出力" }),
  ).toBeVisible();
  // フィクスチャの完了した出力と失敗した出力が並ぶ
  await expect(
    page.getByRole("region", { name: "出力したファイル" }).getByRole("article"),
  ).toHaveCount(2);
  await takeSnapshot(page, testInfo);
});

test("記録の出力の削除ダイアログの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/households/vrt-household/record-exports");
  const completed = page.getByRole("article").filter({
    has: page.getByRole("link", { name: "ダウンロード" }),
  });
  await pressUntilVisible(
    completed.getByRole("button", { name: /に依頼した出力を削除する$/ }),
    page.getByRole("dialog", { name: "出力の削除" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("家の作成ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/households/new");
  await expect(
    page.getByRole("heading", { level: 1, name: "家を作成する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test.describe("一般メンバーの家の詳細設定", () => {
  test.use({ storageState: VRT_MEMBER_AUTH });

  test.beforeEach(async ({ page }) => {
    await page.goto("/settings/households/vrt-invite-household");
  });

  test("家から抜けるボタンの見た目", async ({ page }, testInfo) => {
    await expect(
      page.getByRole("button", { name: "家から抜ける" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("家から抜ける確認ダイアログの見た目", async ({ page }, testInfo) => {
    await pressUntilVisible(
      page.getByRole("button", { name: "家から抜ける" }),
      page.getByRole("dialog", { name: "家から抜ける" }),
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

test.describe("オーナーから見た家のメンバー", () => {
  test.use({ storageState: VRT_OWNER_AUTH });

  test.beforeEach(async ({ page }) => {
    await page.goto("/settings/households/vrt-invite-household");
  });

  test("メンバーの操作ボタンの見た目", async ({ page }, testInfo) => {
    const member = page.getByRole("row", { name: /VRTメンバー/ });
    await expect(
      member.getByRole("button", { name: "オーナーにする" }),
    ).toBeVisible();
    await expect(
      member.getByRole("button", { name: "家から外す" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  for (const { button, title } of [
    { button: "オーナーにする", title: "オーナーの移譲" },
    { button: "家から外す", title: "メンバーを外す" },
  ]) {
    test(`${title}ダイアログの見た目`, async ({ page }, testInfo) => {
      const member = page.getByRole("row", { name: /VRTメンバー/ });
      await pressUntilVisible(
        member.getByRole("button", { name: button }),
        page.getByRole("dialog", { name: title }),
      );
      await takeSnapshot(page, testInfo, { fullPage: false });
    });
  }
});

// 招待 URL のダイアログを撮るときは実際に招待を発行するため、家の詳細設定ページの撮影と
// 重ならないよう直列にし、撮影後に発行した招待を無効化して元に戻す
test.describe("家の詳細設定", () => {
  test.describe.configure({ mode: "serial" });

  test("家の詳細設定ページの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/households/vrt-household");
    await expect(
      page.getByRole("heading", { level: 1, name: "VRTの家" }),
    ).toBeVisible();
    // フィクスチャの未使用の招待（vrt-invitation-member）が一覧に並ぶ
    await expect(
      page
        .getByRole("table", { name: "まだ使われていない招待" })
        .locator("tbody")
        .getByRole("row"),
    ).toHaveCount(1);
    await takeSnapshot(page, testInfo);
  });

  test("招待の無効化ダイアログの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/households/vrt-household");
    const invitations = page.getByRole("table", {
      name: "まだ使われていない招待",
    });
    const invitation = invitations
      .getByRole("row")
      .filter({ hasText: "2024-06-01" });
    await pressUntilVisible(
      invitation.getByRole("button", { name: "無効化する" }),
      page.getByRole("dialog", { name: "招待の無効化" }),
    );
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("招待 URL のダイアログの見た目", async ({ page }, testInfo) => {
    await page.goto("/settings/households/vrt-household");
    const dialog = page.getByRole("dialog", { name: "招待 URL" });
    // ハイドレーションの前に押すと発行されないため、ダイアログが開くまで押し直す。押し直すと招待が
    // 2 つ発行されるため、発行を待てるよう長めに待つ
    await pressUntilVisible(
      page.getByRole("button", { name: "招待 URL を発行する" }),
      dialog,
      { timeout: 5_000 },
    );
    const urlField = dialog.getByRole("textbox", { name: "招待 URL" });
    await expect(urlField).toHaveValue(/\/invitations\//);
    // ダイアログの後ろにあり、読み上げの対象から外れているため、ロールでは探せない
    const issuedBehind = page
      .locator('table[aria-label="まだ使われていない招待"] tbody tr')
      .filter({ hasNotText: "2024-06-01" });

    try {
      // 発行した招待は、後ろの一覧にも加わる。加わった後に、発行のたびに変わる URL のトークンと日時を固定の値に
      // 置き換えて撮る（先に置き換えると、一覧の表示を更新するときに元の値へ戻る）
      await expect(issuedBehind).toHaveCount(1);
      await issuedBehind
        .getByText(/^\d{4}-\d{2}-\d{2}$/)
        .evaluateAll((dates) => {
          for (const date of dates) {
            date.textContent = "2024-06-08";
          }
        });
      await issuedBehind.getByText(/^\d{2}:\d{2}$/).evaluateAll((times) => {
        for (const time of times) {
          time.textContent = "09:00";
        }
      });
      await urlField.evaluate((element: HTMLInputElement) => {
        element.value = `${location.origin}/invitations/vrt-invitation-token`;
      });
      await dialog.getByText(/^有効期限: /).evaluate((element) => {
        element.textContent = "有効期限: 2024-06-08 09:00";
      });
      await takeSnapshot(page, testInfo, { fullPage: false });
    } finally {
      await dialog.getByRole("button", { name: "閉じる" }).click();
      // フィクスチャ（2024-06-01 に発行）以外の、発行した招待を無効化する
      const issued = page
        .getByRole("table", { name: "まだ使われていない招待" })
        .locator("tbody")
        .getByRole("row")
        .filter({ hasNotText: "2024-06-01" });
      await expect(issued).toHaveCount(1);
      await issued.getByRole("button", { name: "無効化する" }).click();
      await page
        .getByRole("dialog", { name: "招待の無効化" })
        .getByRole("button", { name: "無効化する" })
        .click();
      await expect(page.getByText("招待を無効化しました")).toBeVisible();
    }
  });
});

// 家の削除のダイアログ。フィクスチャの家には猫がいて削除できないため、猫のいない家を作って撮り、
// 撮影後にその家を削除して元に戻す。ほかの家の一覧などの撮影と重ならないよう直列にする
test.describe("家の削除", () => {
  test.describe.configure({ mode: "serial" });

  test("家の削除のダイアログの見た目", async ({ page }, testInfo) => {
    const householdName = "VRTの削除する家";
    await page.goto("/settings/households/new");
    await fillAndKeep(
      page.getByRole("textbox", { name: "家の名前" }),
      householdName,
    );
    // フォームはハイドレーションの前に送っても何も起こらないため、家のページが開くまで押し直す。
    // 押し直すと家が 2 つ作られるため、作成を待てるよう長めに待つ
    await pressUntilVisible(
      page.getByRole("button", { name: "家を作成する" }),
      page.getByRole("heading", { level: 1, name: householdName }),
      { timeout: 5_000 },
    );

    const dialog = page.getByRole("dialog", { name: "家の削除" });
    try {
      // 押すときのスクロールでは、止まる位置が変わることがあるため、先に決まった位置へ動かす。
      // ページを移った直後は、先頭へ戻すスクロールが後から効くことがあるため、開き直してから動かす
      await page.goto(page.url());
      await expect(
        page.getByRole("button", { name: "家を削除する" }),
      ).toBeVisible();
      await page.evaluate(() =>
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        }),
      );
      await page.getByRole("button", { name: "家を削除する" }).click();
      await expect(dialog).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    } finally {
      if (!(await dialog.isVisible())) {
        await page.getByRole("button", { name: "家を削除する" }).click();
      }
      await dialog
        .getByRole("textbox", {
          name: `確認のため「${householdName}」と入力してください`,
        })
        .fill(householdName);
      await dialog.getByRole("button", { name: "削除する" }).click();
      await expect(page).toHaveURL(/\/settings\/households$/);
    }
  });
});

// 招待ページ。フィクスチャの招待は固定のトークンの SHA-256 で保存している
// （e2e/fixtures/vrt-seed.sql）。「参加する」は押さない（フィクスチャが変わるため）
const VRT_INVITATION_TOKENS = {
  /** VRT ユーザーが所属していない家への招待 */
  valid: "vrt-invitation-valid",
  /** VRT ユーザーがすでにメンバーの家への招待 */
  member: "vrt-invitation-member",
};

test("招待ページ（参加できる）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/invitations/${VRT_INVITATION_TOKENS.valid}`);
  await expect(page.getByRole("button", { name: "参加する" })).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("招待ページ（参加済み）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/invitations/${VRT_INVITATION_TOKENS.member}`);
  await expect(
    page.getByText("あなたはすでに「VRTの家」のメンバーです。"),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("招待ページ（使えない招待）の見た目", async ({ page }, testInfo) => {
  await page.goto("/invitations/vrt-invitation-unknown");
  await expect(page.getByText("この招待 URL は使えません。")).toBeVisible();
  await takeSnapshot(page, testInfo);
});

/**
 * この端末の Push 購読の状態を固定する。`next dev` では Service Worker を登録しないため
 * `navigator.serviceWorker.ready` が解決せず、PushSubscriptionToggle の判定が終わらない。
 * `endpoint` を渡すと購読中、`null` なら未購読として描画させる（VAPID 公開鍵は CI の
 * VRT ジョブの環境変数でダミーを渡している）
 */
async function stubPushSubscription(page: Page, endpoint: string | null) {
  await page.addInitScript((endpoint) => {
    const registration = {
      pushManager: {
        getSubscription: async () => (endpoint ? { endpoint } : null),
      },
    };
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: Promise.resolve(registration),
        register: async () => registration,
      },
    });
    if (!("PushManager" in window)) {
      Object.defineProperty(window, "PushManager", {
        configurable: true,
        value: class {},
      });
    }
  }, endpoint);
}

test("通知設定ページの見た目", async ({ page }, testInfo) => {
  await stubPushSubscription(page, null);
  await page.goto("/settings/notifications");
  // 「猫ごとの通知設定」の見出しにも部分一致してしまうため、完全一致で探す
  await expect(
    page.getByRole("heading", { name: "通知設定", exact: true }),
  ).toBeVisible();
  // PushSubscriptionToggle はクライアント側で実行環境を判定するまで何も描画しない。
  // 判定前に fullPage の高さが計測されると、その直後にトグルが表示されてフッターの
  // 位置だけがずれたスクリーンショットになるため、確定表示を待つ。
  await expect(
    page.getByRole("checkbox", { name: "この端末で通知を受け取る" }),
  ).not.toBeChecked();
  // メールでの通知は、シードでオンにしている（e2e/fixtures/vrt-seed.sql の email_subscriptions）
  await expect(
    page.getByRole("checkbox", { name: "メールでも受け取る" }),
  ).toBeChecked();
  await takeSnapshot(page, testInfo);
});

test("通知設定ページ（この端末で通知を受け取っている）の見た目", async ({
  page,
}, testInfo) => {
  await stubPushSubscription(page, "https://push.example.com/vrt");
  await page.goto("/settings/notifications");
  await expect(
    page.getByRole("checkbox", { name: "この端末で通知を受け取る" }),
  ).toBeChecked();
  await expect(
    page.getByRole("button", { name: "テスト通知を送る" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("Push通知に対応していないブラウザでの通知設定の見た目", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "PushManager");
  });
  await page.goto("/settings/notifications");
  await expect(
    page.getByText("このブラウザは通知の購読に対応していません"),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("Push通知の許可を拒否したときの見た目", async ({ page }, testInfo) => {
  await stubPushSubscription(page, null);
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "requestPermission", {
      value: async () => "denied",
    });
  });
  await page.goto("/settings/notifications");
  await pressUntilVisible(
    page.getByText("この端末で通知を受け取る", { exact: true }),
    page.getByText(
      "通知が許可されませんでした。ブラウザの設定から通知を許可してください",
    ),
  );
  await moveMouseAway(page);
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("猫ごとの通知設定ページの見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${CAT}/notification-settings`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫の通知設定" }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "トイレ掃除の通知を有効にする" }),
  ).toBeChecked();
  await takeSnapshot(page, testInfo);
});

test("猫ごとの通知設定ページ（メモリー）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${MEMORIAL_CAT}/notification-settings`);
  await expect(
    page.getByRole("heading", { name: "VRT思い出猫の通知設定" }),
  ).toBeVisible();
  await expect(
    page.getByText(/メモリーに移したため、このねこのお知らせは届きません。/),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 新しく送るフォームと、これまでのお問い合わせ（返信あり・返信待ち・解決済み・クローズ）の一覧
test("お問い合わせページの見た目", async ({ page }, testInfo) => {
  await page.goto("/contact");
  await expect(
    page.getByRole("heading", { name: "これまでのお問い合わせ", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 共通のごはん商品の検索で見つからなかったときのリンクから開き、リクエストの本文と案内を入れたフォーム
test("お問い合わせページで共通のごはん商品をリクエストするときの見た目", async ({
  page,
}, testInfo) => {
  await page.goto(
    `/contact?catalogRequest=${encodeURIComponent("q=VRTにない商品&textureType=wet")}`,
  );
  await expect(
    page.getByRole("textbox", { name: "お問い合わせ内容" }),
  ).toHaveValue(/キーワード：VRTにない商品\n種類：ウェット$/);
  await expect(
    page.getByRole("heading", { name: "これまでのお問い合わせ", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// ユーザーのメッセージと運営の返信が並んだ会話（e2e/fixtures/vrt-seed.sql の vrt-inquiry-replied）
test("お問い合わせの会話ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/contact/vrt-inquiry-replied");
  await expect(
    page.getByRole("heading", { name: "続きを送る", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// お問い合わせを解決済みにする前の確認ダイアログ
test("お問い合わせを解決済みにする確認ダイアログの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/contact/vrt-inquiry-replied");
  // ハイドレーションの前に押すと開かないため、開くまで押し直す
  await pressUntilVisible(
    page.getByRole("button", { name: "解決済みにする" }),
    page.getByRole("dialog", { name: "解決済みにしますか？" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

// ユーザーが解決済みにしたお問い合わせ（e2e/fixtures/vrt-seed.sql の vrt-inquiry-resolved）。会話の最後に
// 終えたことを添え、続きを送るフォームの代わりに案内を出す
test("解決済みのお問い合わせの会話ページの見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/contact/vrt-inquiry-resolved");
  await expect(
    page.getByRole("heading", { name: "続きは送れません", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 運営からのお知らせの詳細（e2e/fixtures/vrt-seed.sql の vrt-announcement-1）。本文の改行と URL のリンクを撮る
test("運営からのお知らせの詳細ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/announcements/vrt-announcement-1");
  await expect(
    page.getByRole("heading", { name: "プライバシーポリシーを改定します" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("見た目設定ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/settings/appearance");
  await expect(
    page.getByRole("heading", { name: "見た目設定", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// ダークテーマ・コントラストを上げた状態は、色の差し替えが広く効くページで代表して確認する
for (const { label, theme, contrast } of [
  { label: "ダーク", theme: "dark", contrast: "default" },
  { label: "ダーク・コントラスト上げ", theme: "dark", contrast: "more" },
  { label: "ライト・コントラスト上げ", theme: "light", contrast: "more" },
]) {
  test.describe(`${label}の見た目`, () => {
    test.beforeEach(async ({ page, baseURL }) => {
      await page.context().addCookies([
        { name: "canshi-theme", value: theme, url: baseURL },
        { name: "canshi-contrast", value: contrast, url: baseURL },
      ]);
    });

    test(`見た目設定ページ（${label}）`, async ({ page }, testInfo) => {
      await page.goto("/settings/appearance");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await takeSnapshot(page, testInfo);
    });

    // 猫の年齢・お迎えからの期間は実行日時から計算されるため、その部分だけ除外する
    // biome-ignore lint/correctness/usePlaywrightValidDescribeCallback: スナップショットのファイル名（titlePath から作る）を変えずに test.use を適用するため、タイトルなしの describe にする
    test.describe(() => {
      test.use({ ignoreSelectors: ['[class*="details"] dd'] });

      test(`猫の詳細ページ（${label}）`, async ({ page }, testInfo) => {
        await page.goto(`/cats/${CAT}`);
        await expect(
          page.getByRole("heading", { name: "VRTテスト猫", exact: true }),
        ).toBeVisible();
        await takeSnapshot(page, testInfo);
      });
    });

    test(`タイムラインのカレンダー（${label}）`, async ({ page }, testInfo) => {
      await page.goto(`/cats/${BUSY_CAT}/timeline?ym=${YM}`);
      await expect(page.getByText("+1", { exact: true })).toBeVisible();
      await takeSnapshot(page, testInfo);
    });

    // 入力欄のまとまり（FormGroup）の見出しのタブと、コントラストを上げたときの縁取り
    test(`記録の出力ページ（${label}）`, async ({ page }, testInfo) => {
      await page.goto("/settings/households/vrt-household/record-exports");
      await expect(
        page.getByRole("group", { name: "出力する記録" }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("region", { name: "出力したファイル" })
          .getByRole("article"),
      ).toHaveCount(2);
      await takeSnapshot(page, testInfo);
    });
  });
}

// 文字サイズの両端と中間を狭い画面で確認する。テーマ・アクセント・コントラストも
// 組み合わせ、文字の拡大と配色の変更が同時に効いた場合を残す。
for (const appearance of [
  { fontSize: "small", theme: "light", accent: "blue", contrast: "default" },
  { fontSize: "medium", theme: "dark", accent: "green", contrast: "more" },
  { fontSize: "large", theme: "light", accent: "pink", contrast: "more" },
  { fontSize: "xlarge", theme: "dark", accent: "purple", contrast: "more" },
] as const) {
  test.describe(`文字サイズ別の見た目（${appearance.fontSize}）`, () => {
    test.use({
      viewport: { width: 320, height: 800 },
      // 年齢・期間の表示は日時に依存するため除外する
      ignoreSelectors: ['[class*="details"] dd', '[class*="cardBody"] p'],
    });

    test.beforeEach(async ({ page, baseURL }) => {
      await page.context().addCookies([
        { name: "canshi-font-size", value: appearance.fontSize, url: baseURL },
        { name: "canshi-theme", value: appearance.theme, url: baseURL },
        { name: "canshi-accent", value: appearance.accent, url: baseURL },
        { name: "canshi-contrast", value: appearance.contrast, url: baseURL },
      ]);
    });

    for (const { label, path } of [
      { label: "見た目設定", path: "/settings/appearance" },
      { label: "設定メニュー", path: "/settings" },
      { label: "猫一覧", path: "/cats" },
      { label: "猫の詳細", path: `/cats/${CAT}` },
      { label: "タイムライン", path: `/cats/${BUSY_CAT}/timeline?ym=${YM}` },
      { label: "ごはん記録の追加", path: `/cats/${CAT}/feeding-records/new` },
    ]) {
      test(label, async ({ page }, testInfo) => {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute(
          "data-font-size",
          appearance.fontSize,
        );
        if (path.endsWith("/feeding-records/new")) {
          await fillAndKeep(
            page.getByLabel("日付", { exact: true }),
            "2024-06-18",
          );
          await fillAndKeep(page.getByLabel("時刻", { exact: true }), "08:00");
          await page.getByLabel("時刻", { exact: true }).blur();
          // 見出しの右の「?」が潰れず、文字サイズに追従する
          const helpIcons = page
            .getByRole("button", { name: /のヘルプ$/ })
            .locator("svg");
          await expect(helpIcons).toHaveCount(2);
          const scale = { small: 0.9, medium: 1, large: 1.15, xlarge: 1.3 }[
            appearance.fontSize
          ];
          for (const icon of await helpIcons.all()) {
            const bounds = await icon.boundingBox();
            expect(bounds?.width).toBeCloseTo(18 * scale, 1);
            expect(bounds?.height).toBeCloseTo(18 * scale, 1);
          }
        }
        await takeSnapshot(page, testInfo);
      });
    }
  });
}

// 本物の release-notes.json は変更のたびに追記されて差分が出てしまうため、同じ表示を
// 固定のダミーデータで描く開発用ページ（src/app/dev/release-notes）を撮る
test("更新情報ページの見た目", async ({ page }, testInfo) => {
  await page.goto("/dev/release-notes");
  await expect(page.getByRole("heading", { name: "更新情報" })).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 本物の改定は増えていくため、前後の改定へのリンクが両方ある見た目は、固定のダミーデータで描く
// 開発用ページ（src/app/dev/legal-changes）を撮る
test("規約・ポリシーの差分（前後の改定があるとき）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto("/dev/legal-changes");
  await expect(page.getByRole("link", { name: "次の改定" })).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// イラストアイコン（RecordIcons）をすべて、猫の毛色ごとと単色表示で並べた開発用ページ
// （src/app/dev/record-icons）。毛色の塗りや黒系の目・口・輪郭の色を、ライト・ダークテーマとも撮る
for (const theme of ["light", "dark"]) {
  test(`イラストアイコンの一覧（${theme}）の見た目`, async ({
    page,
    baseURL,
  }, testInfo) => {
    await page
      .context()
      .addCookies([{ name: "canshi-theme", value: theme, url: baseURL }]);
    await page.goto("/dev/record-icons");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(
      page.getByRole("heading", { name: "イラストアイコンの一覧" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
}

// 体重記録の BCS のイラストを毛色ごとに並べた開発用ページ（src/app/dev/bcs-illustrations）。
// 毛色の塗り（サビ・ブルークリームの斑を含む）と輪郭の色を、ライト・ダークテーマとも撮る
for (const theme of ["light", "dark"]) {
  test(`BCS のイラストの一覧（${theme}）の見た目`, async ({
    page,
    baseURL,
  }, testInfo) => {
    await page
      .context()
      .addCookies([{ name: "canshi-theme", value: theme, url: baseURL }]);
    await page.goto("/dev/bcs-illustrations");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(
      page.getByRole("heading", { name: "BCS のイラストの一覧" }),
    ).toBeVisible();
    // 塗り・輪郭のマスクの画像（SVG の image）を読み終えてから撮る
    await page.waitForLoadState("networkidle");
    await takeSnapshot(page, testInfo);
  });
}

// エラーページ。404 は存在しない URL を開いて撮り、予期しないエラーのページは、同じ中身を描く開発用ページ
// （src/app/dev/error-page）を撮る。応答が 404 になるかは、開発サーバーでは確かめられない（src/server/delivery.test.ts で確かめる）。
// 数字と猫のイラストの色をライト・ダークテーマとも撮る
for (const theme of ["light", "dark"]) {
  test(`ページが見つからないときのページ（${theme}）の見た目`, async ({
    page,
    baseURL,
  }, testInfo) => {
    await page
      .context()
      .addCookies([{ name: "canshi-theme", value: theme, url: baseURL }]);
    await page.goto("/vrt-page-not-found");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(
      page.getByRole("heading", { name: "ページが見つかりません" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test(`予期しないエラーのページ（${theme}）の見た目`, async ({
    page,
    baseURL,
  }, testInfo) => {
    await page
      .context()
      .addCookies([{ name: "canshi-theme", value: theme, url: baseURL }]);
    await page.goto("/dev/error-page");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(
      page.getByRole("heading", { name: "エラーが発生しました" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
}

// うんち記録の一覧のグラフは実行日を今日として期間を切り、VRT の固定データ（2024-06）が
// どの期間にも入らないため、固定の今日・記録で描く開発用ページ（src/app/dev/poop-chart）を撮る
for (const period of ["1週間", "半年"]) {
  test(`うんちの時間帯のグラフ（${period}）の見た目`, async ({
    page,
  }, testInfo) => {
    await page.goto("/dev/poop-chart");
    await page.getByRole("button", { name: "うんちの時間帯" }).click();
    await page.getByRole("radio", { name: period }).click();
    await expect(
      page.locator('[class*="canvas"] svg circle').first(),
    ).toBeVisible();
    // Nivo のグラフ描画アニメーションが収まるのを待つ。点は記録ごとに 1週間の位置から
    // 新しい位置へ長く動き、500ms では収まらないため長めに待つ
    await page.waitForTimeout(1000);
    await takeSnapshot(page, testInfo);
  });
}

// 猫の年齢・お迎えからの期間は実行日時から計算されるため、その部分だけ除外する
test.describe("猫の詳細ページ（データがある）", () => {
  test.use({ ignoreSelectors: ['[class*="details"] dd'] });

  test("猫の詳細ページ（データがある）の見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${CAT}`);
    await expect(
      page.getByRole("heading", { name: "VRTテスト猫", exact: true }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

// 猫のページのアイコンの猫は、猫の設定の毛色のベース色で塗る（柄・白い毛の割合は反映しない）。
// BUSY_CAT はブラウン、APPROXIMATE_CAT は黒系（黒と茶）で斑に塗り、目・口を
// 白にし、耳の内側を塗らない。ダークテーマでは輪郭と目・口を毛色ごとの色にするため、ダークテーマでも撮る。
// 各記録のページのアイコンも同じ塗りになり、BUSY_CAT のタイムラインなどの既存のケースに写る
for (const { label, catId, name } of [
  { label: "ブラウン", catId: BUSY_CAT, name: "VRT記録多数猫" },
  { label: "黒と茶", catId: APPROXIMATE_CAT, name: "VRTあいまい猫" },
]) {
  for (const theme of ["light", "dark"]) {
    test(`猫の詳細ページ（毛色が${label}、${theme}）の見た目`, async ({
      page,
      baseURL,
    }, testInfo) => {
      await page
        .context()
        .addCookies([{ name: "canshi-theme", value: theme, url: baseURL }]);
      await page.goto(`/cats/${catId}`);
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo);
    });
  }
}

test("猫の編集ページ（データがある）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${CAT}/edit`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫を編集する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("プロフィール画像の切り抜きモーダルの見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/edit`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫を編集する" }),
  ).toBeVisible();

  // 切り抜き枠との位置関係がわかるよう、左右で色を変えた横長の画像を選ぶ。
  // 切り抜きモーダルを開くだけでアップロードはしないため、フィクスチャのデータは変わらない
  const image = createPng(320, 240, (x) =>
    x < 160 ? [220, 80, 60, 255] : [60, 120, 220, 255],
  );
  await page.getByLabel("プロフィール画像のファイル").setInputFiles({
    name: "vrt-profile.png",
    mimeType: "image/png",
    buffer: Buffer.from(image),
  });
  const dialog = page.getByRole("dialog", {
    name: "プロフィール画像の範囲を選ぶ",
  });
  await expect(dialog).toBeVisible();
  // 画像の読み込みが終わると react-easy-crop が切り抜き枠を描画する
  await expect(dialog.locator('[data-testid="cropper"]')).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "この範囲で決定する" }),
  ).toBeEnabled();
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("メモリーへ移すダイアログの見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${CAT}/edit`);
  const dialog = page.getByRole("dialog", { name: "メモリーへ移す" });
  // ハイドレーションの前に押すと開かないため、開くまで押し直す
  await pressUntilVisible(
    page.getByRole("button", { name: "メモリーへ移す" }),
    dialog,
  );
  // 日付の初期値は実行日のため、固定の日付にしてから撮る（送信はしない）
  const date = dialog.getByLabel("メモリーへ移す日");
  await date.fill("2024-06-20");
  // 日付の欄のフォーカスを外す。blur() だとフォーカスがダイアログの外（body）へ出るため、ダイアログが
  // 1 フレーム遅れて日付の欄へフォーカスを戻し、撮るのがその前か後かで枠の表示が変わる。開いたときと
  // 同じくダイアログそのものにフォーカスを移せば、フォーカスはダイアログの中にとどまる
  await dialog.focus();
  await expect(date).not.toBeFocused();
  await takeSnapshot(page, testInfo, { fullPage: false });
});

// メモリーへ移した猫の年齢・お迎えからの期間は、メモリーへ移した日で止まるため実行日時に依存しない
test("猫の詳細ページ（メモリー）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${MEMORIAL_CAT}`);
  await expect(
    page.getByRole("heading", { name: "VRT思い出猫", exact: true }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("猫の編集ページ（メモリー）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${MEMORIAL_CAT}/edit`);
  await expect(
    page.getByRole("button", { name: "メモリーから戻す" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("ねこの削除ダイアログの見た目", async ({ page }, testInfo) => {
  // 誕生日や記録件数で背景が変わらない、記録のないねこを対象にする。
  await page.goto(`/cats/${EMPTY_CAT}/edit`);
  await pressUntilVisible(
    page.getByRole("button", { name: "削除する", exact: true }),
    page.getByRole("dialog", { name: "ねこの削除" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("メモリーから戻すダイアログの見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${MEMORIAL_CAT}/edit`);
  await pressUntilVisible(
    page.getByRole("button", { name: "メモリーから戻す" }),
    page.getByRole("dialog", { name: "メモリーから戻す" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("体重記録（メモリー）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${MEMORIAL_CAT}/weight-records`);
  await expect(
    page.getByRole("heading", { name: "VRT思い出猫の体重記録" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// クエリなしで開くと、メモリーへ移した日（2024-06-20）を選んだ状態になる
test("タイムライン（メモリー）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${MEMORIAL_CAT}/timeline`);
  await expect(
    page.getByRole("heading", { name: "VRT思い出猫のタイムライン" }),
  ).toBeVisible();
  await expect(
    page.getByRole("article", { name: "メモリー 2024-06-20" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("タイムライン（何もないケース）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/timeline?ym=${YM}`);
  await expect(
    page.getByRole("heading", { name: "VRT空猫のタイムライン" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("タイムライン（データがあるケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/timeline?ym=${YM}`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫のタイムライン" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// vrt-poop-1 は 4 人が作成・編集した記録（e2e/fixtures/vrt-seed.sql）。アイコンを押すと、
// 保存ごとの履歴を新しい順（一番下が作成した人）に並べたモーダルが開く（#534）
test("記録の編集履歴のモーダルの見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${CAT}/poop-records`);
  const dialog = page.getByRole("dialog", { name: "編集履歴" });
  // アイコンは onPress でモーダルを開くため、ハイドレーションの前に押しても開かない
  await pressUntilVisible(
    page.getByRole("button", { name: /^編集履歴を見る（作成・編集した人：/ }),
    dialog,
  );
  await expect(
    dialog.getByRole("list", { name: "編集履歴（新しい順）" }),
  ).toBeVisible();
  await expect(dialog.getByRole("listitem")).toHaveCount(4);
  await takeSnapshot(page, testInfo, { fullPage: false });
});

test("タイムライン（あいまいモードのごはん記録）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${APPROXIMATE_CAT}/timeline?ym=${YM}`);
  await expect(
    page.getByRole("heading", { name: "VRTあいまい猫のタイムライン" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// スマートフォン幅ではカレンダーのマスが狭く、アイコンと「+1」が複数行に折り返す。
// マスの下端に余白が残る（中身がはみ出さない）ことを確認する
test.describe("タイムライン（スマートフォン幅）", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("1日の記録が多いケースの見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${BUSY_CAT}/timeline?ym=${YM}`);
    await expect(
      page.getByRole("heading", { name: "VRT記録多数猫のタイムライン" }),
    ).toBeVisible();
    await expect(page.getByText("+1", { exact: true })).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

type RecordListCase = {
  label: string;
  path: string;
  heading: string;
  /**
   * 記録のグラフはデフォルトで折りたたまれている
   * (react-aria-components の Disclosure, defaultExpanded={false})。
   * グラフを持たない記録では未指定でよい
   */
  chartDisclosureTitle?: string;
};

type ChartRecordListCase = RecordListCase & {
  /**
   * 撮影前に選ぶ期間タブ。体重記録・ごはん記録は「全期間」で固定データを写す。
   * うんち記録のグラフは今日を右端にした日ごとの列で、全期間のタブがなく
   * 固定データ（2024-06）がどの期間にも入らないため、「この期間の記録は
   * ありません。」の表示を撮る（グラフ本体は実行日に依存するため撮らない）
   */
  chartPeriodLabel: string;
};

// 期間タブ付きのチャートを持つ記録一覧。「データがあるケース」では
// 実行日時からの相対期間の外に固定データが出てしまうため、
// chartPeriodLabel のタブに切り替えてから撮影する
const CHART_RECORD_LISTS: ChartRecordListCase[] = [
  {
    label: "体重記録",
    path: "weight-records",
    heading: "の体重記録",
    chartDisclosureTitle: "体重の推移",
    chartPeriodLabel: "全期間",
  },
  {
    label: "ごはん記録",
    path: "feeding-records",
    heading: "のごはん記録",
    chartDisclosureTitle: "ごはんの推移",
    chartPeriodLabel: "全期間",
  },
  {
    label: "うんち記録",
    path: "poop-records",
    heading: "のうんち記録",
    chartDisclosureTitle: "うんちの時間帯",
    chartPeriodLabel: "半年",
  },
];

for (const {
  label,
  path,
  heading,
  chartDisclosureTitle,
  chartPeriodLabel,
} of CHART_RECORD_LISTS) {
  test(`${label}一覧（何もないケース）の見た目`, async ({ page }, testInfo) => {
    await page.goto(`/cats/${EMPTY_CAT}/${path}`);
    await expect(
      page.getByRole("heading", { name: `VRT空猫${heading}` }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test(`${label}一覧（データがあるケース）の見た目`, async ({
    page,
  }, testInfo) => {
    await page.goto(`/cats/${CAT}/${path}`);
    await expect(
      page.getByRole("heading", { name: `VRTテスト猫${heading}` }),
    ).toBeVisible();
    if (chartDisclosureTitle) {
      await page.getByRole("button", { name: chartDisclosureTitle }).click();
    }
    await page.getByRole("radio", { name: chartPeriodLabel }).click();
    await expect(page.locator("svg").first()).toBeVisible();
    // Nivo のグラフ描画アニメーションが収まるのを待つ
    await page.waitForTimeout(500);
    await takeSnapshot(page, testInfo);
  });
}

// ごはんの推移は食べた量とカロリーを切り替えて 1 つずつ表示する。カロリーを選んだ状態も撮る
test("ごはん記録一覧（カロリーのグラフ）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/feeding-records`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫のごはん記録" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "ごはんの推移" }).click();
  await page.getByRole("radio", { name: "全期間" }).click();
  await page.getByRole("radio", { name: "カロリー" }).click();
  await expect(
    page.getByRole("heading", { name: "カロリー（推定）" }),
  ).toBeVisible();
  await expect(page.locator("svg").first()).toBeVisible();
  // Nivo のグラフ描画アニメーションが収まるのを待つ
  await page.waitForTimeout(500);
  await takeSnapshot(page, testInfo);
});

// あいまいモードの記録は段階の量に加えて、基準量から推定した食べた量・カロリーも表示する。
// 日付の見出しが「きょう」「きのう」「2024年6月15日（土）」と並ぶ見た目もここで撮る
test("ごはん記録一覧（あいまいモードの記録だけのケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${APPROXIMATE_CAT}/feeding-records`);
  await expect(
    page.getByRole("heading", { name: "VRTあいまい猫のごはん記録" }),
  ).toBeVisible();
  await expect(page.getByText("あいまいモード")).toHaveCount(3);
  await takeSnapshot(page, testInfo);
});

// チャートを持たない、猫1匹に対して単純な一覧を表示する記録
const FLAT_RECORD_LISTS: RecordListCase[] = [
  { label: "水分記録", path: "water-records", heading: "の水の記録" },
  { label: "嘔吐記録", path: "vomit-records", heading: "の嘔吐記録" },
  {
    label: "シャンプー記録",
    path: "shampoo-records",
    heading: "のシャンプー記録",
  },
  {
    label: "ブラッシング記録",
    path: "brushing-records",
    heading: "のブラッシング記録",
  },
  { label: "症状記録", path: "symptoms", heading: "の症状記録" },
  { label: "服薬予定", path: "medications", heading: "の服薬予定" },
  { label: "メモ", path: "memo-records", heading: "のメモ" },
];

for (const { label, path, heading } of FLAT_RECORD_LISTS) {
  test(`${label}一覧（何もないケース）の見た目`, async ({ page }, testInfo) => {
    await page.goto(`/cats/${EMPTY_CAT}/${path}`);
    await expect(
      page.getByRole("heading", { name: `VRT空猫${heading}` }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test(`${label}一覧（データがあるケース）の見た目`, async ({
    page,
  }, testInfo) => {
    await page.goto(`/cats/${CAT}/${path}`);
    await expect(
      page.getByRole("heading", { name: `VRTテスト猫${heading}` }),
    ).toBeVisible();

    if (path === "shampoo-records" || path === "brushing-records") {
      // 経過日数は撮影日で変わるため、固定の値に揃える（シャンプー記録の
      // 既存のベースライン撮影日 (2026-09-22) の値）。
      const elapsedDays = page.locator('[class*="elapsed"] strong');
      await expect(elapsedDays).toHaveText(/^\d+$/);
      await showFixedText(elapsedDays, "836");
    }

    await takeSnapshot(page, testInfo);
  });
}

test("メモ一覧（ラベルで絞り込んだケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/memo-records`);
  await page
    .getByRole("navigation", { name: "ラベルでの絞り込み" })
    .getByRole("link", { name: "お手入れ" })
    .click();
  await expect(page).toHaveURL(/\?label=vrt-memo-label-care$/);
  await expect(page.getByRole("article")).toHaveCount(1);
  // クリックしたままだと、選択中の項目にホバーの色が付く
  await page.mouse.move(0, 0);
  await takeSnapshot(page, testInfo);
});

test("メモ一覧（絞り込んだラベルのメモがないケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/memo-records?label=vrt-memo-label-hospital`);
  await expect(
    page.getByText("「病院」のラベルが付いたメモはありません。"),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// ブラウザから GraphQL で読む画面に共通の表示（GraphqlQueryFallback）。水の記録の一覧で撮る
test.describe("GraphQL で読む画面", () => {
  const GRAPHQL_URL = "**/api/app/graphql";

  test("読み込めなかったときの見た目", async ({ page }, testInfo) => {
    await page.route(GRAPHQL_URL, (route) => route.abort());
    await page.goto(`/cats/${CAT}/water-records`);
    await expect(
      page.getByRole("button", { name: "もう一度読み込む" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

// 記録一覧は 1 ページに 50 件までを表示し、それより多いときは一覧の下にページ送りを出す。
// BUSY_CAT の水の記録（51 件）で、1 ページ目（「次のページ」だけ）と最後のページ
// （「前のページ」だけ）を撮る。水の記録はカーソルで読むため、ページ番号は出ない
test.describe("記録一覧のページング", () => {
  test("1ページ目の見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${BUSY_CAT}/water-records`);
    const pagination = page.getByRole("navigation", { name: "ページ" });
    await expect(pagination).toHaveText("次のページ");
    // 50 件の一覧を丸ごと撮ると縦に長くなりすぎるため、ページ送りまでスクロールして
    // 表示領域だけを撮る
    await pagination.scrollIntoViewIfNeeded();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });

  test("最後のページの見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${BUSY_CAT}/water-records`);
    await page.getByRole("link", { name: "次のページ" }).click();
    await expect(page).toHaveURL(/water-records\?after=/);
    await expect(page.getByRole("navigation", { name: "ページ" })).toHaveText(
      "前のページ",
    );
    await takeSnapshot(page, testInfo);
  });

  // タイムラインも記録一覧と同じページ送りを使う。BUSY_CAT の 2024-01 は水の記録が
  // 31 件あり、1 ページ 20 件のため 2 ページになる
  test("タイムラインの最後のページの見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${BUSY_CAT}/timeline?ym=2024-01`);
    await page.getByRole("link", { name: "次のページ" }).click();
    await expect(page).toHaveURL(/timeline\?ym=2024-01&after=/);
    const pagination = page.getByRole("navigation", { name: "ページ" });
    await expect(pagination).toHaveText("前のページ");
    await pagination.scrollIntoViewIfNeeded();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
});

// 直近365日のカレンダーグラフを持つ記録一覧。グラフ部分は実行日時に依存するため
// ignoreSelectors で除外する（「データがあるケース」のみ、グラフはデータがある
// ときだけ描画されるため）
test("通院記録一覧（何もないケース）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/hospital-visits`);
  await expect(
    page.getByRole("heading", { name: "VRT空猫の通院記録" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// カレンダーグラフ (直近365日のヒートマップ) は実行日時に依存するため
// ignoreSelectors で除外する。データがあるときだけ描画されるため、
// このケースにのみ必要
test.describe("通院記録一覧（データがあるケース）", () => {
  test.use({
    ignoreSelectors: ['section[aria-label="通院日カレンダーグラフ"]'],
  });

  test("見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${CAT}/hospital-visits`);
    await expect(
      page.getByRole("heading", { name: "VRTテスト猫の通院記録" }),
    ).toBeVisible();
    // グラフはデフォルトで折りたたまれているため、開いた状態を撮る
    await page.getByRole("button", { name: "通院日カレンダー" }).click();
    await expect(
      page.getByRole("region", { name: "通院日カレンダーグラフ" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

test("掃除記録一覧（何もないケース）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/cleaning`);
  await expect(
    page.getByRole("heading", { name: "VRT空猫の掃除記録" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("掃除記録一覧（データがあるケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/cleaning`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫の掃除記録" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("掃除の実施記録（対象ごと・何もないケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/cleaning/targets/vrt-clean-target-2/records`);
  await expect(
    page.getByRole("heading", { name: "ケージ掃除の実施記録" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// こちらもカレンダーグラフがデータがあるときだけ描画されるため、このケースにのみ除外が必要
test.describe("掃除の実施記録（対象ごと・データがあるケース）", () => {
  test.use({
    ignoreSelectors: ['section[aria-label="実施日カレンダーグラフ"]'],
  });

  test("見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${CAT}/cleaning/targets/vrt-clean-target-1/records`);
    await expect(
      page.getByRole("heading", { name: "トイレ掃除の実施記録" }),
    ).toBeVisible();
    // グラフはデフォルトで折りたたまれているため、開いた状態を撮る
    await page.getByRole("button", { name: "実施日カレンダー" }).click();
    await expect(
      page.getByRole("region", { name: "実施日カレンダーグラフ" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

test("服薬予定一覧（服薬歴を開いたケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/medications`);
  // 服薬歴は記録のグラフと違い、開閉の状態を読むまで隠していない。ハイドレーションの前に押すと
  // 開かないため、開くまで押し直す
  await pressUntilVisible(
    page.getByRole("button", { name: /^服薬歴 \d+件$/ }),
    page.getByRole("heading", { name: "VRT点眼薬", level: 3 }),
  );
  // 服薬歴を開くボタンは画面の下にあり、押すとページがスクロールする。このページでは、スクロールした
  // まま撮るとフッターの mask がスクロールした分だけ上にずれ、隠したいバージョンの表記が写ってしまう
  // ため、先頭へ戻してから撮る（ずれるかどうかはページの高さによって変わり、ずれないページもある）
  await page.evaluate(() =>
    window.scrollTo({ top: 0, left: 0, behavior: "instant" }),
  );
  // クリックしたままだと見出しにホバーの背景が付くかどうかが実行ごとに変わるため、マウスを外す
  await page.mouse.move(0, 0);
  await takeSnapshot(page, testInfo);
});

test("投薬実績一覧（データがあるケース）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/medications/vrt-med-1/doses`);
  await expect(
    page.getByRole("heading", { name: "VRT抗生剤の投薬実績" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("投薬実績一覧（何もないケース）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${CAT}/medications/vrt-med-2/doses`);
  await expect(
    page.getByRole("heading", { name: "VRT整腸剤の投薬実績" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("支出記録（何もないケース）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/expenses?ym=${YM}&scope=cat`);
  await expect(page.getByRole("heading", { name: "支出記録" })).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("支出記録（データがあるケース）の見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${CAT}/expenses?ym=${YM}&scope=cat`);
  await expect(page.getByRole("heading", { name: "支出記録" })).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("服薬予定登録ページの見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/medications/new`);
  await expect(
    page.getByRole("heading", { name: "VRT空猫の服薬予定を登録する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("掃除対象登録ページの見た目", async ({ page }, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/cleaning/targets/new`);
  await expect(
    page.getByRole("heading", { name: "VRT空猫の掃除対象を追加する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 日付・時刻欄の初期値が実行日時 (`new Date()`) になる記録追加ページ。
// その入力欄だけ ignoreSelectors で除外する
test.describe("記録追加ページ（日付欄あり）", () => {
  test.use({
    ignoreSelectors: ['input[type="date"]', 'input[type="time"]'],
  });

  const NEW_RECORD_PAGES: { label: string; path: string; heading: string }[] = [
    {
      label: "体重記録",
      path: "weight-records/new",
      heading: "体重を記録する",
    },
    { label: "水分記録", path: "water-records/new", heading: "水を記録する" },
    {
      label: "うんち記録",
      path: "poop-records/new",
      heading: "うんちを記録する",
    },
    { label: "嘔吐記録", path: "vomit-records/new", heading: "嘔吐を記録する" },
    {
      label: "シャンプー記録",
      path: "shampoo-records/new",
      heading: "シャンプーを記録する",
    },
    {
      label: "ブラッシング記録",
      path: "brushing-records/new",
      heading: "ブラッシングを記録する",
    },
    { label: "症状記録", path: "symptoms/new", heading: "症状を記録する" },
    {
      label: "通院記録",
      path: "hospital-visits/new",
      heading: "通院を記録する",
    },
    {
      label: "ごはん記録",
      path: "feeding-records/new",
      heading: "ごはんを記録する",
    },
    { label: "支出記録", path: "expenses/new", heading: "支出を記録する" },
    { label: "メモ", path: "memo-records/new", heading: "メモを記録する" },
  ];

  for (const { label, path, heading } of NEW_RECORD_PAGES) {
    test(`${label}追加ページの見た目`, async ({ page }, testInfo) => {
      await page.goto(`/cats/${EMPTY_CAT}/${path}`);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await takeSnapshot(page, testInfo);
    });
  }

  // 折りたたまれている「記録方法」を開いて「あいまいモード」に切り替え、与えた量・残した量が
  // 段階の選択肢になった状態を撮る。保存はしないため、フィクスチャのデータは変わらない
  test("ごはん記録追加ページ（あいまいモード）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto(`/cats/${EMPTY_CAT}/feeding-records/new`);
    await expect(
      page.getByRole("heading", { name: "ごはんを記録する" }),
    ).toBeVisible();
    const approximateMode = page.getByRole("radio", { name: "あいまいモード" });
    await pressUntilVisible(
      page.getByRole("button", { name: "記録方法", exact: true }),
      approximateMode,
    );
    await approximateMode.click();
    await expect(
      page.getByRole("radiogroup", { name: "残した量" }).first(),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  // 見出しの「?」を押し、ヘルプの名前を吹き出しで出した状態を、スマートフォン幅で撮る
  test.describe("スマートフォン幅", () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test("ごはん記録追加ページ（ヘルプの吹き出し）の見た目", async ({
      page,
    }, testInfo) => {
      await page.goto(`/cats/${EMPTY_CAT}/feeding-records/new`);
      await pressUntilVisible(
        page.getByRole("button", { name: "記録方法のヘルプ" }),
        page.getByRole("link", {
          name: "「厳格モード」「あいまいモード」とは？",
        }),
      );
      await takeSnapshot(page, testInfo, { fullPage: false });
    });
  });

  // 「日付を残す」を外すと日付・時刻欄が消え、タイムラインに出ない旨の案内が出る。
  // 保存はしないため、フィクスチャのデータは変わらない
  test("メモ追加ページ（日付を残さない）の見た目", async ({
    page,
  }, testInfo) => {
    await page.goto(`/cats/${EMPTY_CAT}/memo-records/new`);
    await expect(
      page.getByRole("heading", { name: "メモを記録する" }),
    ).toBeVisible();
    // Checkbox の実体（input）は視覚的に隠れておりクリック不可のため、表示テキストをクリックする
    await page.getByText("日付を残す", { exact: true }).click();
    await expect(
      page.getByRole("checkbox", { name: "日付を残す" }),
    ).not.toBeChecked();
    await expect(
      page.getByText("日付を残さないメモは、タイムラインには表示されません。"),
    ).toBeVisible();
    // クリックしたままだとチェックボックスの枠にホバーの色が付くかどうかが実行ごとに変わるため、
    // マウスを外し、ホバーが外れたことを確認してから撮る
    await page.mouse.move(0, 0);
    await expect(
      page.locator("label", { hasText: "日付を残す" }),
    ).not.toHaveAttribute("data-hovered");
    await takeSnapshot(page, testInfo);
  });

  // ラベルを付け、候補を開いた状態。保存はしないため、フィクスチャのデータは変わらない
  test("メモ追加ページ（ラベルの入力）の見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${EMPTY_CAT}/memo-records/new`);
    const input = page.getByRole("combobox", { name: "ラベル" });
    // 候補を開いている間は、入力欄と候補のほかが読み上げから隠れる
    const tag = page.getByRole("button", {
      name: "「好きなもの」を外す",
      includeHidden: true,
    });
    // ハイドレーション前に入力すると反応しないため、タグが付くまでやり直す
    await expect(async () => {
      if (!(await tag.isVisible())) {
        await input.fill("好きなもの");
        await input.press("Enter");
      }
      await expect(tag).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await input.fill("病");
    await expect(page.getByRole("option")).toHaveText(["病院", "「病」を追加"]);
    await takeSnapshot(page, testInfo);
  });

  test("投薬実績追加ページの見た目", async ({ page }, testInfo) => {
    await page.goto(`/cats/${CAT}/medications/vrt-med-1/doses/new`);
    await expect(
      page.getByRole("heading", { name: "VRT抗生剤の投薬実績を記録する" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test("掃除の実施記録追加ページの見た目", async ({ page }, testInfo) => {
    await page.goto(
      `/cats/${CAT}/cleaning/targets/vrt-clean-target-1/records/new`,
    );
    await expect(
      page.getByRole("heading", { name: "トイレ掃除を記録する" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo);
  });
});

// 支出日を固定の日付にしてからカテゴリ「病院」を選び、同じ日の通院記録が紐付けの候補に並ぶ状態を撮る。
// 保存はしないため、フィクスチャのデータは変わらない
test("支出記録追加ページ（カテゴリ「病院」）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${CAT}/expenses/new`);
  await expect(
    page.getByRole("heading", { name: "支出を記録する" }),
  ).toBeVisible();
  await fillAndKeep(page.getByLabel("支出日"), "2024-06-05");
  await page.getByRole("button", { name: /カテゴリ/ }).click();
  await page.getByRole("option", { name: "病院" }).click();
  await expect(
    page.getByRole("checkbox", { name: /VRTテスト猫：定期健診/ }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

// 受診日をフィクスチャの「病院」の支出記録（2件）と同じ日にして記録すると、紐付けるかを確認する
// モーダルが開く。モーダルを開くだけで保存はしないため、フィクスチャのデータは変わらない
test("通院記録の作成時の支出記録との紐付け確認モーダルの見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/hospital-visits/new`);
  await expect(
    page.getByRole("heading", { name: "VRT空猫の通院を記録する" }),
  ).toBeVisible();
  // 受診日時の初期値は実行日時になるため、固定の値を入れる（ignoreSelectors のマスクは
  // モーダルの上にも描画されてしまうため使わない）
  await fillAndKeep(page.getByLabel("受診日"), "2024-05-20");
  await fillAndKeep(page.getByLabel("受診時刻"), "10:00");
  await page.getByLabel("受診理由").fill("ワクチン接種");
  await page.getByRole("button", { name: "記録する", exact: true }).click();

  const dialog = page.getByRole("dialog", {
    name: "支出記録と紐付けますか？",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(2);
  await takeSnapshot(page, testInfo, { fullPage: false });
});

// 避妊・去勢の通院記録を追加した直後に開く、プロフィールの避妊・去勢を「済」にするかを聞くダイアログ。
// 一覧を `?confirmNeuter=1` 付きで開くだけで表示されるため、保存はせずフィクスチャのデータは変わらない。
// EMPTY_CAT は性別が「不明」で避妊・去勢が未設定のため、呼び方は「避妊・去勢」になる
test("通院記録の追加後の避妊・去勢の確認ダイアログの見た目", async ({
  page,
}, testInfo) => {
  await page.goto(`/cats/${EMPTY_CAT}/hospital-visits?confirmNeuter=1`);
  const dialog = page.getByRole("dialog", { name: "プロフィールの更新" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText(
      "避妊・去勢の通院記録が追加されましたが、VRT空猫ちゃんは避妊・去勢されましたか？",
    ),
  ).toBeVisible();
  await takeSnapshot(page, testInfo, { fullPage: false });
});

// はじめてガイド（初回ログインしたユーザー向けのガイドツアー）。ガイドの位置は Cookie にだけ持ち、
// 各ステップが登録済みかどうかは家のデータから決まるため、状態ごとに次のように撮り分ける。
// - 未登録の状態：毎回新しいユーザーでログインし（はじめてのログインでガイドがはじまる）、必要なら
//   家だけ作る。家の名前は固定にし、撮るたびに同じ見た目にする
// - 登録済みの状態：家・ねこ・ごはん・ごはんの時間・プリセットを登録済みのフィクスチャのユーザーに、
//   ガイドの Cookie を付けて撮る（このテストのブラウザのコンテキストだけに付くため、ほかのテストには出ない）
// ガイドのパネルはページの上端に出るため、表示領域だけを撮る
test.describe("はじめてガイド", () => {
  const TOUR_HOUSEHOLD_NAME = "VRTガイドの家";
  /** フィクスチャの VRT ユーザーの ID（e2e/fixtures/vrt-seed.sql） */
  const VRT_USER_ID = "vrt-user";

  /**
   * ガイドの位置を Cookie に書く。次にページを開いたときに、その位置の案内が出る。
   * Cookie にはユーザーの ID も入れる。省略したときは、ログインではじまったガイドの Cookie から読む
   */
  async function setTourPosition(
    page: Page,
    position: TourPosition,
    userId?: string,
  ) {
    const context = page.context();
    const current = (await context.cookies()).find(
      (cookie) => cookie.name === TOUR_COOKIE_NAME,
    );
    // サーバーが書いた Cookie の値は、`:` などがエンコードされている
    const id =
      userId ??
      (current ? decodeURIComponent(current.value).split(":")[0] : undefined);
    if (!id) {
      throw new Error(
        "ガイドの Cookie からユーザーの ID を読み取れませんでした",
      );
    }
    await context.addCookies([
      {
        name: TOUR_COOKIE_NAME,
        value: encodeTourCookie(id, position),
        url: "http://localhost:3000",
      },
    ]);
  }

  function guideOf(page: Page) {
    return page.getByRole("region", { name: "はじめてガイド" });
  }

  test.describe("未登録の状態", () => {
    // 新しいユーザーでログインするため、保存済みのセッションを使わない
    test.use({ storageState: { cookies: [], origins: [] } });

    /** 新しいユーザーでログインする。はじめてのログインのため、ウェルカムモーダルが出る */
    async function signUp(page: Page) {
      // ウェルカムモーダルの紙吹雪（canvas）は撮るたびに違う見た目になるため、動きを減らす設定にして出さない
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/login");
      await fillAndKeep(
        page.getByLabel("メールアドレス（開発用）"),
        `vrt-tour-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      );
      await page.getByRole("button", { name: "ログイン", exact: true }).click();
      await expect(page).toHaveURL(/\/cats$/);
    }

    /**
     * 新しいユーザーでログインし、ウェルカムモーダルで「もっていない」を選ぶ。
     * ガイドが家の作成からはじまる
     */
    async function loginAsNewUser(page: Page) {
      await signUp(page);
      await skipWelcomeModal(page);
    }

    test("ウェルカムモーダルの見た目", async ({ page }, testInfo) => {
      await signUp(page);
      await expect(
        page.getByRole("dialog", {
          name: "アカウントを作成いただきありがとうございます！",
        }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ウェルカムモーダル（招待URLの入力）の見た目", async ({
      page,
    }, testInfo) => {
      await signUp(page);
      const welcome = page.getByRole("dialog", {
        name: "アカウントを作成いただきありがとうございます！",
      });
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
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ウェルカムモーダル（招待URLから登録したとき）の見た目", async ({
      page,
    }, testInfo) => {
      // 紙吹雪（canvas）は撮るたびに違う見た目になるため、動きを減らす設定にして出さない
      await page.emulateMedia({ reducedMotion: "reduce" });
      // ログインしていない状態で招待 URL を開き、新しいユーザーでログインすると招待のページへ戻る。
      // 背景の招待のページに新しいユーザーの名前が写らないよう、使えない招待にする
      await page.goto("/invitations/vrt-invitation-unknown");
      await expect(page).toHaveURL(/\/login\?callbackUrl=/);
      await fillAndKeep(
        page.getByLabel("メールアドレス（開発用）"),
        `vrt-tour-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      );
      await page.getByRole("button", { name: "ログイン", exact: true }).click();
      await expect(page).toHaveURL(/\/invitations\/vrt-invitation-unknown$/);
      await expect(
        page.getByRole("dialog", {
          name: "アカウントを作成いただきありがとうございます！",
        }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    /** 家を作成し、家の ID を返す */
    async function createHousehold(page: Page) {
      await page.goto("/settings/households/new");
      await fillAndKeep(
        page.getByRole("textbox", { name: "家の名前" }),
        TOUR_HOUSEHOLD_NAME,
      );
      await page.getByRole("button", { name: "家を作成する" }).click();
      // 作成すると、作成した家のページへ移る（作成画面の `/settings/households/new` とは区別する）
      await page.waitForURL(
        (url) =>
          /^\/settings\/households\/[^/]+$/.test(url.pathname) &&
          !url.pathname.endsWith("/new"),
      );
      const householdId = new URL(page.url()).pathname.split("/").at(-1);
      if (!householdId) {
        throw new Error("作成した家の ID を読み取れませんでした");
      }
      return householdId;
    }

    test("家の作成（未登録）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      await expect(
        guideOf(page).getByRole("heading", { name: "家を作成しましょう" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("家の作成（登録画面）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      await page.goto("/settings/households/new");
      await expect(
        guideOf(page).getByText(
          "家の名前を入力して「家を作成する」を押してください。",
        ),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("家の作成（登録済み）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      await createHousehold(page);
      await page.goto("/cats");
      await expect(
        guideOf(page).getByRole("heading", { name: "家の準備ができました" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ねこの登録（未登録）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      await createHousehold(page);
      await setTourPosition(page, "cat");
      await page.goto("/cats");
      await expect(
        guideOf(page).getByRole("heading", { name: "ねこを登録しましょう" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ねこの登録（登録画面）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      const householdId = await createHousehold(page);
      await setTourPosition(page, "cat");
      await page.goto(`/cats/new?householdId=${householdId}`);
      await expect(
        guideOf(page).getByText(
          "名前などを入力して「登録する」を押してください。",
        ),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ごはんの登録（未登録）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      await createHousehold(page);
      await setTourPosition(page, "food");
      await page.goto("/cats");
      await expect(
        guideOf(page).getByRole("heading", { name: "ごはんを登録しましょう" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ごはんの登録（登録画面）の見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      const householdId = await createHousehold(page);
      await setTourPosition(page, "food");
      await page.goto(`/food-products/add?householdId=${householdId}`);
      await expect(
        guideOf(page).getByText(
          "共通のごはん商品から探すか、手動で入力して、ごはんを登録してください。",
        ),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ごはんの時間・プリセット（未登録）の見た目", async ({
      page,
    }, testInfo) => {
      await loginAsNewUser(page);
      await createHousehold(page);
      await setTourPosition(page, "feeding");
      await page.goto("/cats");
      await expect(
        guideOf(page).getByRole("link", { name: "ごはんの時間を設定する" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ごはんの時間・プリセット（登録画面）の見た目", async ({
      page,
    }, testInfo) => {
      await loginAsNewUser(page);
      const householdId = await createHousehold(page);
      await setTourPosition(page, "feeding");
      await page.goto(`/settings/households/${householdId}/feeding-schedules`);
      await expect(
        guideOf(page).getByText(
          "この画面で登録できます。ごはんの時間とプリセットは、どちらか一方だけでもかまいません。",
        ),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    // ごはんの時間だけを登録し、チェックリストの片方にだけチェックが付いた状態。
    // チェックリストの行の折り返しも確かめるため、スマートフォン幅でも撮る
    for (const viewport of [
      { label: "PC幅", size: undefined },
      { label: "スマートフォン幅", size: { width: 375, height: 812 } },
    ]) {
      test.describe(viewport.label, () => {
        if (viewport.size) {
          test.use({ viewport: viewport.size });
        }

        test("ごはんの時間・プリセット（ごはんの時間だけ登録済み）の見た目", async ({
          page,
        }, testInfo) => {
          await loginAsNewUser(page);
          const householdId = await createHousehold(page);
          await setTourPosition(page, "feeding");
          await page.goto(
            `/settings/households/${householdId}/feeding-schedules`,
          );
          await expect(async () => {
            await page.getByRole("button", { name: "追加する" }).click();
            await expect(
              guideOf(page).getByRole("link", {
                name: "ごはんの時間を確認する",
              }),
            ).toBeVisible({ timeout: 2000 });
          }).toPass();
          // 追加した時刻の表示を撮影に含めないよう、ガイドの見た目だけが変わる別のページで撮る
          await page.goto("/cats");
          await expect(
            guideOf(page).getByRole("link", {
              name: "ごはんの時間を確認する",
            }),
          ).toBeVisible();
          await takeSnapshot(page, testInfo, { fullPage: false });
        });
      });
    }

    // プリセットが 1 つもない家のごはん記録の追加画面。VRT の家にはプリセットがあるため、
    // 新しいユーザーの家で撮る。ガイドのパネルが重ならないよう、ガイドの Cookie を消す
    test.describe("ごはん記録", () => {
      // 日付・時刻欄の初期値が実行日時になるため除外する
      test.use({
        ignoreSelectors: ['input[type="date"]', 'input[type="time"]'],
      });

      test("ごはん記録追加ページ（プリセットがないとき）の見た目", async ({
        page,
      }, testInfo) => {
        // 登録画面を続けて開くため、`next dev` が各ページをはじめてコンパイルするときは時間がかかる
        test.slow();
        await loginAsNewUser(page);
        await page.context().clearCookies({ name: TOUR_COOKIE_NAME });
        const householdId = await createHousehold(page);

        await page.goto(`/food-products/new?householdId=${householdId}`);
        await fillAndKeep(page.getByLabel("商品名"), "カリカリ");
        await fillAndKeep(page.getByLabel("カロリー（kcal/100g）"), "380");
        await fillAndKeep(page.getByLabel("内容量（g）"), "1500");
        await page.getByRole("button", { name: "登録する" }).click();
        await expect(page).toHaveURL(/\/food-products(\?.*)?$/);

        await page.goto(`/cats/new?householdId=${householdId}`);
        await fillAndKeep(
          page.getByLabel("名前", { exact: true }),
          "プリセットなし猫",
        );
        await page.getByRole("button", { name: "登録する" }).click();
        await page.waitForURL(
          (url) =>
            /^\/cats\/[^/]+$/.test(url.pathname) &&
            url.pathname !== "/cats/new",
        );

        await page.goto(`${new URL(page.url()).pathname}/feeding-records/new`);
        await expect(page.getByText(/プリセットがありません。/)).toBeVisible();
        await takeSnapshot(page, testInfo);
      });
    });

    // まだ登録が済んでいないユーザーには、ヘルプの一覧にガイドをはじめる欄を出す。
    // ガイドのパネルが重ならないよう、ガイドの Cookie を消してから撮る
    test("ヘルプ一覧（ガイドをはじめる欄）の見た目", async ({
      page,
    }, testInfo) => {
      await loginAsNewUser(page);
      await page.context().clearCookies({ name: TOUR_COOKIE_NAME });
      await page.goto("/help");
      await expect(
        page.getByRole("button", { name: "ガイドをはじめる" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ガイドをやめたあとの見た目", async ({ page }, testInfo) => {
      await loginAsNewUser(page);
      // 家のないねこ一覧は短く、フッターのマスクが画面の下のトーストを隠すため、長いページで撮る
      await page.goto("/help/create-household");
      const guide = guideOf(page);
      await expect(guide).toBeVisible();
      // ハイドレーション前に押すと反応しないため、パネルが消えるまで押し直す
      await expect(async () => {
        if (await guide.isVisible()) {
          await guide.getByRole("button", { name: "ガイドをやめる" }).click();
        }
        await expect(guide).toBeHidden({ timeout: 1000 });
      }).toPass();
      await expect(
        page.getByText(
          "はじめてガイドをやめました。ヘルプからいつでも再開できます。",
        ),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });
  });

  test.describe("登録済みの状態", () => {
    test("ねこの登録（登録済み）の見た目", async ({ page }, testInfo) => {
      await setTourPosition(page, "cat", VRT_USER_ID);
      await page.goto("/cats");
      await fixCatListAges(page);
      await expect(
        guideOf(page).getByRole("heading", { name: "ねこを登録しました" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ごはんの登録（登録済み）の見た目", async ({ page }, testInfo) => {
      await setTourPosition(page, "food", VRT_USER_ID);
      await page.goto("/cats");
      await fixCatListAges(page);
      await expect(
        guideOf(page).getByRole("heading", { name: "ごはんを登録しました" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("ごはんの時間・プリセット（どちらも登録済み）の見た目", async ({
      page,
    }, testInfo) => {
      await setTourPosition(page, "feeding", VRT_USER_ID);
      await page.goto("/cats");
      await fixCatListAges(page);
      await expect(
        guideOf(page).getByRole("heading", {
          name: "ごはんの時間・プリセットを登録しました",
        }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });

    test("完了の見た目", async ({ page }, testInfo) => {
      await setTourPosition(page, "done", VRT_USER_ID);
      await page.goto("/cats");
      await fixCatListAges(page);
      await expect(
        guideOf(page).getByRole("heading", { name: "準備ができました" }),
      ).toBeVisible();
      await takeSnapshot(page, testInfo, { fullPage: false });
    });
  });
});

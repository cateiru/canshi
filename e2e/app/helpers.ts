import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * ローカルの D1 に SQL を流す。dev サーバーが同じ D1 を使っているため、書き込みが重なると
 * SQLITE_BUSY で失敗することがあり、少し待ってやり直す
 */
export async function executeSql(source: string | { file: string }) {
  const input =
    typeof source === "string"
      ? ["--command", source]
      : ["--file", source.file];
  await expect(async () => {
    execFileSync(
      "node_modules/.bin/wrangler",
      [
        "d1",
        "execute",
        "DB",
        "--local",
        "--persist-to",
        ".wrangler/state",
        ...input,
      ],
      { stdio: "inherit" },
    );
  }).toPass({ intervals: [1_000, 2_000, 5_000], timeout: 60_000 });
}

/**
 * 入力欄に値を入れ、その値が保持されていることを確認する。
 * `page.goto` 直後はハイドレーション前に入力してしまい、React が初期値で上書きすることがあるため、
 * 値が残るまで入れ直す
 */
export async function fillAndKeep(locator: Locator, value: string) {
  await expect(async () => {
    if ((await locator.inputValue()) !== value) {
      await locator.fill(value);
    }
    expect(await locator.inputValue()).toBe(value);
  }).toPass();
}

/**
 * 撮影日で変わる文字（経過日数・日時など）を、固定の `text` に見せる。文字だけを持つ要素に使う。
 * `textContent` を書き換えると、`page.goto` の直後のハイドレーション前だったときに React が文字の違いを
 * 見つけてページ全体を描き直し、文字が元に戻るうえ、`<html>` に入れた `--scrollbar-width` も消えて本文が
 * 横にずれる（#880）。ハイドレーションの前でも後でも同じ見た目になるよう、元の文字は残したまま CSS で隠し、
 * 擬似要素で固定の文字を出す
 */
export async function showFixedText(locator: Locator, text: string) {
  await locator.evaluate((element, fixedText) => {
    const { fontSize } = getComputedStyle(element);
    element.setAttribute("data-fixed-text", fixedText);
    const selector = `[data-fixed-text="${CSS.escape(fixedText)}"]`;
    const style = document.createElement("style");
    style.textContent = `
      ${selector} { font-size: 0 !important; }
      ${selector}::before { content: attr(data-fixed-text); font-size: ${fontSize}; }
    `;
    document.head.appendChild(style);
  }, text);
}

/**
 * ボタンを押し、ダイアログなど押して出るもの（`opened`）が見えるまで押し直す。
 * react-aria の Button は onPress で開くため、`page.goto` の直後のハイドレーション前に押すと何も起こらない。
 * CI が遅いときに開かないまま落ちることがあるため（#829）、押してから `timeout` だけ待っても見えなければ押し直す。
 * 押したあと処理中でボタンが隠れる・名前が変わるあいだは押さず、押せない（無効など）ときも待ち続けずにやり直す
 */
export async function pressUntilVisible(
  trigger: Locator,
  opened: Locator,
  { timeout = 1_000 }: { timeout?: number } = {},
) {
  await expect(async () => {
    if (!(await opened.isVisible()) && (await trigger.isVisible())) {
      await trigger.click({ timeout });
    }
    await expect(opened).toBeVisible({ timeout });
  }).toPass();
}

/**
 * 押した部品からマウスを離し、重なっているときの見た目がなくなるまで待つ。押した後のタブやチェック欄は、重なっているかで
 * 色が変わり、離れる途中を撮ると差分になる
 */
export async function moveMouseAway(page: Page) {
  await page.mouse.move(0, 0);
  await expect(page.locator("[data-hovered]")).toHaveCount(0);
}

/**
 * 開いている猫の詳細ページから編集ページへ移り、最下部の「削除する」で確認ダイアログを開く。
 * `page.goto` で詳細ページを開いた直後でも使えるよう、開くまで押し直す
 */
export async function openDeleteCatDialog(page: Page) {
  await page.getByRole("link", { name: "ねこの編集" }).click();
  await expect(page).toHaveURL(/\/cats\/[^/]+\/edit$/);
  const dialog = page.getByRole("dialog", { name: "ねこの削除" });
  await pressUntilVisible(
    page.getByRole("button", { name: "削除する" }),
    dialog,
  );
  return dialog;
}

/** 開いている猫の詳細ページから編集ページへ移り、猫を削除する。猫一覧へ移るまで待つ */
export async function deleteCat(page: Page, catName: string) {
  const dialog = await openDeleteCatDialog(page);
  await dialog.getByRole("textbox").fill(catName);
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/cats$/);
}

/**
 * 猫一覧のヘッダーの「追加する」メニューから、猫の登録画面を開く。
 * ハイドレーション前にボタンを押すとメニューが開かないため、メニューが開くまで押し直す
 */
export async function openCatRegistration(page: Page) {
  await page.goto("/cats");
  const menuItem = page.getByRole("menuitem", { name: "ねこを登録する" });
  await expect(async () => {
    if (!(await menuItem.isVisible())) {
      await page.getByRole("button", { name: "追加する" }).click();
    }
    await expect(menuItem).toBeVisible({ timeout: 1000 });
  }).toPass();
  await menuItem.click();
  await expect(page).toHaveURL(/\/cats\/new$/);
}

/**
 * はじめてログインしたユーザーに出るウェルカムモーダルで「もっていない」を選ぶ。
 * モーダルが閉じてねこ一覧へ移り、はじめてガイドがはじまる。
 * ハイドレーション前に押すと反応しないため、モーダルが消えるまで押し直す
 */
export async function skipWelcomeModal(page: Page) {
  const dialog = page.getByRole("dialog", {
    name: "アカウントを作成いただきありがとうございます！",
  });
  await expect(dialog).toBeVisible();
  await expect(async () => {
    if (await dialog.isVisible()) {
      await dialog.getByRole("button", { name: "もっていない" }).click();
    }
    await expect(dialog).toBeHidden({ timeout: 2000 });
  }).toPass();
  await expect(page).toHaveURL(/\/cats$/);
}

/**
 * はじめてログインしたユーザーに出る、ウェルカムモーダルを閉じて「はじめてガイド」をやめる。
 * ウェルカムモーダルで「もっていない」を選ぶとねこ一覧へ移るため、そのあとの画面は呼び出し側で開き直す。
 * ハイドレーション前に押すと反応しないため、パネルが消えるまで押し直す
 */
export async function quitTourGuide(page: Page) {
  await skipWelcomeModal(page);
  const guide = page.getByRole("region", { name: "はじめてガイド" });
  await expect(guide).toBeVisible();
  await expect(async () => {
    if (await guide.isVisible()) {
      await guide.getByRole("button", { name: "ガイドをやめる" }).click();
    }
    await expect(guide).toBeHidden({ timeout: 1000 });
  }).toPass();
}

/**
 * ページの移動などで、ViewTransition の擬似要素で始まったアニメーションを集める。
 * ページのほかの部分（root）は、ページの中身の高さが変わるとクロスフェードするため、どれにも数えない
 */
export async function trackViewTransitions(page: Page) {
  await page.addInitScript(() => {
    const animations = new Set<string>();
    Object.assign(window, { viewTransitionAnimations: animations });
    document.addEventListener("animationstart", (event) => {
      if (event.pseudoElement.startsWith("::view-transition-")) {
        animations.add(`${event.pseudoElement} ${event.animationName}`);
      }
    });
  });

  /** `pseudo`（group・old・new）の擬似要素で `animationName` のアニメーションが始まった要素の名前 */
  const started = async (pseudo: string, animationName: RegExp) => {
    const animations = await page.evaluate(() => [
      ...(window as unknown as { viewTransitionAnimations: Set<string> })
        .viewTransitionAnimations,
    ]);
    return animations
      .flatMap((animation) => {
        const match = animation.match(/^::view-transition-(\w+)\((.+)\) (.+)$/);
        return match?.[1] === pseudo && animationName.test(match[3])
          ? [match[2]]
          : [];
      })
      .filter((name) => name !== "root")
      .sort();
  };

  return {
    started,
    /** 前の位置から移った先の位置まで動いた要素 */
    moved: () => started("group", /^-ua-view-transition-group-anim-/),
    /** 薄くなって消えた要素（前の状態） */
    fadedOut: () => started("old", /^-ua-view-transition-fade-out$/),
    /** 濃くなって現れた要素（移った先の状態） */
    fadedIn: () => started("new", /^-ua-view-transition-fade-in$/),
    /**
     * 集めたアニメーションを消す。直前の操作で始まった ViewTransition のアニメーションが後から
     * 集まらないよう、動いているあいだは終わるまで待つ
     */
    clear: async () => {
      await waitForViewTransition(page);
      await page.evaluate(() =>
        (
          window as unknown as { viewTransitionAnimations: Set<string> }
        ).viewTransitionAnimations.clear(),
      );
    },
  };
}

/**
 * ページ移動のクロスフェード（ViewTransition、150ms）が終わるまで待つ。
 * 動いているあいだはブラウザが遷移の重ね表示でポインタ操作を受け止めるため、
 * 移った直後の画面を押してもページには届かない。要素のクリックは `pressUntilVisible` の
 * 押し直しで救えるが、`page.mouse.click` で位置を直接押す場合は押し直す仕組みがないため、
 * 押す前にこの関数で遷移の終わりを待つ
 */
export async function waitForViewTransition(page: Page) {
  await page.waitForFunction(
    () =>
      !(document as { activeViewTransition?: unknown }).activeViewTransition,
  );
}

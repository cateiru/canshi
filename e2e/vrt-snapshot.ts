import path from "node:path";
import {
  test as base,
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { waitForViewTransition } from "./app/helpers";
import { fixHighlights } from "./app/vrtHighlights";

// reg-suit (VRT) 向けのスナップショットヘルパー。
//
// 以前使っていた @chromatic-com/playwright の `test` / `expect` / `takeSnapshot` /
// `ignoreSelectors` と同じ形で使えるようにしてあるため、vrt.spec.ts 側はこのモジュールから
// import するだけで動く。Chromatic はDOMを送ってクラウド側でレンダリング・比較していたが、
// reg-suit は画像同士を比較するツールなので、ここでは実際にPNGスクリーンショットを撮って
// `e2e/configs/regconfig.json` の `core.actualDir` に書き出す。
//
// 比較（`e2e/configs/regconfig.json`・`e2e/configs/regconfig.admin.json`）は、1 ピクセルでも違えば差分にする
// （`thresholdRate: 0`）。ただし色の差のしきい値（`matchingThreshold`、pixelmatch の threshold）は
// 0.01 にして、角丸の縁などで実行のたびに色が 1〜2 だけ揺れるアンチエイリアスの差は差分にしない
// （モーダルの角で数ピクセルだけ揺れて、変更と関係なく差分になっていた）。色の各成分が 3 以上
// 変わる変化は 0.01 でも検出できることを確かめている
//
// `ignoreSelectors` も同様に、Chromatic では「比較から除外する領域」だったが、
// reg-suit にそのような概念はないため、Playwright の `screenshot({ mask })` で
// 該当要素を塗りつぶしてから撮影することで、実行日時などに依存する領域を
// 見た目の差分として検出されないようにしている。

// 既定の書き出し先。管理画面の VRT（e2e/configs/playwright.admin-vrt.config.ts）は別の reg-suit の設定で
// 比較するため、プロジェクトの `metadata.vrtActualDir` で書き出し先を変える
const DEFAULT_ACTUAL_DIR = path.join("vrt-screenshots", "actual");

function actualDir(testInfo: TestInfo): string {
  const dir = testInfo.project.metadata?.vrtActualDir;
  return path.join(
    process.cwd(),
    typeof dir === "string" ? dir : DEFAULT_ACTUAL_DIR,
  );
}

// 全ページ共通で常にマスクする要素。`test.use({ ignoreSelectors })` は値を
// 丸ごと置き換えてしまうため、ページ個別の要素と混ざって書き漏れないよう、
// 個別の ignoreSelectors とは別に常時マージする
const ALWAYS_MASKED_SELECTORS = [
  // footer全体(バージョン表示・コピーライトの年)。バージョンの桁数が変わると
  // リンク要素自体の横幅が変わり、その要素だけをマスクしていてもマスクの矩形サイズが
  // 変わって差分になってしまうため、幅が常に一定な footer 要素ごとマスクする
  "footer",
];

// 全ページ共通で常に非表示にする要素。mask ではなく display: none を使う（下記コメント参照）
const ALWAYS_HIDDEN_SELECTORS = [
  // 遷移中に画面の上端に出す進み具合のバー（NavigationProgress）。リンクのクリック直後に
  // 撮影すると、消えるアニメーションの途中が写り込むことがある
  ".bprogress",
];

type VrtFixtures = {
  ignoreSelectors: string[];
};

const ignoreSelectorsByPage = new WeakMap<Page, string[]>();

export const test = base.extend<VrtFixtures>({
  ignoreSelectors: [[], { option: true }],
  page: async ({ page, ignoreSelectors }, use, testInfo) => {
    // 共通のパッケージの VRT（e2e/configs/playwright.shared-vrt.config.ts）は、アプリのフッターではなく
    // Footer の部品そのものを撮るため、プロジェクトの `metadata.vrtMaskFooter: false` で
    // 常にマスクする要素を外す
    const alwaysMasked =
      testInfo.project.metadata?.vrtMaskFooter === false
        ? []
        : ALWAYS_MASKED_SELECTORS;
    ignoreSelectorsByPage.set(page, [...alwaysMasked, ...ignoreSelectors]);
    // 年齢・経過日数・「きょう」などが撮る日によって変わらないよう、ブラウザの `new Date()` を固定する
    // （プロジェクトの `metadata.vrtNow`）。タイマーは止めない。サーバーの時刻は変わらないため、
    // サーバーが「きょう」から求めるハイライトは、固定の値に差し替える
    const now = testInfo.project.metadata?.vrtNow;
    if (typeof now === "string") {
      await page.clock.setFixedTime(now);
      await fixHighlights(page);
    }
    await use(page);
    // 差し替えている途中でテストが終わっても、失敗にしない
    await page.unrouteAll({ behavior: "ignoreErrors" });
    ignoreSelectorsByPage.delete(page);
  },
});

export { expect };

function toFileName(testInfo: TestInfo): string {
  // spec を移動・分割しても同じ画像と比較できるよう、titlePath の先頭にあるファイル名は除く
  return `${testInfo.titlePath
    .slice(1)
    .filter((title) => title.length > 0)
    .join(" - ")
    .replace(/[\\/:*?"<>|]/g, "_")}.png`;
}

export type TakeSnapshotOptions = {
  /**
   * ページ全体を撮影するか（既定は true）。モーダルは position: fixed で表示領域にだけ
   * 重なるため、ページ全体を撮ると表示領域の外にモーダルの背後のページがそのまま写る。
   * モーダルを撮るときは false にして表示領域だけを撮影する
   */
  fullPage?: boolean;
  /**
   * aria-busy="true" の要素（読み込み中の部分）がなくなるまで待ってから撮影するか（既定は true）。
   * 読み込み中の見た目そのもの（スケルトンなど）を撮るときは false にする
   */
  waitForLoaded?: boolean;
};

/**
 * 撮影する範囲の画像（`<img>` と、BCS のイラストなどの SVG の `<image>`）が描かれるまで待つ。
 * SVG の `<image>` は、読み終わったかを要素から調べられないため、同じ URL の画像を読み込んで待つ
 */
async function waitForImages(page: Page, fullPage: boolean) {
  await page.evaluate(async (includesOffscreen) => {
    const images = [...document.images].filter((image) => {
      if (includesOffscreen) {
        // 画面の外の画像も写るため、遅延読み込みの画像もここで読み込ませる
        image.loading = "eager";
      }
      const { top, bottom } = image.getBoundingClientRect();
      // 画面の外の遅延読み込みの画像は、待っても読み込まれない
      return image.loading !== "lazy" || (top < innerHeight && bottom > 0);
    });
    const svgImageUrls = new Set(
      [...document.querySelectorAll("image")].map(
        (image) => image.href.baseVal,
      ),
    );
    for (const url of svgImageUrls) {
      const image = new Image();
      image.src = url;
      images.push(image);
    }
    // 読めない画像は、撮影した見た目の差分で気付ける
    await Promise.all(images.map((image) => image.decode().catch(() => {})));
    // 読み終わったものが描かれるのを待つ
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  }, fullPage);
}

export async function takeSnapshot(
  page: Page,
  testInfo: TestInfo,
  { fullPage = true, waitForLoaded = true }: TakeSnapshotOptions = {},
) {
  const ignoreSelectors = ignoreSelectorsByPage.get(page) ?? [];
  const mask: Locator[] = ignoreSelectors.map((selector) =>
    page.locator(selector),
  );

  // 読み込みを待たずに描画する部分（タイムラインの記録の一覧・カレンダーのアイコンなど）は
  // aria-busy="true" を付けている。読み込み途中の見た目を撮らないよう、終わるまで待つ
  if (waitForLoaded) {
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    // ページを移るアニメーションの途中で撮ると、前のページが重なって写ったり、ページの中身がダイアログの手前に
    // 写ったりする。下の animations: "disabled" では止まらない
    await waitForViewTransition(page);
    await waitForImages(page, fullPage);
  }

  await page.addStyleTag({
    content: `${ALWAYS_HIDDEN_SELECTORS.join(", ")} { display: none !important; }`,
  });

  await page.screenshot({
    path: path.join(actualDir(testInfo), toFileName(testInfo)),
    fullPage,
    mask,
    // CSS transition の途中で撮影してしまうと、実行のたびに途中経過のフレームが写り込み
    // 差分になる。"disabled" は有限アニメーションを完了状態まで早送りしてから撮影するため、
    // 常に確定した見た目で撮影できる
    animations: "disabled",
  });
}

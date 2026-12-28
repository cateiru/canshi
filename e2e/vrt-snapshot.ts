import path from "node:path";
import {
  test as base,
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";

// reg-suit (VRT) 向けのスナップショットヘルパー。
//
// 以前使っていた @chromatic-com/playwright の `test` / `expect` / `takeSnapshot` /
// `ignoreSelectors` と同じ形で使えるようにしてあるため、vrt.spec.ts 側はこのモジュールから
// import するだけで動く。Chromatic はDOMを送ってクラウド側でレンダリング・比較していたが、
// reg-suit は画像同士を比較するツールなので、ここでは実際にPNGスクリーンショットを撮って
// `regconfig.json` の `core.actualDir` に書き出す。
//
// 比較（`regconfig.json`・`regconfig.admin.json`）は、1 ピクセルでも違えば差分にする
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
  // next dev のポータル（Next.js の開発用オーバーレイ。ビルドエラーやハイドレーション不整合
  // が起きると画面隅にトースト表示される）。custom element のホスト自体は 0x0 のままで、
  // 実体は shadow DOM 内で position: fixed によりレイアウトから独立して描画されるため、
  // screenshot({ mask })（ホスト要素のバウンディングボックスを塗りつぶす方式）はホストの
  // 0x0 の矩形を塗りつぶすだけで実際には効かない。ホストの display を none にすれば
  // shadow tree ごと確実に非表示にできる
  "nextjs-portal",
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
    await use(page);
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
 * SVG の `<image>`（BCS のイラストなど）が描かれるまで待つ。`<img>` と違い、読み終わったかを要素から調べられないため、
 * 同じ URL の画像を読み込んで待つ
 */
async function waitForSvgImages(page: Page) {
  await page.evaluate(async () => {
    const urls = new Set(
      [...document.querySelectorAll("image")].map(
        (image) => image.href.baseVal,
      ),
    );
    if (urls.size === 0) {
      return;
    }
    await Promise.all(
      [...urls].map((url) => {
        const image = new Image();
        image.src = url;
        // 読めない画像は、撮影した見た目の差分で気付ける
        return image.decode().catch(() => {});
      }),
    );
    // 読み終わったものが描かれるのを待つ
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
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
    await waitForSvgImages(page);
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

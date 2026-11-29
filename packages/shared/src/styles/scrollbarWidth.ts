/**
 * スクロールバーのために空けた幅を測り、`<html>` の CSS 変数 `--scrollbar-width` に入れる。
 *
 * `<html>` の `scrollbar-gutter: stable` でスクロールバーの分の幅を右に空けると、中身はその残りの
 * 幅で中央に置かれ、画面全体が左に寄って見える。メインアプリ・管理画面は、ページの中身・ダイアログの
 * 背景などをこの幅だけ右へ広げ、スクロールバーを右の余白の中に収める（`tokens.css` の
 * `--scrollbar-overlap`）。
 *
 * スクロールバーそのものの幅ではなく、スクロールバーを含む画面の幅（`innerWidth`）から `<html>` の
 * 幅を引いて、実際に空いた幅を測る。Playwright のヘッドレス（`--hide-scrollbars`）のように、
 * スクロールバーを描かないのに幅は空ける環境でも、空いた分だけ広げられる。スクロールバーが中身に
 * 重なる環境（スマートフォン・macOS の既定）では 0px になる。ズームでスクロールバーの幅（CSS の px）
 * が変わるため、画面の大きさが変わるたびに測り直す。
 *
 * `scrollbar-gutter` が効いた状態で測るため、CSS を読み込んだあとに呼ぶ。メインアプリでは、最初の
 * 描画の前に測るため、{@link watchScrollbarWidthScript} を `<head>` の CSS のあとの `<script>` に
 * 書く。そのため、この関数は外側の変数・import を使わず、これだけで動くように書く
 */
export function watchScrollbarWidth(): void {
  const root = document.documentElement;
  const measure = () => {
    // スマートフォンで拡大したときなど、画面の幅のほうが狭くなる場合は 0 にする
    const gutter = Math.max(
      0,
      window.innerWidth - root.getBoundingClientRect().width,
    );
    const width = `${gutter}px`;
    if (root.style.getPropertyValue("--scrollbar-width") !== width) {
      root.style.setProperty("--scrollbar-width", width);
    }
  };
  measure();
  window.addEventListener("resize", measure);
}

/** {@link watchScrollbarWidth} を実行する `<script>` の中身 */
export const watchScrollbarWidthScript = `(${watchScrollbarWidth.toString()})();`;

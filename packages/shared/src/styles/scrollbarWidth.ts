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
 * 管理画面では `scrollbar-gutter` が効いた状態で測るため、CSS を読み込んだあとに呼ぶ。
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

/**
 * メインアプリで最初の描画の前に測るため、`<head>` の CSS のあとの `<script>` に書く。
 * 関数を文字列化するとビルド時に追加された補助関数を参照するため、単独で動く JavaScript を
 * 文字列で持つ。計測の処理を変えるときは {@link watchScrollbarWidth} とそろえる。
 */
export const watchScrollbarWidthScript = `(() => {
  const root = document.documentElement;
  const measure = () => {
    const gutter = Math.max(0, window.innerWidth - root.getBoundingClientRect().width);
    const width = gutter + "px";
    if (root.style.getPropertyValue("--scrollbar-width") !== width) {
      root.style.setProperty("--scrollbar-width", width);
    }
  };
  measure();
  window.addEventListener("resize", measure);
})();`;

/**
 * 別のページへ移る Transition に付ける種類（`./router.ts` の `useAppNavigate`）。ViewTransition は、これが付いて
 * いるときだけ動かす。付いていないもの（ブラウザの戻る・進む、同じページの中の変化）では動かさない
 */
export const PAGE_NAVIGATION_TYPE = "page-navigation";

/**
 * 別のページへ移ったときに、ページの中身に付ける ViewTransition のクラス。
 * 動きは src/styles/globals.css の ::view-transition-*(.page-crossfade) で決める
 */
export const PAGE_CROSSFADE_CLASS = "page-crossfade";

/**
 * ページの中身を包む ViewTransition の名前。ページ（pathname）ごとに変える。
 * 前のページと移った先のページで名前が違うと、ブラウザは 2 つを別々に撮り、前のページは見えていた位置の
 * まま消え、移った先のページは表示される位置で現れる。同じ名前だと 1 つの要素の変化として撮るため、
 * スクロールしていたページから移ったときに、前のページがスクロールしていた分だけ縦に動いて見える。
 * view-transition-name に使える文字（英数字と `-`）だけにするため、ほかの文字は `_` と文字コードで表す
 */
export function pageTransitionName(pathname: string): string {
  const escaped = pathname.replace(
    /[^A-Za-z0-9-]/g,
    (char) => `_${char.charCodeAt(0).toString(16)}_`,
  );
  return `page${escaped}`;
}

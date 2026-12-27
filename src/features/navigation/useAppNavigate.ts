import { addTransitionType, startTransition, useCallback } from "react";
import { useNavigate } from "react-router";
import { PAGE_NAVIGATION_TYPE } from "./pageCrossfade";
import { trimTrailingSlash } from "./pathname";

export type NavigateOptions = {
  /** 今の履歴エントリを置き換える */
  replace?: boolean;
  /** 移った先のページの上端までスクロールするか（省略するとスクロールする） */
  scroll?: boolean;
  /** 移動するときに付ける View Transition の種類 */
  transitionTypes?: string[];
  /**
   * ページの切り替わりに動きを付けるか（省略すると付ける）。利用者が押したのではなく、開いた URL の代わりのページへ移す
   * ときは付けない。動いているあいだは、同時に開いたダイアログよりページの中身が手前に出てしまう
   */
  isAnimated?: boolean;
};

/**
 * ページを移る関数を返す。
 *
 * 移り終わるまでを 1 つの Transition にして、移り方の種類を付ける。ページの中身のクロスフェード（`PageTransition`）・
 * 画像と名前の動き（`sharedElementTransition`）は、種類が `PAGE_NAVIGATION_TYPE` のときだけ動く。ブラウザの
 * 戻る・進むはここを通らず、種類が付かないため動かない（端からのスワイプで戻る iOS では、動きが二重になるため）
 */
export function useAppNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (
      href: string,
      {
        replace = false,
        scroll = true,
        transitionTypes = [],
        isAnimated = true,
      }: NavigateOptions,
    ) => {
      startTransition(async () => {
        if (isAnimated && isAnotherPage(href)) {
          addTransitionType(PAGE_NAVIGATION_TYPE);
        }
        for (const type of transitionTypes) {
          addTransitionType(type);
        }
        await navigate(href, { replace, preventScrollReset: !scroll });
      });
    },
    [navigate],
  );
}

/** 今と違うページ（パス）へ移るか。クエリだけが変わる移動（絞り込み・月送りなど）は、同じページとする */
function isAnotherPage(href: string) {
  const { origin, pathname } = new URL(href, window.location.href);
  return (
    origin === window.location.origin &&
    trimTrailingSlash(pathname) !== trimTrailingSlash(window.location.pathname)
  );
}

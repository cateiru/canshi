import { type ReactNode, ViewTransition } from "react";
import {
  PAGE_CROSSFADE_CLASS,
  PAGE_NAVIGATION_TYPE,
  pageTransitionName,
} from "./pageCrossfade";
import { usePathname } from "./router";

/** 別のページへ移るときだけクロスフェードする */
const CROSSFADE_ON_NAVIGATION = {
  [PAGE_NAVIGATION_TYPE]: PAGE_CROSSFADE_CLASS,
  default: "none",
};

/**
 * 別のページ（pathname が違うページ）へ移ったときに、前のページから移った先のページへクロスフェードする。
 * ブラウザの戻る・進むと、同じページの中の変化（保存後の再読み込み・絞り込みやカレンダーの月送りなど）では、
 * Transition に種類が付かないためフェードしない（./pageCrossfade.ts の PAGE_NAVIGATION_TYPE）。
 * 名前はページごとに変え、前のページと移った先のページを別々に撮る（./pageCrossfade.ts の pageTransitionName）。
 * 子には要素を 1 つだけ渡す（ViewTransition は直下の要素ごとに名前を付けるため）
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      name={pageTransitionName(usePathname())}
      update={CROSSFADE_ON_NAVIGATION}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
